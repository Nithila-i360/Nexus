import { expect, test } from 'vitest';
import { formatClockDrift } from './time-format';

const fetched = '2026-10-21T10:11:00.000Z';

test('reports in sync within 30 seconds either way', () => {
  expect(formatClockDrift('2026-10-21T10:11:20.000Z', fetched)).toBe('In sync');
  expect(formatClockDrift('2026-10-21T10:10:40.000Z', fetched)).toBe('In sync');
});

test('reports ahead or behind with minutes and seconds', () => {
  expect(formatClockDrift('2026-10-21T10:15:12.000Z', fetched)).toBe(
    'Ahead 4m 12s',
  );
  expect(formatClockDrift('2026-10-21T10:06:48.000Z', fetched)).toBe(
    'Behind 4m 12s',
  );
});

test('falls back to a dash for an unparseable time', () => {
  expect(formatClockDrift('not a date', fetched)).toBe('—');
});
