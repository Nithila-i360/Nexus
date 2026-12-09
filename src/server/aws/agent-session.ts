import 'server-only';

/**
 * Agent sign-in — AWS IAM Identity Center device-authorization flow.
 *
 * Runs entirely on the nexus server (the agent's PC). Turns an Identity Center
 * login into an SSO access token held in process memory, mirroring how the
 * MongoDB connection lives on `globalThis` (see
 * `src/server/db/connection.ts`). The token is exchanged for a short-lived
 * role session only to read the caller's label via STS; nothing reaches the
 * browser — `getSessionStatus()` returns only status + label + expiry.
 *
 * The device flow is used (not auth-code + PKCE) because `RegisterClient` needs
 * no Identity Center console configuration.
 */

import {
  SSOOIDCClient,
  RegisterClientCommand,
  StartDeviceAuthorizationCommand,
  CreateTokenCommand,
} from '@aws-sdk/client-sso-oidc';
import { SSOClient, GetRoleCredentialsCommand } from '@aws-sdk/client-sso';
import { STSClient, GetCallerIdentityCommand } from '@aws-sdk/client-sts';

const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
const REFRESH_GRANT = 'refresh_token';
const DEFAULT_TOKEN_TTL_S = 8 * 60 * 60;
/** Refresh once the access token (1h) has less than this left. Wider than the
 *  client's "expiring" window so a healthy session never shows it. */
const REFRESH_SKEW_MS = 20 * 60 * 1000;
/** CreateToken errors that mean the refresh token is spent — stop retrying. */
const REFRESH_DEAD_ERRORS = new Set([
  'InvalidGrantException',
  'ExpiredTokenException',
  'AccessDeniedException',
  'InvalidClientException',
  'UnauthorizedClientException',
]);

export class SsoNotConfiguredError extends Error {
  override readonly name = 'SsoNotConfiguredError';
}

export class AgentSessionExpired extends Error {
  override readonly name = 'AgentSessionExpired';
}

export type AgentSessionStatus =
  'signed-out' | 'authorizing' | 'signed-in' | 'error';

type RoleCreds = {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
};

type SsoState = {
  /** RegisterClient result, reused until close to `expiresAt` (~90 days). */
  clientReg?: { clientId: string; clientSecret: string; expiresAt: number };
  deviceAuth?: {
    userCode: string;
    deviceCode: string;
    verificationUri: string;
    verificationUriComplete: string;
    expiresAt: number;
    interval: number;
  };
  status: AgentSessionStatus;
  error?: string;
  ssoAccessToken?: string;
  /** Lets us renew the 1h access token until Identity Center's own session
   *  limit; cleared when a refresh is rejected. */
  ssoRefreshToken?: string;
  /** In-flight refresh, shared so concurrent callers don't double-refresh. */
  refreshing?: Promise<void>;
  /** epoch ms — the "must re-sign-in" horizon (governed by AWS, ~1-8h). */
  ssoAccessTokenExpiresAt?: number;
  agentLabel?: string;
  /** bumped by beginSignIn / signOut; a poll loop exits when it changes (HMR-safe). */
  pollGen: number;
};

const processState = globalThis as typeof globalThis & {
  nexusSsoState?: SsoState;
};

function ssoState(): SsoState {
  processState.nexusSsoState ??= { status: 'signed-out', pollGen: 0 };
  return processState.nexusSsoState;
}

function ssoConfig() {
  const startUrl = process.env.AWS_SSO_START_URL;
  const region = process.env.AWS_SSO_REGION;
  const accountId = process.env.AWS_SSO_ACCOUNT_ID;
  const roleName = process.env.AWS_SSO_ROLE_NAME;
  if (!startUrl || !region || !accountId || !roleName) {
    throw new SsoNotConfiguredError(
      'Set AWS_SSO_START_URL, AWS_SSO_REGION, AWS_SSO_ACCOUNT_ID, AWS_SSO_ROLE_NAME',
    );
  }
  return { startUrl, region, accountId, roleName };
}

function errName(err: unknown): string {
  return err instanceof Error ? err.name : typeof err;
}

// --- public API -----------------------------------------------------------

