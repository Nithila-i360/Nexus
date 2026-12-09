'use client';

/**
 * DisplayLimitSelect — Display Limit dropdown, deliberately separate
 * from ActionsRangeSelect even though both live in the same control bar:
 * Display Limit and Time Range are two independent axes.
 */

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { DisplayLimit } from './types';

const DISPLAY_LIMIT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '5', label: 'Top 5' },
  { value: '10', label: 'Top 10' },
  { value: '15', label: 'Top 15' },
  { value: '25', label: 'Top 25' },
  { value: '50', label: 'Top 50' },
  { value: 'all', label: 'All' },
];

export interface DisplayLimitSelectProps {
  value: DisplayLimit;
  onChange: (value: DisplayLimit) => void;
}

export function DisplayLimitSelect({
  value,
  onChange,
}: DisplayLimitSelectProps) {
  return (
    <Select
      value={String(value)}
      onValueChange={(next) =>
        onChange(next === 'all' ? 'all' : (Number(next) as DisplayLimit))
      }
    >
      <SelectTrigger className="w-32" aria-label="Display limit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DISPLAY_LIMIT_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
