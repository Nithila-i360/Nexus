import 'server-only';
import { cache } from 'react';
import { coreDatabaseModel, type PairDoc } from './database/models/core';
import { metaValue } from './database/normalize';
import { isObjectId } from './database/ids';

export interface Pair {
  id: string;
  gate: string;
  type: string | undefined;
  active: boolean;
  device: string | undefined;
  entry: string | undefined;
  exit: string | undefined;
  entryLabel: string | undefined;
  exitLabel: string | undefined;
  doorProfile: string | undefined;
  rpiClientId: string | undefined;
}

/**
 * Two raw shapes exist in `pairs` (confirmed in QA, 2026-09-23): older rows
 * embed `type` in `meta`; rows written since 2025-09-30 carry a top-level
 * `pairType` instead. `device`/`entry`/`exit` are populated on both shapes —
 * `hacDevice`/`frEntry`/`frExit` (also new-shape-only) are NOT a fallback for
 * them: they point into the separate `hardwares` (provisioning) collection,
 * confirmed not to resolve in `devices` at all.
 */
function normalizePair(raw: PairDoc): Pair {
  return {
    id: raw._id.toString(),
    gate: raw.gate.toString(),
    type: raw.pairType ?? metaValue(raw.meta, 'type'),
    active: raw.active,
    device: raw.device?.toString(),
    entry: raw.entry?.toString(),
    exit: raw.exit?.toString(),
    entryLabel: raw.entryLabel ?? undefined,
    exitLabel: raw.exitLabel ?? undefined,
    doorProfile: raw.doorProfile ?? undefined,
    rpiClientId: raw.rpiClientId ?? undefined,
  };
}

export const listPairsByGate = cache(async (gate: string) => {
  if (!isObjectId(gate)) return [];
  const pairs = await coreDatabaseModel('Pair').find({ gate }).lean().exec();
  return pairs.map(normalizePair);
});
