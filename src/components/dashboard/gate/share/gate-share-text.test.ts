import { expect, test } from 'vitest';
import type { LiveDeviceView } from '@/actions/live-device-view';
import type { StoredGateStatuses } from '@/actions/gate-device-status';
import { formatGateShare, type GateShareDevice } from './gate-share-text';

const reading = {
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

const devices: GateShareDevice[] = [
  {
    id: 'a',
    title: 'Entry FR: Front Door',
    brand: 'Hikvision',
    ip: '10.0.0.5',
  },
  { id: 'b', title: 'Exit FR: Back Door', brand: 'Hikvision', ip: '10.0.0.6' },
  { id: 'c', title: 'Turnstile', brand: 'Hikvision', ip: '10.0.0.7' },
];
const gate = { gateName: 'Main Entrance', siteName: 'Colombo HQ' };
const none: StoredGateStatuses = { readings: {}, failures: {} };
const failure = {
  message: 'The device is not responding through the tunnel.',
  failedAt: '2026-10-21T10:11:00.000Z',
};

test('separates tried devices with dividers and names the ones not fetched', () => {
  const stored = { ...none, readings: { b: reading } };
  const text = formatGateShare({ ...gate, devices, stored });
  const lines = text.split('\n');
  expect(lines.slice(0, 4)).toEqual([
    'Main Entrance · Colombo HQ',
    '',
    '----------------',
    'Exit FR: Back Door (Hikvision)',
  ]);
  expect(text).not.toContain('No device status');
  expect(lines.slice(-5)).toEqual([
    '',
    '----------------',
    'Not fetched (2 of 3)',
    'Entry FR: Front Door (Hikvision)',
    'Turnstile (Hikvision)',
  ]);
});

test('says so when nothing has been tried, and lists every device', () => {
  const text = formatGateShare({ ...gate, devices, stored: none });
  expect(text.split('\n').slice(0, 3)).toEqual([
    'Main Entrance · Colombo HQ',
    '',
    'No device status has been fetched yet.',
  ]);
  expect(text).toContain('Not fetched (3 of 3)');
});

test('has no not-fetched section when every device has been tried', () => {
  const stored = {
    readings: { a: reading, b: reading },
    failures: { c: failure },
  };
  const text = formatGateShare({ ...gate, devices, stored });
  expect(text).not.toContain('Not fetched');
  expect(text.match(/----------------/g)).toHaveLength(3);
});

test('shows a failure with no reading as the whole block', () => {
  const stored = { ...none, failures: { a: failure } };
  const text = formatGateShare({ ...gate, devices, stored });
  expect(text).toContain(
    '----------------\nEntry FR: Front Door (Hikvision)\nFailed: The device is not responding through the tunnel.\nAttempted ',
  );
  expect(text).toContain('Not fetched (2 of 3)');
  expect(text).not.toContain('Model:');
});

test('shows a newer failure above the older reading it sits beside', () => {
  const stored = { readings: { a: reading }, failures: { a: failure } };
  const lines = formatGateShare({ ...gate, devices, stored }).split('\n');
  expect(lines.slice(3, 6)).toEqual([
    'Entry FR: Front Door (Hikvision)',
    'Last attempt failed: The device is not responding through the tunnel.',
    expect.stringMatching(/^Attempted /),
  ]);
  expect(lines[6]).toBe('Device');
});
