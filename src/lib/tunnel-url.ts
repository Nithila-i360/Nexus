/**
 * `tunnel_manager` reports its SOCKS5 endpoint as `tcp://host:port` — not a
 * scheme `URL` can parse directly, so swap in `http:` first (same trick
 * used server-side in `isapi-client.ts`'s dispatcher).
 */
export function parseTunnelUrl(tunnelUrl: string) {
  const { hostname, port } = new URL(tunnelUrl.replace(/^tcp:/, 'http:'));
  return { host: hostname, port };
}
