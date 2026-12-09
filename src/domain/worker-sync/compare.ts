/**
 * Pure comparison rules for the worker sync check: TPC (HammerTech) is the
 * source of truth, each service's `users` copy is compared against it.
 * No database or framework imports, so it's unit tested directly.
 */

export type FieldKey =
  | 'first'
  | 'last'
  | 'fullName'
  | 'employeeID'
  | 'status'
  | 'organization'
  | 'email'
  | 'mobile'
  | 'phone'
  | 'profilePhoto';

/** The TPC fields the check reads; anything else on the TPC record is ignored. */
export interface TpcValues {
  first?: string | null;
  last?: string | null;
  uniqueCode?: string | null;
  status?: string | null;
  organization?: string | null;
  email?: string | null;
  mobile?: string | null;
  phone?: string | null;
  profilePhoto?: unknown;
}

export type CopyDoc = Record<string, unknown>;

/** Reads a dotted path from a lean doc; anything missing is `undefined`. */
export function valueAt(doc: CopyDoc, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === 'object'
          ? (value as CopyDoc)[key]
          : undefined,
      doc,
    );
}

const text = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

/** Trimmed, single-spaced, lower-cased — names and fullName compare this way. */
export const normalizeName = (value: unknown) =>
  text(value).trim().replace(/\s+/g, ' ').toLowerCase();

const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : value == null ? [] : [value];

/** A phone entry may be a bare string/number or an object holding one. */
function phoneText(entry: unknown): string {
  if (entry && typeof entry === 'object')
    return Object.values(entry as CopyDoc)
      .map(text)
      .join(' ');
  return text(entry);
}

export const digits = (value: string) => value.replace(/\D/g, '');

/**
 * TPC's number matches when any copy number, digits only, ends with TPC's
 * digits minus leading zeros: 0785553453 matches +61785553453.
 */
export function phoneMatches(tpcPhone: string, copyPhones: unknown): boolean {
  const wanted = digits(tpcPhone).replace(/^0+/, '');
  if (!wanted) return true;
  return list(copyPhones).some((entry) =>
    digits(phoneText(entry)).endsWith(wanted),
  );
}

/** Case-insensitive membership in the copy's `contact.email` array. */
export function emailMatches(tpcEmail: string, copyEmails: unknown): boolean {
  const wanted = tpcEmail.trim().toLowerCase();
  return list(copyEmails).some(
    (entry) => text(entry).trim().toLowerCase() === wanted,
  );
}

