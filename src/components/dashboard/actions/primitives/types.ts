/**
 * Shared types for the Actions feature (KPI cards + filterable, infinite-
 * scrolling table of check-in/check-out events).
 *
 * The domain-shaped types (query params, result rows) live in
 * `src/domain/actions.ts` and are re-exported below — the domain
 * layer must not depend on `src/app/**`, but the UI-only types further
 * down (column visibility, filter-bar state) are feature wiring, not
 * database entities, so they stay here.
 */

export type {
  Action,
  ActionKind,
  ActionQuery,
  ActionRef,
  ActionsPage,
  ActionTimeRange,
  ActionTotals,
  DeviceActionTotals,
} from '@/domain/actions';

import type { ActionKind } from '@/domain/actions';

/**
 * Controls which columns ActionsDataTable renders. Every column defaults
 * to true; a page opts OUT of a column rather than opting in, since most
 * pages show most columns and it's less error-prone to hide the few that
 * don't apply (e.g. Gate-level dashboard hides `gate` because it's implied
 * by the page itself).
 */
export interface ActionsColumnConfig {
  user?: boolean;
  userType?: boolean;
  employer?: boolean;
  jobRole?: boolean;
  gate?: boolean;
  device?: boolean;
  organization?: boolean;
  site?: boolean;
  kind?: boolean;
  time?: boolean;
}

/** Local UI state for TableFilterBar (everything except range, which
 *  lives in ActionsRangeProvider instead since it's shared with the KPIs).
 *
 *  No `user` field — the User filter was removed from every table (see
 *  TableFilterBar's own doc comment). */
export interface ActionsFilterState {
  kind: ActionKind | 'ALL' | 'OTHER';
  sort: 'newest' | 'oldest';
  projectId?: string;
}
