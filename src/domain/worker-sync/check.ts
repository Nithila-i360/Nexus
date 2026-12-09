import 'server-only';
import { Types, type PipelineStage } from 'mongoose';
import {
  employeeDatabaseModel,
  type AssignmentDoc,
} from '@/domain/database/models/employee';
import {
  tpcDatabaseModel,
  type TpcAccessKeyDoc,
  type TpcWorkerDoc,
} from '@/domain/database/models/third-party-connector';
import { isObjectId } from '@/domain/database/ids';
import { assignedTo, employersById, userIdOf } from '@/domain/workers';
import { userCopyModel } from '@/domain/database/models/user-copies';
import { tenantDatabaseName } from '@/domain/database/shared';
import {
  ACCESS_KEY_FIELDS,
  accessKeyDisplayStatus,
  type AccessKeyRow,
} from '@/domain/access-keys';
import { HAMMERTECH_SYNC_CREATOR } from '@/domain/worker-source';
import { checkCopies, type CopyDoc, type CopyRead } from './compare';
import { copyProjection, EMPLOYEE_COPY, SYNC_COPIES } from './copies';
import {
  matchAccessKeys,
  type EmployeeKeyInput,
  type KeySyncReport,
  type TpcKeyInput,
} from './access-keys';
import {
  matchAssignments,
  TPC_ASSIGNMENT_FIELDS,
  tpcAssignmentInput,
  WORKER_ASSIGNMENT_KINDS,
  type AssignmentSyncReport,
  type EmployeeAssignmentInput,
  type SiteInfo,
} from './assignments';

const errorOf = (reason: unknown) =>
  reason instanceof Error ? reason : new Error(String(reason));

/** Every service copy of the worker vs TPC; a copy that can't be read is an ERROR row. */
export async function checkUserCopies(workerId: string, tpc: TpcWorkerDoc) {
  const settled = await Promise.allSettled(
    SYNC_COPIES.map((copy) =>
      userCopyModel(tenantDatabaseName(copy.service))
        .findById(workerId)
        .select(copyProjection(copy.fields))
        .lean<CopyDoc>()
        .exec(),
    ),
  );
  const reads: CopyRead<(typeof SYNC_COPIES)[number]['key']>[] =
    SYNC_COPIES.map((copy, i) => {
      const read = settled[i];
      return {
        key: copy.key,
        fields: copy.fields,
        doc:
          read.status === 'fulfilled'
            ? (read.value ?? null)
            : errorOf(read.reason),
      };
    });
  return checkCopies(tpc, reads, EMPLOYEE_COPY);
}

const qrTextPresent = {
  $and: [
    { $eq: [{ $type: '$qr.qrText' }, 'string'] },
    { $ne: ['$qr.qrText', ''] },
  ],
};

/**
 * Employee keys with the same projection as WK2's `listAccessKeysByUser`,
 * plus `user`/`organization` and two QR booleans computed in the database:
 * `qr.qrText` is only ever compared there, never selected. Not scoped by
 * organization (unlike WK2's list) — the organization is one of the checks.
 */
async function readEmployeeKeys(match: Record<string, unknown>) {
  const pipeline: PipelineStage[] = [
    { $match: { ...match, deleted: { $ne: true } } },
    {
      $project: {
        ...ACCESS_KEY_FIELDS,
        user: 1,
        organization: 1,
        hasQr: qrTextPresent,
        qrMatches: {
          $and: [qrTextPresent, { $eq: ['$qr.qrText', '$legibleKey'] }],
        },
      },
    },
    { $sort: { createdAt: -1 } },
  ];
  const rows = await employeeDatabaseModel('AccessKey')
    .aggregate<
      AccessKeyRow & {
        user: Types.ObjectId;
        organization: Types.ObjectId;
        hasQr: boolean;
        qrMatches: boolean;
      }
    >(pipeline)
    .exec();
  const now = new Date();
  return rows.map((row): EmployeeKeyInput => ({
    id: row._id.toString(),
    user: String(row.user),
    organization: String(row.organization),
    kind: row.kind,
    legibleKey: row.legibleKey ?? null,
    createdBy: row.createdBy ?? null,
    hasQr: row.hasQr,
    qrMatches: row.qrMatches,
    status: accessKeyDisplayStatus(row, now),
    rawStatus: row.status ?? null,
  }));
}

