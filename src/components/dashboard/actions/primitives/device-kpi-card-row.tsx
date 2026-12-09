/**
 * DeviceKpiCardRow — the Device page's own 3-card KPI row (All, Entry,
 * Exit). NOT the standard KpiCardRow — a device's identity in the data
 * only exists on dtvd_iot.actions as an entry/exit hit, not as a
 * CHECK_IN/CHECK_OUT kind, which lives on the dtvd_employee side.
 */

import { ArrowLeftRight, LogIn, LogOut } from 'lucide-react';
import { StatCards } from '../../details';
import type { DeviceActionTotals } from './types';

export interface DeviceKpiCardRowProps {
  totals: DeviceActionTotals;
  loading?: boolean;
}

export function DeviceKpiCardRow({
  totals,
  loading = false,
}: DeviceKpiCardRowProps) {
  return (
    <StatCards
      items={[
        {
          label: 'All',
          value: loading ? '—' : totals.all,
          icon: ArrowLeftRight,
        },
        {
          label: 'Entry',
          value: loading ? '—' : totals.entry,
          icon: LogIn,
        },
        {
          label: 'Exit',
          value: loading ? '—' : totals.exit,
          icon: LogOut,
        },
      ]}
    />
  );
}
