/**
 * Pure comparison rules for the ACL group sync check: `dtvd_core.groups` is
 * the source of truth, each service's `groups` copy is compared against it
 * by `_id`. No database or framework imports, so it's unit tested directly.
 */

export type GroupFieldKey =
  | 'name'
  | 'kind'
  | 'include'
  | 'organization'
  | 'key'
  | 'description';

/** A lean copy doc; the compared fields are read by name. */
export type GroupCopyDoc = Record<string, unknown>;

/** The core group fields the check compares; anything else is ignored. */
export interface GroupValues {
  name?: string | null;
  kind?: string | null;
  include?: string | null;
  organization?: string | null;
  key?: string | null;
  description?: string | null;
}

/** Reads a dotted path from a lean doc; anything missing is `undefined`. */
export function valueAt(doc: GroupCopyDoc, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === 'object'
          ? (value as GroupCopyDoc)[key]
          : undefined,
      doc,
    );
}

const text = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

/**
 * An id may be an ObjectId in most copies or a string in rdat; both reduce to
 * the same text.
 */
const refText = (value: unknown) => {
  if (value == null) return '';
  if (typeof value === 'object' && 'toHexString' in value)
    return String((value as { toHexString(): string }).toHexString());
  return text(value);
};

interface GroupFieldCheck {
  label: string;
  /** The core value; empty means nothing to compare, so the field is skipped. */
  source(group: GroupValues): string;
  /** The copy's value as shown in the mismatch table. */
  shown(doc: GroupCopyDoc): string;
}

/**
 * Core field → copy field. Values compare as trimmed text; a field a copy
 * doesn't store is simply left out of that copy's field list (see `copies.ts`).
 */
export const GROUP_FIELD_CHECKS: Record<GroupFieldKey, GroupFieldCheck> = {
  name: {
    label: 'Name',
    source: (group) => text(group.name),
    shown: (doc) => text(valueAt(doc, 'name')),
  },
  kind: {
    label: 'Kind',
    source: (group) => text(group.kind),
    shown: (doc) => text(valueAt(doc, 'kind')),
  },
  include: {
    label: 'Include',
    source: (group) => text(group.include),
    shown: (doc) => text(valueAt(doc, 'include')),
  },
  organization: {
    label: 'Organisation',
    source: (group) => refText(group.organization),
    shown: (doc) => refText(valueAt(doc, 'organization')),
  },
  key: {
    label: 'Key',
    source: (group) => text(group.key),
    shown: (doc) => text(valueAt(doc, 'key')),
  },
  description: {
    label: 'Description',
    source: (group) => text(group.description),
    shown: (doc) => text(valueAt(doc, 'description')),
  },
};

export const GROUP_FIELD_LABELS = Object.fromEntries(
  Object.entries(GROUP_FIELD_CHECKS).map(([field, check]) => [
    field,
    check.label,
  ]),
) as Record<GroupFieldKey, string>;

export interface GroupMismatch {
  field: GroupFieldKey;
  /** The core group's value. */
  sourceValue: string;
  /** The copy's value, empty when the field is absent there. */
  copyValue: string;
}

export type GroupCopyStatus = 'UP_TO_DATE' | 'OUT_OF_DATE' | 'MISSING' | 'ERROR';

export interface GroupCopyResult<Key extends string = string> {
  key: Key;
  status: GroupCopyStatus;
  mismatches: GroupMismatch[];
  updatedAt: string | null;
  error?: string;
}

/** Compares one copy's fields against the core group; empty core values are skipped. */
export function compareGroupCopy(
  group: GroupValues,
  fields: readonly GroupFieldKey[],
  doc: GroupCopyDoc,
): GroupMismatch[] {
  const mismatches: GroupMismatch[] = [];
  for (const field of fields) {
    const check = GROUP_FIELD_CHECKS[field];
    const sourceValue = check.source(group).trim();
    if (!sourceValue) continue;
    const copyValue = check.shown(doc).trim();
    if (copyValue === sourceValue) continue;
    mismatches.push({ field, sourceValue, copyValue });
  }
  return mismatches;
}

/** One copy as read: the doc, `null` when no doc has that `_id`, or the read error. */
export interface GroupCopyRead<Key extends string = string> {
  key: Key;
  fields: readonly GroupFieldKey[];
  doc: GroupCopyDoc | null | Error;
}

const isoOf = (value: unknown) =>
  value instanceof Date ? value.toISOString() : text(value) || null;

/** Results for every copy, in the order given. */
export function checkGroupCopies<Key extends string>(
  group: GroupValues,
  reads: GroupCopyRead<Key>[],
): GroupCopyResult<Key>[] {
  return reads.map(({ key, fields, doc }) => {
    const base = { key, mismatches: [] as GroupMismatch[] };
    if (doc instanceof Error)
      return {
        ...base,
        status: 'ERROR',
        updatedAt: null,
        error: doc.message,
      };
    if (!doc) return { ...base, status: 'MISSING', updatedAt: null };

    const mismatches = compareGroupCopy(group, fields, doc);
    return {
      key,
      status: mismatches.length ? 'OUT_OF_DATE' : 'UP_TO_DATE',
      mismatches,
      updatedAt: isoOf(doc.updatedAt),
    };
  });
}

/** Counts for the card's overall badge. */
export function summarizeGroupCopies(results: GroupCopyResult[]) {
  const count = (status: GroupCopyStatus) =>
    results.filter((result) => result.status === status).length;
  return {
    outOfDate: count('OUT_OF_DATE'),
    missing: count('MISSING'),
    errors: count('ERROR'),
  };
}
