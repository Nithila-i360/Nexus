'use server';

import { routes } from '@/lib/routes';
import { setTimeout as sleep } from 'node:timers/promises';
import { requireActiveDatabaseConnection } from '@/server/session';
import { getDeviceContext } from '@/domain/devices';
import {
  deriveTunnelIdentity,
  type TunnelIdentity,
} from '@/domain/tunnel-identity';
import {
  closeTunnelLease,
  getTunnelLease,
  openTunnelLease,
  type TunnelLeaseResponse,
} from '@/server/aws/tunnel-control';
import { getGateDeviceIps } from '@/domain/gate-device-ips';
import { parseTunnelUrl } from '@/lib/tunnel-url';
import {
  buildProfile,
  proxifierProfileFilename,
} from '@/lib/proxifier-profile';
import { launchProxifierProfile as launchProfile } from '@/server/proxifier/launch';
import {
  ensureSession,
  listSessions,
  stopSession,
} from '@/server/tunnels/session-registry';

export interface TunnelActionError {
  ok: false;
  code: string;
  message: string;
  owner?: string | null;
}
export type TunnelActionResult<T> = { ok: true; data: T } | TunnelActionError;

export interface TunnelLeaseStatus {
  status: 'unknown' | 'starting' | 'up' | 'failed' | 'closing' | 'closed';
  url: string | null;
  requestId: string | null;
  /** Assumed-role ARN of the agent who opened this lease, if any. */
  owner: string | null;
  /** Whether the current agent is that owner — the Lambda computes this
   *  itself (every call, GET included, is IAM-authenticated) rather than
   *  nexus threading agent identity through separately. */
  isOwner: boolean;
}

const ENVIRONMENT = process.env.TUNNEL_IOT_ENV ?? 'qa';
const OPEN_POLL_MS = 5000;
const OPEN_POLL_TRIES = 3;

const ERROR_COPY: Record<string, string> = {
  device_busy:
    'Another agent already has a tunnel request in flight for this device.',
  not_owner: 'Only the agent who opened this tunnel can close it.',
  no_lease: 'There is no tunnel to close.',
  conflict: 'The tunnel state just changed — try again.',
  command_publish_failed: 'The device did not receive the command. Try again.',
  missing_fields: 'The tunnel request was malformed.',
  bad_json: 'The tunnel request was malformed.',
  sign_in_required: 'Sign in to control this tunnel.',
  not_configured: 'Tunnel control is not configured.',
  database_unavailable: 'The database connection is unavailable.',
  not_found: 'Device not found.',
  not_tunnel_capable: 'This device cannot open a tunnel.',
  still_closing:
    'The previous tunnel is still closing. Wait a moment, then try again.',
  still_starting:
    'The tunnel is taking longer than usual to start. Refresh in a moment to check on it.',
  no_live_tunnel: 'Open the tunnel first, then connect with Proxifier.',
  proxifier_unsupported:
    'Proxifier could not be launched automatically on this computer.',
  proxifier_launch_failed: 'Proxifier could not be launched.',
  open_failed: 'The controller could not open the tunnel. Try again.',
};

function errorResult(code: string, owner?: string | null): TunnelActionError {
  return {
    ok: false,
    code,
    message: ERROR_COPY[code] ?? `Tunnel request failed (${code}).`,
    owner,
  };
}

async function resolveIdentity(
  deviceId: string,
): Promise<
  { identity: TunnelIdentity; label: string; href: string } | TunnelActionError
> {
  requireActiveDatabaseConnection();
  const data = await getDeviceContext(deviceId);
  if (!data) return errorResult('not_found');

  const capability = deriveTunnelIdentity(data, ENVIRONMENT);
  if (!capability.capable) return errorResult('not_tunnel_capable');
  const label = data.gate
    ? `${data.device.name} · ${data.gate.name}`
    : data.device.name;
  const orgId = data.organisation._id.toString();
  const href =
    data.gate && data.site
      ? routes.gate(orgId, data.site._id.toString(), data.gate._id.toString())
      : routes.orgDevice(orgId, deviceId);
  return { identity: capability.identity, label, href };
}

function toResult<T>(response: TunnelLeaseResponse): TunnelActionResult<T> {
  if (response.status === 200 || response.status === 202) {
    return { ok: true, data: response.body as T };
  }
  return errorResult(response.body.error ?? 'unknown', response.body.owner);
}

async function performTunnelCall<T>(
  deviceId: string,
  fn: (identity: TunnelIdentity) => Promise<TunnelLeaseResponse>,
): Promise<TunnelActionResult<T>> {
  const resolved = await resolveIdentity(deviceId);
  if ('ok' in resolved) return resolved;
  return toResult<T>(await fn(resolved.identity));
}

export async function openTunnel(deviceId: string) {
  return performTunnelCall<{ requestId: string }>(deviceId, openTunnelLease);
}

