import 'server-only';
import { cache } from 'react';
import { coreDatabaseModel } from '@/domain/database/models/core';
import { isObjectId } from '@/domain/database/ids';
import { getAllDevicesForGate } from '@/domain/devices';
import { listPairsByGate } from '@/domain/pairs';
import { getOrganisation } from '@/domain/organisations';
import { getSite } from '@/domain/sites';

/** Scoped by its site, so a gate id under the wrong site in the URL is `null`. */
export const getGate = cache(async (siteId: string, gateId: string) =>
  isObjectId(siteId) && isObjectId(gateId)
    ? coreDatabaseModel('Gate')
        .findOne({ _id: gateId, site: siteId })
        .lean()
        .exec()
    : null,
);

/** Every gate of a site (at most 70 in QA, so unpaginated). */
export const listGates = cache(async (siteId: string) =>
  isObjectId(siteId)
    ? coreDatabaseModel('Gate')
        .find({ site: siteId })
        .sort({ name: 1, _id: 1 })
        .lean()
        .exec()
    : [],
);

/**
 * Unscoped by design, unlike `getGate` above — for the sync/live-status/
 * tunnel actions, which only ever receive a bare gate id (no site in
 * scope yet) and need to resolve the rest of the chain from it.
 */
export const getGateById = cache(async (gateId: string) =>
  isObjectId(gateId)
    ? coreDatabaseModel('Gate').findOne({ _id: gateId }).lean().exec()
    : null,
);

/**
 * Everything the sync/live-status actions (startSyncCheck,
 * getWorkerSyncDetail, getGateLiveStatus) need from a bare gate id:
 * the gate, its site and organisation, and its devices/pairs for
 * `classifyGateConnectivity`. Replaces the legacy `getGate(id)`'s
 * monolithic GateData response.
 */
export const getGateContext = cache(async (gateId: string) => {
  const gate = await getGateById(gateId);
  if (!gate) return null;
  const [site, organisation, devices, pairs] = await Promise.all([
    getSite(gate.organization.toString(), gate.site.toString()),
    getOrganisation(gate.organization.toString()),
    getAllDevicesForGate(gateId),
    listPairsByGate(gateId),
  ]);
  if (!site || !organisation) return null;
  return { gate, site, organisation, devices, pairs };
});
