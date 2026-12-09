import type { DeviceDoc } from '@/domain/database/models/core';
import type { Pair } from '@/domain/pairs';
import { TUNNEL_CAPABLE_KIND } from '@/domain/tunnel-identity';

/**
 * Pure and dependency-free (no `server-only`) — imported by a `'use
 * client'` component (device-online-indicator.tsx) as well as server
 * components/actions, so it must stay free of any server-only import.
 */

/** The only device kinds nexus polls over ISAPI today — see ISAPI_POLLABLE_KINDS. */
export const ISAPI_POLLABLE_KINDS = ['FACE_REC', 'ACCESS_CONTOLLER'] as const;
export type IsapiPollableKind = (typeof ISAPI_POLLABLE_KINDS)[number];

export function isIsapiPollableKind(kind: string): kind is IsapiPollableKind {
  return (ISAPI_POLLABLE_KINDS as readonly string[]).includes(kind);
}

export interface GateConnectivity {
  /** The gate's IoT controller (the RPi running tunnel_manager), if paired. */
  controller: DeviceDoc | null;
  /** The pair record linking the controller to this gate (`device` field set). */
  controllerPair: Pair | null;
  /** The pair record linking the entry/exit FR or HAC devices to this gate. */
  trafficPair: Pair | null;
  /** Entry-side device, only set when it's an ISAPI-pollable kind. */
  entry: DeviceDoc | null;
  /** Exit-side device, only set when it's an ISAPI-pollable kind. */
  exit: DeviceDoc | null;
}

/**
 * A gate is served by two separate `pairs` documents sharing the same
 * `gate` id — one with `device` set to the IOT_CONTROLLER, one with
 * `entry`/`exit` set to the traffic devices (confirmed live against QA:
 * both pairs carry the same `gate` reference). This resolves that join
 * from data `domain/gates.ts#getGateContext` already loads (its own
 * `devices`/`pairs`), no extra query needed.
 */
export function classifyGateConnectivity(
  devices: Map<string, DeviceDoc>,
  pairs: Pair[],
): GateConnectivity {
  const controllerPair =
    pairs.find(
      (pair) =>
        pair.device && devices.get(pair.device)?.kind === TUNNEL_CAPABLE_KIND,
    ) ?? null;
  const trafficPair = pairs.find((pair) => pair.entry || pair.exit) ?? null;

  const pollable = (deviceId: string | undefined) => {
    const device = deviceId ? devices.get(deviceId) : undefined;
    return device && isIsapiPollableKind(device.kind) ? device : null;
  };

  return {
    controller: controllerPair?.device
      ? (devices.get(controllerPair.device) ?? null)
      : null,
    controllerPair,
    trafficPair,
    entry: trafficPair ? pollable(trafficPair.entry) : null,
    exit: trafficPair ? pollable(trafficPair.exit) : null,
  };
}
