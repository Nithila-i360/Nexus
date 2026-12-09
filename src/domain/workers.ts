import 'server-only';
import { cache } from 'react';
import { Types } from 'mongoose';
import {
  employeeDatabaseModel,
  type AccessKeyDoc,
  type AssignmentDoc,
  type UserDoc,
} from '@/domain/database/models/employee';
import { tpcDatabaseModel } from '@/domain/database/models/third-party-connector';
import { isObjectId } from '@/domain/database/ids';
import {
  ACCESS_KEY_FIELDS,
  accessKeyDisplayStatus,
  type AccessKeyDisplayStatus,
  type AccessKeyRow,
} from '@/domain/access-keys';
import { paginate } from '@/server/pagination/paginate';
import { EMPTY_PAGE, PAGE_SIZE, type Page } from '@/lib/pagination/page';

/**
 * `users.type` of a worker; anything else is a visitor (`type: "VISITOR"`).
 * The worker detail page treats a visitor id as not found. The org worker
 * list and counts include visitors, split by the `type` filter below.
 */
export const WORKER_TYPE = 'USER';

/** The org worker list's people filter (`?type=`); `all` includes visitors. */
export type PeopleType = 'all' | 'workers' | 'visitors';

export const peopleType = (value: string): PeopleType =>
  value === 'workers' || value === 'visitors' ? value : 'all';

const PEOPLE_TYPE_FILTERS: Record<PeopleType, Record<string, unknown>> = {
  all: {},
  workers: { type: WORKER_TYPE },
  visitors: { type: { $ne: WORKER_TYPE } },
};

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * `assignments.user` is Mixed in production: an ObjectId, a bare string or an
 * embedded user snapshot (see the Assignment schema). Mixed fields aren't
 * cast, so every variant is matched explicitly.
 */
export function assignedTo(userIds: string[]) {
  const oids = userIds.map((id) => new Types.ObjectId(id));
  return {
    $or: [
      { user: { $in: [...oids, ...userIds] } },
      { 'user._id': { $in: oids } },
    ],
  };
}

/**
 * `assignments.user`/`userstates.user`'s Mixed variance (see assignedTo's
 * own comment) in one place — reused by gate-sync.ts's ACL resolution,
 * which reads the same Mixed-typed field via a `.distinct('user')` call.
 */
export function userIdOf(value: unknown): string | null {
  if (value instanceof Types.ObjectId) return value.toString();
  if (typeof value === 'string') return isObjectId(value) ? value : null;
  if (value && typeof value === 'object' && '_id' in value)
    return userIdOf((value as { _id: unknown })._id);
  return null;
}

/** Newest assignment per user, newest first in `rows`. */
function newestByUser(rows: AssignmentDoc[]) {
  const byUser = new Map<string, AssignmentDoc>();
  for (const row of rows) {
    const id = userIdOf(row.user);
    if (id && !byUser.has(id)) byUser.set(id, row);
  }
  return byUser;
}

export async function employersById(ids: unknown[]) {
  const unique = [...new Set(ids.map(String).filter(isObjectId))];
  const rows = unique.length
    ? await employeeDatabaseModel('Employer')
        .find({ _id: { $in: unique } })
        .lean()
        .exec()
    : [];
  return new Map(rows.map((row) => [row._id.toString(), row]));
}

/** One row of the org workers table; plain values, since it's sent to the client. */
export interface OrgWorkerRow {
  id: string;
  fullName: string;
  employer: string;
  jobTitle: string;
  active: boolean;
  /** Visitors have no profile page, so their name isn't a link. */
  visitor: boolean;
  createdAt: string | null;
}

const isoOf = (value: Date | null | undefined) =>
  value ? value.toISOString() : null;

/**
 * One page of an org's workers (up to 7691 per org in QA), filtered by the
 * URL's search/status/employer params, oldest first. Employer and job title
 * come from each worker's newest assignment in the org.
 */
