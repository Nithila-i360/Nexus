'use server';

import { routes } from '@/lib/routes';
import { requireActiveDatabaseConnection } from '@/server/session';
import { getGateContext } from '@/domain/gates';
import { classifyGateConnectivity } from '@/domain/gate-connectivity';
import { deriveTunnelIdentity } from '@/domain/tunnel-identity';
import { getTunnelLease } from '@/server/aws/tunnel-control';
import { ensureSession, getSession } from '@/server/tunnels/session-registry';
import type { GateLiveStatus } from '@/types/live-status';

export type GateLiveStatusResult =
  | { ok: true; data: GateLiveStatus }
  | { ok: false; code: 'database_unavailable' | 'not_found' };

const ENVIRONMENT = process.env.TUNNEL_IOT_ENV ?? 'qa';

/**
 * Backs the gate page's live-status panel. Cheap on every call except the
 * one that transitions a controller from "no session" to "session" — that
 * one call checks the tunnel lease (a signed Lambda GET); every call after
 * that just reads the in-memory poll cache (see server/tunnels/session-registry.ts).
 */
export async function getGateLiveStatus(
  gateId: string,
): Promise<GateLiveStatusResult> {
  requireActiveDatabaseConnection();
  const data = await getGateContext(gateId);
  if (!data) return { ok: false, code: 'not_found' };

  const connectivity = classifyGateConnectivity(data.devices, data.pairs);
  if (!connectivity.controller) {
    return {
      ok: true,
      data: { controllerConnected: false, reason: 'no_controller' },
    };
  }

  const capability = deriveTunnelIdentity(
    { device: connectivity.controller, organisation: data.organisation },
    ENVIRONMENT,
  );
  if (!capability.capable) {
    return {
      ok: true,
      data: { controllerConnected: false, reason: capability.reason },
    };
  }

  const identity = capability.identity;
  const controllerId = connectivity.controller._id.toString();

  if (!getSession(controllerId)) {
    const lease = await getTunnelLease(identity);
    if (lease.status === 401) {
      return {
        ok: true,
        data: { controllerConnected: false, reason: 'sign_in_required' },
      };
    }
    if (lease.status !== 200 || lease.body.status !== 'up' || !lease.body.url) {
      return {
        ok: true,
        data: { controllerConnected: false, reason: 'tunnel_not_open' },
      };
    }
    ensureSession(
      controllerId,
      `${connectivity.controller.name} · ${data.gate.name}`,
      routes.gate(
        data.organisation._id.toString(),
        data.site._id.toString(),
        data.gate._id.toString(),
      ),
      lease.body.url,
    );
  }

  return { ok: true, data: { controllerConnected: true } };
}
