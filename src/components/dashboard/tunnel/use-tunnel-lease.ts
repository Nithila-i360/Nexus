'use client';

/**
 * Drives the tunnel lease for one device: one status fetch (only while an agent
 * session is signed in — every call, including GET, goes through the
 * signed Lambda proxy) plus open/close mutations, which wait server-side
 * for the lease to settle instead of the client polling.
 */

import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  closeTunnelAndWait,
  getTunnelStatus,
  openTunnelAndWait,
  type TunnelActionError,
  type TunnelActionResult,
} from '@/actions/tunnel-control';
import { useAgentSession } from '@/components/dashboard/session/agent-session-provider';

function unwrap<T>(result: TunnelActionResult<T>): T {
  if (result.ok) return result.data;
  const error = new Error(result.message) as Error & TunnelActionError;
  Object.assign(error, result);
  throw error;
}

export function useTunnelLease(deviceId: string, enabled = true) {
  const { isSignedIn } = useAgentSession();
  const queryClient = useQueryClient();
  const queryKey = ['tunnel-lease', deviceId];

  const statusQuery = useQuery(
    queryOptions({
      queryKey,
      queryFn: () => getTunnelStatus(deviceId),
      enabled: isSignedIn && enabled,
    }),
  );

  const invalidate = () => queryClient.invalidateQueries({ queryKey });

  const openMutation = useMutation({
    mutationFn: () => openTunnelAndWait(deviceId).then(unwrap),
    onSuccess: invalidate,
  });

  const closeMutation = useMutation({
    mutationFn: () => closeTunnelAndWait(deviceId).then(unwrap),
    onSuccess: invalidate,
  });

  return { statusQuery, openMutation, closeMutation };
}
