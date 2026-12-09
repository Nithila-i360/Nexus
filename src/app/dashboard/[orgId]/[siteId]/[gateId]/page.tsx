import { notFound } from 'next/navigation';

import { DetailCard, MetadataCard } from '@/components/dashboard/details';
import { ConfigurationPanelSkeleton } from '@/components/dashboard/configuration/configuration-panel';
import { GateConfiguration } from '@/components/dashboard/configuration/configuration-section';
import { PageTitle } from '@/components/dashboard/dashboard-page-title';
import { formatDateTime } from '@/lib/utils';
import { Columns3 } from 'lucide-react';
import {
  GatePairGrid,
  GatePairGridSkeleton,
} from '@/components/dashboard/gate/gate-pair-grid';
import {
  GateActionsSection,
  GateActionsSectionSkeleton,
} from '@/components/dashboard/gate/gate-actions-section';
import { Suspense } from 'react';
import { getOrganisation } from '@/domain/organisations';
import { getSite } from '@/domain/sites';
import { getGate } from '@/domain/gates';
import { GateTunnelActions } from '@/components/dashboard/gate/gate-tunnel-actions';
import { GateShare } from '@/components/dashboard/gate/share/gate-share';
import { Skeleton } from '@/components/ui/skeleton';
import {
  GateCreatedBy,
  GateCreatedBySkeleton,
} from '@/components/dashboard/gate/gate-created-by';

export default async function GatePage({
  params,
}: PageProps<'/dashboard/[orgId]/[siteId]/[gateId]'>) {
  const { orgId, siteId, gateId } = await params;
  // Each getter is scoped by its parent, so these three validate the whole
  // URL chain. The breadcrumb slot calls the same getters — cache hits.
  const [organisation, site, gate] = await Promise.all([
    getOrganisation(orgId),
    getSite(orgId, siteId),
    getGate(siteId, gateId),
  ]);
  if (!organisation || !site || !gate) notFound();

  return (
    <>
      <div className="my-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageTitle
          title={gate.name}
          description={gate.description}
          status={gate.status}
          icon={Columns3}
          subtitle={
            <Suspense fallback={<GateCreatedBySkeleton />}>
              <GateCreatedBy createdBy={gate.createdBy} />
            </Suspense>
          }
        />

        <div className="flex items-start gap-2">
          <Suspense fallback={<Skeleton className="h-8 w-20 rounded-md" />}>
            <GateShare
              gateId={gateId}
              gateName={gate.name}
              siteName={site.name}
            />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-8 w-32 rounded-md" />}>
            <GateTunnelActions gateId={gateId} gateName={gate.name} />
          </Suspense>
        </div>
      </div>

      <h2 className="font-heading text-lg font-semibold">Devices</h2>
      <Suspense fallback={<GatePairGridSkeleton />}>
        <GatePairGrid
          orgId={orgId}
          siteId={siteId}
          gateId={gateId}
          gateName={gate.name}
          siteName={site.name}
        />
      </Suspense>

      <Suspense
        fallback={<ConfigurationPanelSkeleton title="Gate configuration" />}
      >
        <GateConfiguration orgId={orgId} siteId={siteId} gateId={gateId} />
      </Suspense>

      <DetailCard
        title="Gate details"
        items={[
          { label: 'Integrated', value: gate.integration ? 'Yes' : 'No' },
          { label: 'Parent active', value: gate.parentStatus ? 'Yes' : 'No' },
          {
            label: 'Created',
            value: formatDateTime(gate.createdAt.toString()),
          },
          {
            label: 'Updated',
            value: formatDateTime(gate.updatedAt.toString()),
          },
        ]}
      />
      <MetadataCard meta={gate.meta} />

      <Suspense fallback={<GateActionsSectionSkeleton />}>
        <GateActionsSection orgId={orgId} siteId={siteId} gateId={gateId} />
      </Suspense>
    </>
  );
}
