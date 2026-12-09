/**
 * Pure matching rules for the assignment sync check: TPC's HammerTech
 * assignments (source of truth) against the worker's dtvd_employee
 * assignments, joined by TPC `ig_id` ↔ employee `_id`. A HammerTech project
 * is an IronGate site. The reads are in check.ts; every id arrives here as
 * a string.
 */
import { creatorSource } from '@/domain/worker-source';

/** Employee assignment kinds that belong to a worker; EMPLOYER_SITE and VISITOR_SITE are ignored. */
export const WORKER_ASSIGNMENT_KINDS = [
  'USER_SITE_EMPLOYER',
  'USER_EMPLOYER',
] as const;

/**
 * The only TPC `assignments` fields that may be read. `originData` (raw
 * HammerTech payload with signed S3 URLs) and `hash` must never be selected.
 */
export const TPC_ASSIGNMENT_FIELDS = {
  ig_id: 1,
  worker: 1,
  project: 1,
  employer: 1,
  jobTitle: 1,
  organization: 1,
  status: 1,
  jobStatus: 1,
  error: 1,
  deactivatedBy: 1,
  signInBlocked: 1,
  htApproved: 1,
  employerStatus: 1,
  note: 1,
  disabled: 1,
  disabled_hammertechId: 1,
  hammertech_id: 1,
  lastModifiedDate: 1,
} as const;

export interface TpcAssignmentInput {
  id: string;
  /** The employee assignment's `_id`; null when the sync job failed first. */
  igId: string | null;
  /** The employee user's `_id`. */
  worker: string;
  /** The IronGate site `_id`. */
  project: string | null;
  employer: string | null;
  jobTitle: string | null;
  organization: string | null;
  status: boolean | null;
  jobStatus: string | null;
  error: string | null;
  deactivatedBy: string | null;
  signInBlocked: boolean | null;
  htApproved: boolean | null;
  employerStatus: string | null;
  note: string | null;
  disabled: boolean | null;
  disabledHammertechId: string | null;
  lastModifiedDate: string | null;
}

export interface EmployeeAssignmentInput {
  id: string;
  kind: string;
  user: string | null;
  site: string | null;
  employer: string | null;
  organization: string;
  role: string | null;
  status: boolean;
  parentStatus: boolean;
  createdBy: string | null;
}

export interface SiteInfo {
  name: string;
  alternateName: string | null;
  status: boolean | null;
  organization: string;
}

/** Names and site details, each loaded in one batched query. */
export interface AssignmentLookups {
  /** dtvd_employee.sites by `_id` — synced from core, so the only site source. */
  employeeSites: Map<string, SiteInfo>;
  /** dtvd_employee.employers `_id` → name. */
  employers: Map<string, string>;
}

export type AssignmentField =
  | 'worker'
  | 'site'
  | 'employer'
  | 'jobTitle'
  | 'organization'
  | 'status'
  | 'siteOrganization';

export const ASSIGNMENT_FIELD_LABELS: Record<AssignmentField, string> = {
  worker: 'Worker',
  site: 'Site',
  employer: 'Employer',
  jobTitle: 'Job title',
  organization: 'Organisation',
  status: 'Active',
  siteOrganization: 'Site organisation',
};

export interface AssignmentDifference {
  field: AssignmentField;
  tpcValue: string;
  employeeValue: string;
}

export type AssignmentSyncResult =
  | 'OK'
  | 'OUT_OF_DATE'
  | 'SITE_NOT_FOUND'
  | 'MISSING_IN_EMPLOYEE'
  | 'NOT_IN_TPC'
  | 'IGT_ADDED';

export interface AssignmentSyncRow {
  result: AssignmentSyncResult;
  tpcId: string | null;
  employeeId: string | null;
  /** The TPC project's site, or the employee site when TPC has none. */
  site: {
    id: string;
    name: string | null;
    alternateName: string | null;
    /** In dtvd_employee.sites; when false, only the id is known. */
    found: boolean;
  } | null;
  employer: string | null;
  jobTitle: string | null;
  /** TPC `status`; null when TPC has no record. */
  tpcActive: boolean | null;
  /** Employee `status`/`parentStatus`; null when employee has no record. */
  employeeActive: { status: boolean; parentStatus: boolean } | null;
  differences: AssignmentDifference[];
  /** TPC's sync job state when it isn't "success". */
  jobStatus: string | null;
  /** The sync job's error, when `jobStatus` is "errored". */
  jobError: string | null;
  /** Context only, never compared: compliance flags, "Site inactive"… */
  chips: string[];
  tpcLastModified: string | null;
}

export interface AssignmentSyncSummary {
  ok: number;
  outOfDate: number;
  siteNotFound: number;
  missingInEmployee: number;
  notInTpc: number;
  igtAdded: number;
}

