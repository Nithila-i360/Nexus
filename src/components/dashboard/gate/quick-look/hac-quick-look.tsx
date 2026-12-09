import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { SyncReportLink } from '@/components/dashboard/device/sync-report-link';
import { routes } from '@/lib/routes';
import type { DeviceDoc } from '@/domain/database/models/core';
import type { Pair } from '@/domain/pairs';
import { InfoRow } from './info-row';
import { LiveDeviceView } from '@/components/dashboard/live-status/live-device-view';
import { Separator } from '@/components/ui/separator';

function doorProfileNumbers(doorProfile: string | undefined): string[] {
  return (
    doorProfile
      ?.split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry && entry !== 'undefined') ?? []
  );
}

/** ACCESS_CONTOLLER (Hikvision Access Controller / card reader). Only ever
 *  a single device on the pair (`pair.device`). */
export function HacQuickLook({
  orgId,
  siteId,
  pair,
  device,
  gateName,
  siteName,
}: {
  orgId: string;
  siteId: string;
  pair: Pair;
  device: DeviceDoc | undefined;
  gateName: string;
  siteName?: string;
}) {
  const doorProfiles = doorProfileNumbers(pair.doorProfile);

  return (
    <Card className="shadow-none py-4">
      <CardContent className="px-4">
        <LiveDeviceView
          gateId={pair.gate}
          deviceId={pair.device}
          faces={false}
          share={{
            title: device?.name ?? 'Access controller',
            brand: device?.brand,
            ip: device?.accessControllerIp,
            gateName,
            siteName,
          }}
          // Styled like the FR card's TabsList so the two cards line up.
          lead={
            <div className="inline-flex h-9 w-fit items-center rounded-full bg-muted p-1 text-muted-foreground">
              <span className="inline-flex h-full items-center gap-2 rounded-full bg-background px-3 text-sm font-medium text-foreground">
                Door profile
                {doorProfiles.length > 0 ? (
                  doorProfiles.map((profile) => (
                    <Badge key={profile} variant="secondary" className="h-5">
                      {profile}
                    </Badge>
                  ))
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </span>
            </div>
          }
          header={
            <>
              <p className="font-medium">
                {device?.name ?? 'Unknown access controller'}
              </p>
              <p className="text-xs text-muted-foreground">
                {device?.brand ?? '—'} · Serial No: {device?.serialNo ?? '—'}
              </p>
            </>
          }
          actions={
            pair.device && (
              <SyncReportLink
                href={routes.deviceSync(orgId, siteId, pair.gate, pair.device)}
              />
            )
          }
        >
          <InfoRow label="Device IP" copy={device?.accessControllerIp} />
          <Separator />
        </LiveDeviceView>
      </CardContent>
    </Card>
  );
}
