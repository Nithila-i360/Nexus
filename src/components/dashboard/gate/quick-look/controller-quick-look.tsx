import { Card, CardContent } from '@/components/ui/card';
import { InfoRow } from './info-row';
import type { DeviceDoc } from '@/domain/database/models/core';
import type { Pair } from '@/domain/pairs';

/** IOT_CONTROLLER (the Raspberry Pi running tunnel_manager) — not a
 *  Hikvision/ISAPI device, so no brand/fingerprint badge or worker-sync
 *  footer; its live tunnel state already has its own control on the gate
 *  page header. */
export function ControllerQuickLook({
  pair,
  device,
}: {
  pair: Pair;
  device: DeviceDoc | undefined;
}) {
  return (
    <Card className="shadow-none py-4">
      <CardContent className="space-y-4 px-4">
        <div>
          <p className="font-medium">{device?.name ?? 'Unknown controller'}</p>
          <p className="text-xs text-muted-foreground">
            Serial No: {device?.serialNo ?? '—'} · Thing name:{' '}
            {device?.thingName ?? '—'}
          </p>
        </div>

        <InfoRow label="RPI IP" copy={pair.rpiClientId} />
      </CardContent>
    </Card>
  );
}