export interface AssignmentSyncReport {
  summary: AssignmentSyncSummary;
  rows: AssignmentSyncRow[];
}

const textOf = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') {
    const message = (value as { message?: unknown }).message;
    return typeof message === 'string' ? message : JSON.stringify(value);
  }
  return String(value);
};

const boolOf = (value: unknown): boolean | null =>
  value === true || value === 'true'
    ? true
    : value === false || value === 'false'
      ? false
      : null;

const isoOf = (value: unknown) => {
  const date = value ? new Date(value as string) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
};

/**
 * A lean TPC assignment → the checked fields only. Anything else on the doc
 * (notably `originData`) is dropped, so it can never reach the client.
 */
export function tpcAssignmentInput(
  doc: Record<string, unknown> & { _id: unknown },
): TpcAssignmentInput {
  return {
    id: String(doc._id),
    igId: textOf(doc.ig_id),
    worker: String(doc.worker ?? ''),
    project: textOf(doc.project),
    employer: textOf(doc.employer),
    jobTitle: textOf(doc.jobTitle),
    organization: textOf(doc.organization),
    status: boolOf(doc.status),
    jobStatus: textOf(doc.jobStatus),
    error: textOf(doc.error),
    deactivatedBy: textOf(doc.deactivatedBy),
    signInBlocked: boolOf(doc.signInBlocked),
    htApproved: boolOf(doc.htApproved),
    employerStatus: textOf(doc.employerStatus),
    note: textOf(doc.note),
    disabled: boolOf(doc.disabled),
    disabledHammertechId: textOf(doc.disabled_hammertechId),
    lastModifiedDate: isoOf(doc.lastModifiedDate),
  };
}

const NONE = 'none';
const activeText = (value: boolean | null) =>
  value === null ? '—' : value ? 'Active' : 'Inactive';

function siteOf(id: string | null, lookups: AssignmentLookups) {
  if (!id) return null;
  return { id, info: lookups.employeeSites.get(id) ?? null };
}

const siteText = (id: string | null, lookups: AssignmentLookups) =>
  id ? (lookups.employeeSites.get(id)?.name ?? id) : NONE;

const employerText = (id: string | null, lookups: AssignmentLookups) =>
  id ? (lookups.employers.get(id) ?? id) : NONE;

/** Muted context chips for a row; never compared. */
function chipsFor(
  tpc: TpcAssignmentInput | null,
  site: ReturnType<typeof siteOf>,
): string[] {
  const chips: string[] = [];
  if (site?.info?.status === false) chips.push('Site inactive');
  if (!tpc) return chips;
  if (tpc.deactivatedBy) chips.push(`Deactivated by ${tpc.deactivatedBy}`);
  if (tpc.signInBlocked) chips.push('Sign-in blocked');
  if (tpc.htApproved === false) chips.push('Not approved in HammerTech');
  if (tpc.employerStatus) chips.push(`Employer status: ${tpc.employerStatus}`);
  if (tpc.note) chips.push(`Note: ${tpc.note}`);
  if (tpc.disabled)
    chips.push(
      tpc.disabledHammertechId
        ? `Disabled in HammerTech (${tpc.disabledHammertechId})`
        : 'Disabled in HammerTech',
    );
  return chips;
}

/**
 * Every check for one pair. A TPC project missing from dtvd_employee.sites
 * is SITE_NOT_FOUND, which wins over OUT_OF_DATE; the differences are kept
 * either way. Never compared: parentStatus, jobRole, kind, lastEnabledAt, blockKey
 * and system fields.
 */
export function compareAssignment(
  tpc: TpcAssignmentInput,
  employee: EmployeeAssignmentInput,
  lookups: AssignmentLookups,
): {
  result: 'OK' | 'OUT_OF_DATE' | 'SITE_NOT_FOUND';
  differences: AssignmentDifference[];
} {
  const differences: AssignmentDifference[] = [];
  const add = (
    field: AssignmentField,
    tpcValue: string,
    employeeValue: string,
  ) => differences.push({ field, tpcValue, employeeValue });

  if (tpc.worker !== (employee.user ?? ''))
    add('worker', tpc.worker, employee.user ?? NONE);

  const project = siteOf(tpc.project, lookups);
  const siteNotFound = !!project && !project.info;
  if (!siteNotFound && (tpc.project ?? '') !== (employee.site ?? ''))
    add(
      'site',
      siteText(tpc.project, lookups),
      siteText(employee.site, lookups),
    );

  if ((tpc.employer ?? '') !== (employee.employer ?? ''))
    add(
      'employer',
      employerText(tpc.employer, lookups),
      employerText(employee.employer, lookups),
    );
  if ((tpc.jobTitle ?? '') !== (employee.role ?? ''))
    add('jobTitle', tpc.jobTitle ?? '', employee.role ?? '');
  if ((tpc.organization ?? '') !== employee.organization)
    add('organization', tpc.organization ?? '', employee.organization);
  if (tpc.status !== null && tpc.status !== employee.status)
    add('status', activeText(tpc.status), activeText(employee.status));
  if (
    project?.info &&
    tpc.organization &&
    project.info.organization !== tpc.organization
  )
    add('siteOrganization', tpc.organization, project.info.organization);

  return {
    result: siteNotFound
      ? 'SITE_NOT_FOUND'
      : differences.length
        ? 'OUT_OF_DATE'
        : 'OK',
    differences,
  };
}

