import 'server-only';
import { cache } from 'react';
import { coreDatabaseModel } from '@/domain/database/models/core';

/** Whole-database counts for the overview page. */
export const getOverviewCounts = cache(async () => {
  const [
    organisations,
    sites,
    gates,
    devices,
    groups,
    pairs,
    enabledSites,
    integratedGates,
    activePairs,
    enabledDevices,
  ] = await Promise.all([
    coreDatabaseModel('Organisation').countDocuments().exec(),
    coreDatabaseModel('Site').countDocuments().exec(),
    coreDatabaseModel('Gate').countDocuments().exec(),
    coreDatabaseModel('Device').countDocuments().exec(),
    coreDatabaseModel('Group').countDocuments().exec(),
    coreDatabaseModel('Pair').countDocuments().exec(),
    coreDatabaseModel('Site').countDocuments({ status: true }).exec(),
    coreDatabaseModel('Gate').countDocuments({ integration: true }).exec(),
    coreDatabaseModel('Pair').countDocuments({ active: true }).exec(),
    coreDatabaseModel('Device').countDocuments({ status: true }).exec(),
  ]);
  return {
    organisations,
    sites,
    gates,
    devices,
    groups,
    pairs,
    enabledSites,
    integratedGates,
    activePairs,
    enabledDevices,
  };
});
