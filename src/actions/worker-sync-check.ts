'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import { findTpcWorkerByIgId, getWorker } from '@/domain/workers';
import { hasHammerTechLink, workerSource } from '@/domain/worker-source';
import type { CopyResult } from '@/domain/worker-sync/compare';
import type { SyncCopyKey } from '@/domain/worker-sync/copies';
import type { KeySyncReport } from '@/domain/worker-sync/access-keys';
import type { AssignmentSyncReport } from '@/domain/worker-sync/assignments';
import {
  checkAccessKeys,
  checkUserCopies,
  checkWorkerAssignments,
} from '@/domain/worker-sync/check';

/** A card section on its own, so a read failure leaves the rest of the card intact. */
type Section<Report> =
  ({ status: 'OK' } & Report) | { status: 'ERROR'; message: string };

export type AccessKeySyncSection = Section<KeySyncReport>;
export type AssignmentSyncSection = Section<AssignmentSyncReport>;

export type WorkerSyncCheckResult =
  | { ok: false; message: string }
  | { ok: true; tpcFound: false }
  | {
      ok: true;
      tpcFound: true;
      /** HammerTech's own last-modified time for the worker, ISO. */
      tpcLastModified: string | null;
      copies: CopyResult<SyncCopyKey>[];
      assignments: AssignmentSyncSection;
      accessKeys: AccessKeySyncSection;
    };

/** `.lean()` doesn't cast, so a date may come back as a string. */
function isoOf(value: unknown) {
  const date = value ? new Date(value as string) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

const messageOf = (reason: unknown) =>
  reason instanceof Error ? reason.message : String(reason);

const sectionOf = <Report>(
  settled: PromiseSettledResult<Report>,
): Section<Report> =>
  settled.status === 'fulfilled'
    ? { status: 'OK', ...settled.value }
    : { status: 'ERROR', message: messageOf(settled.reason) };

/**
 * On-demand sync check for a HammerTech worker: TPC (source of truth) vs
 * every service's copy of the user (WK3), the employee assignments (WK4)
 * and the employee access keys (WK5), run in parallel. Read-only, never cached.
 */
export async function checkWorkerSync(
  orgId: string,
  workerId: string,
): Promise<WorkerSyncCheckResult> {
  requireActiveDatabaseConnection();
  const [worker, tpc] = await Promise.all([
    getWorker(orgId, workerId),
    findTpcWorkerByIgId(orgId, workerId),
  ]);
  if (!worker) return { ok: false, message: 'Worker not found.' };
  if (!hasHammerTechLink(workerSource(worker, tpc)))
    return { ok: false, message: 'This worker is not synced from HammerTech.' };
  if (!tpc) return { ok: true, tpcFound: false };

  const [copies, assignments, accessKeys] = await Promise.allSettled([
    checkUserCopies(workerId, tpc),
    checkWorkerAssignments(workerId),
    checkAccessKeys(workerId, tpc),
  ]);
  // Each copy read already settles on its own, so this only throws on a bug.
  if (copies.status === 'rejected') throw copies.reason;

  return {
    ok: true,
    tpcFound: true,
    tpcLastModified: isoOf(tpc.lastModifiedDate),
    copies: copies.value,
    assignments: sectionOf(assignments),
    accessKeys: sectionOf(accessKeys),
  };
}
