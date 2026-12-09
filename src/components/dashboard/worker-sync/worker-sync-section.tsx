import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { hasHammerTechLink, type WorkerSource } from '@/domain/worker-source';
import { WorkerSyncCard } from './worker-sync-card';

export const NO_TPC_MESSAGE =
  "No TPC record found. This worker's HammerTech sync link is missing.";

/**
 * The worker page's "Sync status" card: HammerTech workers only (the same
 * rule as the source badge), so IGT workers render nothing. `source` comes
 * from the page's cached TPC lookup; without a TPC record there's nothing
 * to compare, so the card shows one message and no button.
 */
export function WorkerSyncSection({
  orgId,
  workerId,
  source,
}: {
  orgId: string;
  workerId: string;
  source: WorkerSource;
}) {
  if (!hasHammerTechLink(source)) return null;
  return (
    <Card className="shadow-xs border-slate-200 bg-white">
      <CardHeader>
        <CardTitle className="text-base font-semibold text-slate-800">
          Sync status
        </CardTitle>
      </CardHeader>
      <CardContent>
        {source.source === 'HAMMERTECH' && source.tpc ? (
          <WorkerSyncCard orgId={orgId} workerId={workerId} />
        ) : (
          <p className="text-sm text-amber-800">{NO_TPC_MESSAGE}</p>
        )}
      </CardContent>
    </Card>
  );
}
