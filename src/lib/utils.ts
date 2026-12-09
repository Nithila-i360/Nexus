export function formatMinutesOfDay(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '—';
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const remainder = wrapped % 60;
  return `${String(hours).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

/** Accepts an ISO string or a Date (lean docs carry Dates). */
function toIso(value: Date | string | null | undefined) {
  return value instanceof Date ? value.toISOString() : value || null;
}

export function formatDate(value: Date | string | null | undefined): string {
  const iso = toIso(value);
  return iso ? iso.slice(0, 10) : '—';
}

export function formatDateTime(
  value: Date | string | null | undefined,
): string {
  const iso = toIso(value);
  return iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : '—';
}

export function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
}

const PAIR_TYPE_LABELS: Record<string, string> = {
  IOT_CONTROLLER: 'IoT Controller',
  ACCESS_CONTOLLER: 'Access Controller',
  FACE_REC: 'Face Recognition',
};

export function formatPairType(type: string | undefined): string {
  return (type && PAIR_TYPE_LABELS[type]) ?? type ?? 'Unknown';
}
