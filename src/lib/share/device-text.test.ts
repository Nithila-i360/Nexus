import { expect, test } from 'vitest';
import type { LiveDeviceView } from '@/actions/live-device-view';
import { formatDeviceShare } from './device-text';

const data = {
  deviceInfo: {
    model: 'DS-K1T671',
    serialNumber: 'SN1',
    firmwareVersion: 'V3.5.0',
    firmwareReleasedDate: 'build 230101',
  },
  userInfo: { userNumber: 120, bindFingerprintUserNumber: 4 },
  cardInfo: { cardNumber: 60 },
  faceLib: { faceRecordNumber: 118 },
  time: { localTime: '2026-10-21T15:41:00+05:30', timeZone: 'CST-5:30:00' },
  fetchedAt: '2026-10-21T10:11:00.000Z',
} as LiveDeviceView;

const ctx = {
  title: 'Entry FR: Front Door',
  brand: 'Hikvision',
  ip: '10.0.0.5',
  gateName: 'Main Entrance',
  siteName: 'Colombo HQ',
};

test('lays out identity, device, clock and enrolled sections', () => {
  const lines = formatDeviceShare(ctx, data).split('\n');
  expect(lines.slice(0, 16)).toEqual([
    'Entry FR: Front Door (Hikvision)',
    'Main Entrance · Colombo HQ',
    '',
    'Device',
    'Model: DS-K1T671',
    'Serial: SN1',
    'IP: 10.0.0.5',
    'Firmware: V3.5.0 build 230101',
    '',
    'Clock',
    'Timezone: CST-5:30:00',
    'Device time: 2026-10-21 15:41',
    'Status: In sync',
    '',
    'Enrolled',
    'Users 120 · Faces 118 · Fingerprints 4 · Cards 60',
  ]);
  expect(lines[17]).toMatch(/^Checked /);
  expect(lines).toHaveLength(18);
});

test('omits faces and fingerprints without a face library, and site when unknown', () => {
  const text = formatDeviceShare(
    { ...ctx, siteName: undefined, ip: null },
    { ...data, faceLib: null },
  );
  expect(text).not.toContain('Faces');
  expect(text).not.toContain('Fingerprints');
  expect(text).toContain('\nMain Entrance\n');
  expect(text).toContain('IP: N/A');
});
