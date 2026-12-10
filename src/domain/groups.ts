import 'server-only';
import { cache } from 'react';
import { Types } from 'mongoose';
import { coreDatabaseModel } from '@/domain/database/models/core';
import {
  employeeDatabaseModel,
  type EmployeeGroupDoc,
  type UserGroupDoc,
} from '@/domain/database/models/employee';
import { isObjectId } from '@/domain/database/ids';
import { idString } from '@/domain/database/normalize';
import {
  EMPTY_PAGE,
  keysetPage,
  PAGE_SIZE,
  type KeysetPage,
} from '@/domain/database/cursor';
import { WORKER_TYPE } from '@/domain/workers';

/**
 * ACL/User Groups reads.
 *
 * Group *definitions* are read from `dtvd_employee.groups` — the employee
 * service's copy of the core row (same `_id`), which is what the employee
 * service actually holds. `dtvd_core.groups` remains the sync source of truth
 * (see `domain/group-sync`). Membership lives in
 * `dtvd_employee.usergroups`, and each membership row carries a `kind`
 * (`USER`, `VISITOR`, …). The member UI filters by whichever kinds the
 * group's rows actually contain, read from the database at request time.
 * This module only reads.
 */

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A group row as sent to the client; plain values only. */
export interface GroupRow {
  id: string;
  name: string;
  kind: string;
  include: string;
  key: string | null;
  description: string | null;
  organizationId: string;
  organizationName: string;
  /** Total membership rows, across every `usergroups.kind` value. */
  memberCount: number;
}

export type GroupDetail = GroupRow & {
  createdAt: string | null;
  updatedAt: string | null;
};

/** One row of a group's member table. */
export interface GroupMemberRow {
  id: string;
  userId: string | null;
  fullName: string;
  status: string | null;
  employeeID: string | null;
  kind: string;
  createdAt: string | null;
}

/** A group as shown on a worker's profile. */
export interface WorkerGroupRow {
  id: string;
  name: string;
  kind: string;
  include: string;
  key: string | null;
  organizationId: string;
  organizationName: string;
  /** Raw `usergroups.kind` values linking this worker to the group. */
  membershipKinds: string[];
}

/** A worker search hit for the "find groups by worker" lookup. */
export interface GroupWorkerOption {
  id: string;
  fullName: string;
  employeeID: string | null;
  status: string;
  organizationId: string;
  organizationName: string;
}

/** One organisation bucket for the group list's category filter. */
export interface GroupOrganisationFacet {
  id: string;
  name: string;
  count: number;
}

/** One `usergroups.kind` value present on a group, with how many rows use it. */
export interface GroupMemberKindFacet {
  kind: string;
  count: number;
}

const isoOf = (value: Date | string | null | undefined) =>
  value instanceof Date
    ? value.toISOString()
    : typeof value === 'string'
      ? value
      : null;

/** Organisation `_id` → `name`, one query for a whole page of groups. */
async function organisationNames(ids: string[]) {
  const unique = [...new Set(ids.filter(isObjectId))];
  if (!unique.length) return new Map<string, string>();
  const rows = await coreDatabaseModel('Organisation')
    .find({ _id: { $in: unique } })
    .select('name')
    .lean()
    .exec();
  return new Map(rows.map((row) => [row._id.toString(), row.name]));
}

/** Total membership counts for a page of groups, one aggregation per page. */
async function memberCounts(groupIds: string[]) {
  const ids = groupIds.filter(isObjectId).map((id) => new Types.ObjectId(id));
  if (!ids.length) return new Map<string, number>();
  const rows = await employeeDatabaseModel('UserGroup')
    .aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { group: { $in: ids } } },
      { $group: { _id: '$group', count: { $sum: 1 } } },
    ])
    .exec();
  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}

function toRow(
  group: EmployeeGroupDoc,
  organizationName: string,
  memberCount: number,
): GroupRow {
  return {
    id: group._id.toString(),
    name: group.name,
    kind: group.kind,
    include: group.include,
    key: group.key ?? null,
    description: group.description ?? null,
    organizationId: group.organization?.toString() ?? '',
    organizationName,
    memberCount,
  };
}

/**
 * One page of ACL groups, sorted by name. `orgId === 'all'` lists every
 * organisation; `query` filters the group name. The cursor scope includes
 * both, so a token from one filter can't be replayed on another.
 */
