'use client';

/**
 * ActionsTableSection — combines TableFilterBar + ActionsDataTable. Owns
 * filter state, feeds it (with the shared `range` from
 * ActionsRangeProvider) into useActionsFeed (scroll-to-load) or, with
 * `paginated`, useActionsPages (Previous/Next) to drive the table.
 *
 * Deliberately has no heading of its own — expected to render directly
 * beneath ActionsKpiSection.
 */

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TableFilterBar } from '../primitives/table-filter-bar';
import { ActionsDataTable } from '../primitives/actions-data-table';
import {
  useActionsFeed,
  useActionsPages,
} from '../primitives/use-actions-feed';
import { useActionsRange } from './actions-range-provider';
import type { ActionsListScope } from '@/actions/actions-feed';
import type {
  ActionsColumnConfig,
  ActionsFilterState,
  ActionQuery,
} from '../primitives/types';

export interface ActionsTableSectionProps {
  scope: ActionsListScope;
  columns?: ActionsColumnConfig;
  projectOptions?: Array<{ id: string; name: string }>;
  tableHeight?: string;
  /** Passed straight through to TableFilterBar. Device page only. */
  disableKindFilter?: boolean;
  /** Previous/Next pages instead of scroll-to-load. */
  paginated?: boolean;
}

interface TableProps {
  scope: ActionsListScope;
  query: ActionQuery;
  columns?: ActionsColumnConfig;
  tableHeight?: string;
}

export function ActionsTableSection({
  scope,
  columns,
  projectOptions,
  tableHeight,
  disableKindFilter,
  paginated,
}: ActionsTableSectionProps) {
  const { range, asOf } = useActionsRange();
  const [filters, setFilters] = useState<ActionsFilterState>({
    kind: 'ALL',
    sort: 'newest',
  });

  const query: ActionQuery = {
    range,
    asOf,
    kind: filters.kind,
    sort: filters.sort,
    projectId: filters.projectId,
  };

  const Table = paginated ? PagedActionsTable : FeedActionsTable;

  return (
    <div className="space-y-2">
      <TableFilterBar
        state={filters}
        onChange={setFilters}
        projectOptions={projectOptions}
        disableKindFilter={disableKindFilter}
      />
      <Table
        scope={scope}
        query={query}
        columns={columns}
        tableHeight={tableHeight}
      />
    </div>
  );
}

function LoadError({ retry }: { retry: () => void }) {
  return (
    <p className="text-sm text-destructive">
      Couldn&apos;t load actions.{' '}
      <button
        type="button"
        onClick={retry}
        className="underline underline-offset-2"
      >
        Retry
      </button>
    </p>
  );
}

function FeedActionsTable({ scope, query, columns, tableHeight }: TableProps) {
  const feed = useActionsFeed(scope, query);
  return (
    <>
      <ActionsDataTable
        items={feed.items}
        columns={columns}
        loading={feed.pending || feed.initialLoad}
        sentinelRef={feed.sentinelRef}
        height={tableHeight}
      />
      {feed.error && <LoadError retry={feed.retry} />}
    </>
  );
}

function PagedActionsTable({ scope, query, columns }: TableProps) {
  const pages = useActionsPages(scope, query);
  return (
    <>
      <ActionsDataTable
        items={pages.items}
        columns={columns}
        loading={pages.loading}
        scroll={false}
      />
      {pages.error && <LoadError retry={pages.retry} />}
      <nav className="flex justify-center gap-2 pt-1" aria-label="Pagination">
        <Button
          variant="secondary"
          size="sm"
          disabled={!pages.hasPrev || pages.loading}
          onClick={pages.goPrev}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!pages.hasNext || pages.loading}
          onClick={pages.goNext}
        >
          Next
        </Button>
      </nav>
    </>
  );
}
