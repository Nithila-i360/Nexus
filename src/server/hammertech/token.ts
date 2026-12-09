import 'server-only';
import { databaseTenant } from '@/domain/database/shared';
import {
  getHammertechCredentials,
  type HammertechCredentials,
} from './credentials';
import { HammertechError, type HammertechErrorKind } from './errors';
import { storeDelete, storeGet, storeSet } from './store';

export const HAMMERTECH_TIMEOUT_MS = 15_000;

/** A cached token must outlive this, or a new one is fetched. */
const EXPIRY_MARGIN_SECONDS = 60;

/**
 * generatetoken answers that mean "these credentials won't work": each
 * stores a marker so the next calls fail fast instead of retrying. A
 * lockout also stops the HammerTech sync for that organisation.
 */
const AUTH_FAILURES: Partial<
  Record<number, { kind: HammertechErrorKind; blockSeconds: number }>
> = {
  401: { kind: 'AUTH_FAILED', blockSeconds: 5 * 60 },
  403: { kind: 'FORBIDDEN', blockSeconds: 5 * 60 },
  423: { kind: 'LOCKED', blockSeconds: 15 * 60 },
};

const igTenant = () => databaseTenant().toLowerCase();
const tokenKey = (orgId: string) =>
  `nexus:hammertech:token:${igTenant()}:${orgId}`;
const authFailedKey = (orgId: string) =>
  `nexus:hammertech:auth-failed:${igTenant()}:${orgId}`;

interface CachedToken {
  token: string;
  /** JWT `exp`, seconds since the epoch. */
  exp: number;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** The JWT's `exp` claim. Decoded only, not verified: HammerTech checks it. */
function jwtExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split('.')[1] ?? '', 'base64url').toString(),
    ) as { exp?: unknown };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp
      : null;
  } catch {
    return null;
  }
}

async function readCachedToken(orgId: string): Promise<string | null> {
  const raw = await storeGet(tokenKey(orgId));
  if (!raw) return null;
  try {
    const cached = JSON.parse(raw) as CachedToken;
    if (
      typeof cached.token === 'string' &&
      cached.exp - nowSeconds() > EXPIRY_MARGIN_SECONDS
    )
      return cached.token;
  } catch {
    // Unreadable entry: treated as no token.
  }
  return null;
}

/** POST generatetoken once. Never retried: see AUTH_FAILURES. */
async function requestToken(
  orgId: string,
  credentials: HammertechCredentials,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HAMMERTECH_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(credentials.authUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        email: credentials.email,
        password: credentials.password,
        tenant: credentials.tenant,
      }),
      signal: controller.signal,
      redirect: 'error',
      cache: 'no-store',
    });
  } catch {
    throw new HammertechError(
      controller.signal.aborted ? 'TIMEOUT' : 'UNAVAILABLE',
      orgId,
    );
  } finally {
    clearTimeout(timer);
  }

  const failure = AUTH_FAILURES[response.status];
  if (failure) {
    await storeSet(authFailedKey(orgId), failure.kind, failure.blockSeconds);
    console.warn('HammerTech token request rejected', {
      orgId,
      status: response.status,
      kind: failure.kind,
    });
    throw new HammertechError(failure.kind, orgId, {
      status: response.status,
    });
  }
  if (response.status >= 500)
    throw new HammertechError('UNAVAILABLE', orgId, {
      status: response.status,
    });
  if (!response.ok)
    throw new HammertechError('BAD_RESPONSE', orgId, {
      status: response.status,
    });

  const body = (await response.json().catch(() => null)) as {
    token?: unknown;
  } | null;
  if (typeof body?.token !== 'string' || !body.token)
    throw new HammertechError('BAD_RESPONSE', orgId, {
      status: response.status,
    });
  return body.token;
}

async function generateToken(orgId: string): Promise<string> {
  const blocked = await storeGet(authFailedKey(orgId));
  if (blocked) throw new HammertechError(blocked as HammertechErrorKind, orgId);

  const credentials = await getHammertechCredentials(orgId);
  const token = await requestToken(orgId, credentials);
  const exp = jwtExpiry(token);
  // No `exp`, or one too close to cache: use it once, don't store it.
  if (exp !== null)
    await storeSet(
      tokenKey(orgId),
      JSON.stringify({ token, exp } satisfies CachedToken),
      exp - nowSeconds() - EXPIRY_MARGIN_SECONDS,
    );
  return token;
}

/**
 * In-flight token requests by org. Nexus is one process (one operator, one
 * connection), so an in-process map is enough to make concurrent callers
 * share one generatetoken call: the same single-flight `cachedRead` uses.
 */
const processState = globalThis as typeof globalThis & {
  nexusHammertechFlights?: Map<string, Promise<string>>;
};
const flights = (processState.nexusHammertechFlights ??= new Map());

/**
 * A HammerTech bearer token for the organisation: the cached one while it
 * has more than 60 s left, else a new one from generatetoken (shared by
 * concurrent callers). `forceNew` skips the cache, e.g. after the API
 * answered 401. A recent 401/403/423 from generatetoken fails fast with
 * the same error until its marker expires (5 min, 15 for a lockout).
 */
export async function getHammertechToken(
  orgId: string,
  { forceNew = false }: { forceNew?: boolean } = {},
): Promise<string> {
  const key = tokenKey(orgId);
  const pending = flights.get(key);
  if (pending) return pending;

  if (!forceNew) {
    const cached = await readCachedToken(orgId);
    if (cached) return cached;
  }

  // Re-check: another caller may have started a request while we read the cache.
  const started = flights.get(key);
  if (started) return started;
  const flight = generateToken(orgId).finally(() => {
    if (flights.get(key) === flight) flights.delete(key);
  });
  flights.set(key, flight);
  return flight;
}

/** Drops the cached token, e.g. when the API rejected it. */
export async function forgetHammertechToken(orgId: string) {
  await storeDelete(tokenKey(orgId));
}
