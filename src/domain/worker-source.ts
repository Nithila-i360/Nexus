import type { UserDoc } from '@/domain/database/models/employee';
import type { TpcWorkerDoc } from '@/domain/database/models/third-party-connector';

/** `users.createdBy` for workers created by the HammerTech sync. */
export const HAMMERTECH_SYNC_CREATOR = 'SYNC_HT';

/** An account id from dtvd_auth.accounts — a person who added the worker on the website. */
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/** Where a record came from, from its `createdBy` alone. */
export type CreatorSource =
  | { source: 'HAMMERTECH' }
  | { source: 'IGT'; createdByKind: 'ACCOUNT'; accountId: string }
  | { source: 'IGT'; createdByKind: 'OTHER'; raw: string | null };

/**
 * `createdBy` → source, shared by workers and access keys: "SYNC_HT" is
 * HammerTech, a UUID is an IGT account, anything else (system, sysUser,
 * 24-hex ids) is IGT with the raw value kept.
 */
export function creatorSource(
  createdBy: string | null | undefined,
): CreatorSource {
  if (createdBy === HAMMERTECH_SYNC_CREATOR) return { source: 'HAMMERTECH' };
  if (createdBy && UUID.test(createdBy))
    return { source: 'IGT', createdByKind: 'ACCOUNT', accountId: createdBy };
  return { source: 'IGT', createdByKind: 'OTHER', raw: createdBy ?? null };
}

export type WorkerSource =
  | {
      source: 'HAMMERTECH';
      /** `createdBy === "SYNC_HT"`. False only when a TPC record exists. */
      syncMarked: boolean;
      createdBy: string | null;
      /** Null when no TPC record links to the worker (then `syncMarked`). */
      tpc: {
        hammertechId: string | null;
        uniqueCode: string | null;
        status: string | null;
        updatedAt: Date | null;
      } | null;
    }
  | { source: 'IGT'; createdByKind: 'ACCOUNT'; accountId: string }
  | { source: 'IGT'; createdByKind: 'SYSTEM' }
  | { source: 'IGT'; createdByKind: 'OTHER'; raw: string | null };

/**
 * Where a worker came from, from both signals: a TPC record (`ig_id` =
 * the worker) or `createdBy === "SYNC_HT"` makes it HammerTech; when only
 * one of them holds, `syncMarked`/`tpc` say which, for a warning. Pass
 * `null` when there's no TPC record.
 */
export function workerSource(
  user: Pick<UserDoc, 'createdBy'>,
  tpc: TpcWorkerDoc | null,
): WorkerSource {
  const createdBy = user.createdBy ?? null;
  const syncMarked = createdBy === HAMMERTECH_SYNC_CREATOR;
  if (tpc)
    return {
      source: 'HAMMERTECH',
      syncMarked,
      createdBy,
      tpc: {
        hammertechId: tpc.hammertech_id ?? null,
        uniqueCode: tpc.uniqueCode ?? null,
        status: tpc.status ?? null,
        updatedAt: tpc.updatedAt ?? null,
      },
    };
  if (syncMarked)
    return { source: 'HAMMERTECH', syncMarked, createdBy, tpc: null };
  // TODO: confirm with the team what "sysUser" means on a user — only a
  // few old seed users have it, so it's treated as IGT for now.
  if (createdBy === 'sysUser')
    return { source: 'IGT', createdByKind: 'SYSTEM' };
  if (createdBy && UUID.test(createdBy))
    return { source: 'IGT', createdByKind: 'ACCOUNT', accountId: createdBy };
  return { source: 'IGT', createdByKind: 'OTHER', raw: createdBy };
}

/**
 * Whether the worker gets the sync status card — the same rule as the
 * HammerTech badge: a TPC record or `createdBy === "SYNC_HT"`.
 */
export const hasHammerTechLink = (source: WorkerSource) =>
  source.source === 'HAMMERTECH';
