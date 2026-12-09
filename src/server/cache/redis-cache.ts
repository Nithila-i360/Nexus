import 'server-only';

import { createHash } from 'node:crypto';
import { createClient, type RedisClientType } from 'redis';

/**
 * Cross-request read cache for the domain layer — sits UNDER React's
 * cache() (which only dedupes calls made during a single request/render).
 * This is the layer that actually saves a repeat MongoDB round trip across
 * separate requests, page loads, or navigations.
 *
 * nexus is a single-instance, single-operator process (see
 * server/database/connection.ts), so there's never more than one active
 * MongoDB connection to keep this cache correct against — `flushCache()`
 * (called from actions/leave.ts) just bumps an in-process generation
 * number rather than deleting anything: every key already embeds it, so
 * a bump makes every previously-cached key simply unreachable, and it
 * ages out on its own via CACHE_TTL_SECONDS. No Redis round trip, and
 * nothing to get wrong by half-deleting a key pattern.
 */

export const CACHE_TTL_SECONDS = 30;

const CACHE_VERSION = 1;
const CONNECT_TIMEOUT_MS = 500;
const COMMAND_TIMEOUT_MS = 250;
const RETRY_COOLDOWN_MS = 5_000;
const MAX_RECONNECT_ATTEMPTS = 3;

type CacheState = {
  client?: RedisClientType;
  connecting?: Promise<RedisClientType | null>;
  retryAfter: number;
  generation: number;
  flights: Map<string, Promise<unknown>>;
};

const processState = globalThis as typeof globalThis & {
  nexusRedisCacheState?: CacheState;
};

function cacheState(): CacheState {
  processState.nexusRedisCacheState ??= {
    retryAfter: 0,
    generation: 0,
    flights: new Map(),
  };
  return processState.nexusRedisCacheState;
}

function errorDetails(error: unknown) {
  const candidate = error as { name?: unknown; code?: unknown };
  return {
    errorName:
      typeof candidate?.name === 'string' ? candidate.name : typeof error,
    errorCode: typeof candidate?.code === 'string' ? candidate.code : undefined,
  };
}

function logRedisFailure(operation: string, error: unknown) {
  console.warn('Redis cache operation failed; continuing without cache', {
    operation,
    ...errorDetails(error),
  });
}

/** The shared Redis connection, or null when REDIS_URL is unset or Redis is down. */
export async function redisClient(): Promise<RedisClientType | null> {
  const url = process.env.REDIS_URL;
  if (!url) return null;

  const state = cacheState();
  if (state.client?.isOpen) return state.client;
  if (state.connecting) return state.connecting;
  if (Date.now() < state.retryAfter) return null;

  const client = createClient({
    url,
    disableOfflineQueue: true,
    commandOptions: { timeout: COMMAND_TIMEOUT_MS },
    socket: {
      connectTimeout: CONNECT_TIMEOUT_MS,
      reconnectStrategy: (retries) => {
        if (retries >= MAX_RECONNECT_ATTEMPTS) return false;
        return Math.min(100 * 2 ** retries, 500);
      },
    },
  });
  client.on('error', (error) => logRedisFailure('client', error));
  state.client = client;
  state.connecting = client
    .connect()
    .then(() => client)
    .catch((error) => {
      logRedisFailure('connect', error);
      state.retryAfter = Date.now() + RETRY_COOLDOWN_MS;
      if (state.client === client) state.client = undefined;
      try {
        client.destroy();
      } catch {
        // The client can already be closed after a failed connection.
      }
      return null;
    })
    .finally(() => {
      state.connecting = undefined;
    });
  return state.connecting;
}

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, normalize(item)]),
    );
  }
  return value;
}

export function buildCacheKey(resource: string, argumentsValue: unknown) {
  const hash = createHash('sha256')
    .update(JSON.stringify(normalize(argumentsValue)))
    .digest('hex');
  const safeResource = resource.replace(/[^a-z0-9:_-]/gi, '_');
  const { generation } = cacheState();
  return `nexus:v${CACHE_VERSION}:g${generation}:${safeResource}:${hash}`;
}

function parseValue<T>(raw: string): T | undefined {
  const parsed = JSON.parse(raw) as { version?: unknown; value?: T };
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.version !== CACHE_VERSION ||
    !Object.prototype.hasOwnProperty.call(parsed, 'value')
  ) {
    return undefined;
  }
  return parsed.value;
}

async function unlink(client: RedisClientType, keys: string[]) {
  if (!keys.length) return;
  try {
    await client.unlink(keys);
  } catch (error) {
    logRedisFailure('unlink', error);
  }
}

async function executeCachedRead<T>(
  key: string,
  read: () => Promise<T>,
): Promise<T> {
  const client = await redisClient();

  if (client) {
    try {
      const raw = await client.get(key);
      if (raw !== null) {
        try {
          const value = parseValue<T>(raw);
          if (value !== undefined) return value;
          await unlink(client, [key]);
        } catch (error) {
          await unlink(client, [key]);
          logRedisFailure('deserialize', error);
        }
      }
    } catch (error) {
      logRedisFailure('get', error);
    }
  }

  const value = await read();

  if (client) {
    try {
      await client.set(key, JSON.stringify({ version: CACHE_VERSION, value }), {
        EX: CACHE_TTL_SECONDS,
      });
    } catch (error) {
      logRedisFailure('set', error);
    }
  }
  return value;
}

/**
 * Cross-request cached read. `resource` + `argumentsValue` form the cache
 * key (see buildCacheKey) — pass the same shape every call site already
 * used to, before this was React cache()-only. Concurrent calls for the
 * same key within this process share one in-flight read rather than each
 * hitting Redis (or Mongo) separately.
 */
export function cachedRead<T>(
  resource: string,
  argumentsValue: unknown,
  read: () => Promise<T>,
): Promise<T> {
  const state = cacheState();
  const key = buildCacheKey(resource, argumentsValue);
  const existing = state.flights.get(key);
  if (existing) return existing as Promise<T>;

  const flight = executeCachedRead(key, read).finally(() => {
    if (state.flights.get(key) === flight) state.flights.delete(key);
  });
  state.flights.set(key, flight);
  return flight;
}

/** Makes every previously-cached read unreachable — see the module doc
 *  comment above for why this doesn't need to touch Redis at all. */
export function flushCache(): void {
  const state = cacheState();
  state.generation += 1;
  state.flights.clear();
}
