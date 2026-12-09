import type { ReactNode } from 'react';
import { Fingerprint } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { SyncReportLink } from '@/components/dashboard/device/sync-report-link';
import { routes } from '@/lib/routes';
import type { DeviceDoc } from '@/domain/database/models/core';
import type { Pair } from '@/domain/pairs';
import { InfoRow } from './info-row';
import { LiveDeviceView } from '@/components/dashboard/live-status/live-device-view';
import { Separator } from '@/components/ui/separator';

function FrTabContent({
  orgId,
  siteId,
  gateId,
  deviceId,
  side,
  label,
  ip,
  brand,
  serialNo,
  fingerprintCapable,
  gateName,
  siteName,
  sideTabs,
}: {
  orgId: string;
  siteId: string;
  gateId: string;
  deviceId: string | undefined;
  side: 'entry' | 'exit';
  label: string | undefined;
  ip: string | null | undefined;
  brand: string | null | undefined;
  serialNo: string | null | undefined;
  fingerprintCapable: boolean | null | undefined;
  gateName: string;
  siteName?: string;
  /** Entry/Exit switcher, rendered on the top row, left of the actions. */
  sideTabs: ReactNode;
}) {
  return (
    <LiveDeviceView
      gateId={gateId}
      deviceId={deviceId}
      lead={sideTabs}
      share={{
        title: `${side === 'entry' ? 'Entry' : 'Exit'} FR${label ? `: ${label}` : ''}`,
        brand,
        ip,
        gateName,
        siteName,
      }}
      header={
        <>
          <p className="font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">
            {brand ?? '—'} · Serial No: {serialNo ?? '—'}
          </p>
        </>
      }
      actions={
        deviceId && (
          <SyncReportLink
            href={routes.deviceSync(orgId, siteId, gateId, deviceId)}
          />
        )
      }
    >
      <InfoRow label="Device IP" copy={ip} />
      <Separator />
      {fingerprintCapable && (
        <Badge variant="outline">
          <Fingerprint /> Fingerprint capable
        </Badge>
      )}
    </LiveDeviceView>
  );
}

export function FaceRecQuickLook({
  orgId,
  siteId,
  pair,
  entryDevice,
  exitDevice,
  gateName,
  siteName,
}: {
  orgId: string;
  siteId: string;
  pair: Pair;
  entryDevice: DeviceDoc | undefined;
  exitDevice: DeviceDoc | undefined;
  gateName: string;
  siteName?: string;
}) {
  const sideTabs = (
    <TabsList>
      <TabsTrigger value="entry" disabled={!pair.entry}>
        Entry FR
      </TabsTrigger>
      {pair.exit && (
        <TabsTrigger value="exit" disabled={!pair.exit}>
          Exit FR
        </TabsTrigger>
      )}
    </TabsList>
  );

  return (
    <Card className="shadow-none py-4">
      <CardContent className="px-4">
        <Tabs defaultValue={pair.entry ? 'entry' : 'exit'}>
          <TabsContent value="entry">
            <FrTabContent
              orgId={orgId}
              siteId={siteId}
              gateId={pair.gate}
              deviceId={pair.entry}
              side="entry"
              label={pair.entryLabel}
              ip={entryDevice?.accessControllerIp}
              brand={entryDevice?.brand}
              serialNo={entryDevice?.serialNo}
              fingerprintCapable={entryDevice?.isFingerprintCapable}
              gateName={gateName}
              siteName={siteName}
              sideTabs={sideTabs}
            />
          </TabsContent>
          <TabsContent value="exit">
            <FrTabContent
              orgId={orgId}
              siteId={siteId}
              gateId={pair.gate}
              deviceId={pair.exit}
              side="exit"
              label={pair.exitLabel}
              ip={exitDevice?.accessControllerIp}
              brand={exitDevice?.brand}
              serialNo={exitDevice?.serialNo}
              fingerprintCapable={exitDevice?.isFingerprintCapable}
              gateName={gateName}
              siteName={siteName}
              sideTabs={sideTabs}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
