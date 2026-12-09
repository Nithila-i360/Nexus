/** How far a device clock is from the moment its status was fetched. */
export function formatClockDrift(deviceTime: string, fetchedAt: string) {
  const ms = Date.parse(deviceTime) - Date.parse(fetchedAt);
  if (!Number.isFinite(ms)) return '—';
  const seconds = Math.round(Math.abs(ms) / 1000);
  if (seconds < 30) return 'In sync';
  const minutes = Math.floor(seconds / 60);
  return `${ms > 0 ? 'Ahead' : 'Behind'} ${minutes}m ${seconds % 60}s`;
}

/** Viewer's local time with the zone, e.g. `21 Oct 2026, 15:41 GMT+5:30`, so
 *  whoever reads it can place it. */
export const formatDateTimeWithZone = (value: Date | string) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
