import { beforeEach, expect, test, vi } from 'vitest';
import type { LiveDeviceView } from '@/actions/live-device-view';

vi.mock('server-only', () => ({}));

const {
  clearDeviceStatuses,
  getGateDeviceStatuses,
  recordDeviceFailure,
  recordDeviceStatus,
} = await import('./store');

const reading = (fetchedAt: string) => ({ fetchedAt }) as LiveDeviceView;

beforeEach(clearDeviceStatuses);

test('keeps the latest reading per device, grouped by gate', () => {
  recordDeviceStatus('g1', 'd1', reading('first'));
  recordDeviceStatus('g1', 'd1', reading('second'));
  recordDeviceStatus('g1', 'd2', reading('other device'));
  recordDeviceStatus('g2', 'd1', reading('other gate'));

  expect(getGateDeviceStatuses('g1').readings).toEqual({
    d1: reading('second'),
    d2: reading('other device'),
  });
  expect(getGateDeviceStatuses('g2').readings).toEqual({
    d1: reading('other gate'),
  });
});

test('a gate with no readings is empty, and clearing forgets everything', () => {
  expect(getGateDeviceStatuses('nobody')).toEqual({
    readings: {},
    failures: {},
  });
  recordDeviceStatus('g1', 'd1', reading('x'));
  recordDeviceFailure('g1', 'd2', 'down');
  clearDeviceStatuses();
  expect(getGateDeviceStatuses('g1')).toEqual({ readings: {}, failures: {} });
});

test('a failure sits beside the older reading until a success clears it', () => {
  recordDeviceStatus('g1', 'd1', reading('good'));
  recordDeviceFailure('g1', 'd1', 'not responding');

  const failed = getGateDeviceStatuses('g1');
  expect(failed.readings.d1).toEqual(reading('good'));
  expect(failed.failures.d1.message).toBe('not responding');
  expect(Date.parse(failed.failures.d1.failedAt)).not.toBeNaN();

  recordDeviceStatus('g1', 'd1', reading('better'));
  expect(getGateDeviceStatuses('g1').failures).toEqual({});
});