/** A photo URL without its query string (HammerTech's URLs are signed). */
export function photoPath(value: unknown): string {
  const url =
    value && typeof value === 'object'
      ? text((value as CopyDoc).source ?? (value as CopyDoc).url)
      : text(value);
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return url.split(/[?#]/)[0];
  }
}

interface FieldCheck {
  /** Copy fields to project for this check. */
  paths: string[];
  /** TPC's value; empty means nothing to sync, so the field is skipped. */
  tpc(tpc: TpcValues): string;
  matches(tpcValue: string, doc: CopyDoc): boolean;
  /** The copy's value as shown in the mismatch table. */
  shown(doc: CopyDoc): string;
  /** Overridden in IGT on purpose: report a note instead of a mismatch. */
  overridden?(doc: CopyDoc): boolean;
}

const shownList = (value: unknown) =>
  list(value).map(phoneText).filter(Boolean).join(', ');

const nameCheck = (
  path: string,
  tpc: (values: TpcValues) => string,
): FieldCheck => ({
  paths: [path],
  tpc,
  matches: (tpcValue, doc) =>
    normalizeName(valueAt(doc, path)) === normalizeName(tpcValue),
  shown: (doc) => text(valueAt(doc, path)),
});

const exactCheck = (
  path: string,
  tpc: (values: TpcValues) => string,
): FieldCheck => ({
  paths: [path],
  tpc,
  matches: (tpcValue, doc) =>
    String(valueAt(doc, path) ?? '').trim() === tpcValue.trim(),
  shown: (doc) => String(valueAt(doc, path) ?? ''),
});

const phoneCheck = (tpc: (values: TpcValues) => string): FieldCheck => ({
  paths: ['contact.phone'],
  tpc,
  matches: (tpcValue, doc) =>
    phoneMatches(tpcValue, valueAt(doc, 'contact.phone')),
  shown: (doc) => shownList(valueAt(doc, 'contact.phone')),
});

/**
 * TPC field → copy field. Never add audit fields here (updatedAt,
 * updatedBy, _version, __v, schemaVersion, meta, createdBy, local, roles):
 * each service writes those itself.
 */
export const FIELD_CHECKS: Record<FieldKey, FieldCheck> = {
  first: nameCheck('name.first', (t) => text(t.first)),
  last: nameCheck('name.last', (t) => text(t.last)),
  // Fatigue has no `name` object, only fullName.
  fullName: nameCheck('fullName', (t) =>
    [text(t.first), text(t.last)].filter((part) => part.trim()).join(' '),
  ),
  employeeID: exactCheck('employeeID', (t) => text(t.uniqueCode)),
  status: exactCheck('status', (t) => text(t.status)),
  // ObjectId in most copies, a string in rdat: String() covers both.
  organization: exactCheck('organization', (t) => text(t.organization)),
  email: {
    paths: ['contact.email'],
    tpc: (t) => text(t.email),
    matches: (tpcValue, doc) =>
      emailMatches(tpcValue, valueAt(doc, 'contact.email')),
    shown: (doc) => shownList(valueAt(doc, 'contact.email')),
  },
  mobile: phoneCheck((t) => text(t.mobile)),
  phone: phoneCheck((t) => text(t.phone)),
  profilePhoto: {
    paths: ['profilePhoto.source', 'profilePhoto.irongateOverride'],
    tpc: (t) => photoPath(t.profilePhoto),
    matches: (tpcValue, doc) =>
      photoPath(valueAt(doc, 'profilePhoto.source')) === tpcValue,
    shown: (doc) => photoPath(valueAt(doc, 'profilePhoto.source')),
    overridden: (doc) => valueAt(doc, 'profilePhoto.irongateOverride') === true,
  },
};

export const FIELD_LABELS: Record<FieldKey, string> = {
  first: 'First name',
  last: 'Last name',
  fullName: 'Full name',
  employeeID: 'Employee ID',
  status: 'Status',
  organization: 'Organisation',
  email: 'Email',
  mobile: 'Mobile',
  phone: 'Phone',
  profilePhoto: 'Profile photo',
};

export interface Mismatch {
  field: FieldKey;
  tpcValue: string;
  copyValue: string;
  /** The employee copy has the same wrong value: fix TPC → employee first. */
  inherited: boolean;
}

export type CopyStatus = 'UP_TO_DATE' | 'OUT_OF_DATE' | 'MISSING' | 'ERROR';

export interface CopyResult<Key extends string = string> {
  key: Key;
  status: CopyStatus;
  mismatches: Mismatch[];
  /** e.g. "Profile photo: Overridden in IGT". */
  notes: string[];
  /** Every mismatch on this copy is inherited from employee. */
  inherited: boolean;
  updatedAt: string | null;
  error?: string;
}

/** Compares one copy's fields against TPC; empty TPC values are skipped. */
export function compareCopy(
  tpc: TpcValues,
  fields: readonly FieldKey[],
  doc: CopyDoc,
): { mismatches: Mismatch[]; notes: string[] } {
  const mismatches: Mismatch[] = [];
  const notes: string[] = [];
  for (const field of fields) {
    const check = FIELD_CHECKS[field];
    const tpcValue = check.tpc(tpc);
    if (!tpcValue.trim() || check.matches(tpcValue, doc)) continue;
    if (check.overridden?.(doc)) {
      notes.push(`${FIELD_LABELS[field]}: Overridden in IGT`);
      continue;
    }
    mismatches.push({
      field,
      tpcValue,
      copyValue: check.shown(doc),
      inherited: false,
    });
  }
  return { mismatches, notes };
}

/** One copy as read: the doc, `null` when no doc has that _id, or the read error. */
export interface CopyRead<Key extends string = string> {
  key: Key;
  fields: readonly FieldKey[];
  doc: CopyDoc | null | Error;
}

const isoOf = (value: unknown) =>
  value instanceof Date ? value.toISOString() : text(value) || null;

/**
 * Results for every copy, in the order given. A downstream mismatch is
 * "inherited" when the employee copy fails the same check with the same
 * value, so support fixes the TPC → employee step first.
 */
export function checkCopies<Key extends string>(
  tpc: TpcValues,
  reads: CopyRead<Key>[],
  employeeKey: Key,
): CopyResult<Key>[] {
  const employee = reads.find((read) => read.key === employeeKey)?.doc;
  const employeeDoc =
    employee && !(employee instanceof Error) ? employee : null;

  return reads.map(({ key, fields, doc }) => {
    const base = { key, mismatches: [], notes: [], inherited: false };
    if (doc instanceof Error)
      return {
        ...base,
        status: 'ERROR',
        updatedAt: null,
        error: doc.message,
      };
    if (!doc) return { ...base, status: 'MISSING', updatedAt: null };

    const { mismatches, notes } = compareCopy(tpc, fields, doc);
    if (key !== employeeKey && employeeDoc)
      for (const mismatch of mismatches) {
        const check = FIELD_CHECKS[mismatch.field];
        mismatch.inherited =
          !check.matches(mismatch.tpcValue, employeeDoc) &&
          normalizeName(check.shown(employeeDoc)) ===
            normalizeName(mismatch.copyValue);
      }
    return {
      key,
      status: mismatches.length ? 'OUT_OF_DATE' : 'UP_TO_DATE',
      mismatches,
      notes,
      inherited: mismatches.length > 0 && mismatches.every((m) => m.inherited),
      updatedAt: isoOf(doc.updatedAt),
    };
  });
}

/** Counts for the card's overall badge. */
export function summarize(results: CopyResult[]) {
  const count = (status: CopyStatus) =>
    results.filter((result) => result.status === status).length;
  return {
    outOfDate: count('OUT_OF_DATE'),
    missing: count('MISSING'),
    errors: count('ERROR'),
  };
}