export const listWorkers = cache(
  async (
    orgId: string,
    cursor: string | null,
    query: string,
    status: string,
    employerId: string,
    type: PeopleType,
  ): Promise<Page<OrgWorkerRow> | null> => {
    if (!isObjectId(orgId)) return null;
    const search = escapeRegex(query.trim().slice(0, 120));
    const filters: Record<string, unknown>[] = [
      { organization: orgId, ...PEOPLE_TYPE_FILTERS[type] },
    ];
    if (search)
      filters.push({
        $or: ['fullName', 'employeeID'].map((field) => ({
          [field]: { $regex: search, $options: 'i' },
        })),
      });
    if (status === 'active') filters.push({ status: 'ACTIVE' });
    else if (status === 'inactive') filters.push({ status: { $ne: 'ACTIVE' } });
    if (isObjectId(employerId)) {
      const users = await employeeDatabaseModel('Assignment')
        .find({ organization: orgId, employer: employerId })
        .distinct('user')
        .exec();
      // Sorted: the cursor is signed over the filter, and `distinct` doesn't
      // promise an order, so an unsorted list could reset paging to page 1.
      filters.push({
        _id: {
          $in: users
            .map(userIdOf)
            .filter((id) => id !== null)
            .sort(),
        },
      });
    }

    const page = await paginate<UserDoc>(employeeDatabaseModel('User'), {
      name: 'org-workers',
      filter: { $and: filters },
      sort: { field: '_id', dir: 1 },
      cursor,
      limit: PAGE_SIZE,
    });
    const ids = page.items.map((user) => user._id.toString());
    const assignments = ids.length
      ? await employeeDatabaseModel('Assignment')
          .find({ organization: orgId, ...assignedTo(ids) })
          .sort({ updatedAt: -1, createdAt: -1 })
          .lean()
          .exec()
      : [];
    const newest = newestByUser(assignments);
    const employers = await employersById(
      [...newest.values()].map((row) => row.employer),
    );
    const items = page.items.map((user): OrgWorkerRow => {
      const id = user._id.toString();
      const assignment = newest.get(id);
      return {
        id,
        fullName: user.fullName,
        employer: employers.get(String(assignment?.employer))?.name ?? '—',
        jobTitle: assignment?.role || '—',
        active: user.status.toUpperCase() === 'ACTIVE',
        visitor: user.type !== WORKER_TYPE,
        createdAt: isoOf(user.createdAt),
      };
    });
    return { ...page, items };
  },
);

