import { getConfiguration } from '@/domain/configuration/queries';
import {
  getOrgConnectorStatus,
  getSiteConnectorStatus,
} from '@/domain/third-party-connector/queries';
import {
  GateConfigurationPanel,
  OrganisationConfigurationPanel,
  SiteConfigurationPanel,
} from './configuration-panel';
import { HammertechBadge, TpcBadge } from './status-badges';

/**
 * The data-fetching half of the configuration UI.
 *
 * Each of these is an async server component that fetches only what it
 * renders and is meant to sit inside its own `<Suspense>`, per
 * `docs/architecture/08-request-scoped-data-layer.md`. The First Glance badge
 * strip and the full panel call the same `cache()`d readers with the same
 * string args, so rendering both on one page costs no extra query.
 */

export async function OrganisationConfiguration({ orgId }: { orgId: string }) {
  const [snapshot, tpc] = await Promise.all([
    getConfiguration(orgId, ''),
    getOrgConnectorStatus(orgId),
  ]);
  return <OrganisationConfigurationPanel snapshot={snapshot} tpc={tpc} />;
}

export async function SiteConfiguration({
  orgId,
  siteId,
}: {
  orgId: string;
  siteId: string;
}) {
  const [snapshot, tpc] = await Promise.all([
    getConfiguration(orgId, siteId),
    getSiteConnectorStatus(orgId, siteId),
  ]);
  return <SiteConfigurationPanel snapshot={snapshot} tpc={tpc} />;
}

export async function GateConfiguration({
  orgId,
  siteId,
  gateId,
}: {
  orgId: string;
  siteId: string;
  gateId: string;
}) {
  const snapshot = await getConfiguration(orgId, siteId, gateId);
  return <GateConfigurationPanel snapshot={snapshot} />;
}

/**
 * P1-OR1 — the badge strip the First Glance panel streams in.
 *
 * Status only. The tenant, pre-start and project detail belong to the
 * integration cards below, so First Glance answers "is it on?" without
 * repeating a single row of the configuration section.
 */
export async function OrganisationIntegrationBadges({
  orgId,
}: {
  orgId: string;
}) {
  const [snapshot, tpc] = await Promise.all([
    getConfiguration(orgId, ''),
    getOrgConnectorStatus(orgId),
  ]);
  return (
    <>
      <HammertechBadge status={snapshot.hammertech} />
      <TpcBadge
        state={tpc.state}
        detail={
          tpc.linkedSites
            ? `${tpc.enabledSites}/${tpc.linkedSites} sites`
            : undefined
        }
      />
    </>
  );
}

export async function SiteIntegrationBadges({
  orgId,
  siteId,
}: {
  orgId: string;
  siteId: string;
}) {
  const [snapshot, tpc] = await Promise.all([
    getConfiguration(orgId, siteId),
    getSiteConnectorStatus(orgId, siteId),
  ]);
  return (
    <>
      <HammertechBadge status={snapshot.hammertech} />
      <TpcBadge state={tpc.state} />
    </>
  );
}

/** Fallback for the badge strip while configuration streams in. */
export function IntegrationBadgesSkeleton() {
  return (
    <>
      <span
        className="h-5 w-36 animate-pulse rounded-3xl bg-muted"
        aria-hidden
      />
      <span
        className="h-5 w-28 animate-pulse rounded-3xl bg-muted"
        aria-hidden
      />
    </>
  );
}
