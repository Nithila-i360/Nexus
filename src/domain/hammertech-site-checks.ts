/**
 * Consistency checks between a site's TPC project and the IronGate site,
 * shown at the top of the Site page's HammerTech card. Pure, so they're
 * unit tested. A name difference is not a check: both names are shown.
 */

export interface HammertechSiteCheck {
  level: 'warning' | 'info';
  message: string;
}

export interface HammertechSiteCheckInput {
  project: {
    organization?: string | null;
    enabled?: boolean | null;
    workerSyncEnabled?: boolean | null;
  };
  site: {
    organization: unknown;
    status: boolean;
  };
}

export function hammertechSiteChecks({
  project,
  site,
}: HammertechSiteCheckInput): HammertechSiteCheck[] {
  const checks: HammertechSiteCheck[] = [];
  const siteOrganization = String(site.organization);
  if (String(project.organization ?? '') !== siteOrganization)
    checks.push({
      level: 'warning',
      message: `The HammerTech project belongs to organisation ${project.organization || '(none)'} in TPC, but this site belongs to ${siteOrganization}.`,
    });
  if (project.enabled === false && site.status)
    checks.push({
      level: 'warning',
      message:
        'Integration disabled in HammerTech/TPC but the site is active in IronGate.',
    });
  if (project.enabled === true && !site.status)
    checks.push({
      level: 'warning',
      message:
        'Integration enabled in HammerTech/TPC but the site is inactive in IronGate.',
    });
  if (project.enabled === true && project.workerSyncEnabled === false)
    checks.push({
      level: 'info',
      message:
        "Integration on, but worker sync is off. HammerTech workers won't sync to this site.",
    });
  return checks;
}
