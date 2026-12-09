/**
 * Pure matching rules for the access key sync check: TPC's HammerTech keys
 * (source of truth) against the worker's dtvd_employee keys, joined by
 * TPC `ig_id` ↔ employee `_id`. The reads are in check.ts; every id
 * arrives here as a string.
 */
import type { AccessKeyDisplayStatus } from '@/domain/access-keys';
import { creatorSource } from '@/domain/worker-source';

export interface TpcKeyInput {
  id: string;
  /** The employee key's `_id`; null when TPC never stored one. */
  igId: string | null;
  user: string;
  type: string | null;
  keyType: string | null;
  legibleKey: string | null;
  position: string | null;
  identifier: string | null;
  workerHammertechId: string | null;
}

/**
 * An employee key as read for the check. `hasQr`/`qrMatches` are worked out
 * in the query — the QR values themselves never leave the database.
 */
export interface EmployeeKeyInput {
  id: string;
  user: string;
  organization: string;
  kind: string;
  legibleKey: string | null;
  createdBy: string | null;
  /** `qr.qrText` is present. */
  hasQr: boolean;
  /** `qr.qrText` is present and equals `legibleKey`. */
  qrMatches: boolean;
  /** WK2's display status, for context only — never compared. */
  status: AccessKeyDisplayStatus;
  rawStatus: string | null;
}

/** The TPC worker the keys belong to. */
export interface TpcWorkerInput {
  /** The employee user's _id. */
  id: string;
  hammertechId: string | null;
  organization: string | null;
}

export type KeyField =
  'user' | 'type' | 'hammertechId' | 'legibleKey' | 'qr' | 'organization';

export const KEY_FIELD_LABELS: Record<KeyField, string> = {
  user: 'Owner (worker)',
  type: 'Type',
  hammertechId: 'HammerTech worker ID',
  legibleKey: 'Card number',
  qr: 'QR data',
  organization: 'Organisation',
};

export interface KeyDifference {
  field: KeyField;
  tpcValue: string;
  employeeValue: string;
}

export type KeySyncResult =
  'OK' | 'OUT_OF_DATE' | 'MISSING_IN_EMPLOYEE' | 'NOT_IN_TPC' | 'IGT_ADDED';

export interface KeySyncRow {
  result: KeySyncResult;
  tpc: Omit<TpcKeyInput, 'igId' | 'user' | 'workerHammertechId'> | null;
  employee: Pick<
    EmployeeKeyInput,
    'id' | 'kind' | 'legibleKey' | 'status' | 'rawStatus'
  > | null;
  differences: KeyDifference[];
  /** keyType/legibleKey isn't a known HammerTech credential; informational. */
  unrecognisedType: { keyType: string; legibleKey: string } | null;
}

export interface KeySyncSummary {
  ok: number;
  outOfDate: number;
  missingInEmployee: number;
  notInTpc: number;
  igtAdded: number;
}

export interface KeySyncReport {
  summary: KeySyncSummary;
  rows: KeySyncRow[];
}

const shown = (value: string | null | undefined) => value ?? '';

const QR_PRESENT = (present: boolean) =>
  `QR data present: ${present ? 'yes' : 'no'}`;

/**
 * The keyType/legibleKey rule: ACCESS cards compare the number exactly
 * (leading zeros kept, never against `signature`); QR keys have their
 * number generated in IGT, so "qr" only needs the employee QR data and
 * "pin" needs nothing. Anything else is unrecognised.
 */
function checkCredential(
  tpc: TpcKeyInput,
  employee: EmployeeKeyInput,
): KeyDifference | 'UNRECOGNISED' | null {
  if (tpc.keyType === 'ACCESS')
    return tpc.legibleKey === employee.legibleKey
      ? null
      : {
          field: 'legibleKey',
          tpcValue: shown(tpc.legibleKey),
          employeeValue: shown(employee.legibleKey),
        };
  if (tpc.keyType === 'QR' && tpc.legibleKey === 'qr')
    return employee.qrMatches
      ? null
      : {
          field: 'qr',
          tpcValue: QR_PRESENT(true),
          employeeValue: employee.hasQr
            ? `${QR_PRESENT(true)} (doesn't match the key number)`
            : QR_PRESENT(false),
        };
  if (tpc.keyType === 'QR' && tpc.legibleKey === 'pin') return null;
  return 'UNRECOGNISED';
}