export const listGroupsPage = cache(
  async (
    orgId: string,
    cursor: string | null,
    query: string,
  ): Promise<KeysetPage<GroupRow>> => {
    const scoped = orgId !== 'all';
    if (scoped && !isObjectId(orgId)) return EMPTY_PAGE;

    const search = escapeRegex(query.trim().slice(0, 120));
    const filters: Record<string, unknown>[] = [];
    if (scoped) filters.push({ organization: orgId });
    if (search) filters.push({ name: { $regex: search, $options: 'i' } });

    const page = await keysetPage<EmployeeGroupDoc>(
      employeeDatabaseModel('Group'),
      filters.length ? { $and: filters } : {},
      {
        field: 'name',
        scope: `groups:${scoped ? orgId : 'all'}:${search}`,
        cursor,
        limit: PAGE_SIZE,
      },
    );

    const [names, counts] = await Promise.all([
      organisationNames(
        page.items.map((group) => group.organization?.toString() ?? ''),
      ),
      memberCounts(page.items.map((group) => group._id.toString())),
    ]);

    return {
      ...page,
      items: page.items.map((group) =>
        toRow(
          group,
          names.get(group.organization?.toString() ?? '') ?? '—',
          counts.get(group._id.toString()) ?? 0,
        ),
      ),
    };
  },
);

