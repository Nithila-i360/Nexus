'use server';

import { redirect } from 'next/navigation';
import { routes } from '@/lib/routes';
import { disconnect } from '@/server/database/connection';
import { stopAllSessions } from '@/server/tunnels/session-registry';
import { signOut } from '@/server/aws/agent-session';
import { flushCache } from '@/server/cache/redis-cache';
import { clearDeviceStatuses } from '@/server/device-status/store';

/**
 * Full "leave": closes the shared MongoDB connection, stops every open
 * tunnel's local poll session, signs the support agent out, flushes the
 * Redis read cache, and forgets stored device readings — the five
 * independent pieces of process-global state this single-operator app holds
 * (see server/database/connection.ts, server/tunnels/session-registry.ts,
 * server/aws/agent-session.ts, server/cache/redis-cache.ts,
 * server/device-status/store.ts). Each is torn down even if another throws,
 * so one failing can't strand the others. Flushing the cache matters here
 * specifically: the next connection at /connect could point at a
 * different database, and a cached read from this one must never leak
 * into that session.
 */
export async function leave(): Promise<never> {
  const results = await Promise.allSettled([
    disconnect(),
    Promise.resolve().then(stopAllSessions),
    Promise.resolve().then(signOut),
    Promise.resolve().then(flushCache),
    Promise.resolve().then(clearDeviceStatuses),
  ]);
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('Error while leaving:', result.reason);
    }
  }
  redirect(routes.connect(true));
}
