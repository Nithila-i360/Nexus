'use client';

import { useState } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { WorkerSummaryCard } from '@/components/dashboard/worker-summary-card';
import { routes } from '@/lib/routes';
import type { PeopleType, StatusCounts } from '@/domain/workers';

type Mode = Extract<PeopleType, 'all' | 'workers'>;

/**
 * The org page's worker summary, switchable between everyone (visitors
 * included) and workers only. "View all workers" opens the list with the
 * same filter. Orgs without visitors get the plain card, no switch.
 */
export function OrgWorkerSummary({
  orgId,
  counts,
}: {
  orgId: string;
  counts: Record<PeopleType, StatusCounts>;
}) {
  const [mode, setMode] = useState<Mode>('all');
  if (!counts.visitors.total)
    return <WorkerSummaryCard {...counts.workers} orgId={orgId} />;
  return (
    <WorkerSummaryCard
      {...counts[mode]}
      orgId={orgId}
      totalLabel={mode === 'all' ? 'Total (incl. visitors)' : 'Total Workers'}
      href={`${routes.orgWorkers(orgId)}${mode === 'workers' ? '?type=workers' : ''}`}
      actions={
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={mode}
          // Radix allows deselecting a single toggle; keep the current mode then.
          onValueChange={(next) => next && setMode(next as Mode)}
        >
          <ToggleGroupItem value="all">
            With visitors ({counts.all.total})
          </ToggleGroupItem>
          <ToggleGroupItem value="workers">
            Workers only ({counts.workers.total})
          </ToggleGroupItem>
        </ToggleGroup>
      }
    />
  );
}
