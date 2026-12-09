'use client';

/**
 * ActionsRangeSelect — standardized time-range dropdown. Pure, controlled
 * presentational component: owns no state, just renders the six standard
 * options and calls `onChange`.
 */

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ActionTimeRange } from './types';

const RANGE_OPTIONS: Array<{ value: ActionTimeRange; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'past24h', label: 'Past 24h' },
  { value: 'past3d', label: 'Past 3 Days' },
  { value: 'pastWeek', label: 'Past Week' },
  { value: 'pastMonth', label: 'Past Month' },
  { value: 'allTime', label: 'All Time' },
];

export interface ActionsRangeSelectProps {
  /** The currently selected range. */
  value: ActionTimeRange;
  /** Called with the newly selected range when the person picks one. */
  onChange: (range: ActionTimeRange) => void;
  /** Locks the control so it always shows `value` and can't be changed. */
  disabled?: boolean;
  /**
   * Individual options to grey out and block selecting, WITHOUT locking
   * the rest of the control — e.g. Site/Gate disable just 'allTime' (an
   * unbounded scan is too expensive there).
   */
  disabledRanges?: ActionTimeRange[];
}

export function ActionsRangeSelect({
  value,
  onChange,
  disabled = false,
  disabledRanges = [],
}: ActionsRangeSelectProps) {
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => onChange(next as ActionTimeRange)}
    >
      <SelectTrigger className="w-44" aria-label="Time range">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {RANGE_OPTIONS.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            disabled={disabledRanges.includes(option.value)}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
