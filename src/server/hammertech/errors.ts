import 'server-only';

export type HammertechErrorKind =
  | 'NOT_ENABLED'
  | 'NOT_CONFIGURED'
  | 'AUTH_FAILED'
  | 'FORBIDDEN'
  | 'LOCKED'
  | 'RATE_LIMITED'
  | 'UNAVAILABLE'
  | 'TIMEOUT'
  | 'BAD_RESPONSE';

/**
 * Every failure of the HammerTech client. The message only ever holds the
 * kind, the organisation id, the HTTP status and (NOT_CONFIGURED) the
 * names of missing keys — never a credential, token or response body.
 */
export class HammertechError extends Error {
  readonly kind: HammertechErrorKind;
  readonly status?: number;
  readonly missingKeys?: readonly string[];

  constructor(
    kind: HammertechErrorKind,
    orgId: string,
    detail: { status?: number; missingKeys?: readonly string[] } = {},
  ) {
    const parts = [`HammerTech ${kind} for organisation ${orgId}`];
    if (detail.status !== undefined) parts.push(`status ${detail.status}`);
    if (detail.missingKeys?.length)
      parts.push(`missing ${detail.missingKeys.join(', ')}`);
    super(parts.join(', '));
    this.name = 'HammertechError';
    this.kind = kind;
    this.status = detail.status;
    this.missingKeys = detail.missingKeys;
  }
}

/** Short, user-facing text for each kind, for the UI that calls this client. */
export const HAMMERTECH_ERROR_MESSAGES: Record<HammertechErrorKind, string> = {
  NOT_ENABLED: 'HammerTech is not enabled for this organisation.',
  NOT_CONFIGURED:
    'HammerTech is not fully configured for this organisation. Contact the team.',
  AUTH_FAILED:
    'HammerTech rejected the login for this organisation. Check the configured credentials.',
  FORBIDDEN:
    'The HammerTech account has no access to the configured HammerTech tenant.',
  LOCKED:
    'The HammerTech account is locked. Try again later or contact the team.',
  RATE_LIMITED: 'HammerTech is limiting requests. Try again in a minute.',
  UNAVAILABLE: 'HammerTech is unavailable right now. Try again later.',
  TIMEOUT: 'HammerTech took too long to respond. Try again.',
  BAD_RESPONSE: 'HammerTech returned an unexpected response.',
};
