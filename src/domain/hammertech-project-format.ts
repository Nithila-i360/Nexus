/**
 * The HammerTech `GET /Projects/{id}` response for the Site page's "Live
 * from HammerTech" section: a tolerant parser and the date/time formatting
 * it needs. Pure (no server imports), so it's unit tested and also used by
 * the client component.
 *
 * HammerTech datetimes carry NO timezone designator and any sub-second
 * precision ("2024-05-01T08:00:00", ".000", ".123456"):
 * - createdDate, lastModifiedDate, archivedDate are UTC;
 * - expectedStartDate, expectedEndDate are project local time;
 * - siteTiming start/end are "HH:mm:ss" spans in project local time.
 */

export interface HammertechSiteTiming {
  /** .NET DayOfWeek: a number (0 = Sunday) or a name, as sent. */
  dayOfWeek: string | number | null;
  startTime: string | null;
  endTime: string | null;
}

export interface HammertechProject {
  projectId: string;
  name: string | null;
  isArchived: boolean | null;
  siteAddress: string | null;
  state: string | null;
  country: string | null;
  regionId: string | number | null;
  regionString: string | null;
  domain: string | null;
  timeZoneString: string | null;
  timeZoneStringIana: string | null;
  internalIdentifier: string | null;
  clientName: string | null;
  value: string | number | null;
  clientContactName: string | null;
  clientContactPhone: string | null;
  clientContactEmail: string | null;
  expectedStartDate: string | null;
  expectedEndDate: string | null;
  siteTiming: HammertechSiteTiming[];
  createdDate: string | null;
  lastModifiedDate: string | null;
  archivedDate: string | null;
  isPublicProjectSiteHidden: boolean | null;
  isPublicProjectSiteVisibleToLoggedInUsers: boolean | null;
  weatherForecastLocationId: string | number | null;
  weatherObservationLocationId: string | number | null;
  isPtpCloneEnabled: boolean | null;
}

// TODO: confirm with the lead whether support may see the client contact
// and project value. Until then they're never sent to the browser or shown.
export const HIDDEN_HAMMERTECH_PROJECT_FIELDS = [
  'clientContactName',
  'clientContactPhone',
  'clientContactEmail',
  'value',
] as const;

export type VisibleHammertechProject = Omit<
  HammertechProject,
  (typeof HIDDEN_HAMMERTECH_PROJECT_FIELDS)[number]
>;

export function visibleHammertechProject(
  project: HammertechProject,
): VisibleHammertechProject {
  const visible: Record<string, unknown> = { ...project };
  for (const field of HIDDEN_HAMMERTECH_PROJECT_FIELDS) delete visible[field];
  return visible as VisibleHammertechProject;
}

const str = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value : null;
const bool = (value: unknown) => (typeof value === 'boolean' ? value : null);
const strOrNum = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : str(value);

function siteTiming(value: unknown): HammertechSiteTiming[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== 'object') return [];
    const { dayOfWeek, startTime, endTime } = row as Record<string, unknown>;
    return [
      {
        dayOfWeek: strOrNum(dayOfWeek),
        startTime: str(startTime),
        endTime: str(endTime),
      },
    ];
  });
}

/** The project, or null when the body isn't an object with a projectId. */
export function parseHammertechProject(raw: unknown): HammertechProject | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;
  const projectId = strOrNum(body.projectId);
  if (projectId === null) return null;
  return {
    projectId: String(projectId),
    name: str(body.name),
    isArchived: bool(body.isArchived),
    siteAddress: str(body.siteAddress),
    state: str(body.state),
    country: str(body.country),
    regionId: strOrNum(body.regionId),
    regionString: str(body.regionString),
    domain: str(body.domain),
    timeZoneString: str(body.timeZoneString),
    timeZoneStringIana: str(body.timeZoneStringIana),
    internalIdentifier: str(body.internalIdentifier),
    clientName: str(body.clientName),
    value: strOrNum(body.value),
    clientContactName: str(body.clientContactName),
    clientContactPhone: str(body.clientContactPhone),
    clientContactEmail: str(body.clientContactEmail),
    expectedStartDate: str(body.expectedStartDate),
    expectedEndDate: str(body.expectedEndDate),
    siteTiming: siteTiming(body.siteTiming),
    createdDate: str(body.createdDate),
    lastModifiedDate: str(body.lastModifiedDate),
    archivedDate: str(body.archivedDate),
    isPublicProjectSiteHidden: bool(body.isPublicProjectSiteHidden),
    isPublicProjectSiteVisibleToLoggedInUsers: bool(
      body.isPublicProjectSiteVisibleToLoggedInUsers,
    ),
    weatherForecastLocationId: strOrNum(body.weatherForecastLocationId),
    weatherObservationLocationId: strOrNum(body.weatherObservationLocationId),
    isPtpCloneEnabled: bool(body.isPtpCloneEnabled),
  };
}

