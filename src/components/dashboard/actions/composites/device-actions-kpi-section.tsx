'use client';

/**
 * DeviceActionsKpiSection — the Device page's own version of
 * ActionsKpiSection, rendering DeviceKpiCardRow's 3-card {all, entry,
 * exit} shape instead of KpiCardRow's 4-card shape — a device's identity
 * only exists on the IoT side as an entry/exit hit, not a CHECK_IN/
 * CHECK_OUT kind.
 */

import { useState } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import {
  getActionsTotals,
  type ActionsTotalsScope,
} from '@/actions/actions-feed';
import { DeviceKpiCardRow } from '../primitives/device-kpi-card-row';
import { ActionsRangeSelect } from '../primitives/actions-range-select';
import { useActionsRange } from './actions-range-provider';
import type { DeviceActionTotals } from '../primitives/types';

export interface DeviceActionsKpiSectionProps {
  scope: ActionsTotalsScope;
  initialTotals: DeviceActionTotals;
}

export function DeviceActionsKpiSection({
  scope,
  initialTotals,
}: DeviceActionsKpiSectionProps) {
  const { range, setRange, locked, disabledRanges } = useActionsRange();
  const [initialRange] = useState(range);

  const query = useQuery(
    queryOptions({
      queryKey: ['actions', 'totals', scope, range],
      queryFn: () => getActionsTotals(scope, range),
      initialData: range === initialRange ? initialTotals : undefined,
      staleTime: Infinity,
    }),
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold">Actions</h2>
        <ActionsRangeSelect
          value={range}
          onChange={setRange}
          disabled={locked}
          disabledRanges={disabledRanges}
        />
      </div>
      <div className="mb-6">
        <DeviceKpiCardRow
          totals={
            (query.data as DeviceActionTotals | undefined) ?? initialTotals
          }
          loading={query.isFetching}
        />
      </div>
    </div>
  );
}
