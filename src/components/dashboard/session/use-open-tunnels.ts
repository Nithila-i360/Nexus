'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';
import { getOpenTunnels } from '@/actions/tunnel-control';
import { useAgentSession } from './agent-session-provider';

/** Shared by the header's open-tunnels dropdown and the leave-confirmation
 *  dialog, so both read the same poll instead of each running their own. */
export function useOpenTunnels() {
  const { isSignedIn } = useAgentSession();
  return useQuery(
    queryOptions({
      queryKey: ['open-tunnels'],
      queryFn: () => getOpenTunnels(),
      enabled: isSignedIn,
      refetchInterval: 15_000,
    }),
  );
}
