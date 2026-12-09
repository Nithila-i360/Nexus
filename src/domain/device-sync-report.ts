/**
 * Pure diff behind the device sync report: what nexus expects a device to
 * hold against everything the device actually holds. No I/O, so every rule
 * is easy to unit test.
 *
 * A device stores a worker under its `employeeNo`, which is a `userstates`
 * `_id`. Only the worker's latest state (`top: true`) is the current key, so
 * a worker can sit on a device under an older one: that is `stale`, not a
 * second worker and not missing.
 */

export interface ExpectedEntry {
  workerId: string;
  fullName: string;
  /** The worker's current employee no.; null when no `userstates` row exists. */
  syncKey: string | null;
}

export interface DeviceEntry {
  employeeNo: string;
  name: string;
  validFrom: string | null;
  validTo: string | null;
}

/** Who a device `employeeNo` belongs to, when it matches a `userstates` row. */
export interface ResolvedEntry {
  workerId: string;
  fullName: string;
}

export type DeviceSyncStatus =
  'synced' | 'missing' | 'unexpected' | 'stale' | 'unresolved';

export interface DeviceSyncRow {
  status: DeviceSyncStatus;
  /** The key on the device; null for `missing` (nothing is there). */
  employeeNo: string | null;
  workerId: string | null;
  /** The worker's name, else the device's own name, else empty. */
  name: string;
  validFrom: string | null;
  validTo: string | null;
}

export interface DeviceSyncReport {
  rows: DeviceSyncRow[];
  counts: Record<DeviceSyncStatus, number> & {
    expected: number;
    onDevice: number;
    /** Expected workers with no `userstates` row, so no key to look for. */
    noKey: number;
  };
}

const STATUS_ORDER: DeviceSyncStatus[] = [
  'missing',
  'stale',
  'unexpected',
  'unresolved',
  'synced',
];

/**
 * @param resolved device `employeeNo` -> worker, for entries whose key is not
 *   an expected worker's current key. Entries absent from it are unresolved.
 */
export function buildDeviceSyncReport(
  expected: ExpectedEntry[],
  device: DeviceEntry[],
  resolved: Map<string, ResolvedEntry>,
): DeviceSyncReport {
  const onDevice = new Map(device.map((entry) => [entry.employeeNo, entry]));
  const expectedKeys = new Set(
    expected.flatMap((entry) => (entry.syncKey ? [entry.syncKey] : [])),
  );
  const expectedWorkers = new Map(
    expected.map((entry) => [entry.workerId, entry]),
  );

  // Device entries under an older key of an expected worker, by worker.
  const staleByWorker = new Map<string, DeviceEntry>();
  const rows: DeviceSyncRow[] = [];
  const claimed = new Set<string>();

  for (const entry of device) {
    if (expectedKeys.has(entry.employeeNo)) continue;
    const owner = resolved.get(entry.employeeNo);
    // Only a worker with a current key can be stale; without one there is
    // nothing to compare the device's key against, so it stays unexpected.
    if (owner && expectedWorkers.get(owner.workerId)?.syncKey) {
      staleByWorker.set(owner.workerId, entry);
      claimed.add(entry.employeeNo);
    }
  }

  for (const worker of expected) {
    if (!worker.syncKey) continue;
    const found = onDevice.get(worker.syncKey);
    const stale = staleByWorker.get(worker.workerId);
    const entry = found ?? stale;
    rows.push({
      status: found ? 'synced' : stale ? 'stale' : 'missing',
      employeeNo: entry?.employeeNo ?? null,
      workerId: worker.workerId,
      name: worker.fullName,
      validFrom: entry?.validFrom ?? null,
      validTo: entry?.validTo ?? null,
    });
    if (found) claimed.add(found.employeeNo);
  }

  for (const entry of device) {
    if (claimed.has(entry.employeeNo)) continue;
    const owner = resolved.get(entry.employeeNo);
    rows.push({
      status: owner ? 'unexpected' : 'unresolved',
      employeeNo: entry.employeeNo,
      workerId: owner?.workerId ?? null,
      name: owner?.fullName || entry.name,
      validFrom: entry.validFrom,
      validTo: entry.validTo,
    });
  }

  rows.sort(
    (left, right) =>
      STATUS_ORDER.indexOf(left.status) - STATUS_ORDER.indexOf(right.status) ||
      left.name.localeCompare(right.name),
  );

  const counts = {
    synced: 0,
    missing: 0,
    unexpected: 0,
    stale: 0,
    unresolved: 0,
    expected: expected.length,
    onDevice: device.length,
    noKey: expected.filter((entry) => !entry.syncKey).length,
  };
  for (const row of rows) counts[row.status] += 1;
  return { rows, counts };
}

/** Rows per page of the report tables. */
export const DEVICE_SYNC_PAGE_SIZE = 10;

