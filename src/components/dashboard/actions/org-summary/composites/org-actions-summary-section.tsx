'use client';

/**
 * OrgActionsSummarySection — KPI Summary Header + Top Active Sites
 * hybrid list for the Organization-Level Actions Dashboard. Reuses
 * ActionsKpiSection wholesale for the header (same 4 cards, same range
 * dropdown). Display Limit is local state — it only affects the list,
 * not the KPI cards.
 */

import { useState } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { getOrgSiteSummariesPage } from '@/actions/actions-feed';
import { ActionsKpiSection } from '../../composites/actions-kpi-section';
import { useActionsRange } from '../../composites/actions-range-provider';
import { DisplayLimitSelect } from '../primitives/display-limit-select';
import { HybridBarList } from '../primitives/hybrid-bar-list';
import type { DisplayLimit, SiteSummary } from '../primitives/types';
import type { ActionTotals } from '../../primitives/types';

export interface OrgActionsSummarySectionProps {
  organizationId: string;
  initialTotals: ActionTotals;
  initialSites: SiteSummary[];
}

export function OrgActionsSummarySection({
  organizationId,
  initialTotals,
  initialSites,
}: OrgActionsSummarySectionProps) {
  return (
    <div className="space-y-6">
      <ActionsKpiSection
        scope={{ kind: 'org', organizationId }}
        initialTotals={initialTotals}
      />
      <TopActiveSites
        organizationId={organizationId}
        initialSites={initialSites}
      />
    </div>
  );
}

/**
 * Split into its own inner component because it needs useActionsRange()
 * — which requires being rendered INSIDE ActionsRangeProvider — while
 * OrgActionsSummarySection itself is meant to be used already wrapped in
 * that provider by the page.
 */
function TopActiveSites({
  organizationId,
  initialSites,
}: {
  organizationId: string;
  initialSites: SiteSummary[];
}) {
  const { range } = useActionsRange();
  const [limit, setLimit] = useState<DisplayLimit>(5);

  // Deliberately no `initialData` here: initialSites only matches the
  // (organizationId, range=initial, limit=5) key, and initialData would
  // get replayed for every OTHER key too — shown as a fallback below
  // instead, purely for the render, never fed into the query cache.
  const query = useQuery(
    queryOptions({
      queryKey: ['actions', 'org-sites', organizationId, range, limit],
      queryFn: () => getOrgSiteSummariesPage(organizationId, range, limit),
    }),
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-heading text-base font-semibold">
          Top Active Sites
        </h3>
        <DisplayLimitSelect value={limit} onChange={setLimit} />
      </div>
      <div className={query.isFetching ? 'opacity-60 transition-opacity' : ''}>
        <HybridBarList
          organizationId={organizationId}
          sites={query.data ?? initialSites}
        />
      </div>
    </div>
  );
}
