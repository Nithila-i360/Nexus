import 'server-only';
import { cache } from 'react';
import { connectorDatabaseModel } from '@/domain/database/models/third-party-connector';
import { isObjectId } from '@/domain/database/ids';
import {
  mapOrgConnector,
  mapSiteConnector,
  UNKNOWN_ORG_STATUS,
  UNKNOWN_SITE_STATUS,
} from './map';
import type { TpcOrgStatus, TpcSiteStatus } from '@/types/configuration';

/**
 * TPC (third-party connector) reads.
 *
 * `dtvd_third_party_connector` is reached through the `/connect` connection
 * with `useDb()`, like every other sibling database. Both reads are scoped by
 * ids already in the URL and return a bounded result — one document for a
 * site, one grouped row for an organisation — so neither grows with the size
 * of the estate. Like the configuration reader, neither throws: a connector
 * outage shows as `unknown` rather than failing the page.
 */

function logFailure(operation: string, error: unknown) {
  console.warn('Third-party connector read failed', {
    operation,
    error: error instanceof Error ? error.message : typeof error,
  });
}

export const getSiteConnectorStatus = cache(
  async (organizationId: string, siteId: string): Promise<TpcSiteStatus> => {
    if (!isObjectId(organizationId) || !isObjectId(siteId))
      return UNKNOWN_SITE_STATUS;

    try {
      // `organization` and `ig_siteId` are stored as strings here, not
      // ObjectIds — see the model's doc comment.
      const project = await connectorDatabaseModel('Project')
        .findOne({ organization: organizationId, ig_siteId: siteId })
        .select({
          name: 1,
          ht_projectId: 1,
          enabled: 1,
          workerSyncEnabled: 1,
          'preStartConfig.active': 1,
        })
        .lean()
        .exec();

      return mapSiteConnector(project);
    } catch (error) {
      logFailure('site connector project', error);
      return UNKNOWN_SITE_STATUS;
    }
  },
);

/** How much of the organisation the connector covers: how many of its sites
 *  have a project, and how many of those are enabled. One grouped row,
 *  whatever the number of sites. */
export const getOrgConnectorStatus = cache(
  async (organizationId: string): Promise<TpcOrgStatus> => {
    if (!isObjectId(organizationId)) return UNKNOWN_ORG_STATUS;

    try {
      const [totals] = await connectorDatabaseModel('Project')
        .aggregate<{ linkedSites: number; enabledSites: number }>([
          { $match: { organization: organizationId } },
          {
            $group: {
              _id: null,
              linkedSites: { $addToSet: '$ig_siteId' },
              enabledSites: {
                $sum: { $cond: [{ $eq: ['$enabled', true] }, 1, 0] },
              },
            },
          },
          {
            $project: {
              _id: 0,
              linkedSites: { $size: '$linkedSites' },
              enabledSites: 1,
            },
          },
        ])
        .exec();

      return mapOrgConnector(totals);
    } catch (error) {
      logFailure('organisation connector projects', error);
      return UNKNOWN_ORG_STATUS;
    }
  },
);
