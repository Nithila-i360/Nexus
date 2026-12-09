import type { DeviceDoc } from '@/domain/database/models/core';
import type { Pair } from '@/domain/pairs';
import { ControllerQuickLook } from './controller-quick-look';
import { FaceRecQuickLook } from './face-rec-quick-look';
import { HacQuickLook } from './hac-quick-look';
import { UnknownQuickLook } from './unknown-quick-look';

export function PairQuickLook({
  orgId,
  siteId,
  pair,
  devices,
  gateName,
  siteName,
}: {
  orgId: string;
  siteId: string;
  pair: Pair;
  devices: Map<string, DeviceDoc>;
  gateName: string;
  siteName?: string;
}) {
  const device = pair.device ? devices.get(pair.device) : undefined;
  switch (pair.type) {
    case 'IOT_CONTROLLER':
      return <ControllerQuickLook pair={pair} device={device} />;
    case 'ACCESS_CONTOLLER':
      return (
        <HacQuickLook
          orgId={orgId}
          siteId={siteId}
          pair={pair}
          device={device}
          gateName={gateName}
          siteName={siteName}
        />
      );
    case 'FACE_REC':
      return (
        <FaceRecQuickLook
          orgId={orgId}
          siteId={siteId}
          pair={pair}
          entryDevice={pair.entry ? devices.get(pair.entry) : undefined}
          exitDevice={pair.exit ? devices.get(pair.exit) : undefined}
          gateName={gateName}
          siteName={siteName}
        />
      );
    default:
      return <UnknownQuickLook pair={pair} />;
  }
}