const TPC_KEY_FIELDS = {
  ig_id: 1,
  user: 1,
  type: 1,
  keyType: 1,
  legibleKey: 1,
  position: 1,
  identifier: 1,
  worker_hammertechId: 1,
} as const;

const display = (value: unknown) =>
  value === null || value === undefined || value === '' ? null : String(value);

async function readTpcKeys(filter: Record<string, unknown>) {
  const rows = await tpcDatabaseModel('AccessKey')
    .find(filter)
    .select(TPC_KEY_FIELDS)
    .sort({ createdAt: -1 })
    .lean<TpcAccessKeyDoc[]>()
    .exec();
  return rows.map((row): TpcKeyInput => ({
    id: row._id.toString(),
    igId: row.ig_id ? String(row.ig_id) : null,
    user: String(row.user),
    type: row.type ?? null,
    keyType: row.keyType ?? null,
    legibleKey: row.legibleKey ?? null,
    position: display(row.position),
    identifier: display(row.identifier),
    workerHammertechId: display(row.worker_hammertechId),
  }));
}

const objectIds = (ids: string[]) =>
  ids.filter(Types.ObjectId.isValid).map((id) => new Types.ObjectId(id));

/**
 * The worker's TPC keys vs their employee keys. Before reporting a key as
 * missing on either side, it's looked up again without the user filter, so
 * a key that exists under another worker shows as OUT_OF_DATE (owner
 * differs) instead. Throws if either collection can't be read.
 */
export async function checkAccessKeys(
  workerId: string,
  tpc: TpcWorkerDoc,
): Promise<KeySyncReport> {
  const user = new Types.ObjectId(workerId);
  const [tpcKeys, employeeKeys] = await Promise.all([
    readTpcKeys({ user }),
    readEmployeeKeys({ user }),
  ]);

  const employeeIds = new Set(employeeKeys.map((key) => key.id));
  const pointedAt = new Set(tpcKeys.map((key) => key.igId));
  const unmatchedIgIds = tpcKeys
    .map((key) => key.igId)
    .filter((id): id is string => !!id && !employeeIds.has(id));
  const unpointedHtKeys = employeeKeys
    .filter(
      (key) =>
        key.createdBy === HAMMERTECH_SYNC_CREATOR && !pointedAt.has(key.id),
    )
    .map((key) => key.id);

  const [strayEmployee, strayTpc] = await Promise.all([
    unmatchedIgIds.length
      ? readEmployeeKeys({ _id: { $in: objectIds(unmatchedIgIds) } })
      : [],
    unpointedHtKeys.length
      ? readTpcKeys({
          ig_id: { $in: objectIds(unpointedHtKeys) },
          user: { $ne: user },
        })
      : [],
  ]);

  return matchAccessKeys(
    {
      id: workerId,
      hammertechId: tpc.hammertech_id ?? null,
      organization: tpc.organization ?? null,
    },
    [...tpcKeys, ...strayTpc],
    [...employeeKeys, ...strayEmployee],
  );
}

async function readTpcAssignments(filter: Record<string, unknown>) {
  const rows = await tpcDatabaseModel('Assignment')
    .find(filter)
    .select(TPC_ASSIGNMENT_FIELDS)
    .sort({ lastModifiedDate: -1 })
    .lean<(Record<string, unknown> & { _id: Types.ObjectId })[]>()
    .exec();
  return rows.map(tpcAssignmentInput);
}

const EMPLOYEE_ASSIGNMENT_FIELDS = {
  kind: 1,
  user: 1,
  site: 1,
  employer: 1,
  organization: 1,
  role: 1,
  status: 1,
  parentStatus: 1,
  createdBy: 1,
} as const;

