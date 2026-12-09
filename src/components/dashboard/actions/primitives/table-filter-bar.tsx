'use client';

/**
 * TableFilterBar — the control bar directly above the raw action data
 * table. Owns Kind, Sort, and (conditionally) Project — Time Range is
 * shared with the KPI cards and lives in ActionsRangeProvider instead.
 *
 * NO USER FILTER — removed from every table that used it (Site/Gate/
 * Device). Worker Profile never had it either, since its table is
 * already scoped to one worker.
 */

import { CalendarArrowDown, CalendarArrowUp } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ActionKind, ActionsFilterState } from './types';

const segmentedTrackClass =
  'inline-flex shrink-0 items-center rounded-lg border bg-muted/30 p-0.5 text-xs';
const segmentedButtonClass = (active: boolean) =>
  `flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-all ${
    active
      ? 'bg-background text-foreground shadow-2xs'
      : 'text-muted-foreground hover:text-foreground'
  }`;

const KIND_OPTIONS: Array<{
  value: ActionKind | 'ALL' | 'OTHER';
  label: string;
}> = [
  { value: 'ALL', label: 'All' },
  { value: 'CHECK_IN', label: 'Check_In' },
  { value: 'CHECK_OUT', label: 'Check_Out' },
  { value: 'OTHER', label: 'Other' },
];

export interface TableFilterBarProps {
  state: ActionsFilterState;
  onChange: (next: ActionsFilterState) => void;
  projectOptions?: Array<{ id: string; name: string }>;
  /**
   * Device page only. Locks the Kind toggle to whatever `state.kind`
   * already is and shows it greyed out rather than omitting it. Device-
   * scoped rows only resolve `kind` after a second join to the employee
   * side, so filtering by it here would defeat the point of paging.
   */
  disableKindFilter?: boolean;
}

export function TableFilterBar({
  state,
  onChange,
  projectOptions,
  disableKindFilter = false,
}: TableFilterBarProps) {
  return (
    <div className="flex flex-nowrap items-center gap-4 overflow-x-auto">
      <div
        role="group"
        aria-label="Filter by kind"
        aria-disabled={disableKindFilter}
        className={segmentedTrackClass}
      >
        {KIND_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={disableKindFilter}
            aria-pressed={state.kind === option.value}
            onClick={() => onChange({ ...state, kind: option.value })}
            className={`${segmentedButtonClass(state.kind === option.value)} disabled:pointer-events-none disabled:opacity-50`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {projectOptions && projectOptions.length > 0 && (
        <Select
          value={state.projectId ?? 'ALL'}
          onValueChange={(value) =>
            onChange({
              ...state,
              projectId: value === 'ALL' ? undefined : value,
            })
          }
        >
          <SelectTrigger className="w-48 shrink-0" aria-label="Project">
            <SelectValue placeholder="All projects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All projects</SelectItem>
            {projectOptions.map((project) => (
              <SelectItem key={project.id} value={project.id}>
                {project.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <div
        role="group"
        aria-label="Sort order"
        className={`ml-auto ${segmentedTrackClass}`}
      >
        <button
          type="button"
          aria-pressed={state.sort === 'newest'}
          onClick={() => onChange({ ...state, sort: 'newest' })}
          className={segmentedButtonClass(state.sort === 'newest')}
        >
          <CalendarArrowDown className="size-3.5" />
          Newest
        </button>
        <button
          type="button"
          aria-pressed={state.sort === 'oldest'}
          onClick={() => onChange({ ...state, sort: 'oldest' })}
          className={segmentedButtonClass(state.sort === 'oldest')}
        >
          <CalendarArrowUp className="size-3.5" />
          Oldest
        </button>
      </div>
    </div>
  );
}
