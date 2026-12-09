import type { DeviceDoc, OrganisationDoc } from '@/domain/database/models/core';

/**
 * A device can open an on-demand tunnel only when it's the gate's IoT
 * controller (the Raspberry Pi running tunnel_manager) — not every reader
 * paired to a gate, and not every device that happens to carry a
 * `thingName`. `kind` is a free string in the source data (no enum), and
 * the real value is `IOT_CONTROLLER`.
 *
 * Pure and dependency-free (no `server-only`) — imported by a `'use
 * client'` component (device-online-indicator.tsx), so it must stay free
 * of any server-only import.
 */
export const TUNNEL_CAPABLE_KIND = 'IOT_CONTROLLER';

export interface TunnelIdentity {
  controller: string;
  tenant: string;
  org: string;
  environment: string;
}

export type TunnelCapability =
  | { capable: true; identity: TunnelIdentity }
  | {
      capable: false;
      reason: 'not_iot_controller' | 'no_thing_name' | 'no_tenant';
    };

/** Mirrors the command topic the device subscribes to: scripts/tunnel-device-lookup.mjs in the spike. */
export function deriveTunnelIdentity(
  data: {
    device: Pick<DeviceDoc, 'kind' | 'thingName'>;
    organisation: Pick<OrganisationDoc, 'tenant'> & {
      _id: { toString(): string };
    };
  },
  environment: string,
): TunnelCapability {
  const { device, organisation } = data;
  if (device.kind !== TUNNEL_CAPABLE_KIND) {
    return { capable: false, reason: 'not_iot_controller' };
  }
  if (!device.thingName) {
    return { capable: false, reason: 'no_thing_name' };
  }
  if (!organisation.tenant) {
    return { capable: false, reason: 'no_tenant' };
  }
  return {
    capable: true,
    identity: {
      controller: device.thingName,
      org: organisation._id.toString(),
      tenant: organisation.tenant,
      environment,
    },
  };
}