/** A datetime's fields, with no zone attached. Milliseconds are truncated. */
export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

const DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/;

/** "yyyy-MM-ddTHH:mm:ss[.f…]" with no designator, or null. */
export function parseWallTime(value: string | null): WallTime | null {
  const match = value ? DATE_TIME.exec(value.trim()) : null;
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match
    .slice(1, 7)
    .map(Number);
  const millisecond = Number((match[7] ?? '').padEnd(3, '0').slice(0, 3));
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute ||
    check.getUTCSeconds() !== second
  )
    return null;
  return { year, month, day, hour, minute, second, millisecond };
}

const wallMs = (wall: WallTime) =>
  Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
    wall.millisecond,
  );

const pad = (n: number) => String(n).padStart(2, '0');

/** "yyyy-MM-dd HH:mm", the dashboard's usual datetime format. */
export const formatWallTime = (wall: WallTime) =>
  `${wall.year}-${pad(wall.month)}-${pad(wall.day)} ${pad(wall.hour)}:${pad(wall.minute)}`;

export function isTimeZone(zone: string | null | undefined): zone is string {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The wall time in `zone` at the instant `ms`. */
function wallTimeIn(ms: number, zone: string): WallTime {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ms));
  const part = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: part('year'),
    month: part('month'),
    day: part('day'),
    hour: part('hour'),
    minute: part('minute'),
    second: part('second'),
    millisecond: new Date(ms).getUTCMilliseconds(),
  };
}

const offsetMs = (ms: number, zone: string) =>
  wallMs(wallTimeIn(ms, zone)) - ms;

/** The instant a wall time in `zone` names. A time skipped or repeated by
 *  a DST change resolves to the earlier of the two candidate instants. */
export function zonedWallTimeToMs(wall: WallTime, zone: string): number {
  const guess = wallMs(wall);
  const first = guess - offsetMs(guess, zone);
  const second = guess - offsetMs(first, zone);
  return Math.min(first, second);
}

const utcText = (ms: number) => `${formatWallTime(wallTimeIn(ms, 'UTC'))} UTC`;

export interface DisplayDateTime {
  text: string;
  /** For a tooltip: the same instant in UTC, when it's known. */
  utc: string | null;
}

const firstZone = (zones: readonly (string | null | undefined)[]) =>
  zones.find(isTimeZone) ?? null;

/**
 * A UTC HammerTech datetime, shown in the first valid zone of `zones`
 * (project IANA zone, then TPC's), or in UTC when there's none. Unparseable
 * values are shown as sent.
 */
export function displayUtcDateTime(
  value: string | null,
  zones: readonly (string | null | undefined)[],
): DisplayDateTime | null {
  if (!value) return null;
  const wall = parseWallTime(value);
  if (!wall) return { text: value, utc: null };
  const ms = wallMs(wall);
  const zone = firstZone(zones);
  if (!zone) return { text: utcText(ms), utc: null };
  return {
    text: `${formatWallTime(wallTimeIn(ms, zone))} (${zone})`,
    utc: utcText(ms),
  };
}

/**
 * A project-local HammerTech datetime: its wall time with the first valid
 * zone of `zones`, or "(local)" when there's none. Unparseable values are
 * shown as sent.
 */
export function displayLocalDateTime(
  value: string | null,
  zones: readonly (string | null | undefined)[],
): DisplayDateTime | null {
  if (!value) return null;
  const wall = parseWallTime(value);
  if (!wall) return { text: value, utc: null };
  const zone = firstZone(zones);
  if (!zone) return { text: `${formatWallTime(wall)} (local)`, utc: null };
  return {
    text: `${formatWallTime(wall)} (${zone})`,
    utc: utcText(zonedWallTimeToMs(wall, zone)),
  };
}

const TIME_SPAN = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;

/** "HH:mm:ss" → "HH:mm"; anything else as sent. */
export function formatTimeSpan(value: string | null): string | null {
  if (!value) return null;
  const match = TIME_SPAN.exec(value.trim());
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : value;
}

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** A .NET DayOfWeek number (or numeric string) as its name; names as sent. */
export function dayName(value: string | number | null): string {
  if (value === null) return '—';
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 6 && String(value).trim() !== ''
    ? DAY_NAMES[n]
    : String(value);
}
