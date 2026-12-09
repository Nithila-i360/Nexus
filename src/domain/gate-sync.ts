import 'server-only';
import {
  coreDatabaseModel,
  type PairAclEntryDoc,
} from '@/domain/database/models/core';
import { employeeDatabaseModel } from '@/domain/database/models/employee';
import { idString } from '@/domain/database/normalize';
import { userIdOf } from '@/domain/workers';
import { isObjectId } from '@/domain/database/ids';
import type { ResolvedEntry } from '@/domain/device-sync-report';

export interface ExpectedWorker {
  workerId: string;
  fullName: string;
}

/** Whether an ACL entry applies to `side` — `allowOnlyEntry`/`allowOnlyExit`
 *  are the only fields used for side-scoping (`restrictOnlyEntry`/
 *  `restrictOnlyExit`'s real semantics weren't confirmed during design, so
 *  they're deliberately not used here). */
function appliesToSide(
  entry: PairAclEntryDoc,
  side: 'entry' | 'exit',
): boolean {
  if (entry.allowOnlyEntry) return side === 'entry';
  if (entry.allowOnlyExit) return side === 'exit';
  return true;
}

interface AclGroup {
  id: string;
  name: string;
  kind: string;
  include: string;
}

/**
 * Pure ACL -> expected-worker-id resolution. Takes already-resolved group
 * docs and group memberships so it's testable without a database — the
 * DB-backed lookups live in `resolveAclContext` below.
 */
export function resolveExpectedWorkerIds(
  acl: PairAclEntryDoc[],
  side: 'entry' | 'exit',
  groupsById: Map<string, AclGroup>,
  groupMemberIds: Map<string, string[]>,
  siteWorkerIds: string[],
): string[] {
  const membersOf = (groupId: string): string[] => {
    const group = groupsById.get(groupId);
    if (!group) return [];
    return group.include === 'ALL'
      ? siteWorkerIds
      : (groupMemberIds.get(groupId) ?? []);
  };

  const included = new Set<string>();
  for (const entry of acl) {
    if (
      !entry.active ||
      entry.kind !== 'WHITELIST' ||
      !appliesToSide(entry, side)
    )
      continue;
    for (const workerId of membersOf(entry.group.toString()))
      included.add(workerId);
  }
  for (const entry of acl) {
    if (
      !entry.active ||
      entry.kind !== 'BLACKLIST' ||
      !appliesToSide(entry, side)
    )
      continue;
    for (const workerId of membersOf(entry.group.toString()))
      included.delete(workerId);
  }
  return [...included];
}

interface AclContext {
  groupsById: Map<string, AclGroup>;
  groupMemberIds: Map<string, string[]>;
  siteWorkerIds: string[];
  namesByWorkerId: Map<string, string>;
}

/**
 * The DB reads behind a pair's ACL — shared by `getExpectedWorkers` (the
 * full expected set) and `getWorkerAclMatches` (why one specific worker is
 * or isn't in it), so both do the same at-most-four-query resolution
 * (groups by id, core DB; site-wide assignments only if an ALL-include
 * group exists; group memberships only if a GROUP-include group exists;
 * names for any site-wide worker `usergroups` didn't already name — no
 * N+1 queries either way) instead of duplicating it. Fetches the pair's
 * ACL and site fresh by id — callers only ever have a pair id (from
 * `domain/pairs.ts`'s lean `Pair`, which deliberately omits ACL data for
 * the common case), not a loaded pair.
 */
