/**
 * Single source of truth for dashboard URLs. The sidebar tree, the top nav,
 * and every breadcrumb link through here instead of hand-writing template
 * strings, so there's exactly one place that knows the route shape.
 */
export const routes = {
  connect: (manual = false) => (manual ? '/connect?manual=1' : '/connect'),
  overview: () => '/dashboard',
  organisations: () => '/dashboard/organisations',
  org: (orgId: string) => `/dashboard/${orgId}`,
  orgWorkers: (orgId: string) => `/dashboard/${orgId}/workers`,
  worker: (orgId: string, workerId: string) =>
    `/dashboard/${orgId}/workers/${workerId}`,
  /** All ACL groups, across every organisation. */
  groups: () => '/dashboard/groups',
  /** One organisation's ACL groups. */
  orgGroups: (orgId: string) => `/dashboard/${orgId}/groups`,
  /** One ACL group, scoped to its organisation. */
  group: (orgId: string, groupId: string) =>
    `/dashboard/${orgId}/groups/${groupId}`,
  site: (orgId: string, siteId: string) => `/dashboard/${orgId}/${siteId}`,
  gate: (orgId: string, siteId: string, gateId: string) =>
    `/dashboard/${orgId}/${siteId}/${gateId}`,
  /** A device seen from the gate whose pair it sits in. */
  device: (orgId: string, siteId: string, gateId: string, deviceId: string) =>
    `/dashboard/${orgId}/${siteId}/${gateId}/${deviceId}`,
  /** One device's sync report: what it holds against what the gate expects. */
  deviceSync: (
    orgId: string,
    siteId: string,
    gateId: string,
    deviceId: string,
  ) => `/dashboard/${orgId}/${siteId}/${gateId}/${deviceId}/sync`,
  /** A device reached without a gate (unpaired, or no gate context). */
  orgDevice: (orgId: string, deviceId: string) =>
    `/dashboard/${orgId}/devices/${deviceId}`,
  activeSitesReport: () => '/dashboard/reports/active-sites',
  /**
   * No page exists at this path yet — the route is "ready" (correct
   * shape, used as the Employer column's link target) ahead of that
   * page landing, per instruction. Until then this 404s; that's
   * expected, not a bug to fix here.
   */
  employer: (orgId: string, employerId: string) =>
    `/dashboard/${orgId}/employer/${employerId}`,
};
