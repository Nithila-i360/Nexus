'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { DEVICE_SYNC_PAGE_SIZE } from '@/domain/device-sync-report';

const SEARCH_DEBOUNCE_MS = 250;

export interface StatusOption<S extends string> {
  value: S;
  label: string;
  help: string;
  count: number;
}

interface PageResult<Row> {
  rows: Row[];
  total: number;
  page: number;
  pageCount: number;
}

/**
 * A server-paged report table: status toggles, debounced search, a header
 * row, the current page and Previous/Next. The rows stay on the server;
 * `fetchPage` returns one page for the current filters. Any filter change
 * goes back to page 1, and a stale response is dropped. Remount it (change
 * its `key`) to reset it, e.g. when the report is run again.
 */
export function PagedReport<Row, S extends string>({
  statuses,
  fetchPage,
  header,
  renderRow,
  rowKey,
  gridClass,
  searchPlaceholder,
}: {
  statuses: StatusOption<S>[];
  fetchPage: (query: {
    statuses: S[];
    search: string;
    page: number;
  }) => Promise<PageResult<Row> | null>;
  header: ReactNode;
  renderRow: (row: Row) => ReactNode;
  rowKey: (row: Row) => string;
  /** The grid template shared by the header and every row. */
  gridClass: string;
  searchPlaceholder: string;
}) {
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState<S[]>(() =>
    statuses.map((status) => status.value),
  );
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResult<Row> | null>(null);

  useEffect(() => {
    let cancelled = false;
    const id = setTimeout(
      async () => {
        const next = await fetchPage({ statuses: shown, search, page });
        if (cancelled || !next) return;
        setData(next);
        // The server clamps; stay in step with it.
        if (next.page !== page) setPage(next.page);
      },
      search ? SEARCH_DEBOUNCE_MS : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [fetchPage, shown, search, page]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b p-3">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder={searchPlaceholder}
            className="pl-8"
          />
        </div>
        <ToggleGroup
          type="multiple"
          variant="outline"
          size="sm"
          value={shown}
          onValueChange={(next) => {
            setShown(next as S[]);
            setPage(0);
          }}
        >
          {statuses.map((status) => (
            <ToggleGroupItem
              key={status.value}
              value={status.value}
              title={status.help}
            >
              {status.label} ({status.count})
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div
        className={`grid ${gridClass} gap-3 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground max-md:hidden`}
      >
        {header}
      </div>
      <div>
        {!data ? (
          <p className="p-6 text-sm text-muted-foreground">Loading…</p>
        ) : data.rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            Nothing matches these filters.
          </p>
        ) : (
          data.rows.map((row) => (
            <div
              key={rowKey(row)}
              className={`grid min-h-11 ${gridClass} items-center gap-3 border-b px-4 py-1.5 text-sm`}
            >
              {renderRow(row)}
            </div>
          ))
        )}
      </div>
      {data && data.total > 0 && (
        <nav
          className="flex flex-wrap items-center justify-between gap-2 p-3"
          aria-label="Pagination"
        >
          <span className="text-xs text-muted-foreground tabular-nums">
            {data.page * DEVICE_SYNC_PAGE_SIZE + 1}
            {'–'}
            {data.page * DEVICE_SYNC_PAGE_SIZE + data.rows.length} of{' '}
            {data.total} · page {data.page + 1} of {data.pageCount}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={data.page === 0}
              onClick={() => setPage(data.page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={data.page + 1 >= data.pageCount}
              onClick={() => setPage(data.page + 1)}
            >
              Next
            </Button>
          </div>
        </nav>
      )}
    </>
  );
}