export async function beginSignIn(): Promise<{
  verificationUri: string;
  verificationUriComplete: string;
  userCode: string;
  interval: number;
  expiresIn: number;
}> {
  const cfg = ssoConfig();
  const state = ssoState();
  const oidc = new SSOOIDCClient({ region: cfg.region });

  if (!state.clientReg || state.clientReg.expiresAt <= Date.now() + 60_000) {
    console.log('[sso] RegisterClient');
    const reg = await oidc.send(
      new RegisterClientCommand({
        clientName: 'nexus-agent-session',
        clientType: 'public',
        scopes: ['sso:account:access'],
      }),
    );
    state.clientReg = {
      clientId: reg.clientId ?? '',
      clientSecret: reg.clientSecret ?? '',
      // clientSecretExpiresAt is a Unix timestamp in seconds
      expiresAt: (reg.clientSecretExpiresAt ?? 0) * 1000,
    };
  }

  console.log('[sso] StartDeviceAuthorization');
  const dev = await oidc.send(
    new StartDeviceAuthorizationCommand({
      clientId: state.clientReg.clientId,
      clientSecret: state.clientReg.clientSecret,
      startUrl: cfg.startUrl,
    }),
  );

  const interval = dev.interval ?? 5;
  const expiresIn = dev.expiresIn ?? 600;
  state.deviceAuth = {
    userCode: dev.userCode ?? '',
    deviceCode: dev.deviceCode ?? '',
    verificationUri: dev.verificationUri ?? '',
    verificationUriComplete: dev.verificationUriComplete ?? '',
    expiresAt: Date.now() + expiresIn * 1000,
    interval,
  };
  state.status = 'authorizing';
  state.error = undefined;

  state.pollGen += 1;
  schedulePoll(state.pollGen, interval);

  return {
    verificationUri: state.deviceAuth.verificationUri,
    verificationUriComplete: state.deviceAuth.verificationUriComplete,
    userCode: state.deviceAuth.userCode,
    interval,
    expiresIn,
  };
}

export async function getSessionStatus(): Promise<{
  status: AgentSessionStatus;
  agentLabel?: string;
  expiresAt?: number;
  error?: string;
}> {
  const state = ssoState();
  if (state.status === 'signed-in') await ensureFreshToken(state);
  return {
    status: state.status,
    agentLabel: state.status === 'signed-in' ? state.agentLabel : undefined,
    expiresAt:
      state.status === 'signed-in' ? state.ssoAccessTokenExpiresAt : undefined,
    error: state.status === 'error' ? state.error : undefined,
  };
}

export function signOut(): void {
  const state = ssoState();
  state.pollGen += 1; // kill any in-flight poll loop
  state.status = 'signed-out';
  state.error = undefined;
  state.deviceAuth = undefined;
  state.ssoAccessToken = undefined;
  state.ssoRefreshToken = undefined;
  state.ssoAccessTokenExpiresAt = undefined;
  state.agentLabel = undefined;
  // keep clientReg — no need to re-register on the next sign-in
}

/**
 * Current role credentials from the live SSO token. No caching —
 * GetRoleCredentials is cheap and callers are infrequent. Throws
 * AgentSessionExpired when the SSO token is gone.
 */
export async function getAgentCredentials(): Promise<RoleCreds> {
  const state = ssoState();
  await ensureFreshToken(state);
  if (
    !state.ssoAccessToken ||
    (state.ssoAccessTokenExpiresAt ?? 0) <= Date.now()
  ) {
    throw new AgentSessionExpired('SSO session expired');
  }
  return fetchRoleCredentials(ssoConfig(), state.ssoAccessToken);
}

// --- internals ----------------------------------------------------------

function schedulePoll(gen: number, intervalSec: number) {
  setTimeout(
    () => {
      void pollForToken(gen);
    },
    Math.max(intervalSec, 1) * 1000,
  );
}

async function pollForToken(gen: number): Promise<void> {
  const state = ssoState();
  if (state.pollGen !== gen) return; // superseded / HMR reload

  const da = state.deviceAuth;
  const reg = state.clientReg;
  if (!da || !reg) return;

  if (Date.now() > da.expiresAt) {
    failSignIn(state, 'The sign-in code expired. Try again.');
    return;
  }

  const cfg = ssoConfig();
  const oidc = new SSOOIDCClient({ region: cfg.region });

  try {
    const tok = await oidc.send(
      new CreateTokenCommand({
        clientId: reg.clientId,
        clientSecret: reg.clientSecret,
        deviceCode: da.deviceCode,
        grantType: DEVICE_GRANT,
      }),
    );
    state.ssoAccessToken = tok.accessToken ?? '';
    state.ssoRefreshToken = tok.refreshToken;
    // CreateToken.expiresIn is in seconds
    state.ssoAccessTokenExpiresAt =
      Date.now() + (tok.expiresIn ?? DEFAULT_TOKEN_TTL_S) * 1000;
    await finishSignIn(gen);
  } catch (err) {
    const name = errName(err);
    if (name === 'AuthorizationPendingException') {
      schedulePoll(gen, da.interval);
      return;
    }
    if (name === 'SlowDownException') {
      da.interval += 5;
      schedulePoll(gen, da.interval);
      return;
    }
    if (name === 'ExpiredTokenException') {
      failSignIn(state, 'The sign-in code expired. Try again.');
    } else if (name === 'AccessDeniedException') {
      failSignIn(state, 'Sign-in was denied.');
    } else {
      console.error('[sso] CreateToken failed', { errorName: name });
      failSignIn(state, 'Sign-in failed. Try again.');
    }
  }
}

