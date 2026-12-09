import type { TpcOrgStatus, TpcSiteStatus } from '@/types/configuration';

/**
 * Pure mapping from third-party-connector rows to the TPC status contract.
 *
 * Split out from `./queries.ts` so the badge states can be unit-tested
 * without a database (`./map.test.ts`). The distinctions here are the whole
 * point of the module:
 *
 * - `unlinked` — the connector has no project for this scope at all.
 * - `disabled` — it has one and it is switched off.
 * - `unknown` — the connector could not be read, or the scope is malformed.
 *
 * Collapsing any of those into another would make a badge claim something the
 * data does not support.
 *
 * Why not read the site document instead? `sites.meta` carries
 * `THIRD_PARTY_INTEGRATION`, `HAMMERTECH_ID` and `WORKER_SYNC_ENABLED`, which
 * would cost no query at all — but it is a copy, present on only 35 of the 518
 * sites in igs-qa, and it is written when the connector changes rather than
 * read from it. Checked on 2026-10-18 the two agree wherever both exist
 * (34/34 for `THIRD_PARTY_INTEGRATION`, 31/32 for `HAMMERTECH_ID`), so this
 * module reads the connector itself and treats `meta` as the mirror it is.
 *
 * `sites.hammertech_legibleKey_customfield` is a different thing again: a
 * custom-field flag on the site document that says nothing about whether
 * either integration runs. It is not consulted here.
 */

export const UNKNOWN_SITE_STATUS: TpcSiteStatus = {
  state: 'unknown',
  projectName: null,
  projectId: null,
  workerSyncEnabled: null,
  prestartActive: null,
};

export const UNKNOWN_ORG_STATUS: TpcOrgStatus = {
  state: 'unknown',
  linkedSites: 0,
  enabledSites: 0,
};

/** The connector's `name` is operator input, so it is trimmed and capped like
 *  any other untrusted string before it reaches the browser. */
export function connectorLabel(value: string | null | undefined) {
  const text = value?.trim().slice(0, 120);
  return text || null;
}

export interface ConnectorProjectRow {
  name?: string | null;
  ht_projectId?: string | null;
  enabled?: boolean | null;
  workerSyncEnabled?: boolean | null;
  preStartConfig?: { active?: boolean | null } | null;
}

export function mapSiteConnector(
  project: ConnectorProjectRow | null | undefined,
): TpcSiteStatus {
  if (!project) return { ...UNKNOWN_SITE_STATUS, state: 'unlinked' };
  return {
    state: project.enabled ? 'enabled' : 'disabled',
    projectName: connectorLabel(project.name),
    // A HammerTech project id is an identifier, not a credential — it is what
    // a support agent quotes when raising a connector ticket.
    projectId: connectorLabel(project.ht_projectId),
    workerSyncEnabled: project.workerSyncEnabled ?? null,
    prestartActive: project.preStartConfig?.active ?? null,
  };
}

export function mapOrgConnector(
  totals: { linkedSites?: number; enabledSites?: number } | null | undefined,
): TpcOrgStatus {
  const linkedSites = totals?.linkedSites ?? 0;
  const enabledSites = totals?.enabledSites ?? 0;
  return {
    state: !linkedSites ? 'unlinked' : enabledSites ? 'enabled' : 'disabled',
    linkedSites,
    enabledSites,
  };
}
