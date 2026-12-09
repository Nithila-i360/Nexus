import 'server-only';

export interface HikvisionCredentials {
  username: string;
  password: string;
}

/**
 * Every FR/HAC device currently shares one default admin login (per-device
 * credentials are on the roadmap — see .env.example). Returns null rather
 * than throwing so callers can surface a steady "not configured" state the
 * same way tunnel-control does for AWS_TUNNEL_FUNCTION_URL.
 */
export function getHikvisionCredentials(): HikvisionCredentials | null {
  const username = process.env.HIKVISION_USERNAME;
  const password = process.env.HIKVISION_PASSWORD;
  return username && password ? { username, password } : null;
}

/** RFC 1929 creds the tunnel_manager socks5 server requires. */
export function getSocksCredentials(): {
  userId: string;
  password: string;
} | null {
  const userId = process.env.TUNNEL_SOCKS5_USERNAME;
  const password = process.env.TUNNEL_SOCKS5_PASSWORD;
  return userId && password ? { userId, password } : null;
}