/** Every applicable check for one matched pair; `position`/`identifier` are display-only. */
export function compareKey(
  tpc: TpcKeyInput,
  employee: EmployeeKeyInput,
  worker: TpcWorkerInput,
): { differences: KeyDifference[]; unrecognised: boolean } {
  const differences: KeyDifference[] = [];
  if (tpc.user !== employee.user)
    differences.push({
      field: 'user',
      tpcValue: tpc.user,
      employeeValue: employee.user,
    });
  // Exact: "EMERGENCY_RELESE" is misspelled the same way in both databases.
  if (tpc.type !== employee.kind)
    differences.push({
      field: 'type',
      tpcValue: shown(tpc.type),
      employeeValue: employee.kind,
    });
  // Consistency within TPC — only for the worker's own keys, since another
  // worker's key carries that worker's HammerTech id.
  if (
    tpc.user === worker.id &&
    tpc.workerHammertechId &&
    tpc.workerHammertechId !== shown(worker.hammertechId)
  )
    differences.push({
      field: 'hammertechId',
      tpcValue: tpc.workerHammertechId,
      employeeValue: `Worker record: ${shown(worker.hammertechId) || '—'}`,
    });
  const credential = checkCredential(tpc, employee);
  if (credential && credential !== 'UNRECOGNISED') differences.push(credential);
  if (employee.organization !== shown(worker.organization))
    differences.push({
      field: 'organization',
      tpcValue: shown(worker.organization),
      employeeValue: employee.organization,
    });
  return { differences, unrecognised: credential === 'UNRECOGNISED' };
}

const tpcView = ({
  id,
  type,
  keyType,
  legibleKey,
  position,
  identifier,
}: TpcKeyInput) => ({ id, type, keyType, legibleKey, position, identifier });

const employeeView = ({
  id,
  kind,
  legibleKey,
  status,
  rawStatus,
}: EmployeeKeyInput) => ({ id, kind, legibleKey, status, rawStatus });

/**
 * One row per TPC key, then one per unmatched employee key of this worker.
 *
 * `tpcKeys` and `employeeKeys` hold the worker's own keys plus any found
 * without the user filter (an employee key a TPC key points to, or a TPC
 * key pointing at one of the worker's employee keys, under another user):
 * those pair up like any other and fail the owner check, so they're
 * OUT_OF_DATE rather than missing.
 */
export function matchAccessKeys(
  worker: TpcWorkerInput,
  tpcKeys: TpcKeyInput[],
  employeeKeys: EmployeeKeyInput[],
): KeySyncReport {
  const employeeById = new Map(employeeKeys.map((key) => [key.id, key]));
  const matched = new Set<string>();
  const rows: KeySyncRow[] = [];

  for (const tpc of tpcKeys) {
    const employee = tpc.igId ? employeeById.get(tpc.igId) : undefined;
    if (!employee) {
      // Only the worker's own TPC keys are reported missing; a stray one
      // was only read because it points at one of this worker's keys.
      if (tpc.user === worker.id)
        rows.push({
          result: 'MISSING_IN_EMPLOYEE',
          tpc: tpcView(tpc),
          employee: null,
          differences: [],
          unrecognisedType: null,
        });
      continue;
    }
    matched.add(employee.id);
    const { differences, unrecognised } = compareKey(tpc, employee, worker);
    rows.push({
      result: differences.length ? 'OUT_OF_DATE' : 'OK',
      tpc: tpcView(tpc),
      employee: employeeView(employee),
      differences,
      unrecognisedType: unrecognised
        ? { keyType: shown(tpc.keyType), legibleKey: shown(tpc.legibleKey) }
        : null,
    });
  }

  for (const employee of employeeKeys) {
    if (matched.has(employee.id) || employee.user !== worker.id) continue;
    rows.push({
      result:
        creatorSource(employee.createdBy).source === 'HAMMERTECH'
          ? 'NOT_IN_TPC'
          : 'IGT_ADDED',
      tpc: null,
      employee: employeeView(employee),
      differences: [],
      unrecognisedType: null,
    });
  }

  const count = (result: KeySyncResult) =>
    rows.filter((row) => row.result === result).length;
  return {
    summary: {
      ok: count('OK'),
      outOfDate: count('OUT_OF_DATE'),
      missingInEmployee: count('MISSING_IN_EMPLOYEE'),
      notInTpc: count('NOT_IN_TPC'),
      igtAdded: count('IGT_ADDED'),
    },
    rows,
  };
}

/** OUT_OF_DATE, MISSING_IN_EMPLOYEE and NOT_IN_TPC; IGT_ADDED is informational. */
export const keyProblems = ({
  outOfDate,
  missingInEmployee,
  notInTpc,
}: KeySyncSummary) => outOfDate + missingInEmployee + notInTpc;
