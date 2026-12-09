/**
 * KpiCardRow — standardized row of four metric cards (Total Actions,
 * Total Check-Ins, Total Check-Outs, Other Actions), identical everywhere
 * it's used. Reuses StatCards rather than duplicating card markup.
 */

import { ArrowLeftRight, LogIn, LogOut, CircleAlert } from 'lucide-react';
import { StatCards } from '../../details';
import type { ActionTotals } from './types';

export interface KpiCardRowProps {
  /** The four aggregate counts for whatever range is currently active. */
  totals: ActionTotals;
  /**
   * Shows a loading placeholder ("—") in place of numbers while a
   * range change is being refetched, so the cards don't flash stale
   * numbers or disappear entirely during the fetch.
   */
  loading?: boolean;
}

export function KpiCardRow({ totals, loading = false }: KpiCardRowProps) {
  return (
    <StatCards
      items={[
        {
          label: 'Total Actions',
          value: loading ? '—' : totals.total,
          icon: ArrowLeftRight,
        },
        {
          label: 'Total Check-Ins',
          value: loading ? '—' : totals.checkIns,
          icon: LogIn,
        },
        {
          label: 'Total Check-Outs',
          value: loading ? '—' : totals.checkOuts,
          icon: LogOut,
        },
        {
          label: 'Other Actions',
          value: loading ? '—' : totals.other,
          icon: CircleAlert,
        },
      ]}
    />
  );
}
