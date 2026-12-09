'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import { getGateDeviceStatuses } from '@/server/device-status/store';
import type { DeviceFailure } from '@/server/device-status/store';
import type { LiveDeviceView } from '@/actions/live-device-view';

export type { DeviceFailure };

export interface StoredGateStatuses {
  readings: Record<string, LiveDeviceView>;
  failures: Record<string, DeviceFailure>;
}

/** What the server already holds for this gate's devices, by device id: the
 *  last good reading and the last failed attempt. Reads the store only: it
 *  never reaches a device, so devices nobody has tried are simply absent. */
export async function getStoredGateStatuses(
  gateId: string,
): Promise<StoredGateStatuses> {
  requireActiveDatabaseConnection();
  return getGateDeviceStatuses(gateId);
}
