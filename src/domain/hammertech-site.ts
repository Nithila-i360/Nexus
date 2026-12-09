import 'server-only';
import { cache } from 'react';
import {
  tpcDatabaseModel,
  type TpcProjectDoc,
} from '@/domain/database/models/third-party-connector';
import { isObjectId } from '@/domain/database/ids';
import { getConfigValues } from '@/domain/config-values';

/**
 * Worker sync health on the Site page's HammerTech card (TPC assignments
 * for the site). Off until confirmed; it also wants an index on
 * `dtvd_third_party_connector.assignments { project: 1 }`.
 */
export const SHOW_HAMMERTECH_SYNC_HEALTH = false;

const PROJECT_FIELDS = {
  ig_siteId: 1,
  ht_projectId: 1,
  organization: 1,
  name: 1,
  enabled: 1,
  workerSyncEnabled: 1,
  timezone: 1,
  consolidate_check_in: 1,
  workerIntegrity: 1,
  preStartConfig: 1,
  createdAt: 1,
  updatedAt: 1,
} as const;

/** The site's TPC project (at most one), or null when it isn't linked. */
export const getHammertechProject = cache(async (siteId: string) =>
  isObjectId(siteId)
    ? tpcDatabaseModel('Project')
        .findOne({ ig_siteId: siteId.toString() })
        .select(PROJECT_FIELDS)
        .lean<TpcProjectDoc>()
        .exec()
    : null,
);

/**
 * The organisation's HAMMERTECH_TENANT from the config service, or null.
 * Only this key is read here: never the HammerTech credentials.
 */
export const getHammertechTenant = cache(async (orgId: string) => {
  if (!isObjectId(orgId)) return null;
  const values = await getConfigValues(`organization:${orgId}`, [
    'HAMMERTECH_TENANT',
  ]);
  return values.get('HAMMERTECH_TENANT')?.trim() || null;
});

/**
 * Whether HAMMERTECH_ENABLED is "true" for the organisation: the Site page
 * only offers live HammerTech details then. Only this key is read here.
 */
export const getHammertechEnabled = cache(async (orgId: string) => {
  if (!isObjectId(orgId)) return false;
  const values = await getConfigValues(`organization:${orgId}`, [
    'HAMMERTECH_ENABLED',
  ]);
  return values.get('HAMMERTECH_ENABLED') === 'true';
});

export interface HammertechSyncHealth {
  total: number;
  active: number;
  /** `jobStatus: "errored"`: the TPC sync job failed. */
  errored: number;
  /** No `ig_id`: never created as an IronGate assignment. */
  notInIronGate: number;
}

/** Counts of the site's TPC assignments, in one aggregation (no documents read back). */
export const getHammertechSyncHealth = cache(
  async (siteId: string): Promise<HammertechSyncHealth> => {
    const empty = { total: 0, active: 0, errored: 0, notInIronGate: 0 };
    if (!isObjectId(siteId)) return empty;
    const count = (condition: unknown) => ({
      $sum: { $cond: [condition, 1, 0] },
    });
    const [row] = await tpcDatabaseModel('Assignment')
      .aggregate<HammertechSyncHealth>([
        { $match: { project: siteId.toString() } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: count({ $eq: ['$status', true] }),
            errored: count({ $eq: ['$jobStatus', 'errored'] }),
            notInIronGate: count({
              $eq: [{ $ifNull: ['$ig_id', null] }, null],
            }),
          },
        },
        { $project: { _id: 0 } },
      ])
      .exec();
    return row ?? empty;
  },
);
