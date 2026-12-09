import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { GroupList, SiteList } from '@/components/dashboard/browse-lists';
import { DetailCard, MetadataCard } from '@/components/dashboard/details';
import { FirstGlance } from '@/components/dashboard/first-glance';
import { ConfigurationPanelSkeleton } from '@/components/dashboard/configuration/configuration-panel';
import {
  IntegrationBadgesSkeleton,
  OrganisationConfiguration,
  OrganisationIntegrationBadges,
} from '@/components/dashboard/configuration/configuration-section';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { Pager } from '@/components/dashboard/pager';
import { getOrgActionTotals, getOrgSiteSummaries } from '@/domain/actions';
import {
  countGroups,
  getOrganisation,
  listGroups,
} from '@/domain/organisations';
import { countSites, listSites } from '@/domain/sites';
import { countWorkersByStatus } from '@/domain/workers';
import { formatDateTime } from '@/lib/utils';
import { routes } from '@/lib/routes';
import { Building2, MapPin, Users, UserCheck } from 'lucide-react';
import { OrgWorkerSummary } from '@/components/dashboard/org-worker-summary';

import { ActionsRangeProvider } from '@/components/dashboard/actions/composites/actions-range-provider';
import { OrgActionsSummarySection } from '@/components/dashboard/actions/org-summary/composites/org-actions-summary-section';

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : '';

export default async function OrganisationPage({
  params,
  searchParams,
}: PageProps<'/dashboard/[orgId]'>) {
  const [{ orgId }, query] = await Promise.all([params, searchParams]);
  const org = await getOrganisation(orgId);
  if (!org) notFound();

  const [
    sites,
    groups,
    siteCount,
    groupCount,
    workerCounts,
    initialActionTotals,
    initialSites,
  ] = await Promise.all([
    listSites(orgId, param(query.sites)),
    listGroups(orgId, param(query.groups)),
    countSites(orgId),
    countGroups(orgId),
    countWorkersByStatus(orgId),
    // Actions stay on the legacy layer for now (docs/ai/backlog.md).
    getOrgActionTotals(orgId, 'pastWeek'),
    getOrgSiteSummaries(orgId, 'pastWeek', 5),
  ]);

  return (
    <>
      <PageTitle
        title={org.name}
        description={org.description}
        icon={Building2}
      />
      {/* P1-OR5: replaces the four top stat cards. The two counts they
          carried are kept as metrics; tenant and ticker move up into the
          identity row, where a support agent reads them with the org id. */}
      <FirstGlance
        badges={
          <Suspense fallback={<IntegrationBadgesSkeleton />}>
            <OrganisationIntegrationBadges orgId={orgId} />
          </Suspense>
        }
        facts={[
          { label: 'Ticker', value: org.ticker },
          { label: 'Tenant', value: org.tenant },
          { label: 'Organisation id', value: orgId, copyable: orgId },
          { label: 'Updated', value: formatDateTime(org.updatedAt) },
        ]}
        metrics={[
          { label: 'Physical Sites', value: siteCount, icon: MapPin },
          { label: 'Access Groups', value: groupCount, icon: Users },
          {
            label: 'Workers',
            value: workerCounts.all.total,
            detail: `${workerCounts.all.active} active`,
            icon: UserCheck,
            href: routes.orgWorkers(orgId),
          },
          {
            label: 'Actions (7d)',
            value: initialActionTotals.total,
            detail: `${initialActionTotals.checkIns} in / ${initialActionTotals.checkOuts} out`,
            icon: Building2,
          },
        ]}
      />
      <Suspense fallback={<ConfigurationPanelSkeleton />}>
        <OrganisationConfiguration orgId={orgId} />
      </Suspense>
      <DetailCard
        title="Organisation details"
        items={[
          { label: 'Ticker', value: org.ticker },
          { label: 'Tenant', value: org.tenant },
          { label: 'Created', value: formatDateTime(org.createdAt) },
          { label: 'Updated', value: formatDateTime(org.updatedAt) },
        ]}
      />
      <MetadataCard meta={org.meta} />
      <section>
        <h2 className="mb-3 font-heading text-lg font-semibold">Sites</h2>
        <SiteList items={sites.items} orgId={orgId} />
        <Pager
          param="sites"
          next={sites.next}
          prev={sites.prev}
          searchParams={query}
        />
      </section>
      <section>
        <h2 className="mb-3 font-heading text-lg font-semibold">Groups</h2>
        <GroupList items={groups.items} />
        <Pager
          param="groups"
          next={groups.next}
          prev={groups.prev}
          searchParams={query}
        />
      </section>
      <section>
        <h2 className="mb-3 font-heading text-lg font-semibold">
          Worker Summary
        </h2>
        <OrgWorkerSummary counts={workerCounts} orgId={orgId} />
      </section>
      <section>
        {/* 'All Time' disabled — an unbounded org-wide scan/rollup has no
            targeted index either. TO RE-ENABLE: remove `disabledRanges`
            below. */}
        <ActionsRangeProvider defaultRange="pastWeek" disabledRanges={[]}>
          <OrgActionsSummarySection
            organizationId={orgId}
            initialTotals={initialActionTotals}
            initialSites={initialSites}
          />
        </ActionsRangeProvider>
      </section>
    </>
  );
}