/** Renews the access token when it is near (or past) expiry. Never throws —
 *  on failure the caller sees the old expiry and falls back to re-sign-in. */
async function ensureFreshToken(state: SsoState): Promise<void> {
  if (!state.ssoRefreshToken || !state.ssoAccessTokenExpiresAt) return;
  if (state.ssoAccessTokenExpiresAt - Date.now() >= REFRESH_SKEW_MS) return;
  state.refreshing ??= refreshSsoToken(state).finally(() => {
    state.refreshing = undefined;
  });
  await state.refreshing;
}

async function refreshSsoToken(state: SsoState): Promise<void> {
  const reg = state.clientReg;
  const refreshToken = state.ssoRefreshToken;
  if (!reg || !refreshToken) return;
  const gen = state.pollGen;
  try {
    console.log('[sso] RefreshToken');
    const tok = await new SSOOIDCClient({
      region: ssoConfig().region,
    }).send(
      new CreateTokenCommand({
        clientId: reg.clientId,
        clientSecret: reg.clientSecret,
        grantType: REFRESH_GRANT,
        refreshToken,
      }),
    );
    if (state.pollGen !== gen || !tok.accessToken) return; // signed out meanwhile
    state.ssoAccessToken = tok.accessToken;
    state.ssoRefreshToken = tok.refreshToken ?? refreshToken;
    state.ssoAccessTokenExpiresAt =
      Date.now() + (tok.expiresIn ?? DEFAULT_TOKEN_TTL_S) * 1000;
  } catch (err) {
    const name = errName(err);
    console.error('[sso] RefreshToken failed', { errorName: name });
    if (REFRESH_DEAD_ERRORS.has(name) && state.pollGen === gen) {
      state.ssoRefreshToken = undefined; // session over; re-sign-in required
    }
  }
}

async function finishSignIn(gen: number): Promise<void> {
  const state = ssoState();
  if (state.pollGen !== gen || !state.ssoAccessToken) return;

  const cfg = ssoConfig();
  try {
    console.log('[sso] GetRoleCredentials');
    const rc = await fetchRoleCredentials(cfg, state.ssoAccessToken);
    state.agentLabel = await resolveLabel(cfg.region, rc);
    state.status = 'signed-in';
    state.error = undefined;
    state.deviceAuth = undefined;
  } catch (err) {
    if (err instanceof AgentSessionExpired) {
      failSignIn(state, 'Could not get role credentials.');
      return;
    }
    console.error('[sso] finishSignIn failed', { errorName: errName(err) });
    failSignIn(state, 'Sign-in failed. Try again.');
  }
}

async function fetchRoleCredentials(
  cfg: ReturnType<typeof ssoConfig>,
  accessToken: string,
): Promise<RoleCreds> {
  const portal = new SSOClient({ region: cfg.region });
  const res = await portal.send(
    new GetRoleCredentialsCommand({
      accessToken,
      accountId: cfg.accountId,
      roleName: cfg.roleName,
    }),
  );
  const c = res.roleCredentials;
  if (!c?.accessKeyId || !c.secretAccessKey || !c.sessionToken) {
    throw new AgentSessionExpired('Role credentials unavailable');
  }
  return {
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secretAccessKey,
    sessionToken: c.sessionToken,
  };
}

async function resolveLabel(
  region: string,
  creds: { accessKeyId: string; secretAccessKey: string; sessionToken: string },
): Promise<string> {
  try {
    console.log('[sso] STS GetCallerIdentity');
    const sts = new STSClient({
      region,
      credentials: {
        accessKeyId: creds.accessKeyId,
        secretAccessKey: creds.secretAccessKey,
        sessionToken: creds.sessionToken,
      },
    });
    const id = await sts.send(new GetCallerIdentityCommand({}));
    const arn = id.Arn ?? '';
    // arn:aws:sts::<acct>:assumed-role/AWSReservedSSO_<set>_<hash>/<session-name>
    return arn.split('/').pop() || arn || 'support agent';
  } catch (err) {
    console.error('[sso] GetCallerIdentity failed', {
      errorName: errName(err),
    });
    return 'support agent';
  }
}

function failSignIn(state: SsoState, message: string) {
  state.status = 'error';
  state.error = message;
  state.deviceAuth = undefined;
}
