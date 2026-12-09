import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ActionsRangeProvider } from '@/components/dashboard/actions/composites/actions-range-provider';
import { ActionsKpiSection } from '@/components/dashboard/actions/composites/actions-kpi-section';
import { ActionsTableSection } from '@/components/dashboard/actions/composites/actions-table-section';
import { getSiteActionTotals } from '@/domain/actions';

/** The gate page's Actions section — fetches its own initial KPI totals so
 *  it can stream in behind a Suspense boundary, same as GateTunnelActions/
 *  GatePairGrid on that same page. */
export async function GateActionsSection({
  orgId,
  siteId,
  gateId,
}: {
  orgId: string;
  siteId: string;
  gateId: string;
}) {
  const initialActionTotals = await getSiteActionTotals(
    orgId,
    siteId,
    'pastWeek',
    {
      gateId,
    },
  );

  return (
    <section>
      {/* 'All Time' disabled — same reasoning as the Site page: a
          gate-scoped unbounded scan has no targeted index either. TO
          RE-ENABLE: remove `disabledRanges` below. */}
      <ActionsRangeProvider
        defaultRange="pastWeek"
        disabledRanges={['allTime']}
      >
        <ActionsKpiSection
          scope={{
            kind: 'site',
            organizationId: orgId,
            siteId,
            gateId,
          }}
          initialTotals={initialActionTotals}
        />
        <ActionsTableSection
          scope={{
            kind: 'site',
            organizationId: orgId,
            siteId,
            gateId,
          }}
          columns={{
            user: true,
            userType: true,
            employer: true,
            jobRole: true,
            gate: false,
            device: true,
            kind: true,
            time: true,
          }}
        />
      </ActionsRangeProvider>
    </section>
  );
}

/** Suspense fallback mirroring GateActionsSection's KPI row + table. */
export function GateActionsSectionSkeleton() {
  return (
    <section aria-busy="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Card key={i} className="border p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="size-4 rounded-full" />
            </div>
            <Skeleton className="mt-3 h-7 w-14" />
          </Card>
        ))}
      </div>
      <Card className="mt-4 border p-5 shadow-sm">
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </Card>
    </section>
  );
}
