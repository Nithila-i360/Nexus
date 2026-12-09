'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import {
  listGroupsForWorker,
  searchWorkersForGroups,
  type GroupWorkerOption,
  type WorkerGroupRow,
} from '@/domain/groups';

/**
 * "Find groups by worker" lookup. `orgId = 'all'` searches every
 * organisation; any other value scopes the search to that org.
 */
export async function searchWorkersForGroupLookup(
  orgId: string,
  query: string,
): Promise<GroupWorkerOption[]> {
  requireActiveDatabaseConnection();
  return searchWorkersForGroups(orgId, query);
}

/** The selected worker's staff (`kind: 'USER'`) group memberships. */
export async function fetchWorkerGroupsForLookup(
  workerId: string,
): Promise<WorkerGroupRow[]> {
  requireActiveDatabaseConnection();
  return listGroupsForWorker(workerId);
}
