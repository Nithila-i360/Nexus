'use client';

/**
 * Polls the gate's live connectivity/status panel. Gated on sign-in like
 * useTunnelLease — the underlying action's first call per controller
 * session is a signed Lambda GET, so polling while signed out would just
 * repeatedly hit sign_in_required for no benefit.
 */

import { queryOptions, useQuery } from '@tanstack/react-query';
import { getGateLiveStatus } from '@/actions/gate-live-status';
import { useAgentSession } from '../session/agent-session-provider';

const POLL_MS = 5_000;

export function useGateLiveStatus(gateId: string, enabled = true) {
  const { isSignedIn } = useAgentSession();

  return useQuery(
    queryOptions({
      queryKey: ['gate-live-status', gateId],
      queryFn: () => getGateLiveStatus(gateId),
      enabled: isSignedIn && enabled,
      refetchInterval: POLL_MS,
    }),
  );
}
