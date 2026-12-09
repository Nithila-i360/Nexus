/**
 * Consistency checks between the live HammerTech project and the site's
 * TPC project, shown at the top of the "Live from HammerTech" section.
 * Pure, so they're unit tested. A name difference is not a check: both
 * names are shown.
 */

export interface HammertechProjectCheck {
  level: 'error' | 'warning';
  message: string;
}

export interface HammertechProjectCheckInput {
  project: {
    projectId: string;
    isArchived: boolean | null;
    timeZoneStringIana: string | null;
  };
  tpc: {
    ht_projectId?: string | null;
    enabled?: boolean | null;
    timezone?: string | null;
  };
}

/** HammerTech ids are GUIDs: compared trimmed, ignoring case. */
const sameId = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

export function hammertechProjectChecks({
  project,
  tpc,
}: HammertechProjectCheckInput): HammertechProjectCheck[] {
  const checks: HammertechProjectCheck[] = [];
  if (tpc.ht_projectId && !sameId(project.projectId, tpc.ht_projectId))
    checks.push({
      level: 'error',
      message: `HammerTech returned project ${project.projectId}, but TPC links ${tpc.ht_projectId}. The TPC mapping looks wrong.`,
    });
  if (project.isArchived === true && tpc.enabled === true)
    checks.push({
      level: 'warning',
      message:
        'Archived in HammerTech, but the HammerTech link is still on in IronGate.',
    });
  const htZone = project.timeZoneStringIana?.trim();
  const tpcZone = tpc.timezone?.trim();
  if (htZone && tpcZone && htZone !== tpcZone)
    checks.push({
      level: 'warning',
      message: `Timezone differs: HammerTech ${htZone}, TPC ${tpcZone}.`,
    });
  return checks;
}
