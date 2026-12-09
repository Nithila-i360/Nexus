import 'server-only';
import { redisClient } from '@/server/cache/redis-cache';

/**
 * Tiny key/value store with a TTL for the HammerTech client: Redis when
 * it's available, otherwise this process's memory. The fallback matters:
 * without it, no Redis would mean no auth-failure marker, and a wrong
 * password would be retried on every request until HammerTech locks the
 * account. Failures are logged by operation only, never by value.
 */

type MemoryEntry = { value: string; expiresAt: number };

const processState = globalThis as typeof globalThis & {
  nexusHammertechStore?: Map<string, MemoryEntry>;
};
const memory = (processState.nexusHammertechStore ??= new Map());

function logFailure(operation: string) {
  console.warn('HammerTech store: Redis failed, using memory', { operation });
}

export async function storeGet(key: string): Promise<string | null> {
  const client = await redisClient();
  if (client) {
    try {
      return await client.get(key);
    } catch {
      logFailure('get');
    }
  }
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.value;
}

export async function storeSet(key: string, value: string, ttlSeconds: number) {
  const seconds = Math.floor(ttlSeconds);
  if (seconds <= 0) return;
  // Memory too, so a Redis that drops out mid-way still has the marker.
  memory.set(key, { value, expiresAt: Date.now() + seconds * 1000 });
  const client = await redisClient();
  if (!client) return;
  try {
    await client.set(key, value, { EX: seconds });
  } catch {
    logFailure('set');
  }
}

export async function storeDelete(key: string) {
  memory.delete(key);
  const client = await redisClient();
  if (!client) return;
  try {
    await client.del(key);
  } catch {
    logFailure('del');
  }
}
