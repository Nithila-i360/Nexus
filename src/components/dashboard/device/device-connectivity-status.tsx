'use client';

import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { useGateLiveStatus } from '@/components/dashboard/live-status/use-gate-live-status';
import { LiveDeviceView } from '@/components/dashboard/live-status/live-device-view';
import { SyncReportLink } from './sync-report-link';

/**
 * FR/HAC devices don't get their own "open tunnel" control — a tunnel
 * belongs to the gate's IOT_CONTROLLER, not the individual reader. This
 * reads the same gate-scoped `controllerConnected` flag the gate page's
 * header uses, and either points back to the gate to open the tunnel, or
 * hands off to the same manual "Fetch device status" view and sync report
 * link the gate page itself uses — one live-status experience, not two.
 */
export function DeviceConnectivityStatus({
  gateId,
  gateName,
  gateHref,
  syncHref,
  deviceId,
  deviceName,
  deviceIp,
  deviceKind,
  role,
}: {
  gateId: string;
  gateName: string;
  gateHref: string;
  syncHref: string;
  deviceId: string;
  deviceName: string;
  deviceIp: string | null;
  deviceKind: 'FACE_REC' | 'ACCESS_CONTOLLER';
  role: 'Entry' | 'Exit';
}) {
  const liveStatus = useGateLiveStatus(gateId);
  const result = liveStatus.data;
  const connected = Boolean(result?.ok && result.data.controllerConnected);

  if (!connected) {
    return (
      <Card className="border p-5 shadow-sm">
        <h2 className="mb-1 font-heading font-semibold">Live status</h2>
        <p className="text-sm text-muted-foreground">
          Tunnel closed. Open it from{' '}
          <Link className="text-primary hover:underline" href={gateHref}>
            {gateName}
          </Link>
          .
        </p>
      </Card>
    );
  }

  return (
    <Card className="border p-5 shadow-sm">
      <LiveDeviceView
        gateId={gateId}
        deviceId={deviceId}
        faces={deviceKind === 'FACE_REC'}
        share={{
          title: `${role} ${deviceKind === 'FACE_REC' ? 'FR' : 'access controller'} — ${deviceName}`,
          ip: deviceIp,
          gateName,
        }}
        header={<h2 className="font-heading font-semibold">Live status</h2>}
        actions={<SyncReportLink href={syncHref} />}
      />
    </Card>
  );
}
