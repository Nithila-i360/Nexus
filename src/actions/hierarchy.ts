'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import { getTreeTrail, listTreeNodes } from '@/domain/hierarchy';
import type { HierarchyKind } from '@/types/database';

export async function getHierarchyNodesPage(
  kind: HierarchyKind,
  parentId: string | null,
  cursor?: string,
) {
  requireActiveDatabaseConnection();
  return listTreeNodes(kind, parentId, cursor ?? '');
}

export async function getHierarchyTrailPage(path: {
  orgId: string;
  siteId?: string;
  gateId?: string;
  deviceId?: string;
}) {
  requireActiveDatabaseConnection();
  return getTreeTrail(path);
}
