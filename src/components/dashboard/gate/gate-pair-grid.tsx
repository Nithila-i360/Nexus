import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { listPairsByGate } from '@/domain/pairs';
import { getAllDevicesForGate } from '@/domain/devices';
import { PairQuickLook } from './quick-look';
import { Skeleton } from '@/components/ui/skeleton';
import { formatPairType } from '@/lib/utils';

/**
 * Displays a grid of cards for all the Pairs connected to this gate
 * @param orgId / siteId Build each device's sync report link.
 * @param gateId MongoDB id for gate.
 * @param gateName / siteName Shown in each device's shared status text.
 */
export async function GatePairGrid({
  orgId,
  siteId,
  gateId,
  gateName,
  siteName,
}: {
  orgId: string;
  siteId: string;
  gateId: string;
  gateName: string;
  siteName?: string;
}) {
  const [pairs, devices] = await Promise.all([
    listPairsByGate(gateId),
    getAllDevicesForGate(gateId),
  ]);

  return (
    <div className="grid grid-cols-2 gap-4">
      {pairs.map((pair) => (
        <Card key={pair.id}>
          <CardHeader>
            <CardTitle className="flex gap-4 items-center">
              <span className="text-sm text-muted-foreground">
                {formatPairType(pair.type)}
              </span>
              <Badge variant={pair.active ? 'default' : 'secondary'}>
                {pair.active ? 'Active' : 'Inactive'}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <PairQuickLook
              orgId={orgId}
              siteId={siteId}
              pair={pair}
              devices={devices}
              gateName={gateName}
              siteName={siteName}
            />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** Suspense fallback mirroring GatePairGrid's card layout. */
export function GatePairGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4" aria-busy="true">
      {Array.from({ length: 4 }, (_, i) => (
        <Card key={i}>
          <CardHeader>
            <CardTitle className="flex gap-4 items-center">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <div className="space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
