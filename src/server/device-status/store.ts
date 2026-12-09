import 'server-only';
import type { LiveDeviceView } from '@/actions/live-device-view';

/** A live read that did not work: what to tell the reader, and when. */
export interface DeviceFailure {
  message: string;
  failedAt: string;
}

/** Last good live reading, and last failed attempt, of each device, grouped
 *  by the gate that owns it. Filled only by live reads, never on its own: a
 *  device nobody has tried simply has no entry. A success clears the device's
 *  failure, so a stored failure is always newer than its stored reading.
 *  Process-global like the tunnel registry, so it is shared across tabs and
 *  reloads and reset by Leave. */
const processState = globalThis as typeof globalThis & {
  nexusDeviceStatus?: {
    readings: Map<string, Map<string, LiveDeviceView>>;
    failures: Map<string, Map<string, DeviceFailure>>;
  };
};

function state() {
  processState.nexusDeviceStatus ??= {
    readings: new Map(),
    failures: new Map(),
  };
  return processState.nexusDeviceStatus;
}

function bucket<T>(byGate: Map<string, Map<string, T>>, gateId: string) {
  const devices = byGate.get(gateId) ?? new Map<string, T>();
  byGate.set(gateId, devices);
  return devices;
}

export function recordDeviceStatus(
  gateId: string,
  deviceId: string,
  reading: LiveDeviceView,
): void {
  bucket(state().readings, gateId).set(deviceId, reading);
  bucket(state().failures, gateId).delete(deviceId);
}

export function recordDeviceFailure(
  gateId: string,
  deviceId: string,
  message: string,
): void {
  bucket(state().failures, gateId).set(deviceId, {
    message,
    failedAt: new Date().toISOString(),
  });
}

/** Everything stored for one gate, by device id. */
export function getGateDeviceStatuses(gateId: string) {
  return {
    readings: Object.fromEntries(state().readings.get(gateId) ?? []),
    failures: Object.fromEntries(state().failures.get(gateId) ?? []),
  };
}

export function clearDeviceStatuses(): void {
  state().readings.clear();
  state().failures.clear();
}
