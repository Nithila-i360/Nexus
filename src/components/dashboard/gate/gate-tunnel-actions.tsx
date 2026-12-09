import { getAllDevicesForGate } from '@/domain/devices';
import { listPairsByGate } from '@/domain/pairs';
import { TUNNEL_CAPABLE_KIND } from '@/domain/tunnel-identity';
import { getSession } from '@/server/tunnels/session-registry';
import { TunnelActions } from './tunnel-actions';

/** Tunnel actions for the gate's IOT_CONTROLLER; open only if a session exists. */
export async function GateTunnelActions({
  gateId,
  gateName,
}: {
  gateId: string;
  gateName: string;
}) {
  const [deviceMap, pairs] = await Promise.all([
    getAllDevicesForGate(gateId),
    listPairsByGate(gateId),
  ]);
  const devices = [...deviceMap.values()];
  const controller = devices.find((d) => d.kind === TUNNEL_CAPABLE_KIND);
  if (!controller) return null;
  const deviceId = controller._id.toString();

  // The controller's IP is on its pair as `rpiClientId`.
  const deviceIps = [
    ...new Set(
      [
        ...devices.map((d) => d.accessControllerIp),
        ...pairs.map((p) => p.rpiClientId),
      ].filter((ip): ip is string => Boolean(ip)),
    ),
  ];

  return (
    <TunnelActions
      deviceId={deviceId}
      gateName={gateName}
      deviceIps={deviceIps}
      initialUrl={getSession(deviceId)?.tunnelUrl ?? null}
    />
  );
}
