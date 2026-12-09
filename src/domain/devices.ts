import 'server-only';
import { cache } from 'react';
import {
  coreDatabaseModel,
  type DeviceDoc,
} from '@/domain/database/models/core';
import { isObjectId } from '@/domain/database/ids';
import { listPairsByGate } from './pairs';
import { getOrganisation } from './organisations';
import { getSite } from './sites';

/** Every device referenced by this gate's pairs, keyed by id. */
export const getAllDevicesForGate = cache(async (gateId: string) => {
  const pairs = await listPairsByGate(gateId);
  const ids = [
    ...new Set(
      pairs
        .flatMap((pair) => [pair.device, pair.entry, pair.exit])
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const devices = ids.length
    ? await coreDatabaseModel('Device')
        .find({ _id: { $in: ids } })
        .lean()
        .exec()
    : [];
  return new Map<string, DeviceDoc>(
    devices.map((device) => [device._id.toString(), device]),
  );
});

/**
 * A device as seen from one gate: the device, the gate pair it sits in and
 * its entry/exit partner. Built entirely from the gate's cached pairs and
 * devices, so on a gate-scoped page it costs no queries of its own. `null`
 * when the device isn't in any of this gate's pairs. A device can be in
 * several pairs (up to 4 in QA); an entry/exit slot wins over `device`.
 */
export const getGateDevice = cache(async (gateId: string, deviceId: string) => {
  const [pairs, devices] = await Promise.all([
    listPairsByGate(gateId),
    getAllDevicesForGate(gateId),
  ]);
  const device = devices.get(deviceId);
  const pair =
    pairs.find((p) => p.entry === deviceId || p.exit === deviceId) ??
    pairs.find((p) => p.device === deviceId);
  if (!device || !pair) return null;
  const partnerId =
    pair.entry === deviceId
      ? pair.exit
      : pair.exit === deviceId
        ? pair.entry
        : undefined;
  return {
    device,
    pair,
    partner: partnerId ? (devices.get(partnerId) ?? null) : null,
  };
});

/** Any device of an org, for devices reached without a gate (333 are unpaired in QA). */
export const getOrgDevice = cache(async (orgId: string, deviceId: string) =>
  isObjectId(orgId) && isObjectId(deviceId)
    ? coreDatabaseModel('Device')
        .findOne({ _id: deviceId, organization: orgId })
        .lean()
        .exec()
    : null,
);

/** IoT provisioning for a controller: its Thing (by name) and that Thing's certificate. */
export const getProvisioning = cache(async (thingName: string) => {
  const thing = await coreDatabaseModel('Thing')
    .findOne({ name: thingName })
    .lean()
    .exec();
  if (!thing) return { thing: null, certificate: null };
  // `thing` is Mixed: legacy rows embed the Thing doc, newer ones store a ref.
  const certificate = await coreDatabaseModel('Certificate')
    .findOne({ $or: [{ thing: thing._id }, { 'thing._id': thing._id }] })
    .lean()
    .exec();
  return { thing, certificate };
});

/**
 * Unscoped by design, unlike `getOrgDevice`/`getGateDevice` above — for
 * the tunnel-control action, which only ever receives a bare device id.
 */
export const getDeviceById = cache(async (deviceId: string) =>
  isObjectId(deviceId)
    ? coreDatabaseModel('Device').findOne({ _id: deviceId }).lean().exec()
    : null,
);

/**
 * Everything tunnel-control's `resolveIdentity` needs from a bare device
 * id: the device, its organisation, and — only if it's paired to a gate
 * (found by reverse-lookup, since a device carries no gate ref itself) —
 * that gate and site. `site`/`gate` are `null` for an unpaired device,
 * same as the legacy DeviceData shape this replaces. Queries `Gate`
 * directly here (rather than importing gates.ts's `getGate`) to avoid a
 * gates.ts <-> devices.ts import cycle, since gates.ts's own
 * `getGateContext` already depends on this file.
 */
export const getDeviceContext = cache(async (deviceId: string) => {
  const device = await getDeviceById(deviceId);
  if (!device) return null;
  const [organisation, pair] = await Promise.all([
    getOrganisation(device.organization.toString()),
    coreDatabaseModel('Pair')
      .findOne({
        $or: [{ device: deviceId }, { entry: deviceId }, { exit: deviceId }],
      })
      .lean()
      .exec(),
  ]);
  if (!organisation) return null;
  if (!pair) return { organisation, site: null, gate: null, device };
  const [site, gate] = await Promise.all([
    getSite(pair.organization.toString(), pair.site.toString()),
    coreDatabaseModel('Gate')
      .findOne({ _id: pair.gate, site: pair.site })
      .lean()
      .exec(),
  ]);
  return { organisation, site, gate, device };
});
