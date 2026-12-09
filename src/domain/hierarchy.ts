import 'server-only';
import type {
  CursorPage,
  HierarchyKind,
  HierarchyNode,
  HierarchyTrail,
} from '@/types/database';
import { coreDatabaseModel, type SiteDoc } from '@/domain/database/models/core';
import { isObjectId } from '@/domain/database/ids';
import { keysetPage } from '@/domain/database/cursor';
import { getOrganisation, listOrganisations } from '@/domain/organisations';
import { getSite } from '@/domain/sites';
import { getGate, listGates } from '@/domain/gates';
import {
  getAllDevicesForGate,
  getGateDevice,
  getOrgDevice,
} from '@/domain/devices';

/** Sites are the only tree level big enough to page (up to 509 per org). */
const TREE_PAGE_SIZE = 10;

function node(
  kind: HierarchyKind,
  id: string,
  label: string,
  parentId: string | null,
  deviceKind: string | null = null,
): HierarchyNode {
  return {
    kind,
    id,
    label,
    parentId,
    hasChildren: kind !== 'device',
    deviceKind,
  };
}

/** One level of the sidebar tree: the children of `parentId`. */
export async function listTreeNodes(
  kind: HierarchyKind,
  parentId: string | null,
  cursor: string,
): Promise<CursorPage<HierarchyNode>> {
  if (kind === 'organisation') {
    const orgs = await listOrganisations('');
    return {
      items: orgs.map((org) => node(kind, org._id.toString(), org.name, null)),
      nextCursor: null,
    };
  }
  if (!parentId || !isObjectId(parentId))
    return { items: [], nextCursor: null };
  if (kind === 'site') {
    const page = await keysetPage<SiteDoc>(
      coreDatabaseModel('Site'),
      { organization: parentId },
      {
        field: 'name',
        scope: `tree-sites:${parentId}`,
        cursor,
        limit: TREE_PAGE_SIZE,
      },
    );
    return {
      items: page.items.map((site) =>
        node(kind, site._id.toString(), site.name, parentId),
      ),
      nextCursor: page.next,
    };
  }
  if (kind === 'gate') {
    const gates = await listGates(parentId);
    return {
      items: gates.map((gate) =>
        node(kind, gate._id.toString(), gate.name, parentId),
      ),
      nextCursor: null,
    };
  }
  const devices = await getAllDevicesForGate(parentId);
  return {
    items: [...devices.values()].map((device) =>
      node(kind, device._id.toString(), device.name, parentId, device.kind),
    ),
    nextCursor: null,
  };
}

/**
 * The tree's active path, straight from the URL's ids. Each getter is
 * scoped by its parent, so a mismatched URL just ends the trail early.
 * An unpaired device (no gate in the URL) hangs off its organisation.
 */
export async function getTreeTrail(path: {
  orgId: string;
  siteId?: string;
  gateId?: string;
  deviceId?: string;
}): Promise<HierarchyTrail | null> {
  const { orgId, siteId, gateId, deviceId } = path;
  const [org, site, gate, device] = await Promise.all([
    getOrganisation(orgId),
    siteId ? getSite(orgId, siteId) : null,
    siteId && gateId ? getGate(siteId, gateId) : null,
    !deviceId
      ? null
      : gateId
        ? getGateDevice(gateId, deviceId).then((seen) => seen?.device ?? null)
        : getOrgDevice(orgId, deviceId),
  ]);
  if (!org) return null;
  return {
    organisation: node('organisation', orgId, org.name, null),
    ...(site && siteId ? { site: node('site', siteId, site.name, orgId) } : {}),
    ...(gate && gateId && siteId
      ? { gate: node('gate', gateId, gate.name, siteId) }
      : {}),
    ...(device && deviceId
      ? {
          device: node(
            'device',
            deviceId,
            device.name,
            gateId ?? orgId,
            device.kind,
          ),
        }
      : {}),
  };
}
