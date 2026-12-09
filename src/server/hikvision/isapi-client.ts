import 'server-only';
import { fetch, type Dispatcher } from 'undici';
import { socksDispatcher } from 'fetch-socks';
import { parseTunnelUrl } from '@/lib/tunnel-url';
import {
  buildAuthorizationHeader,
  parseDigestChallenge,
  type DigestChallenge,
} from './digest';
import { getSocksCredentials, type HikvisionCredentials } from './config';
import {
  parseCardInfoCount,
  parseCardInfoSearch,
  parseDeviceInfoXml,
  parseDeviceTimeXml,
  parseFaceLibCount,
  parseUserInfoCount,
  parseUserInfoSearch,
  type HikCardInfoCount,
  type HikCardInfoSearchPage,
  type HikDeviceInfo,
  type HikDeviceTime,
  type HikFaceLibCount,
  type HikUserInfoCount,
  type HikUserInfoSearchPage,
} from './parse';

export type IsapiErrorKind = 'auth' | 'network' | 'parse' | 'not_configured';

export class IsapiRequestError extends Error {
  kind: IsapiErrorKind;
  /** HTTP status, when the error came from a non-2xx response — lets
   *  callers distinguish e.g. a device's HTTP 400 (bad request shape,
   *  possibly retryable at a smaller batch size) from other network
   *  failures, without string-matching `message`. */
  status?: number;
  constructor(kind: IsapiErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'IsapiRequestError';
    this.kind = kind;
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 10_000;

/**
 * One device through one tunnel: one SOCKS connection and one digest nonce
 * (incrementing `nc`). Requests are queued — concurrent challenges make the
 * device invalidate its own nonces, surfacing as false 401s.
 */
export class IsapiSession {
  private readonly dispatcher: Dispatcher;
  private challenge: DigestChallenge | null = null;
  private nc = 0;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    tunnelUrl: string,
    private readonly deviceIp: string,
    private readonly credentials: HikvisionCredentials,
  ) {
    const socksCredentials = getSocksCredentials();
    if (!socksCredentials) {
      throw new IsapiRequestError(
        'not_configured',
        'TUNNEL_SOCKS5_USERNAME/TUNNEL_SOCKS5_PASSWORD are not set.',
      );
    }
    const { host, port } = parseTunnelUrl(tunnelUrl);
    this.dispatcher = socksDispatcher(
      {
        type: 5,
        host,
        port: Number(port),
        userId: socksCredentials.userId,
        password: socksCredentials.password,
      },
      { connections: 1 },
    );
  }

  get(path: string): Promise<string> {
    return this.enqueue('GET', path);
  }

  post(path: string, body: unknown): Promise<string> {
    return this.enqueue('POST', path, JSON.stringify(body));
  }

  close(): Promise<void> {
    return this.dispatcher.close();
  }

  private enqueue(
    method: 'GET' | 'POST',
    path: string,
    body?: string,
  ): Promise<string> {
    const run = this.queue.then(() => this.send(method, path, body));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async send(
    method: 'GET' | 'POST',
    path: string,
    body?: string,
  ): Promise<string> {
    let response = await this.request(method, path, body);
    if (response.status === 401) {
      // No nonce yet, or ours expired: adopt the new one and retry once.
      const header = response.headers.get('www-authenticate');
      await response.arrayBuffer(); // drained so the socket is reused
      this.challenge = header ? parseDigestChallenge(header) : null;
      this.nc = 0;
      if (!this.challenge) {
        throw new IsapiRequestError('auth', 'Device sent no digest challenge');
      }
      response = await this.request(method, path, body);
      if (response.status === 401) {
        await response.arrayBuffer();
        throw new IsapiRequestError(
          'auth',
          'Device rejected the configured credentials',
        );
      }
    }
    if (!response.ok) {
      await response.arrayBuffer();
      throw new IsapiRequestError(
        'network',
        `Device returned HTTP ${response.status}`,
        response.status,
      );
    }
    return response.text();
  }

  private async request(method: 'GET' | 'POST', path: string, body?: string) {
    const headers: Record<string, string> = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (this.challenge) {
      headers.Authorization = buildAuthorizationHeader({
        ...this.credentials,
        method,
        uri: path,
        challenge: this.challenge,
        nc: ++this.nc,
      });
    }
    try {
      return await fetch(`http://${this.deviceIp}:80${path}`, {
        method,
        body,
        headers,
        dispatcher: this.dispatcher,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new IsapiRequestError(
        'network',
        error instanceof Error ? error.message : 'Device did not respond',
      );
    }
  }
}

/** Opens a session for `fn` and always closes its connection afterwards. */
export async function withIsapiSession<T>(
  tunnelUrl: string,
  deviceIp: string,
  credentials: HikvisionCredentials,
  fn: (session: IsapiSession) => Promise<T>,
): Promise<T> {
  const session = new IsapiSession(tunnelUrl, deviceIp, credentials);
  try {
    return await fn(session);
  } finally {
    await session.close();
  }
}

function parseOrThrow<T>(
  label: string,
  parser: (raw: string) => T | null,
  raw: string,
) {
  const parsed = parser(raw);
  if (!parsed) {
    const snippet = raw.length > 300 ? `${raw.slice(0, 300)}…` : raw;
    throw new IsapiRequestError(
      'parse',
      `Unexpected response from ${label}: ${snippet}`,
    );
  }
  return parsed;
}

export interface IsapiCounts {
  deviceInfo: HikDeviceInfo;
  userInfo: HikUserInfoCount;
  cardInfo: HikCardInfoCount;
  /** FACE_REC only — HAC/card readers have no face library. */
  faceLib: HikFaceLibCount | null;
}

export async function getDeviceCounts(
  session: IsapiSession,
  { withFaces }: { withFaces: boolean },
): Promise<IsapiCounts> {
  const [deviceInfo, userInfo, cardInfo, faceLib] = await Promise.all([
    session.get('/ISAPI/System/deviceInfo'),
    session.get('/ISAPI/AccessControl/UserInfo/Count?format=json'),
    session.get('/ISAPI/AccessControl/CardInfo/Count?format=json'),
    withFaces
      ? session.get('/ISAPI/Intelligent/FDLib/Count?format=json')
      : null,
  ]);
  return {
    deviceInfo: parseOrThrow(
      'System/deviceInfo',
      parseDeviceInfoXml,
      deviceInfo,
    ),
    userInfo: parseOrThrow(
      'AccessControl/UserInfo/Count',
      parseUserInfoCount,
      userInfo,
    ),
    cardInfo: parseOrThrow(
      'AccessControl/CardInfo/Count',
      parseCardInfoCount,
      cardInfo,
    ),
    faceLib:
      faceLib === null
        ? null
        : parseOrThrow('Intelligent/FDLib/Count', parseFaceLibCount, faceLib),
  };
}

export async function getDeviceTime(
  session: IsapiSession,
): Promise<HikDeviceTime> {
  return parseOrThrow(
    'System/time',
    parseDeviceTimeXml,
    await session.get('/ISAPI/System/time'),
  );
}

/** Cards per `CardInfo/Search` page for a full pull (what hik_check uses). */
export const CARD_PAGE_SIZE = 100;

/** One page of every card on the device from `position`; same contract as
 *  `fetchUserPage`. */
export async function fetchCardPage(
  session: IsapiSession,
  position: number,
): Promise<HikCardInfoSearchPage> {
  const raw = await session.post(
    '/ISAPI/AccessControl/CardInfo/Search?format=json',
    {
      CardInfoSearchCond: {
        searchID: '1',
        searchResultPosition: position,
        maxResults: CARD_PAGE_SIZE,
      },
    },
  );
  return parseOrThrow(
    'AccessControl/CardInfo/Search',
    parseCardInfoSearch,
    raw,
  );
}

/** Users per `UserInfo/Search` page for a full pull (what hik_check uses). */
export const USER_PAGE_SIZE = 30;

/**
 * One page of every user on the device, starting at `position`. The caller
 * owns the loop (and pausing between pages): advance `position` by
 * `users.length` until `users` is empty or `position` reaches
 * `totalMatches`. `EmployeeNoList` stays empty, which means "everyone".
 */
export async function fetchUserPage(
  session: IsapiSession,
  position: number,
): Promise<HikUserInfoSearchPage> {
  const raw = await session.post(
    '/ISAPI/AccessControl/UserInfo/Search?format=json',
    {
      UserInfoSearchCond: {
        searchID: '1',
        searchResultPosition: position,
        maxResults: USER_PAGE_SIZE,
        EmployeeNoList: [],
      },
    },
  );
  return parseOrThrow(
    'AccessControl/UserInfo/Search',
    parseUserInfoSearch,
    raw,
  );
}
