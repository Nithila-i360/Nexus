'use client';

/**
 * ActionsRangeProvider — makes "one shared time-range value drives both
 * the KPI cards and the table" work via context, so pages don't each
 * re-implement "hold a range value, pass it to both children" wiring.
 */

import { createContext, useContext, useState, type ReactNode } from 'react';
import type { ActionTimeRange } from '../primitives/types';

interface ActionsRangeContextValue {
  range: ActionTimeRange;
  setRange: (range: ActionTimeRange) => void;
  /** ISO time `range` is measured back from; reset whenever the range changes. */
  asOf: string;
  /** Mirrors ActionsRangeSelect's `disabled` prop. */
  locked: boolean;
  /** Mirrors ActionsRangeSelect's `disabledRanges` prop. */
  disabledRanges: ActionTimeRange[];
}

const ActionsRangeContext = createContext<ActionsRangeContextValue | null>(
  null,
);

export interface ActionsRangeProviderProps {
  children: ReactNode;
  /** The range this section starts on — different per page by design. */
  defaultRange: ActionTimeRange;
  /** When true, the range is fixed at `defaultRange` and can't be changed. */
  locked?: boolean;
  /** Greys out and blocks selecting specific ranges without locking the
   *  whole control. */
  disabledRanges?: ActionTimeRange[];
}

export function ActionsRangeProvider({
  children,
  defaultRange,
  locked = false,
  disabledRanges = [],
}: ActionsRangeProviderProps) {
  const [range, setRangeState] = useState<ActionTimeRange>(defaultRange);
  const [asOf, setAsOf] = useState(() => new Date().toISOString());

  function setRange(next: ActionTimeRange) {
    if (locked || disabledRanges.includes(next)) return;
    setRangeState(next);
    setAsOf(new Date().toISOString());
  }

  return (
    <ActionsRangeContext.Provider
      value={{ range, setRange, asOf, locked, disabledRanges }}
    >
      {children}
    </ActionsRangeContext.Provider>
  );
}

/**
 * Read the current range + setter. Throws if called outside a provider —
 * a KPI or table section rendered without this wrapper is a real wiring
 * mistake, and failing loudly is better than a made-up default range.
 */
export function useActionsRange(): ActionsRangeContextValue {
  const context = useContext(ActionsRangeContext);
  if (!context) {
    throw new Error(
      'useActionsRange must be used within an ActionsRangeProvider',
    );
  }
  return context;
}
