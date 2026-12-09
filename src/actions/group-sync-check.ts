'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import type { GroupCopyResult } from '@/domain/group-sync/compare';
import type { GroupSyncCopyKey } from '@/domain/group-sync/copies';
import {
  checkGroupCopyRecords,
  readCoreGroup,
} from '@/domain/group-sync/check';

export type GroupSyncCheckResult =
  | { ok: false; message: string }
  | {
      ok: true;
      /** The core group's `updatedAt`, ISO. */
      coreUpdatedAt: string | null;
      copies: GroupCopyResult<GroupSyncCopyKey>[];
    };

/**
 * On-demand sync check for one ACL group: `dtvd_core.groups` (source of
 * truth) vs every service's copy, keyed by `_id`. Read-only, never cached.
 */
export async function checkGroupSync(
  orgId: string,
  groupId: string,
): Promise<GroupSyncCheckResult> {
  requireActiveDatabaseConnection();

  const core = await readCoreGroup(orgId, groupId);
  if (!core) return { ok: false, message: 'Group not found.' };

  const copies = await checkGroupCopyRecords(groupId, core.group);
  return {
    ok: true,
    coreUpdatedAt: core.updatedAt,
    copies,
  };
}
