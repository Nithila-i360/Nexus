'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import { getAllDevicesForGate } from '@/domain/devices';
import { TUNNEL_CAPABLE_KIND } from '@/domain/tunnel-identity';
import { getSession } from '@/server/tunnels/session-registry';
import {
  recordDeviceFailure,
  recordDeviceStatus,
} from '@/server/device-status/store';
import { getHikvisionCredentials } from '@/server/hikvision/config';
import {
  getDeviceCounts,
  getDeviceTime,
  IsapiRequestError,
  withIsapiSession,
  type IsapiCounts,
} from '@/server/hikvision/isapi-client';
import type { HikDeviceTime } from '@/server/hikvision/parse';

export type LiveDeviceView = IsapiCounts & {
  time: HikDeviceTime;
  fetchedAt: string;
};

export type LiveDeviceViewResult =
  { ok: true; data: LiveDeviceView } | { ok: false; message: string };

const ERROR_COPY: Record<string, string> = {
  no_tunnel: "Open the gate's tunnel to load the live view.",
  not_found: 'This device is not paired to the gate.',
  no_ip: 'This device has no IP address configured.',
  not_configured:
    'Live view is not configured (HIKVISION_USERNAME/PASSWORD or TUNNEL_SOCKS5_USERNAME/PASSWORD).',
  auth: 'Authentication failed. The Hikvision login may have been changed on this device.',
  network: 'The device is not responding through the tunnel.',
  parse: 'The device returned an unexpected response.',
};

const fail = (code: string): LiveDeviceViewResult => ({
  ok: false,
  message: ERROR_COPY[code] ?? 'Could not load the live view.',
});

/** Reads the device over ISAPI through the gate controller's open tunnel.
 *  Always a live read, never served from the store; the outcome, success or
 *  failure, is recorded there afterwards for gate-level views. */
export async function getLiveDeviceView(
  gateId: string,
  deviceId: string,
): Promise<LiveDeviceViewResult> {
  requireActiveDatabaseConnection();
  const devices = await getAllDevicesForGate(gateId);
  const device = devices.get(deviceId);
  if (!device) return fail('not_found');
  // From here on a failure is about this device, so it is remembered.
  const failed = (code: string) => {
    const result = fail(code);
    if (!result.ok) recordDeviceFailure(gateId, deviceId, result.message);
    return result;
  };
  if (!device.accessControllerIp) return failed('no_ip');

  const controller = [...devices.values()].find(
    (d) => d.kind === TUNNEL_CAPABLE_KIND,
  );
  const session = controller && getSession(controller._id.toString());
  if (!session) return failed('no_tunnel');

  const credentials = getHikvisionCredentials();
  if (!credentials) return failed('not_configured');

  try {
    const [counts, time] = await withIsapiSession(
      session.tunnelUrl,
      device.accessControllerIp,
      credentials,
      (isapi) =>
        Promise.all([
          getDeviceCounts(isapi, { withFaces: device.kind === 'FACE_REC' }),
          getDeviceTime(isapi),
        ]),
    );
    const data = { ...counts, time, fetchedAt: new Date().toISOString() };
    recordDeviceStatus(gateId, deviceId, data);
    return { ok: true, data };
  } catch (error) {
    return failed(error instanceof IsapiRequestError ? error.kind : 'network');
  }
}
