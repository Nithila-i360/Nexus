import 'server-only';
import { isObjectId } from '@/domain/database/ids';
import { getConfigValues } from '@/domain/config-values';
import { HammertechError } from './errors';

/**
 * The exact config keys the client reads. HAMMERTECH_TOKEN_{tenant}
 * belongs to the HammerTech sync service and is deliberately not here:
 * Nexus never reads, writes or deletes it.
 */
const KEYS = [
  'HAMMERTECH_ENABLED',
  'HAMMERTECH_TENANT',
  'HAMMERTECH_EMAIL',
  'HAMMERTECH_PASSWORD',
  'HAMMERTECH_AUTH_URL',
  'HAMMERTECH_URL',
] as const;

const REQUIRED = KEYS.filter((key) => key !== 'HAMMERTECH_ENABLED');

const HAMMERTECH_HOST_SUFFIX = '.hammertechonline.com';

export interface HammertechCredentials {
  /** The HammerTech tenant (e.g. "irongate"), not the IronGate one. */
  tenant: string;
  email: string;
  password: string;
  authUrl: string;
  apiUrl: string;
}

/** https on a *.hammertechonline.com host, with no user info in the URL. */
export function isHammertechUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname.endsWith(HAMMERTECH_HOST_SUFFIX) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

/**
 * The organisation's HammerTech credentials from the config service
 * (scope "organization:{orgId}", exact). Throws NOT_ENABLED unless
 * HAMMERTECH_ENABLED is "true", and NOT_CONFIGURED naming any key that's
 * missing/empty or a URL that isn't HammerTech's.
 */
export async function getHammertechCredentials(
  orgId: string,
): Promise<HammertechCredentials> {
  if (!isObjectId(orgId)) throw new HammertechError('NOT_CONFIGURED', orgId);
  const values = await getConfigValues(`organization:${orgId}`, KEYS);
  if (values.get('HAMMERTECH_ENABLED') !== 'true')
    throw new HammertechError('NOT_ENABLED', orgId);

  const missing = REQUIRED.filter((key) => !values.get(key)?.trim());
  if (missing.length)
    throw new HammertechError('NOT_CONFIGURED', orgId, {
      missingKeys: missing,
    });

  const authUrl = values.get('HAMMERTECH_AUTH_URL')!.trim();
  const apiUrl = values.get('HAMMERTECH_URL')!.trim();
  const badUrls = [
    ...(isHammertechUrl(authUrl) ? [] : ['HAMMERTECH_AUTH_URL']),
    ...(isHammertechUrl(apiUrl) ? [] : ['HAMMERTECH_URL']),
  ];
  if (badUrls.length)
    throw new HammertechError('NOT_CONFIGURED', orgId, {
      missingKeys: badUrls,
    });

  return {
    tenant: values.get('HAMMERTECH_TENANT')!.trim(),
    email: values.get('HAMMERTECH_EMAIL')!.trim(),
    password: values.get('HAMMERTECH_PASSWORD')!,
    authUrl,
    apiUrl,
  };
}
