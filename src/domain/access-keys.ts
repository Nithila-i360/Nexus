import type { AccessKeyDoc } from '@/domain/database/models/employee';

/**
 * The only `accesskeys` fields that may be read. `qr` (token, qrText,
 * imageKey) and `fingerPrintData.encoding` are secrets and must never be
 * selected; `fingerPrintData.createdAt` alone says a fingerprint is enrolled.
 */
export const ACCESS_KEY_FIELDS = {
  kind: 1,
  legibleKey: 1,
  signature: 1,
  status: 1,
  parentStatus: 1,
  availableFrom: 1,
  availableTo: 1,
  createdBy: 1,
  createdAt: 1,
  updatedAt: 1,
  'fingerPrintData.createdAt': 1,
} as const;

export type AccessKeyRow = Pick<
  AccessKeyDoc,
  | '_id'
  | 'kind'
  | 'legibleKey'
  | 'signature'
  | 'status'
  | 'parentStatus'
  | 'availableFrom'
  | 'availableTo'
  | 'createdBy'
  | 'createdAt'
  | 'updatedAt'
  | 'fingerPrintData'
>;

export type AccessKeyDisplayStatus =
  | 'SUSPENDED'
  | 'PARENT_INACTIVE'
  | 'NOT_YET_VALID'
  | 'EXPIRED'
  | 'ACTIVE'
  | 'UNKNOWN';

/** ISO string → epoch ms; missing or unparseable means no bound. */
function bound(value: string | null | undefined) {
  const ms = value ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

/**
 * A key's effective status, checked in order: suspended, parent inactive,
 * not yet valid, expired, active. A missing window means always valid; any
 * other `status` value is UNKNOWN.
 */
export function accessKeyDisplayStatus(
  key: Pick<
    AccessKeyRow,
    'status' | 'parentStatus' | 'availableFrom' | 'availableTo'
  >,
  now: Date,
): AccessKeyDisplayStatus {
  if (key.status === 'SUSPENDED') return 'SUSPENDED';
  if (key.parentStatus === false) return 'PARENT_INACTIVE';
  const from = bound(key.availableFrom);
  const to = bound(key.availableTo);
  if (from !== null && from > now.getTime()) return 'NOT_YET_VALID';
  if (to !== null && to < now.getTime()) return 'EXPIRED';
  if (key.status === 'ACTIVE') return 'ACTIVE';
  return 'UNKNOWN';
}

export const FINGER_PRINT_KIND = 'FINGER_PRINT';

const KIND_LABELS: Record<string, string> = {
  ACCESS: 'Card',
  TEMPORARY_PASS: 'Temporary pass',
  // Misspelled in the data — matched exactly.
  EMERGENCY_RELESE: 'Emergency release',
  [FINGER_PRINT_KIND]: 'Fingerprint',
};

/** Display label for a `kind`; an unknown kind shows as its raw value. */
export const accessKeyKindLabel = (kind: string) => KIND_LABELS[kind] ?? kind;
