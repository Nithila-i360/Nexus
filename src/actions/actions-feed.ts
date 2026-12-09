'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import {
  getDeviceActionTotals,
  getDeviceActions,
  getOrgActionTotals,
  getOrgSiteSummaries,
  getSiteActionTotals,
  getSiteActions,
  getWorkerActionTotals,
  getWorkerActions,
} from '@/domain/actions';
import type {
  ActionQuery,
  ActionTimeRange,
  DisplayLimit,
} from '@/domain/actions';

// Thin Server Action wrappers around the Actions section of the domain
// layer — replaces the 8 api/actions/* routes. One "list" scope and one
// "totals" scope, each a discriminated union over which page is asking,
// rather than 8 separate action functions with near-identical bodies.

export type ActionsListScope =
  | { kind: 'site'; organizationId: string; siteId: string; gateId?: string }
  | { kind: 'device'; organizationId: string; siteId: string; deviceId: string }
  | {
      kind: 'worker';
      organizationId: string;
      workerId: string;
      workerName: string;
    };

export async function getActionsListPage(
  scope: ActionsListScope,
  query: ActionQuery,
) {
  requireActiveDatabaseConnection();
  if (scope.kind === 'site')
    return getSiteActions(scope.organizationId, scope.siteId, query, {
      gateId: scope.gateId,
    });
  if (scope.kind === 'device')
    return getDeviceActions(
      scope.organizationId,
      scope.siteId,
      scope.deviceId,
      query,
    );
  return getWorkerActions(
    scope.organizationId,
    scope.workerId,
    scope.workerName,
    query,
  );
}

export type ActionsTotalsScope =
  | { kind: 'site'; organizationId: string; siteId: string; gateId?: string }
  | { kind: 'device'; deviceId: string }
  | { kind: 'worker'; workerId: string }
  | { kind: 'org'; organizationId: string };

export async function getActionsTotals(
  scope: ActionsTotalsScope,
  range: ActionTimeRange,
) {
  requireActiveDatabaseConnection();
  if (scope.kind === 'site')
    return getSiteActionTotals(scope.organizationId, scope.siteId, range, {
      gateId: scope.gateId,
    });
  if (scope.kind === 'device')
    return getDeviceActionTotals(scope.deviceId, range);
  if (scope.kind === 'worker')
    return getWorkerActionTotals(scope.workerId, range);
  return getOrgActionTotals(scope.organizationId, range);
}

export async function getOrgSiteSummariesPage(
  organizationId: string,
  range: ActionTimeRange,
  limit: DisplayLimit,
) {
  requireActiveDatabaseConnection();
  return getOrgSiteSummaries(organizationId, range, limit);
}
