'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import { listAccessKeysByUser, listAssignmentsPage } from '@/domain/workers';

// The next page of each Load more worker table, for useCursorList.
// The first page renders on the server from the same functions.

export async function fetchWorkerAccessKeysPage(
  orgId: string,
  workerId: string,
  cursor: string | null,
) {
  requireActiveDatabaseConnection();
  return listAccessKeysByUser(orgId, workerId, cursor);
}

export async function fetchWorkerAssignmentsPage(
  orgId: string,
  workerId: string,
  cursor: string | null,
) {
  requireActiveDatabaseConnection();
  return listAssignmentsPage(orgId, workerId, cursor);
}
