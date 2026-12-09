'use client';

import type { ReactNode } from 'react';
import { TUNNEL_CAPABLE_KIND } from '@/domain/tunnel-identity';
import { isIsapiPollableKind } from '@/domain/gate-connectivity';
import { useGateLiveStatus } from './use-gate-live-status';
import { useTunnelLinkState } from '@/components/dashboard/tunnel/tunnel-control';
import { ConnectivityIcon, type ConnectivityTone } from './connectivity-icon';

/**
 * A device only gets a connectivity icon when nexus has a concept of
 * checking it at all (the controller's own tunnel, or a FR/HAC whose gate
 * has one) — resolves to `null` for kinds with no connectivity story
 * (KIOSK, portable clients), so callers fall back to their own default
 * icon entirely.
 */
export function DeviceOnlineIndicator({
  deviceId,
  kind,
  gateId,
  fallbackIcon,
}: {
  deviceId: string;
  kind: string;
  gateId: string | null;
  /** Pre-rendered (e.g. `<Cpu className="size-5" />`), not a component
   *  reference — a bare component type can't cross the server/client
   *  boundary as a prop into this 'use client' component. */
  fallbackIcon: ReactNode;
}) {
  const tone = useDeviceConnectivityTone({ deviceId, kind, gateId });
  if (tone) return <ConnectivityIcon tone={tone} />;
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
      {fallbackIcon}
    </span>
  );
}

/** The tone alone, for a caller that wants to tint its own icon (e.g. the
 *  sidebar tree) rather than render the boxed ConnectivityIcon. Always
 *  calls both underlying hooks (each gated by `enabled`) so this is safe
 *  to call unconditionally regardless of `kind`. `null` means "nothing to
 *  color right now". */
export function useDeviceConnectivityTone({
  deviceId,
  kind,
  gateId,
}: {
  deviceId: string;
  kind: string;
  gateId: string | null;
}): ConnectivityTone | null {
  const isController = kind === TUNNEL_CAPABLE_KIND;
  const isTraffic =
    !isController && Boolean(gateId) && isIsapiPollableKind(kind);

  const { linkState: controllerTone } = useTunnelLinkState(
    deviceId,
    isController,
  );
  const trafficTone = useTrafficConnectivityTone(gateId ?? '', isTraffic);

  if (isController) return controllerTone;
  if (isTraffic) return trafficTone;
  return null;
}

/** There's no per-device poll anymore (live data is manual-fetch only,
 *  see `LiveDeviceView`) — the gate controller's tunnel being open **is**
 *  a traffic device's connectivity signal now. `null` (not `'error'`)
 *  while the tunnel's closed — that's a normal, common state, not a
 *  fault. */
function useTrafficConnectivityTone(
  gateId: string,
  enabled: boolean,
): ConnectivityTone | null {
  const { data: result } = useGateLiveStatus(gateId, enabled);
  if (!enabled) return null;
  const connected = Boolean(result?.ok && result.data.controllerConnected);
  return connected ? 'live' : null;
}
