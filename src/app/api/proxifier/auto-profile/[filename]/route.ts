import { NextResponse } from 'next/server';
import { buildProfile } from '@/lib/proxifier-profile';
import { parseTunnelUrl } from '@/lib/tunnel-url';
import { getSession } from '@/server/tunnels/session-registry';
import { getDeviceContext } from '@/domain/devices';
import { getGateDeviceIps } from '@/domain/gate-device-ips';

const NOT_FOUND = () => new NextResponse(null, { status: 404 });

/** Extracts the controller device id `proxifierProfileFilename` embeds
 *  as `{slug}.nexus.{24-hex-id}.ppx`. `null` for anything that doesn't
 *  contain that pattern — a malformed or unrelated request, never
 *  something to throw on. Only one caller (this route), so it isn't
 *  exported as a shared "parser".
 *
 *  Deliberately NOT anchored to the exact suffix `.nexus.{id}.ppx$`:
 *  - A re-download of the same profile gets a browser-appended dedup
 *    suffix before the extension (e.g. `gate-01.nexus.{id} (1).ppx` in
 *    Chrome) — anchoring on `.ppx$` immediately after the id would
 *    reject every re-download, silently breaking auto-update for that
 *    gate every time "Connect with Proxifier" or "Download profile
 *    again" is used a second time (both already exist in the UI).
 *  - A gate name that slugifies to an empty string (e.g. "!!!") produces
 *    `.nexus.{id}.ppx`; browsers strip a leading dot from a downloaded
 *    filename, saving it as `nexus.{id}.ppx` — no leading `.` for a
 *    stricter anchor to require.
 *  The negative lookahead just guards against matching a *prefix* of a
 *  longer hex run; nothing before or after "nexus.{id}" is required. */
function controllerDeviceIdFromFilename(filename: string): string | null {
  const match = /nexus\.([a-f\d]{24})(?![a-f\d])/i.exec(filename);
  return match ? match[1] : null;
}

/**
 * Backs Proxifier's folder-mode Profile Auto Update. Every failure mode
 * (malformed filename, no live tunnel session, no database connection yet,
 * gate no longer resolvable) collapses to a plain 404 — Proxifier logs
 * "not found, update skipped" for that and leaves whatever's already
 * loaded alone, which is the only acceptable outcome here. See
 * docs/superpowers/specs/2026-09-28-proxifier-auto-update-design.md.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  try {
    const { filename } = await params;
    const controllerDeviceId = controllerDeviceIdFromFilename(filename);
    if (!controllerDeviceId) return NOT_FOUND();

    const session = getSession(controllerDeviceId);
    if (!session) return NOT_FOUND();

    const context = await getDeviceContext(controllerDeviceId);
    const gateId = context?.gate?._id.toString();
    if (!gateId) return NOT_FOUND();

    const deviceIps = await getGateDeviceIps(gateId);

    const { host, port } = parseTunnelUrl(session.tunnelUrl);
    const profile = buildProfile(host, port, deviceIps);
    return new NextResponse(profile, {
      status: 200,
      headers: { 'Content-Type': 'application/xml' },
    });
  } catch {
    return NOT_FOUND();
  }
}
