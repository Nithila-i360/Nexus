'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';
import { getStoredGateStatuses } from '@/actions/gate-device-status';

/** What the server already holds for this gate's devices, by device id. One
 *  request per gate, shared by every card on the page. Never reaches a
 *  device, so it is safe to call on page load. */
export function useStoredGateStatuses(gateId: string) {
  return useQuery(
    queryOptions({
      queryKey: ['stored-gate-statuses', gateId],
      queryFn: () => getStoredGateStatuses(gateId),
    }),
  );
}
