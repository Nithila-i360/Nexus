import 'server-only';
import { Types } from 'mongoose';
import { coreDatabaseModel } from '@/domain/database/models/core';
import { groupCopyModel } from '@/domain/database/models/group-copies';
import { tenantDatabaseName } from '@/domain/database/shared';
import {
  checkGroupCopies,
  type GroupCopyDoc,
  type GroupCopyRead,
  type GroupValues,
} from './compare';
import { GROUP_SYNC_COPIES, groupCopyProjection } from './copies';

const errorOf = (reason: unknown) =>
  reason instanceof Error ? reason : new Error(String(reason));

export interface CoreGroupRead {
  group: GroupValues;
  /** The core group's `updatedAt`, ISO. */
  updatedAt: string | null;
}

/**
 * Reads the core group the check compares against, scoped to its organisation
 * so a wrong-org id is `null`. Only the compared fields are selected.
 */
export async function readCoreGroup(
  orgId: string,
  groupId: string,
): Promise<CoreGroupRead | null> {
  if (!Types.ObjectId.isValid(orgId) || !Types.ObjectId.isValid(groupId))
    return null;

  const row = await coreDatabaseModel('Group')
    .findOne({ _id: groupId, organization: orgId })
    .select('name kind include organization key description updatedAt')
    .lean()
    .exec();
  if (!row) return null;

  return {
    group: {
      name: row.name,
      kind: row.kind,
      include: row.include,
      organization: row.organization ? String(row.organization) : null,
      key: row.key ?? null,
      description: row.description ?? null,
    },
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
  };
}

/**
 * Every service copy of the group vs the core definition; a copy that can't
 * be read becomes an ERROR row instead of failing the whole check.
 */
export async function checkGroupCopyRecords(
  groupId: string,
  group: GroupValues,
) {
  const settled = await Promise.allSettled(
    GROUP_SYNC_COPIES.map((copy) =>
      groupCopyModel(tenantDatabaseName(copy.service))
        .findById(groupId)
        .select(groupCopyProjection(copy.fields))
        .lean<GroupCopyDoc>()
        .exec(),
    ),
  );

  const reads: GroupCopyRead<(typeof GROUP_SYNC_COPIES)[number]['key']>[] =
    GROUP_SYNC_COPIES.map((copy, i) => {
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

  return checkGroupCopies(group, reads);
}
