import type {
  DeviceFailure,
  StoredGateStatuses,
} from '@/actions/gate-device-status';
import { formatDateTimeWithZone } from '@/lib/time-format';
import {
  formatDeviceSections,
  formatDeviceTitle,
  formatGateLine,
  type DeviceIdentity,
} from '@/lib/share/device-text';

export interface GateShareDevice extends DeviceIdentity {
  id: string;
}

/** Devices with a stored reading or a failed attempt, and those nobody has
 *  tried, both in gate order. */
export function splitByAttempt(
  devices: GateShareDevice[],
  { readings, failures }: StoredGateStatuses,
) {
  const tried = (device: GateShareDevice) =>
    Boolean(readings[device.id] || failures[device.id]);
  return {
    attempted: devices.filter(tried),
    unfetched: devices.filter((device) => !tried(device)),
  };
}

export const formatUnfetchedHeading = (unfetched: number, total: number) =>
  `Not fetched (${unfetched} of ${total})`;

/** Why the last attempt failed, and when. With an older reading the failure
 *  is labelled as the last attempt, so the reader sees both. */
export function formatFailure(failure: DeviceFailure, hasReading: boolean) {
  return [
    `${hasReading ? 'Last attempt failed' : 'Failed'}: ${failure.message}`,
    `Attempted ${formatDateTimeWithZone(failure.failedAt)}`,
  ];
}

const DIVIDER = '----------------';

/** Every device of the gate that has been tried, one block each under a
 *  divider (its reading and/or why the last attempt failed), then the devices
 *  nobody has tried by name. Nothing is fetched here. */
export function formatGateShare({
  gateName,
  siteName,
  devices,
  stored,
}: {
  gateName: string;
  siteName?: string;
  devices: GateShareDevice[];
  stored: StoredGateStatuses;
}): string {
  const { attempted, unfetched } = splitByAttempt(devices, stored);
  const lines = [formatGateLine(gateName, siteName)];
  if (attempted.length === 0) {
    lines.push('', 'No device status has been fetched yet.');
  }
  for (const device of attempted) {
    const reading = stored.readings[device.id];
    const failure = stored.failures[device.id];
    lines.push(
      '',
      DIVIDER,
      formatDeviceTitle(device),
      ...(failure ? formatFailure(failure, Boolean(reading)) : []),
      ...(reading ? formatDeviceSections(device, reading) : []),
    );
  }
  if (unfetched.length > 0) {
    lines.push(
      '',
      DIVIDER,
      formatUnfetchedHeading(unfetched.length, devices.length),
      ...unfetched.map(formatDeviceTitle),
    );
  }
  return lines.join('\n');
}
