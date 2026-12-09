import { getAllDevicesForGate } from '@/domain/devices';
import { listPairsByGate } from '@/domain/pairs';
import { GateShareMenu } from './gate-share-menu';
import type { GateShareDevice } from './gate-share-text';

/** Share menu for the gate page header. The live devices are the face
 *  recognition (entry and exit) and access controller devices; the gate's
 *  controller has no live status to share. */
export async function GateShare({
  gateId,
  gateName,
  siteName,
}: {
  gateId: string;
  gateName: string;
  siteName?: string;
}) {
  const [pairs, deviceMap] = await Promise.all([
    listPairsByGate(gateId),
    getAllDevicesForGate(gateId),
  ]);

  const device = (id: string | undefined, title: string): GateShareDevice[] => {
    if (!id) return [];
    const doc = deviceMap.get(id);
    return [{ id, title, brand: doc?.brand, ip: doc?.accessControllerIp }];
  };

  const devices = pairs.flatMap((pair) => {
    if (pair.type === 'FACE_REC') {
      return [
        ...device(
          pair.entry,
          `Entry FR${pair.entryLabel ? `: ${pair.entryLabel}` : ''}`,
        ),
        ...device(
          pair.exit,
          `Exit FR${pair.exitLabel ? `: ${pair.exitLabel}` : ''}`,
        ),
      ];
    }
    if (pair.type === 'ACCESS_CONTOLLER') {
      return device(
        pair.device,
        deviceMap.get(pair.device ?? '')?.name ?? 'Access controller',
      );
    }
    return [];
  });

  return (
    <GateShareMenu
      gateId={gateId}
      gateName={gateName}
      siteName={siteName}
      devices={devices}
    />
  );
}
