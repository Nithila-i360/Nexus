import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { GateList } from '@/components/dashboard/browse-lists';

import { ActionsRangeProvider } from '@/components/dashboard/actions/composites/actions-range-provider';
import { ActionsKpiSection } from '@/components/dashboard/actions/composites/actions-kpi-section';
import { ActionsTableSection } from '@/components/dashboard/actions/composites/actions-table-section';

import { DetailCard, MetadataCard } from '@/components/dashboard/details';
import { FirstGlance } from '@/components/dashboard/first-glance';
import { ConfigurationPanelSkeleton } from '@/components/dashboard/configuration/configuration-panel';
import {
  IntegrationBadgesSkeleton,
  SiteConfiguration,
  SiteIntegrationBadges,
} from '@/components/dashboard/configuration/configuration-section';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import {
  FeatureGrid,
  type FeatureSettingItem,
} from '@/components/dashboard/feature-grid';
import { getSiteActionTotals } from '@/domain/actions';
import { getOrganisation } from '@/domain/organisations';
import { getSite, listSiteTags } from '@/domain/sites';
import { listGates } from '@/domain/gates';
import { getSiteWorkerCounts, listSiteWorkers } from '@/domain/workers';
import { formatDateTime, formatMinutesOfDay } from '@/lib/utils';
import {
  Columns3,
  MapPin,
  SlidersHorizontal,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { WorkerSummaryCard } from '@/components/dashboard/worker-summary-card';
import { SiteWorkerList } from '@/components/dashboard/site-worker-list';
import {
  HammertechCard,
  HammertechCardSkeleton,
} from '@/components/dashboard/site/hammertech-card';

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : null;

export default async function SitePage({
  params,
  searchParams,
}: PageProps<'/dashboard/[orgId]/[siteId]'>) {
  const [{ orgId, siteId }, query] = await Promise.all([params, searchParams]);
  const [organisation, site, gates, tags, workersPage, workerCounts] =
    await Promise.all([
      getOrganisation(orgId),
      getSite(orgId, siteId),
      listGates(siteId),
      listSiteTags(orgId, siteId),
      listSiteWorkers(siteId, param(query.workers)),
      getSiteWorkerCounts(siteId),
    ]);
  if (!organisation || !site) notFound();
  const initialActionTotals = await getSiteActionTotals(
    orgId,
    siteId,
    'pastWeek',
  );
  const siteFeatures: FeatureSettingItem[] = [
    {
      key: 'visitorEnable',
      label: 'Visitor Access Management',
      enabled: site.visitorEnable,
      description:
        'Allows non-resident and visitor guest badges and registration.',
    },
    {
      key: 'irongateIntegration',
      label: 'Irongate Integration',
      enabled: site.irongateIntegration,
      description:
        'Bi-directional synchronization with Irongate security hardware.',
    },
    {
      key: 'signinAppIntegration',
      label: 'Sign-in App Integration',
      enabled: site.signinAppIntegration,
      description: 'Enables tablet and kiosk sign-in app integration.',
    },
    {
      key: 'consolidateCheckIn',
      label: 'Consolidated Check-in',
      enabled: site.consolidate_check_in,
      description:
        'Combines multi-gate entries into single continuous session.',
    },
    {
      key: 'automaticQrGenerate',
      label: 'Automatic QR Pass Generator',
      enabled: site.automaticQrGenerate,
      description: 'Generates dynamic encrypted QR codes for access passes.',
    },
    {
      key: 'checkIsSignInBlocked',
      label: 'Block Unauthorized Sign-in',
      enabled: Boolean(site.checkisSignInBlocked),
      description: 'Prohibits badge check-in if user has safety infractions.',
    },
    {
      key: 'triggerEvacFromIrongate',
      label: 'Evacuation from Irongate',
      enabled: Boolean(site.triggerEvacFromIrongate),
      description:
        'Broadcasts emergency evacuation trigger from Irongate alarm.',
    },
    {
      key: 'triggerEvacFromVanguard',
      label: 'Evacuation from Vanguard',
      enabled: Boolean(site.triggerEvacFromVanguard),
      description:
        'Receives emergency roll-call and evacuation alerts from Vanguard.',
    },
    {
      key: 'hammertechLegibleKeyCustomField',
      label: 'HammerTech Legible Key custom field',
      enabled: Boolean(site.hammertech_legibleKey_customfield),
      // A field on the site document, not an integration switch. The
      // integration's own status is HAMMERTECH_ENABLED in the configuration
      // panel above; this flag says nothing about whether it runs.
      description:
        'Site document flag for the custom safety-credential key field. Not the HammerTech integration status.',
    },
    {
      key: 'automaticEmergencyShutOffOverride',
      label: 'Emergency Shut-off Override',
      enabled: site.automaticEmergencyShutOffOverride,
      description:
        'Allows manual master override of automatic daily shut-off schedules.',
    },
  ];

  const activeFeaturesCount = siteFeatures.filter((f) => f.enabled).length;

  return (
    <>
      <PageTitle
        title={site.name}
        description={site.description}
        status={site.status}
        icon={MapPin}
      />
      {/* P1-OR5: replaces the four top stat cards. All four of their metrics
          are kept below; identity and integration status join them so the
          first screenful answers "which site, wired to what". */}
      <FirstGlance
        badges={
          <Suspense fallback={<IntegrationBadgesSkeleton />}>
            <SiteIntegrationBadges orgId={orgId} siteId={siteId} />
          </Suspense>
        }
        facts={[
          { label: 'Organisation', value: organisation.name },
          { label: 'Alternate name', value: site.alternateName },
          { label: 'Site id', value: siteId, copyable: siteId },
          { label: 'Updated', value: formatDateTime(site.updatedAt) },
        ]}
        metrics={[
          { label: 'Access Gates', value: gates.length, icon: Columns3 },
          {
            label: 'Active Features',
            value: `${activeFeaturesCount} / ${siteFeatures.length}`,
            icon: SlidersHorizontal,
          },
          {
            label: 'Site Timezone',
            value: site.timezone || 'Not specified',
            icon: Clock,
          },
          {
            label: 'Emergency Shut-off',
            value:
              formatMinutesOfDay(site.automaticEmergencyShutOffTime ?? null) ||
              'Disabled',
            icon: ShieldAlert,
          },
        ]}
      />
      <Suspense
        fallback={<ConfigurationPanelSkeleton title="Site configuration" />}
      >
        <SiteConfiguration orgId={orgId} siteId={siteId} />
      </Suspense>
      <DetailCard
        title="Site details"
        items={[
          { label: 'Alternate name', value: site.alternateName },
          { label: 'Timezone', value: site.timezone },
          {
            label: 'Emergency shut-off',
            value: formatMinutesOfDay(
              site.automaticEmergencyShutOffTime ?? null,
            ),
          },
          {
            label: 'Tags',
            value: tags.map((tag) => tag.label).join(', ') || '—',
          },
          { label: 'Created', value: formatDateTime(site.createdAt) },
          { label: 'Updated', value: formatDateTime(site.updatedAt) },
        ]}
      />
      <Suspense fallback={<HammertechCardSkeleton />}>
        <HammertechCard orgId={orgId} siteId={siteId} />
      </Suspense>
      <FeatureGrid
        title="Feature settings"
        description="Configured integration and operational capabilities."
        features={siteFeatures}
      />
      {/* These entries mirror the configuration service and the connector
          (verified 2026-10-18: site `meta` agrees with the site-scope config
          records and with projects.enabled / ht_projectId wherever both
          exist). They are a copy written onto the site document, not a second
          source of truth — the Configuration panel above resolves the live
          values, including the scope a site inherits rather than sets. */}
      <MetadataCard
        meta={site.meta}
        description="Values copied onto the site document. The Configuration panel above is the live, scope-resolved source; these can lag behind it."
      />
      <section>
        <h2 className="mb-3 font-heading text-lg font-semibold">Gates</h2>
        <GateList items={gates} orgId={orgId} siteId={siteId} />
      </section>
      <section>
        <h2 className="mb-3 font-heading text-lg font-semibold">
          Worker Summary
        </h2>
        <WorkerSummaryCard
          total={workerCounts.total}
          active={workerCounts.active}
          inactive={workerCounts.inactive}
          orgId={orgId}
          showViewAllLink={false}
        />
      </section>
      <section>
        <SiteWorkerList orgId={orgId} page={workersPage} searchParams={query} />
      </section>
      <section>
        {/* 'All Time' disabled — an unbounded site-wide scan doesn't have
            a targeted index the way every other window does. TO
            RE-ENABLE: remove `disabledRanges` below. */}
        <ActionsRangeProvider defaultRange="pastWeek" disabledRanges={[]}>
          <ActionsKpiSection
            scope={{
              kind: 'site',
              organizationId: orgId,
              siteId,
            }}
            initialTotals={initialActionTotals}
          />
          <ActionsTableSection
            scope={{
              kind: 'site',
              organizationId: orgId,
              siteId,
            }}
            columns={{
              user: true,
              userType: true,
              employer: true,
              jobRole: true,
              gate: true,
              device: true,
              kind: true,
              time: true,
            }}
            paginated
          />
        </ActionsRangeProvider>
      </section>
    </>
  );
}