/** Employer filter options for an org: each employer with its distinct worker count. */
export const listEmployerFacets = cache(async (orgId: string) => {
  if (!isObjectId(orgId)) return [];
  const facets = await employeeDatabaseModel('Assignment')
    .aggregate<{ _id: unknown; count: number }>([
      { $match: { organization: new Types.ObjectId(orgId) } },
      { $group: { _id: { employer: '$employer', user: '$user' } } },
      { $group: { _id: '$_id.employer', count: { $sum: 1 } } },
    ])
    .exec();
  const employers = await employersById(facets.map((facet) => facet._id));
  return facets
    .flatMap((facet) => {
      const id = String(facet._id);
      return isObjectId(id)
        ? [
            {
              id,
              name: employers.get(id)?.name ?? 'Unnamed employer',
              count: facet.count,
            },
          ]
        : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
});

export interface StatusCounts {
  total: number;
  active: number;
  inactive: number;
}

/** Status counts for an org's users, for everyone and split into workers and visitors. */
export const countWorkersByStatus = cache(
  async (orgId: string): Promise<Record<PeopleType, StatusCounts>> => {
    const empty = () => ({ total: 0, active: 0, inactive: 0 });
    const counts = { all: empty(), workers: empty(), visitors: empty() };
    if (!isObjectId(orgId)) return counts;
    const facets = await employeeDatabaseModel('User')
      .aggregate<{ _id: { status: unknown; type: unknown }; count: number }>([
        { $match: { organization: new Types.ObjectId(orgId) } },
        {
          $group: {
            _id: { status: '$status', type: '$type' },
            count: { $sum: 1 },
          },
        },
      ])
      .exec();
    for (const { _id, count } of facets) {
      const key =
        String(_id.status).toUpperCase() === 'ACTIVE' ? 'active' : 'inactive';
      const group = _id.type === WORKER_TYPE ? 'workers' : 'visitors';
      for (const bucket of [counts.all, counts[group]]) {
        bucket[key] += count;
        bucket.total += count;
      }
    }
    return counts;
  },
);

/** Scoped by its org, so a worker id under the wrong org in the URL is `null`. */
export const getWorker = cache(async (orgId: string, workerId: string) =>
  isObjectId(orgId) && isObjectId(workerId)
    ? employeeDatabaseModel('User')
        .findOne({ _id: workerId, organization: orgId })
        .lean()
        .exec()
    : null,
);

/**
 * A worker's TPC record, if any. `ig_id` and `organization` are strings in
 * TPC, so the route params match them as-is. Called for every worker (one
 * indexed lookup): a TPC record is one of the two HammerTech signals.
 */
export const findTpcWorkerByIgId = cache(
  async (orgId: string, workerId: string) =>
    isObjectId(orgId) && isObjectId(workerId)
      ? tpcDatabaseModel('Worker')
          .findOne({ ig_id: workerId, organization: orgId })
          .lean()
          .exec()
      : null,
);

/** One access key row as sent to the client: display values only. */
export interface AccessKeyListRow {
  id: string;
  kind: string;
  legibleKey: string | null;
  signature: string | null;
  status: AccessKeyDisplayStatus;
  rawStatus: string | null;
  availableFrom: string | null;
  availableTo: string | null;
  createdBy: string | null;
  createdAt: string | null;
  /** FINGER_PRINT only: when it was enrolled (never the encoding). */
  fingerprintEnrolledAt: string | null;
}

/**
 * One page of a worker's access keys, newest first. Only the fields in
 * ACCESS_KEY_FIELDS are selected — never the QR or fingerprint secrets.
 * Soft-deleted keys (`deleted: true`) are left out.
 */
export const listAccessKeysByUser = cache(
  async (
    orgId: string,
    workerId: string,
    cursor: string | null,
  ): Promise<Page<AccessKeyListRow>> => {
    if (!isObjectId(orgId) || !isObjectId(workerId)) return EMPTY_PAGE;
    // `paginate()` reads whole docs, so it gets a model whose `find()` is
    // already limited to ACCESS_KEY_FIELDS: the secrets are never read.
    const model = employeeDatabaseModel('AccessKey');
    const projected = {
      find: (filter: Record<string, unknown>) =>
        model.find(filter).select(ACCESS_KEY_FIELDS),
    } as unknown as typeof model;
    const page = await paginate<AccessKeyDoc>(projected, {
      name: 'worker-access-keys',
      filter: {
        user: new Types.ObjectId(workerId),
        organization: new Types.ObjectId(orgId),
        deleted: { $ne: true },
      },
      sort: { field: '_id', dir: -1 },
      cursor,
      limit: PAGE_SIZE,
    });
    const now = new Date();
    const items = (page.items as AccessKeyRow[]).map(
      (key): AccessKeyListRow => ({
        id: key._id.toString(),
        kind: key.kind,
        legibleKey: key.legibleKey ?? null,
        signature: key.signature ?? null,
        status: accessKeyDisplayStatus(key, now),
        rawStatus: key.status ?? null,
        availableFrom: key.availableFrom ?? null,
        availableTo: key.availableTo ?? null,
        createdBy: key.createdBy ?? null,
        createdAt: isoOf(key.createdAt),
        fingerprintEnrolledAt: isoOf(key.fingerPrintData?.createdAt),
      }),
    );
    return { ...page, items };
  },
);

/** Employer, job role and site names for assignment rows, one `$in` query each. */
async function withAssignmentNames(rows: AssignmentDoc[]) {
  const ids = (field: 'jobRole' | 'site') => [
    ...new Set(rows.map((row) => String(row[field])).filter(isObjectId)),
  ];
  const [employers, jobRoles, sites] = await Promise.all([
    employersById(rows.map((row) => row.employer)),
    employeeDatabaseModel('JobRole')
      .find({ _id: { $in: ids('jobRole') } })
      .lean()
      .exec(),
    // dtvd_employee's site mirror; its ids match dtvd_core sites (876/876 in QA).
    employeeDatabaseModel('Site')
      .find({ _id: { $in: ids('site') } })
      .lean()
      .exec(),
  ]);
  const jobRoleNames = new Map(jobRoles.map((r) => [r._id.toString(), r.name]));
  const siteNames = new Map(sites.map((s) => [s._id.toString(), s.name]));
  return rows.map((assignment) => ({
    assignment,
    employer: employers.get(String(assignment.employer)) ?? null,
    jobRole: jobRoleNames.get(String(assignment.jobRole)) ?? '—',
    site: assignment.site
      ? {
          id: assignment.site.toString(),
          name: siteNames.get(assignment.site.toString()) ?? 'Unnamed site',
        }
      : null,
  }));
}

/**
 * Every assignment of a worker in the org, newest first, with employer, job
 * role and site resolved. For the page's summaries (employer card, the
 * actions project filter); the Projects table pages with listAssignmentsPage.
 */
export const listAssignments = cache(
  async (orgId: string, workerId: string) => {
    if (!isObjectId(orgId) || !isObjectId(workerId)) return [];
    const rows = await employeeDatabaseModel('Assignment')
      .find({ organization: orgId, ...assignedTo([workerId]) })
      .sort({ updatedAt: -1, createdAt: -1 })
      .lean()
      .exec();
    return withAssignmentNames(rows);
  },
);

/** One row of the worker's Projects table; plain values, since it's sent to the client. */
export interface WorkerAssignmentRow {
  id: string;
  site: { id: string; name: string } | null;
  kind: string;
  role: string | null;
  jobRole: string;
  employer: string | null;
  createdAt: string | null;
}

/** One page of a worker's assignments in the org, newest first. */
export const listAssignmentsPage = cache(
  async (
    orgId: string,
    workerId: string,
    cursor: string | null,
  ): Promise<Page<WorkerAssignmentRow>> => {
    if (!isObjectId(orgId) || !isObjectId(workerId)) return EMPTY_PAGE;
    const page = await paginate<AssignmentDoc>(
      employeeDatabaseModel('Assignment'),
      {
        name: 'worker-assignments',
        filter: { organization: orgId, ...assignedTo([workerId]) },
        sort: { field: '_id', dir: -1 },
        cursor,
        limit: PAGE_SIZE,
      },
    );
    const named = await withAssignmentNames(page.items);
    const items = named.map(
      ({ assignment, employer, jobRole, site }): WorkerAssignmentRow => ({
        id: assignment._id.toString(),
        site,
        kind: assignment.kind,
        role: assignment.role ?? null,
        jobRole,
        employer: employer?.name ?? null,
        createdAt: isoOf(assignment.createdAt),
      }),
    );
    return { ...page, items };
  },
);

/** Earliest and latest `userstates` rows for a worker (the collection is ~631k rows, so two indexed limit-1 reads). */
export const getUserStateBounds = cache(
  async (orgId: string, workerId: string) => {
    if (!isObjectId(orgId) || !isObjectId(workerId))
      return { earliest: null, latest: null };
    const filter = { organization: orgId, user: workerId };
    const model = employeeDatabaseModel('UserState');
    const [earliest, latest] = await Promise.all([
      model.findOne(filter).sort({ createdAt: 1 }).lean().exec(),
      model.findOne(filter).sort({ createdAt: -1 }).lean().exec(),
    ]);
    return { earliest, latest };
  },
);

/**
 * Ids of every user with an assignment at this site, sorted: the cursor is
 * signed over the filter, and `distinct` doesn't promise an order.
 */
const siteWorkerIds = cache(async (siteId: string) => {
  if (!isObjectId(siteId)) return [];
  const users = await employeeDatabaseModel('Assignment')
    .find({ site: siteId })
    .distinct('user')
    .exec();
  return [...new Set(users.map(userIdOf).filter((id) => id !== null))].sort();
});

// Visitors are left out of the site list and counts for now.
const siteWorkersFilter = (ids: string[]) => ({
  _id: { $in: ids },
  type: WORKER_TYPE,
});

/** Total/active/inactive workers assigned to this site, for the summary card. */
export const getSiteWorkerCounts = cache(async (siteId: string) => {
  const ids = await siteWorkerIds(siteId);
  if (!ids.length) return { total: 0, active: 0, inactive: 0 };
  const model = employeeDatabaseModel('User');
  const [total, active] = await Promise.all([
    model.countDocuments(siteWorkersFilter(ids)).exec(),
    model
      .countDocuments({ ...siteWorkersFilter(ids), status: 'ACTIVE' })
      .exec(),
  ]);
  return { total, active, inactive: total - active };
});

/** One row of the site page's worker list; plain values, sent to the client. */
export interface SiteWorkerRow {
  id: string;
  name: string;
  employer: string;
  active: boolean;
}

/**
 * One page of the workers (no visitors) assigned to this site, oldest first. The employer
 * comes from each person's newest assignment at the site.
 */
export const listSiteWorkers = cache(
  async (
    siteId: string,
    cursor: string | null,
  ): Promise<Page<SiteWorkerRow>> => {
    const ids = await siteWorkerIds(siteId);
    if (!ids.length) return EMPTY_PAGE;
    const page = await paginate<UserDoc>(employeeDatabaseModel('User'), {
      name: 'site-workers',
      filter: siteWorkersFilter(ids),
      sort: { field: '_id', dir: 1 },
      cursor,
      limit: PAGE_SIZE,
    });
    const pageIds = page.items.map((user) => user._id.toString());
    const assignments = pageIds.length
      ? await employeeDatabaseModel('Assignment')
          .find({ site: siteId, ...assignedTo(pageIds) })
          .sort({ updatedAt: -1, createdAt: -1 })
          .lean()
          .exec()
      : [];
    const newest = newestByUser(assignments);
    const employers = await employersById(
      [...newest.values()].map((row) => row.employer),
    );
    const items = page.items.map((user): SiteWorkerRow => {
      const id = user._id.toString();
      return {
        id,
        name: user.fullName,
        employer: employers.get(String(newest.get(id)?.employer))?.name ?? '—',
        active: user.status.toUpperCase() === 'ACTIVE',
      };
    });
    return { ...page, items };
  },
);

/**
 * Batched `userstates` lookup for the device sync-status feature: one
 * `userstates` query for however many workers are in an expected set,
 * instead of two queries (earliest+latest) per worker. `top: true` is
 * confirmed live-equivalent to "latest by createdAt". Workers with no
 * resolvable row are simply absent from the returned map.
 */
export const getLatestSyncKeys = cache(
  async (
    organisationId: string,
    workerIds: string[],
  ): Promise<Map<string, string>> => {
    const canonicalIds = workerIds.filter(isObjectId);
    if (!canonicalIds.length) return new Map();
    const rows = await employeeDatabaseModel('UserState')
      .find({
        organization: organisationId,
        user: { $in: canonicalIds },
        top: true,
      })
      .lean()
      .exec();
    const result = new Map<string, string>();
    for (const raw of rows) {
      const workerId = userIdOf(raw.user);
      if (workerId) result.set(workerId, raw._id.toString());
    }
    return result;
  },
);
