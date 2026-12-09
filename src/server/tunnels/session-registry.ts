import 'server-only';

/** Tunnels this agent has open, keyed by IOT_CONTROLLER device id. */

export interface TunnelSession {
  deviceId: string;
  label: string;
  /** The gate page the tunnel belongs to, for the open-tunnels menu. */
  href: string;
  tunnelUrl: string;
  openedAt: number;
}

const processState = globalThis as typeof globalThis & {
  nexusTunnelRegistry?: Map<string, TunnelSession>;
};

function sessions() {
  processState.nexusTunnelRegistry ??= new Map();
  return processState.nexusTunnelRegistry;
}

/** Re-registering the same URL keeps `openedAt` but refreshes label and href. */
export function ensureSession(
  deviceId: string,
  label: string,
  href: string,
  tunnelUrl: string,
): void {
  const existing = sessions().get(deviceId);
  sessions().set(deviceId, {
    deviceId,
    label,
    href,
    tunnelUrl,
    openedAt:
      existing?.tunnelUrl === tunnelUrl ? existing.openedAt : Date.now(),
  });
}

export function getSession(deviceId: string): TunnelSession | undefined {
  return sessions().get(deviceId);
}

export function stopSession(deviceId: string): void {
  sessions().delete(deviceId);
}

export function stopAllSessions(): void {
  sessions().clear();
}

export function listSessions(): TunnelSession[] {
  return [...sessions().values()].sort((a, b) => a.openedAt - b.openedAt);
}
