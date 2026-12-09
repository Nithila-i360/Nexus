import type { LiveDeviceView } from '@/actions/live-device-view';
import { formatClockDrift, formatDateTimeWithZone } from '@/lib/time-format';

/** Plain-text identity of a device, passed in because the header/IP on the
 *  card are pre-rendered JSX we can't read back. */
export interface DeviceIdentity {
  title: string;
  brand?: string | null;
  ip?: string | null;
}

export interface DeviceShareContext extends DeviceIdentity {
  gateName: string;
  siteName?: string;
}

export const formatGateLine = (gateName: string, siteName?: string) =>
  `${gateName}${siteName ? ` · ${siteName}` : ''}`;

export const formatDeviceTitle = ({ title, brand }: DeviceIdentity) =>
  `${title}${brand ? ` (${brand})` : ''}`;

/** The Device, Clock and Enrolled sections of one reading, one line each. */
export function formatDeviceSections(
  { ip }: DeviceIdentity,
  data: LiveDeviceView,
): string[] {
  const { deviceInfo, userInfo, cardInfo, faceLib, time } = data;
  const counts = [
    `Users ${userInfo.userNumber}`,
    // Only FR devices (the ones with a face library) show these two counts.
    ...(faceLib
      ? [
          `Faces ${faceLib.faceRecordNumber}`,
          `Fingerprints ${userInfo.bindFingerprintUserNumber}`,
        ]
      : []),
    `Cards ${cardInfo.cardNumber}`,
  ];
  return [
    'Device',
    `Model: ${deviceInfo.model}`,
    `Serial: ${deviceInfo.serialNumber}`,
    `IP: ${ip || 'N/A'}`,
    `Firmware: ${`${deviceInfo.firmwareVersion} ${deviceInfo.firmwareReleasedDate}`.trim()}`,
    '',
    'Clock',
    `Timezone: ${time.timeZone}`,
    `Device time: ${time.localTime.slice(0, 16).replace('T', ' ')}`,
    `Status: ${formatClockDrift(time.localTime, data.fetchedAt)}`,
    '',
    'Enrolled',
    counts.join(' · '),
    '',
    `Checked ${formatDateTimeWithZone(data.fetchedAt)}`,
  ];
}

/** One device's last fetched status as a chat/ticket-friendly text block. */
export function formatDeviceShare(
  ctx: DeviceShareContext,
  data: LiveDeviceView,
): string {
  return [
    formatDeviceTitle(ctx),
    formatGateLine(ctx.gateName, ctx.siteName),
    '',
    ...formatDeviceSections(ctx, data),
  ].join('\n');
}