export async function getTunnelStatus(deviceId: string) {
  const resolved = await resolveIdentity(deviceId);
  if ('ok' in resolved) return resolved;
  const result = toResult<TunnelLeaseStatus>(
    await getTunnelLease(resolved.identity),
  );
  if (!result.ok) return result;
  const { status, url, isOwner } = result.data;
  if (status === 'up' && url && isOwner) {
    ensureSession(deviceId, resolved.label, resolved.href, url);
  } else {
    stopSession(deviceId);
  }
  return result;
}

/** The Lambda's POST only queues the open (202), so wait for `up` here. */
export async function openTunnelAndWait(
  deviceId: string,
): Promise<TunnelActionResult<{ url: string }>> {
  const resolved = await resolveIdentity(deviceId);
  if ('ok' in resolved) return resolved;
  const { identity, label, href } = resolved;
  const register = (url: string) => {
    ensureSession(deviceId, label, href, url);
    return { ok: true as const, data: { url } };
  };

  // The Lambda lets an owner re-open a closing or already-up lease.
  const current = toResult<TunnelLeaseStatus>(await getTunnelLease(identity));
  if (!current.ok) return current;
  if (current.data.status === 'closing') return errorResult('still_closing');
  if (
    current.data.status === 'up' &&
    current.data.url &&
    current.data.isOwner
  ) {
    return register(current.data.url);
  }

  const opened = await openTunnelLease(identity);
  if (opened.status === 409 && opened.body.status === 'closing') {
    return errorResult('still_closing');
  }
  const openResult = toResult(opened);
  if (!openResult.ok) return openResult;

  for (let attempt = 0; attempt < OPEN_POLL_TRIES; attempt++) {
    await sleep(OPEN_POLL_MS);
    const lease = toResult<TunnelLeaseStatus>(await getTunnelLease(identity));
    if (!lease.ok) return lease;
    if (lease.data.status === 'up' && lease.data.url) {
      return register(lease.data.url);
    }
    if (lease.data.status === 'failed') return errorResult('open_failed');
  }
  return errorResult('still_starting');
}

export async function closeTunnel(deviceId: string) {
  const result = await performTunnelCall<{
    requestId: string | null;
    status?: string;
  }>(deviceId, closeTunnelLease);
  // `no_lease` means the Lambda already considers the lease gone — treat
  // it the same as a successful close (matches the client's own
  // handleClose logic) so the in-memory session doesn't linger and get
  // served as a live 200 by the Proxifier auto-update route once the
  // Lambda-side lease is actually dead.
  if (result.ok || result.code === 'no_lease') stopSession(deviceId);
  return result;
}

/** The Lambda's close only queues it too, so wait for the lease to be gone. */
export async function closeTunnelAndWait(
  deviceId: string,
): Promise<TunnelActionResult<{ requestId: string | null }>> {
  const closed = await closeTunnel(deviceId);
  if (!closed.ok)
    return closed.code === 'no_lease'
      ? { ok: true, data: { requestId: null } }
      : closed;
  const resolved = await resolveIdentity(deviceId);
  if ('ok' in resolved) return resolved;

  for (let attempt = 0; attempt < OPEN_POLL_TRIES; attempt++) {
    await sleep(OPEN_POLL_MS);
    const lease = toResult<TunnelLeaseStatus>(
      await getTunnelLease(resolved.identity),
    );
    if (!lease.ok) return lease;
    if (lease.data.status !== 'closing' && lease.data.status !== 'up') {
      return { ok: true, data: { requestId: closed.data.requestId } };
    }
  }
  return errorResult('still_closing');
}

export async function getOpenTunnels() {
  return listSessions();
}

/** Writes the gate's profile and launches Proxifier with it on this machine.
 *  Everything is re-derived server-side from the live lease (which must be
 *  up and owned by this agent) — the browser only supplies the controller's
 *  `deviceId`. On any failure the UI
 *  falls back to the manual download + import flow. */
export async function launchProxifierProfile(
  deviceId: string,
): Promise<TunnelActionResult<{ launched: true }>> {
  const resolved = await resolveIdentity(deviceId);
  if ('ok' in resolved) return resolved;
  // The in-memory session can be stale (lease expired, closed or taken over
  // elsewhere), so ask the Lambda: it decides ownership and liveness.
  const lease = toResult<TunnelLeaseStatus>(
    await getTunnelLease(resolved.identity),
  );
  if (!lease.ok) return lease;
  const { status, url, isOwner } = lease.data;
  if (status !== 'up' || !url) return errorResult('no_live_tunnel');
  if (!isOwner) return errorResult('not_owner');
  const context = await getDeviceContext(deviceId);
  const gate = context?.gate;
  if (!gate) return errorResult('not_found');

  try {
    const { host, port } = parseTunnelUrl(url);
    const deviceIps = await getGateDeviceIps(gate._id.toString());
    const launched = await launchProfile(
      proxifierProfileFilename(gate.name, deviceId),
      buildProfile(host, port, deviceIps),
    );
    return launched
      ? { ok: true, data: { launched: true } }
      : errorResult('proxifier_unsupported');
  } catch {
    return errorResult('proxifier_launch_failed');
  }
}
