/**
 * Pure HTTP Digest (RFC 2617) math and parsing, free of network imports.
 * The transport lives in ./isapi-client.ts.
 */
import { createHash, randomBytes } from 'node:crypto';

export interface DigestChallenge {
  realm: string;
  nonce: string;
  /** `auth` when offered, else null — auth-int would need a body hash. */
  qop: 'auth' | null;
  opaque: string | null;
  algorithm: string | null;
}

/** Parses a `WWW-Authenticate: Digest ...` header into its named fields. */
export function parseDigestChallenge(header: string): DigestChallenge | null {
  if (!/^Digest\s/i.test(header)) return null;
  const fields = new Map<string, string>();
  const pattern = /(\w+)=(?:"([^"]*)"|([^,\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(header))) {
    fields.set(match[1].toLowerCase(), match[2] ?? match[3]);
  }
  const realm = fields.get('realm');
  const nonce = fields.get('nonce');
  if (!realm || !nonce) return null;
  return {
    realm,
    nonce,
    qop: fields
      .get('qop')
      ?.split(',')
      .some((q) => q.trim() === 'auth')
      ? 'auth'
      : null,
    opaque: fields.get('opaque') ?? null,
    algorithm: fields.get('algorithm') ?? null,
  };
}

const md5 = (value: string) => createHash('md5').update(value).digest('hex');

/** RFC 2617 digest response hash. */
export function computeDigestResponse(params: {
  username: string;
  password: string;
  method: string;
  uri: string;
  challenge: DigestChallenge;
  nc: string;
  cnonce: string;
}): string {
  const { username, password, method, uri, challenge, nc, cnonce } = params;
  const baseHa1 = md5(`${username}:${challenge.realm}:${password}`);
  // RFC 2617 §3.2.2.2: MD5-sess re-hashes HA1 with the nonce and cnonce.
  const ha1 =
    challenge.algorithm?.toUpperCase() === 'MD5-SESS'
      ? md5(`${baseHa1}:${challenge.nonce}:${cnonce}`)
      : baseHa1;
  const ha2 = md5(`${method}:${uri}`);
  return challenge.qop
    ? md5(`${ha1}:${challenge.nonce}:${nc}:${cnonce}:${challenge.qop}:${ha2}`)
    : md5(`${ha1}:${challenge.nonce}:${ha2}`);
}

export function buildAuthorizationHeader(params: {
  username: string;
  password: string;
  method: string;
  uri: string;
  challenge: DigestChallenge;
  /** Requests made with this nonce so far, including this one. */
  nc: number;
}): string {
  const { username, uri, challenge } = params;
  const nc = params.nc.toString(16).padStart(8, '0');
  const cnonce = randomBytes(8).toString('hex');
  const response = computeDigestResponse({ ...params, nc, cnonce });
  const parts = [
    `username="${username}"`,
    `realm="${challenge.realm}"`,
    `nonce="${challenge.nonce}"`,
    `uri="${uri}"`,
    `response="${response}"`,
  ];
  if (challenge.opaque) parts.push(`opaque="${challenge.opaque}"`);
  if (challenge.qop) {
    parts.push(`qop=${challenge.qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  }
  return `Digest ${parts.join(', ')}`;
}