export interface DevicePage<T> {
  rows: T[];
  /** Rows matching the filters, across all pages. */
  total: number;
  page: number;
  pageCount: number;
}

/** One page of `items`. `page` is zero-based and clamped into range, so a
 *  stale page number never comes back empty. */
function paginate<T>(items: T[], page: number): DevicePage<T> {
  const pageCount = Math.max(
    1,
    Math.ceil(items.length / DEVICE_SYNC_PAGE_SIZE),
  );
  const current = Math.min(Math.max(0, Math.trunc(page) || 0), pageCount - 1);
  return {
    rows: items.slice(
      current * DEVICE_SYNC_PAGE_SIZE,
      (current + 1) * DEVICE_SYNC_PAGE_SIZE,
    ),
    total: items.length,
    page: current,
    pageCount,
  };
}

export interface DevicePageQuery<S extends string> {
  statuses: S[];
  search: string;
  page: number;
}

export type DeviceSyncPage = DevicePage<DeviceSyncRow>;

const includes = (text: string | null, q: string) =>
  (text ?? '').toLowerCase().includes(q);

/** One filtered page of the users report. `search` matches name or key. */
export function pageDeviceSyncRows(
  rows: DeviceSyncRow[],
  { statuses, search, page }: DevicePageQuery<DeviceSyncStatus>,
): DeviceSyncPage {
  const q = search.trim().toLowerCase();
  return paginate(
    rows.filter(
      (row) =>
        statuses.includes(row.status) &&
        (!q || includes(row.name, q) || includes(row.employeeNo, q)),
    ),
    page,
  );
}

// ---------------------------------------------------------------- cards ----

export interface DeviceCardEntry {
  employeeNo: string;
  cardNo: string;
  cardType: string | null;
  leaderCard: string | null;
}

/**
 * Whose card it is, judged from the users report for the same device:
 * - `expected`: held by a worker this gate expects (synced or stale key)
 * - `unexpected`: held by a user this gate does not expect
 * - `unresolved`: held by a device user that matches no known worker
 * - `orphan`: its `employeeNo` is not a user on the device at all
 */
export type DeviceCardStatus =
  'expected' | 'unexpected' | 'unresolved' | 'orphan';

export interface DeviceCardRow {
  status: DeviceCardStatus;
  cardNo: string;
  cardType: string | null;
  leaderCard: string | null;
  employeeNo: string;
  workerId: string | null;
  name: string;
}

export interface DeviceCardReport {
  rows: DeviceCardRow[];
  counts: Record<DeviceCardStatus, number> & { onDevice: number };
}

const CARD_STATUS_ORDER: DeviceCardStatus[] = [
  'orphan',
  'unresolved',
  'unexpected',
  'expected',
];

/**
 * The card list: every card on the device with its owner's standing. Cards
 * are listed as the device holds them; whether a `cardNo` matches a nexus
 * key is deliberately not judged here (see the access-keys notes: the key to
 * `cardNo` mapping has to be confirmed against a real device first).
 */
export function buildDeviceCardReport(
  cards: DeviceCardEntry[],
  users: DeviceSyncRow[],
): DeviceCardReport {
  const byEmployeeNo = new Map(
    users.flatMap((row) => (row.employeeNo ? [[row.employeeNo, row]] : [])),
  );
  const rows = cards.map((card): DeviceCardRow => {
    const owner = byEmployeeNo.get(card.employeeNo);
    const status: DeviceCardStatus = !owner
      ? 'orphan'
      : owner.status === 'synced' || owner.status === 'stale'
        ? 'expected'
        : owner.status === 'unexpected'
          ? 'unexpected'
          : 'unresolved';
    return {
      ...card,
      status,
      workerId: owner?.workerId ?? null,
      name: owner?.name ?? '',
    };
  });
  rows.sort(
    (left, right) =>
      CARD_STATUS_ORDER.indexOf(left.status) -
        CARD_STATUS_ORDER.indexOf(right.status) ||
      left.name.localeCompare(right.name) ||
      left.cardNo.localeCompare(right.cardNo),
  );
  const counts = {
    expected: 0,
    unexpected: 0,
    unresolved: 0,
    orphan: 0,
    onDevice: cards.length,
  };
  for (const row of rows) counts[row.status] += 1;
  return { rows, counts };
}

/** One filtered page of the card list. `search` matches name, card or key. */
export function pageDeviceCardRows(
  rows: DeviceCardRow[],
  { statuses, search, page }: DevicePageQuery<DeviceCardStatus>,
): DevicePage<DeviceCardRow> {
  const q = search.trim().toLowerCase();
  return paginate(
    rows.filter(
      (row) =>
        statuses.includes(row.status) &&
        (!q ||
          includes(row.name, q) ||
          includes(row.cardNo, q) ||
          includes(row.employeeNo, q)),
    ),
    page,
  );
}