async function readEmployeeAssignments(filter: Record<string, unknown>) {
  const rows = await employeeDatabaseModel('Assignment')
    .find(filter)
    .select(EMPLOYEE_ASSIGNMENT_FIELDS)
    .sort({ updatedAt: -1, createdAt: -1 })
    .lean<AssignmentDoc[]>()
    .exec();
  return rows.map((row): EmployeeAssignmentInput => ({
    id: row._id.toString(),
    kind: row.kind,
    // Mixed in production: ObjectId, string or an embedded user.
    user: userIdOf(row.user),
    site: row.site ? String(row.site) : null,
    employer: row.employer ? String(row.employer) : null,
    organization: String(row.organization),
    role: row.role ?? null,
    status: row.status,
    parentStatus: row.parentStatus,
    createdBy: row.createdBy ?? null,
  }));
}

const SITE_FIELDS = {
  name: 1,
  alternateName: 1,
  status: 1,
  organization: 1,
} as const;

interface SiteRow {
  _id: Types.ObjectId;
  name: string;
  alternateName?: string | null;
  status?: boolean | null;
  organization: Types.ObjectId;
}

const siteMap = (rows: SiteRow[]) =>
  new Map(
    rows.map((row): [string, SiteInfo] => [
      row._id.toString(),
      {
        name: row.name,
        alternateName: row.alternateName || null,
        status: row.status ?? null,
        organization: String(row.organization),
      },
    ]),
  );

const validIds = (ids: string[]) => ids.filter(isObjectId);

/** dtvd_employee.sites by `_id`, in one `$in` query. */
async function readEmployeeSites(ids: string[]) {
  return siteMap(
    await employeeDatabaseModel('Site')
      .find({ _id: { $in: validIds(ids) } })
      .select(SITE_FIELDS)
      .lean<SiteRow[]>()
      .exec(),
  );
}

/** dtvd_employee.employers `_id` → name, in one `$in` query. */
async function readEmployerNames(ids: string[]) {
  const employers = await employersById(ids);
  return new Map([...employers].map(([id, row]) => [id, row.name]));
}

const present = (ids: (string | null)[]) => [
  ...new Set(ids.filter((id): id is string => !!id)),
];

/**
 * The worker's TPC assignments vs their employee assignments. Before
 * reporting a record as missing on either side it's looked up again
 * without the worker filter, so one found under another worker shows as
 * OUT_OF_DATE (worker differs). Sites and employers referenced on either
 * side are each loaded in one query. Throws if any read fails.
 */
export async function checkWorkerAssignments(
  workerId: string,
): Promise<AssignmentSyncReport> {
  const [tpc, employee] = await Promise.all([
    readTpcAssignments({ worker: workerId }),
    readEmployeeAssignments({
      ...assignedTo([workerId]),
      kind: { $in: WORKER_ASSIGNMENT_KINDS },
    }),
  ]);

  const employeeIds = new Set(employee.map((row) => row.id));
  const pointedAt = new Set(tpc.map((row) => row.igId));
  const unmatchedIgIds = present(
    tpc.map((row) =>
      row.igId && !employeeIds.has(row.igId) ? row.igId : null,
    ),
  );
  const unpointedHt = employee
    .filter(
      (row) =>
        row.createdBy === HAMMERTECH_SYNC_CREATOR && !pointedAt.has(row.id),
    )
    .map((row) => row.id);

  const [strayEmployee, strayTpc] = await Promise.all([
    unmatchedIgIds.length
      ? readEmployeeAssignments({ _id: { $in: objectIds(unmatchedIgIds) } })
      : [],
    unpointedHt.length
      ? readTpcAssignments({
          ig_id: { $in: unpointedHt },
          worker: { $ne: workerId },
        })
      : [],
  ]);
  const allTpc = [...tpc, ...strayTpc];
  const allEmployee = [...employee, ...strayEmployee];

  const siteIds = present([
    ...allTpc.map((row) => row.project),
    ...allEmployee.map((row) => row.site),
  ]);
  const employerIds = present([
    ...allTpc.map((row) => row.employer),
    ...allEmployee.map((row) => row.employer),
  ]);
  const [employeeSites, employers] = await Promise.all([
    siteIds.length ? readEmployeeSites(siteIds) : new Map<string, SiteInfo>(),
    employerIds.length
      ? readEmployerNames(employerIds)
      : new Map<string, string>(),
  ]);

  return matchAssignments(workerId, allTpc, allEmployee, {
    employeeSites,
    employers,
  });
}