/** Every organisation that owns groups, with its group count. */
export const groupOrganisationFacets = cache(
  async (): Promise<GroupOrganisationFacet[]> => {
    const rows = await employeeDatabaseModel('Group')
      .aggregate<{ _id: Types.ObjectId; count: number }>([
        { $group: { _id: '$organization', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ])
      .exec();
    const names = await organisationNames(
      rows.map((row) => row._id?.toString() ?? ''),
    );
    return rows
      .filter((row) => row._id)
      .map((row) => ({
        id: row._id.toString(),
        name: names.get(row._id.toString()) ?? '—',
        count: row.count,
      }));
  },
);

/** One group, scoped to its org so a wrong-org id in the URL is `null`. */
export const getGroupDetail = cache(
  async (
    orgId: string,
    groupId: string,
  ): Promise<GroupDetail | null> => {
    if (!isObjectId(orgId) || !isObjectId(groupId)) return null;
    const group = await employeeDatabaseModel('Group')
      .findOne({ _id: groupId, organization: orgId })
      .lean()
      .exec();
    if (!group) return null;

    const [names, counts] = await Promise.all([
      organisationNames([orgId]),
      memberCounts([groupId]),
    ]);

    return {
      ...toRow(group, names.get(orgId) ?? '—', counts.get(groupId) ?? 0),
      createdAt: isoOf(group.createdAt),
      updatedAt: isoOf(group.updatedAt),
    };
  },
);

/**
 * The `usergroups.kind` values actually present on one group, with counts.
 * Drives the member-kind dropdown so the options are the real data values —
 * nothing is hardcoded.
 */
export const groupMemberKindFacets = cache(
  async (groupId: string): Promise<GroupMemberKindFacet[]> => {
    if (!isObjectId(groupId)) return [];
    const rows = await employeeDatabaseModel('UserGroup')
      .aggregate<{ _id: string | null; count: number }>([
        { $match: { group: new Types.ObjectId(groupId) } },
        { $group: { _id: '$kind', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ])
      .exec();
    return rows
      .filter(
        (row): row is { _id: string; count: number } =>
          typeof row._id === 'string' && row._id.length > 0,
      )
      .map((row) => ({ kind: row._id, count: row.count }));
  },
);

/**
 * One page of a group's memberships. `kind` filters to one `usergroups.kind`
 * value; `null` shows every kind. The page sorts on `_id` because
 * `usergroups.fullName` is a denormalized snapshot that may be missing on
 * older rows.
 */
export const listGroupMembersPage = cache(
  async (
    groupId: string,
    cursor: string | null,
    kind: string | null,
  ): Promise<KeysetPage<GroupMemberRow>> => {
    if (!isObjectId(groupId)) return EMPTY_PAGE;

    const memberKind = kind?.trim().slice(0, 60) || null;
    const page = await keysetPage<UserGroupDoc>(
      employeeDatabaseModel('UserGroup'),
      memberKind ? { group: groupId, kind: memberKind } : { group: groupId },
      {
        field: '_id',
        scope: `group-members:${groupId}:${memberKind ?? 'all'}`,
        cursor,
        limit: PAGE_SIZE,
      },
    );

    const userIds = [
      ...new Set(
        page.items
          .map((row) => idString(row.user))
          .filter((id): id is string => !!id),
      ),
    ];
    const users = userIds.length
      ? await employeeDatabaseModel('User')
          .find({ _id: { $in: userIds } })
          .select('fullName status employeeID')
          .lean()
          .exec()
      : [];
    const byId = new Map(users.map((user) => [user._id.toString(), user]));

    return {
      ...page,
      items: page.items.map((row): GroupMemberRow => {
        const userId = idString(row.user);
        const user = userId ? byId.get(userId) : undefined;
        return {
          id: row._id.toString(),
          userId: userId ?? null,
          // The membership row's snapshot is the fallback for missing users.
          fullName: user?.fullName ?? row.fullName ?? 'Unnamed worker',
          status: user?.status ?? null,
          employeeID: user?.employeeID ?? null,
          kind: row.kind,
          createdAt: isoOf(row.createdAt),
        };
      }),
    };
  },
);

/**
 * A worker's group memberships, resolved to the employee group copy.
 * A worker normally has a handful, so this is unpaginated.
 */
export const listGroupsForWorker = cache(
  async (workerId: string): Promise<WorkerGroupRow[]> => {
    if (!isObjectId(workerId)) return [];

    const memberships = await employeeDatabaseModel('UserGroup')
      .find({ user: workerId })
      .select('group kind')
      .lean()
      .exec();

    // One row per membership; a worker can link to the same group more than
    // once (e.g. USER + VISITOR), so collect every kind per group.
    const kindsByGroup = new Map<string, Set<string>>();
    for (const membership of memberships) {
      const groupId = idString(membership.group);
      if (!groupId) continue;
      const kinds = kindsByGroup.get(groupId) ?? new Set<string>();
      kinds.add(membership.kind);
      kindsByGroup.set(groupId, kinds);
    }
    const groupIds = [...kindsByGroup.keys()];
    if (!groupIds.length) return [];

    const groups = await employeeDatabaseModel('Group')
      .find({ _id: { $in: groupIds } })
      .sort({ name: 1, _id: 1 })
      .lean()
      .exec();
    const names = await organisationNames(
      groups.map((group) => group.organization?.toString() ?? ''),
    );

    return groups.map((group): WorkerGroupRow => ({
      id: group._id.toString(),
      name: group.name,
      kind: group.kind,
      include: group.include,
      key: group.key ?? null,
      organizationId: group.organization?.toString() ?? '',
      organizationName:
        names.get(group.organization?.toString() ?? '') ?? '—',
      membershipKinds: [...(kindsByGroup.get(group._id.toString()) ?? [])].sort(),
    }));
  },
);

/**
 * Worker lookup for "find groups by worker": an exact worker id, or a name /
 * employee-ID search capped at 10 so the user can pick the right person.
 * `orgId === 'all'` searches every organisation; any other value must be a
 * valid org id.
 */
export const searchWorkersForGroups = cache(
  async (orgId: string, query: string): Promise<GroupWorkerOption[]> => {
    const scoped = orgId !== 'all';
    if (scoped && !isObjectId(orgId)) return [];

    const trimmed = query.trim().slice(0, 120);
    if (!trimmed) return [];

    const filter: Record<string, unknown> = { type: WORKER_TYPE };
    if (scoped) filter.organization = orgId;
    if (isObjectId(trimmed)) {
      filter._id = trimmed;
    } else {
      const search = escapeRegex(trimmed);
      filter.$or = ['fullName', 'employeeID'].map((field) => ({
        [field]: { $regex: search, $options: 'i' },
      }));
    }

    const rows = await employeeDatabaseModel('User')
      .find(filter)
      .select('fullName employeeID status organization')
      .sort({ fullName: 1, _id: 1 })
      .limit(10)
      .lean()
      .exec();
    const names = await organisationNames(
      rows.map((row) => row.organization?.toString() ?? ''),
    );

    return rows.map((row) => {
      const organizationId = row.organization?.toString() ?? '';
      return {
        id: row._id.toString(),
        fullName: row.fullName,
        employeeID: row.employeeID ?? null,
        status: row.status,
        organizationId,
        organizationName: names.get(organizationId) ?? '—',
      };
    });
  },
);