function rowFor(
  result: AssignmentSyncResult,
  tpc: TpcAssignmentInput | null,
  employee: EmployeeAssignmentInput | null,
  lookups: AssignmentLookups,
  differences: AssignmentDifference[] = [],
): AssignmentSyncRow {
  const site = siteOf(tpc?.project ?? employee?.site ?? null, lookups);
  const jobStatus =
    tpc?.jobStatus && tpc.jobStatus !== 'success' ? tpc.jobStatus : null;
  const employerId = employee?.employer ?? tpc?.employer ?? null;
  return {
    result,
    tpcId: tpc?.id ?? null,
    employeeId: employee?.id ?? null,
    site: site && {
      id: site.id,
      name: site.info?.name ?? null,
      alternateName: site.info?.alternateName ?? null,
      found: !!site.info,
    },
    employer: employerId ? employerText(employerId, lookups) : null,
    jobTitle: employee?.role ?? tpc?.jobTitle ?? null,
    tpcActive: tpc ? tpc.status : null,
    employeeActive: employee
      ? { status: employee.status, parentStatus: employee.parentStatus }
      : null,
    differences,
    jobStatus,
    jobError: tpc?.jobStatus === 'errored' ? tpc.error : null,
    chips: chipsFor(tpc, site),
    tpcLastModified: tpc?.lastModifiedDate ?? null,
  };
}

const isWorkerKind = (kind: string) =>
  (WORKER_ASSIGNMENT_KINDS as readonly string[]).includes(kind);

/**
 * One row per TPC assignment, then one per unmatched employee assignment of
 * this worker (USER_SITE_EMPLOYER / USER_EMPLOYER only).
 *
 * Both lists may include records read without the worker filter (an
 * employee assignment a TPC record points to, or a TPC record pointing at
 * one of this worker's assignments, under another worker): those pair up
 * like any other and fail the worker check, so they're OUT_OF_DATE rather
 * than missing.
 */
export function matchAssignments(
  workerId: string,
  tpcAssignments: TpcAssignmentInput[],
  employeeAssignments: EmployeeAssignmentInput[],
  lookups: AssignmentLookups,
): AssignmentSyncReport {
  const employeeById = new Map(employeeAssignments.map((row) => [row.id, row]));
  const matched = new Set<string>();
  const rows: AssignmentSyncRow[] = [];

  for (const tpc of tpcAssignments) {
    const employee = tpc.igId ? employeeById.get(tpc.igId) : undefined;
    if (!employee) {
      if (tpc.worker === workerId)
        rows.push(rowFor('MISSING_IN_EMPLOYEE', tpc, null, lookups));
      continue;
    }
    matched.add(employee.id);
    const { result, differences } = compareAssignment(tpc, employee, lookups);
    rows.push(rowFor(result, tpc, employee, lookups, differences));
  }

  for (const employee of employeeAssignments) {
    if (
      matched.has(employee.id) ||
      employee.user !== workerId ||
      !isWorkerKind(employee.kind)
    )
      continue;
    // TODO: confirm with the team that IGT-added assignments on HammerTech
    // workers are always fine.
    rows.push(
      rowFor(
        creatorSource(employee.createdBy).source === 'HAMMERTECH'
          ? 'NOT_IN_TPC'
          : 'IGT_ADDED',
        null,
        employee,
        lookups,
      ),
    );
  }

  const count = (result: AssignmentSyncResult) =>
    rows.filter((row) => row.result === result).length;
  return {
    summary: {
      ok: count('OK'),
      outOfDate: count('OUT_OF_DATE'),
      siteNotFound: count('SITE_NOT_FOUND'),
      missingInEmployee: count('MISSING_IN_EMPLOYEE'),
      notInTpc: count('NOT_IN_TPC'),
      igtAdded: count('IGT_ADDED'),
    },
    rows,
  };
}

/** Everything but OK and IGT_ADDED counts as a problem. */
export const assignmentProblems = ({
  outOfDate,
  siteNotFound,
  missingInEmployee,
  notInTpc,
}: AssignmentSyncSummary) =>
  outOfDate + siteNotFound + missingInEmployee + notInTpc;