async function resolveAclContext(
  pairId: string,
): Promise<{ acl: PairAclEntryDoc[]; context: AclContext } | null> {
  const pair = await coreDatabaseModel('Pair')
    .findOne({ _id: pairId })
    .select('ACL site')
    .lean()
    .exec();
  if (!pair) return null;
  const acl = pair.ACL;

  const groupIds = [...new Set(acl.map((entry) => entry.group.toString()))];
  if (!groupIds.length) {
    return {
      acl,
      context: {
        groupsById: new Map(),
        groupMemberIds: new Map(),
        siteWorkerIds: [],
        namesByWorkerId: new Map(),
      },
    };
  }

  const rawGroups = await coreDatabaseModel('Group')
    .find({ _id: { $in: groupIds } })
    .lean()
    .exec();
  const groupsById = new Map(
    rawGroups.map((raw) => [
      raw._id.toString(),
      {
        id: raw._id.toString(),
        name: raw.name,
        kind: raw.kind,
        include: raw.include,
      },
    ]),
  );

  const hasAllGroup = [...groupsById.values()].some((g) => g.include === 'ALL');
  const groupGroupIds = [...groupsById.values()]
    .filter((g) => g.include === 'GROUP')
    .map((g) => g.id);
  const siteId = pair.site.toString();

  const [siteAssignmentUsers, groupMemberRows] = await Promise.all([
    hasAllGroup
      ? employeeDatabaseModel('Assignment')
          .find({ site: siteId, status: true })
          .distinct('user')
          .exec()
      : Promise.resolve([]),
    groupGroupIds.length
      ? employeeDatabaseModel('UserGroup')
          .find({ group: { $in: groupGroupIds }, kind: 'USER' })
          .lean()
          .exec()
      : Promise.resolve([]),
  ]);

  const siteWorkerIds = (siteAssignmentUsers as unknown[]).flatMap((value) => {
    const id = userIdOf(value);
    return id ? [id] : [];
  });

  const groupMemberIds = new Map<string, string[]>();
  const namesByWorkerId = new Map<string, string>();
  for (const raw of groupMemberRows) {
    const groupId = idString(raw.group);
    const workerId = idString(raw.user);
    if (!groupId || !workerId) continue;
    const list = groupMemberIds.get(groupId) ?? [];
    list.push(workerId);
    groupMemberIds.set(groupId, list);
    if (raw.fullName) namesByWorkerId.set(workerId, raw.fullName);
  }

  // Site-wide ('ALL' group) workers come from `assignments.user`, which
  // carries no name — unlike `usergroups` rows above, which denormalize
  // `fullName` onto the membership row itself. Without this, every worker
  // expected only via an ALL-include group would show as "Unnamed worker"
  // in the sync drawer even though the worker detail panel (a real
  // `getWorker` lookup) shows their name correctly — the two paths must
  // agree.
  const unnamedSiteWorkerIds = siteWorkerIds.filter(
    (id) => !namesByWorkerId.has(id),
  );
  if (unnamedSiteWorkerIds.length) {
    const rawUsers = await employeeDatabaseModel('User')
      .find({ _id: { $in: unnamedSiteWorkerIds } })
      .lean()
      .exec();
    for (const raw of rawUsers) {
      if (raw.fullName) namesByWorkerId.set(raw._id.toString(), raw.fullName);
    }
  }

  return {
    acl,
    context: { groupsById, groupMemberIds, siteWorkerIds, namesByWorkerId },
  };
}

/**
 * Resolves the expected worker set for one side of a gate's traffic pair,
 * with names for display.
 */
export async function getExpectedWorkers(
  pairId: string,
  side: 'entry' | 'exit',
): Promise<ExpectedWorker[]> {
  const resolved = await resolveAclContext(pairId);
  if (!resolved) return [];
  const {
    acl,
    context: { groupsById, groupMemberIds, siteWorkerIds, namesByWorkerId },
  } = resolved;

  const expectedIds = resolveExpectedWorkerIds(
    acl,
    side,
    groupsById,
    groupMemberIds,
    siteWorkerIds,
  );

  return expectedIds.map((workerId) => ({
    workerId,
    fullName: namesByWorkerId.get(workerId) ?? 'Unnamed worker',
  }));
}

/**
 * Union of the expected-worker sets across several pairs, deduped by
 * worker id — for a HAC device, which can have multiple pair documents
 * (one per door profile) all pointing at the same physical device. `side`
 * doesn't apply to HAC ACLs (`allowOnlyEntry`/`allowOnlyExit` are never
 * set there), so 'entry' is passed through unconditionally.
 */
export async function getExpectedWorkersForPairs(
  pairIds: string[],
): Promise<ExpectedWorker[]> {
  const perPair = await Promise.all(
    pairIds.map((pairId) => getExpectedWorkers(pairId, 'entry')),
  );
  const byWorkerId = new Map<string, ExpectedWorker>();
  for (const workers of perPair)
    for (const worker of workers) byWorkerId.set(worker.workerId, worker);
  return [...byWorkerId.values()];
}

/**
 * Who each device `employeeNo` belongs to. A device stores a worker under a
 * `userstates` `_id` (any state, not just the latest), so this is a lookup by
 * that id, then the user's name. Keys that are not ids, or match no state or
 * no user, are simply absent: the report shows those as unresolved.
 */
export async function resolveDeviceEmployeeNos(
  employeeNos: string[],
): Promise<Map<string, ResolvedEntry>> {
  const ids = [...new Set(employeeNos.filter(isObjectId))];
  if (!ids.length) return new Map();

  const states = await employeeDatabaseModel('UserState')
    .find({ _id: { $in: ids } })
    .select('user')
    .lean()
    .exec();
  const userByKey = new Map<string, string>();
  for (const state of states) {
    const workerId = userIdOf(state.user);
    if (workerId) userByKey.set(state._id.toString(), workerId);
  }

  const users = await employeeDatabaseModel('User')
    .find({ _id: { $in: [...new Set(userByKey.values())] } })
    .select('fullName')
    .lean()
    .exec();
  const names = new Map(users.map((u) => [u._id.toString(), u.fullName]));

  const resolved = new Map<string, ResolvedEntry>();
  for (const [key, workerId] of userByKey)
    resolved.set(key, { workerId, fullName: names.get(workerId) ?? '' });
  return resolved;
}
