import 'server-only';
import { cache } from 'react';
import { configDatabaseModel } from '@/domain/database/models/config-service';
import { isObjectId } from '@/domain/database/ids';
import {
  configScopeFilter,
  emptySnapshot,
  reportableKeys,
  resolveConfiguration,
  summariseOverrides,
  type OverrideRow,
  type RawConfigRecord,
} from './resolve';
import type { ConfigurationSnapshot } from '@/types/configuration';

/**
 * The one way anything in this app reads the configuration service.
 *
 * The panel, the HammerTech section, the badges and the First Glance strip
 * all call `getConfiguration`, so they can never disagree about a status, and
 * React's per-request `cache()` means a page that renders all four still runs
 * one query (two on an organisation page, which also asks which keys its own
 * sites override).
 *
 * `dtvd_config_service` is reached through the connection entered at
 * `/connect` with `useDb()`, exactly like `dtvd_employee` and `dtvd_iot` — no
 * second connection, no second URI, no new environment variable. Verified
 * against igs-qa on 2026-10-18: that connection lists and reads the database.
 *
 * Every rule about *which* record wins, and about what may be shown at all,
 * lives in `./resolve.ts` so it can be tested without a database.
 */

/**
 * Only the fields the resolver needs, and `value` is dropped server-side for
 * any record the service itself flags as secure. The credential denylist in
 * `resolve.ts` is the second layer on top of this one, because `isSecure` is
 * not reliable alone: `HAMMERTECH_PASSWORD` is stored with `isSecure: false`.
 */
const SAFE_PROJECTION = {
  _id: 0,
  key: 1,
  scopePath: 1,
  isSecure: 1,
  validity: 1,
  updatedAt: 1,
  createdAt: 1,
  value: { $cond: [{ $eq: ['$isSecure', true] }, '$$REMOVE', '$value'] },
};

function logFailure(operation: string, error: unknown) {
  console.warn('Configuration service read failed', {
    operation,
    error: error instanceof Error ? error.message : typeof error,
  });
}

/** Which keys this organisation's own sites set for themselves. */
async function readSiteOverrides(organizationId: string) {
  const rows = await configDatabaseModel('Config')
    .aggregate<OverrideRow>([
      {
        // A site's own rows: `organization:<id>/site:<id>`, nothing deeper.
        // `organizationId` is validated hex, so it is safe in the pattern.
        $match: {
          scopePath: { $regex: `^organization:${organizationId}/site:[^/]+$` },
          key: { $in: reportableKeys() },
        },
      },
      {
        $group: {
          _id: '$key',
          sites: {
            $addToSet: {
              $arrayElemAt: [{ $split: ['$scopePath', '/site:'] }, 1],
            },
          },
          values: { $addToSet: '$value' },
        },
      },
    ])
    .exec();

  return summariseOverrides(rows);
}

/**
 * Resolved configuration for an organisation (`siteId === ''`), one of its
 * sites, or one of a site's gates (`gateId` set). Never throws: a configuration-service outage returns a snapshot with
 * `status: 'error'` so the rest of the page still renders.
 */
export const getConfiguration = cache(
  async (
    organizationId: string,
    siteId: string,
    gateId = '',
  ): Promise<ConfigurationSnapshot> => {
    const site = siteId || null;
    const gate = gateId || null;
    const empty = () => emptySnapshot(organizationId, site, 'ok', gate);
    if (!isObjectId(organizationId)) return empty();
    if (siteId && !isObjectId(siteId)) return empty();
    // A gate is only meaningful under its site.
    if (gateId && (!siteId || !isObjectId(gateId))) return empty();

    try {
      const records = await configDatabaseModel('Config')
        .aggregate<RawConfigRecord>([
          { $match: configScopeFilter(organizationId, siteId, gateId) },
          { $project: SAFE_PROJECTION },
        ])
        .exec();

      const snapshot = resolveConfiguration(
        records,
        organizationId,
        site,
        gate,
      );
      if (!site)
        snapshot.siteOverrides = await readSiteOverrides(organizationId);
      return snapshot;
    } catch (error) {
      logFailure(
        gate
          ? 'gate configuration'
          : site
            ? 'site configuration'
            : 'organisation configuration',
        error,
      );
      return emptySnapshot(organizationId, site, 'error', gate);
    }
  },
);
