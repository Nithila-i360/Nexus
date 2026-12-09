'use client';

/** ActionsKpiSection — combines ActionsRangeSelect + KpiCardRow. */

import { useState } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import {
  getActionsTotals,
  type ActionsTotalsScope,
} from '@/actions/actions-feed';
import { KpiCardRow } from '../primitives/kpi-card-row';
import { ActionsRangeSelect } from '../primitives/actions-range-select';
import { useActionsRange } from './actions-range-provider';
import type { ActionTotals } from '../primitives/types';

export interface ActionsKpiSectionProps {
  scope: ActionsTotalsScope;
  initialTotals: ActionTotals;
}

export function ActionsKpiSection({
  scope,
  initialTotals,
}: ActionsKpiSectionProps) {
  const { range, setRange, locked, disabledRanges } = useActionsRange();
  // The page's own server-rendered totals already cover whatever range
  // it loaded with — seed only that one query key with them so this
  // component doesn't refetch on mount, only when the person picks a
  // different range.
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
        <KpiCardRow
          totals={(query.data as ActionTotals | undefined) ?? initialTotals}
          loading={query.isFetching}
        />
      </div>
    </div>
  );
}
