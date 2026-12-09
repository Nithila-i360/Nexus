import 'server-only';
import { getHammertechCredentials } from './credentials';
import { HammertechError } from './errors';
import {
  forgetHammertechToken,
  getHammertechToken,
  HAMMERTECH_TIMEOUT_MS,
} from './token';

export { HammertechError, HAMMERTECH_ERROR_MESSAGES } from './errors';
export type { HammertechErrorKind } from './errors';
export { getHammertechToken } from './token';

/**
 * `apiUrl` + `path`, refused unless it stays on the configured API host: a
 * path can't point the bearer token at another server.
 */
function requestUrl(orgId: string, apiUrl: string, path: string) {
  if (!path.startsWith('/')) throw new HammertechError('NOT_CONFIGURED', orgId);
  const base = new URL(apiUrl);
  const url = new URL(apiUrl.replace(/\/+$/, '') + path);
  if (url.origin !== base.origin)
    throw new HammertechError('NOT_CONFIGURED', orgId);
  return url;
}

async function send(
  orgId: string,
  url: URL,
  token: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HAMMERTECH_TIMEOUT_MS);
  // The caller's own signal still cancels the request.
  init.signal?.addEventListener('abort', () => controller.abort());
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${token}`);
  if (!headers.has('accept')) headers.set('accept', 'application/json');
  try {
    return await fetch(url, {
      ...init,
      headers,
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
}

/**
 * An authenticated HammerTech API request for the organisation, parsed as
 * JSON. A 401 drops the cached token and retries once with a new one; a
 * second 401, a 429 or any other failure throws a HammertechError. Never
 * return the credentials or token to the client.
 */
export async function hammertechFetch<T>(
  orgId: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const { apiUrl } = await getHammertechCredentials(orgId);
  const url = requestUrl(orgId, apiUrl, path);

  let response = await send(orgId, url, await getHammertechToken(orgId), init);
  if (response.status === 401) {
    await forgetHammertechToken(orgId);
    const token = await getHammertechToken(orgId, { forceNew: true });
    response = await send(orgId, url, token, init);
  }

  const { status } = response;
  if (status === 401)
    throw new HammertechError('AUTH_FAILED', orgId, { status });
  if (status === 403) throw new HammertechError('FORBIDDEN', orgId, { status });
  if (status === 423) throw new HammertechError('LOCKED', orgId, { status });
  if (status === 429)
    throw new HammertechError('RATE_LIMITED', orgId, { status });
  if (status >= 500)
    throw new HammertechError('UNAVAILABLE', orgId, { status });
  if (!response.ok)
    throw new HammertechError('BAD_RESPONSE', orgId, { status });
  if (status === 204) return undefined as T;

  try {
    return (await response.json()) as T;
  } catch {
    throw new HammertechError('BAD_RESPONSE', orgId, { status });
  }
}
