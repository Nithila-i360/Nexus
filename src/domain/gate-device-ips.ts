import { getAllDevicesForGate } from '@/domain/devices';
import { listPairsByGate } from '@/domain/pairs';

/** Every IP a gate's devices answer on (the controller's is its pair's
 *  `rpiClientId`) — the targets a Proxifier profile routes via the tunnel. */
export async function getGateDeviceIps(gateId: string): Promise<string[]> {
  const [devices, pairs] = await Promise.all([
    getAllDevicesForGate(gateId),
    listPairsByGate(gateId),
  ]);
  return [
    ...new Set(
      [
        ...[...devices.values()].map((d) => d.accessControllerIp),
        ...pairs.map((p) => p.rpiClientId),
      ].filter((ip): ip is string => Boolean(ip)),
    ),
  ];
}
