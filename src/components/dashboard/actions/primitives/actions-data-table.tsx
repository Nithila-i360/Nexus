'use client';

/**
 * ActionsDataTable — the core list view for raw action logs. "Dumb" about
 * data-fetching — receives `items`/`loading` as props and exposes an
 * optional `sentinelRef` for the caller to attach scroll-triggered fetching
 * to (see useActionsFeed).
 */

import type { Ref } from 'react';
import Link from 'next/link';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { routes } from '@/lib/routes';
import { formatDateTime } from '@/lib/utils';
import { ActionKindBadge } from './action-kind-badge';
import type { Action, ActionsColumnConfig } from './types';

const DEFAULT_COLUMNS: Required<ActionsColumnConfig> = {
  user: true,
  userType: true,
  employer: true,
  jobRole: true,
  gate: true,
  device: true,
  organization: false,
  site: false,
  kind: true,
  time: true,
};

const LINK_CLASS = 'font-medium text-primary hover:underline';

function EmptyState({ colSpan }: { colSpan: number }) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        className="py-12 text-center text-muted-foreground"
      >
        No actions match the current filters.
      </TableCell>
    </TableRow>
  );
}

export interface ActionsDataTableProps {
  items: Action[];
  columns?: ActionsColumnConfig;
  loading: boolean;
  sentinelRef?: Ref<HTMLDivElement>;
  height?: string;
  /** Fixed-height scroll box (scroll-to-load). Off for Previous/Next pages,
   *  which show every row of the page at full height. */
  scroll?: boolean;
}

export function ActionsDataTable({
  items,
  columns,
  loading,
  sentinelRef,
  height = 'h-[420px]',
  scroll = true,
}: ActionsDataTableProps) {
  const cols = { ...DEFAULT_COLUMNS, ...columns };
  const visibleColumnCount = Object.values(cols).filter(Boolean).length;

  const table = (
    <Table>
      <TableHeader className="sticky top-0 z-10 border-b bg-card">
        <TableRow className="hover:bg-transparent">
          {cols.organization && <TableHead>Organization</TableHead>}
          {cols.site && <TableHead>Site</TableHead>}
          {cols.user && <TableHead>User</TableHead>}
          {cols.userType && <TableHead>User Type</TableHead>}
          {cols.employer && <TableHead>Employer</TableHead>}
          {cols.jobRole && <TableHead>Job Role</TableHead>}
          {cols.gate && <TableHead>Gate</TableHead>}
          {cols.device && <TableHead>Device</TableHead>}
          {cols.kind && <TableHead>Kind</TableHead>}
          {cols.time && <TableHead>Time</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((action) => (
          <TableRow key={action.id}>
            {cols.organization && (
              <TableCell className="text-muted-foreground">
                {action.organization.name}
              </TableCell>
            )}
            {cols.site && (
              <TableCell>
                <Link
                  href={routes.site(action.organization.id, action.site.id)}
                  className={LINK_CLASS}
                >
                  {action.site.name}
                </Link>
              </TableCell>
            )}
            {cols.user && (
              <TableCell>
                <Link
                  href={routes.worker(action.organization.id, action.user.id)}
                  className={LINK_CLASS}
                >
                  {action.user.name}
                </Link>
              </TableCell>
            )}
            {cols.userType && (
              <TableCell className="text-muted-foreground">
                {action.userType}
              </TableCell>
            )}
            {cols.employer && (
              <TableCell>
                <Link
                  href={routes.employer(
                    action.organization.id,
                    action.employer.id,
                  )}
                  className={LINK_CLASS}
                >
                  {action.employer.name}
                </Link>
              </TableCell>
            )}
            {cols.jobRole && (
              <TableCell className="text-muted-foreground">
                {action.jobRole.name}
              </TableCell>
            )}
            {cols.gate && (
              <TableCell>
                <Link
                  href={routes.gate(
                    action.organization.id,
                    action.site.id,
                    action.gate.id,
                  )}
                  className={LINK_CLASS}
                >
                  {action.gate.name}
                </Link>
              </TableCell>
            )}
            {cols.device && (
              <TableCell>
                {action.device ? (
                  <Link
                    href={routes.device(
                      action.organization.id,
                      action.site.id,
                      action.gate.id,
                      action.device.id,
                    )}
                    className={LINK_CLASS}
                  >
                    {action.device.name}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
            )}
            {cols.kind && (
              <TableCell>
                <ActionKindBadge kind={action.kind} />
              </TableCell>
            )}
            {cols.time && (
              <TableCell className="text-muted-foreground tabular-nums">
                {formatDateTime(action.time)}
              </TableCell>
            )}
          </TableRow>
        ))}
        {!items.length && !loading && (
          <EmptyState colSpan={visibleColumnCount} />
        )}
      </TableBody>
    </Table>
  );

  if (!scroll)
    return (
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm [&_[data-slot=table-container]]:rounded-none [&_[data-slot=table-container]]:border-0 [&_[data-slot=table-container]]:shadow-none">
        {table}
        {loading && !items.length && (
          <div className="py-4 text-center text-sm text-muted-foreground">
            Loading…
          </div>
        )}
      </div>
    );

  return (
    <div
      className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-sm ${height}`}
    >
      <ScrollArea className="min-h-0 flex-1 [&_[data-slot=table-container]]:overflow-visible [&_[data-slot=table-container]]:rounded-none [&_[data-slot=table-container]]:border-0 [&_[data-slot=table-container]]:shadow-none">
        {table}

        {sentinelRef && (
          <div ref={sentinelRef} className="h-px w-full" aria-hidden />
        )}

        {loading && (
          <div className="py-4 text-center text-sm text-muted-foreground">
            Loading…
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
