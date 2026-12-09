import { getOrganisation } from '@/domain/organisations';
import { getSite } from '@/domain/sites';
import { getGate } from '@/domain/gates';
import { getWorker } from '@/domain/workers';
import { getGateDevice, getOrgDevice } from '@/domain/devices';
import { routes } from '@/lib/routes';
import { DashboardBreadcrumb, type BreadcrumbItem } from './breadcrumb';

export interface BreadcrumbPath {
  orgId?: string;
  siteId?: string;
  gateId?: string;
  /** A device under `gateId`, or (without a gate) at the org level. */
  deviceId?: string;
  /** The org's Workers list; `workerId` adds one worker under it. */
  workers?: boolean;
  workerId?: string;
  /** The device's sync report page, one level below the device. */
  syncReport?: boolean;
}

/**
 * Resolves each level's name through the same cached getters the page uses
 * for its own notFound() check, so this adds no queries to the render. A
 * level that doesn't resolve ends the trail there.
 */
export async function Breadcrumbs({
  orgId,
  siteId,
  gateId,
  deviceId,
  workers,
  workerId,
  syncReport,
}: BreadcrumbPath) {
  const [org, site, gate, worker, device] = await Promise.all([
    orgId ? getOrganisation(orgId) : null,
    orgId && siteId ? getSite(orgId, siteId) : null,
    siteId && gateId ? getGate(siteId, gateId) : null,
    orgId && workerId ? getWorker(orgId, workerId) : null,
    !deviceId
      ? null
      : gateId
        ? getGateDevice(gateId, deviceId).then((seen) => seen?.device ?? null)
        : orgId
          ? getOrgDevice(orgId, deviceId)
          : null,
  ]);

  const items: BreadcrumbItem[] = [];
  if (!org || !orgId) return <DashboardBreadcrumb items={items} />;
  items.push({ label: org.name, href: routes.org(orgId) });
  if (workers) {
    items.push({ label: 'Workers', href: routes.orgWorkers(orgId) });
    if (worker && workerId)
      items.push({
        label: worker.fullName,
        href: routes.worker(orgId, workerId),
      });
  } else if (site && siteId) {
    items.push({ label: site.name, href: routes.site(orgId, siteId) });
    if (gate && gateId) {
      items.push({
        label: gate.name,
        href: routes.gate(orgId, siteId, gateId),
      });
      if (device && deviceId) {
        items.push({
          label: device.name,
          href: routes.device(orgId, siteId, gateId, deviceId),
        });
        if (syncReport)
          items.push({
            label: 'Sync report',
            href: routes.deviceSync(orgId, siteId, gateId, deviceId),
          });
      }
    }
  } else if (device && deviceId) {
    items.push({ label: device.name, href: routes.orgDevice(orgId, deviceId) });
  }
  return <DashboardBreadcrumb items={items} />;
}
