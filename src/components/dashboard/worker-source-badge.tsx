import { TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { formatDateTime } from '@/lib/utils';
import { findTpcWorkerByIgId, getWorker } from '@/domain/workers';
import { workerSource, type WorkerSource } from '@/domain/worker-source';

const badgeClass =
  'border-none px-2.5 py-0.5 text-xs font-medium rounded-full cursor-default';

function tooltipLines(source: WorkerSource): string[] {
  if (source.source === 'HAMMERTECH') {
    if (!source.tpc)
      return [
        'Created by the HammerTech sync, but no TPC record links to this worker.',
        'Expected on QA test data; in production it means the sync link is broken.',
      ];
    return [
      ...(source.syncMarked
        ? []
        : [
            `In TPC, but not marked as HammerTech-synced (createdBy: ${source.createdBy ?? 'none'})`,
          ]),
      `HammerTech ID: ${source.tpc.hammertechId ?? '—'}`,
      `Unique code: ${source.tpc.uniqueCode ?? '—'}`,
      `TPC last updated: ${formatDateTime(source.tpc.updatedAt)}`,
    ];
  }
  // TODO: resolve the account's identity from dtvd_auth.accounts.
  if (source.createdByKind === 'ACCOUNT')
    return [`Added by account ${source.accountId}`];
  if (source.createdByKind === 'SYSTEM') return ['Created by sysUser'];
  return [`Created by ${source.raw ?? 'unknown'}`];
}

/**
 * IGT vs HammerTech badge for the worker profile header. Streams behind
 * Suspense: `getWorker` and the TPC lookup are the page's own cached calls.
 */
export async function WorkerSourceBadge({
  orgId,
  workerId,
}: {
  orgId: string;
  workerId: string;
}) {
  const [worker, tpc] = await Promise.all([
    getWorker(orgId, workerId),
    findTpcWorkerByIgId(orgId, workerId),
  ]);
  if (!worker) return null;
  const source = workerSource(worker, tpc);

  const badge =
    source.source === 'IGT' ? (
      <Badge
        variant="outline"
        tabIndex={0}
        className={`${badgeClass} bg-sky-100 text-sky-800`}
      >
        IGT
      </Badge>
    ) : source.tpc && source.syncMarked ? (
      <Badge
        variant="outline"
        tabIndex={0}
        className={`${badgeClass} bg-violet-100 text-violet-800`}
      >
        HammerTech
      </Badge>
    ) : source.tpc ? (
      <Badge
        variant="outline"
        tabIndex={0}
        className={`${badgeClass} bg-amber-100 text-amber-800`}
      >
        <TriangleAlert />
        HammerTech
      </Badge>
    ) : (
      <Badge
        variant="outline"
        tabIndex={0}
        className={`${badgeClass} bg-amber-100 text-amber-800`}
      >
        <TriangleAlert />
        HammerTech · no TPC record
      </Badge>
    );

  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent>
        <div className="space-y-0.5">
          {tooltipLines(source).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

export function WorkerSourceBadgeSkeleton() {
  return <Skeleton className="h-5 w-20 rounded-full" />;
}
