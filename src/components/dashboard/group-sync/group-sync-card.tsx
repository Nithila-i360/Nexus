'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronRight,
  Database,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  EmptyState,
  HeroPanel,
  Notice,
  PanelTitle,
} from '@/components/dashboard/info-panel';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { badgeClass } from '@/components/dashboard/access-key-status-badge';
import { formatDateTime } from '@/lib/utils';
import { checkGroupSync } from '@/actions/group-sync-check';
import {
  GROUP_FIELD_LABELS,
  summarizeGroupCopies,
  type GroupCopyResult,
  type GroupCopyStatus,
} from '@/domain/group-sync/compare';
import {
  GROUP_COPY_LABELS,
  type GroupSyncCopyKey,
} from '@/domain/group-sync/copies';

const STATUS_BADGES: Record<
  GroupCopyStatus,
  { label: string; className: string }
> = {
  UP_TO_DATE: {
    label: 'Up to date',
    className: 'bg-emerald-100 text-emerald-800',
  },
  OUT_OF_DATE: {
    label: 'Out of date',
    className: 'bg-amber-100 text-amber-800',
  },
  MISSING: { label: 'Missing', className: 'bg-red-100 text-red-800' },
  ERROR: { label: "Couldn't read", className: 'bg-slate-100 text-slate-700' },
};

const services = (n: number) => `${n} service${n === 1 ? '' : 's'}`;

function OverallBadges({ copies }: { copies: GroupCopyResult[] }) {
  const { outOfDate, missing, errors } = summarizeGroupCopies(copies);
  if (!outOfDate && !missing && !errors)
    return (
      <Badge
        variant="outline"
        className={`${badgeClass} bg-emerald-100 text-emerald-800`}
      >
        In sync
      </Badge>
    );
  return (
    <>
      {outOfDate > 0 && (
        <Badge
          variant="outline"
          className={`${badgeClass} bg-amber-100 text-amber-800`}
        >
          Out of sync in {services(outOfDate)}
        </Badge>
      )}
      {missing > 0 && (
        <Badge
          variant="outline"
          className={`${badgeClass} bg-red-100 text-red-800`}
        >
          Missing in {services(missing)}
        </Badge>
      )}
      {errors > 0 && (
        <Badge
          variant="outline"
          className={`${badgeClass} bg-slate-100 text-slate-700`}
        >
          {services(errors)} couldn&apos;t be read
        </Badge>
      )}
    </>
  );
}

function CopyRow({ copy }: { copy: GroupCopyResult<GroupSyncCopyKey> }) {
  const [open, setOpen] = useState(false);
  const label = GROUP_COPY_LABELS[copy.key];
  const badge = STATUS_BADGES[copy.status];
  const expandable = copy.status === 'OUT_OF_DATE';
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <li className="px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {expandable ? (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="flex items-center gap-1 font-medium text-slate-900 hover:text-blue-600"
          >
            <Chevron className="size-4" />
            {label}
          </button>
        ) : (
          <span className="pl-5 font-medium text-slate-900">{label}</span>
        )}
        <Badge variant="outline" className={`${badgeClass} ${badge.className}`}>
          {badge.label}
        </Badge>
        <span className="ml-auto text-xs text-muted-foreground">
          Updated {formatDateTime(copy.updatedAt)}
        </span>
      </div>

      {copy.status === 'MISSING' && (
        <p className="mt-1 pl-5 text-muted-foreground">
          Group not found in {label}. The sync to this service may have failed.
        </p>
      )}
      {copy.status === 'ERROR' && (
        <p className="mt-1 pl-5 text-muted-foreground">
          Couldn&apos;t read {label}: {copy.error}
        </p>
      )}

      {expandable && open && (
        <div className="mt-2 pl-5">
          <Table containerClassName="rounded-lg border">
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs">Field</TableHead>
                <TableHead className="text-xs">Core group</TableHead>
                <TableHead className="text-xs">This service</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {copy.mismatches.map((mismatch) => (
                <TableRow key={mismatch.field}>
                  <TableCell className="font-medium">
                    {GROUP_FIELD_LABELS[mismatch.field]}
                  </TableCell>
                  <TableCell className="break-all">
                    {mismatch.sourceValue}
                  </TableCell>
                  <TableCell className="break-all text-muted-foreground">
                    {mismatch.copyValue || '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </li>
  );
}

/**
 * Runs the group sync check on demand (never on page load) and shows one row
 * per service copy of the group, in data-flow order.
 */
export function GroupSyncCard({
  orgId,
  groupId,
}: {
  orgId: string;
  groupId: string;
}) {
  const check = useMutation({
    mutationFn: () => checkGroupSync(orgId, groupId),
  });
  const result = check.data;
  const error =
    result && !result.ok
      ? result.message
      : check.isError
        ? 'Could not run the sync check. Try again.'
        : null;

  if (check.isPending) return <SyncCheckSkeleton />;

  if (!result?.ok)
    return (
      <div className="space-y-3">
        {error && <Notice level="error">{error}</Notice>}
        <EmptyState
          icon={ShieldCheck}
          action={
            <Button size="sm" onClick={() => check.mutate()}>
              {error ? 'Try again' : 'Run sync check'}
            </Button>
          }
        >
          Compare this group&apos;s core definition with every service&apos;s
          copy of it.
        </EmptyState>
      </div>
    );

  return (
    <div className="space-y-4">
      <HeroPanel
        actions={
          <Button size="sm" variant="outline" onClick={() => check.mutate()}>
            <RefreshCw className="size-4" />
            Run again
          </Button>
        }
      >
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Sync check
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <OverallBadges copies={result.copies} />
        </div>
        <p className="text-xs text-muted-foreground">
          Core group last updated {formatDateTime(result.coreUpdatedAt)}
        </p>
      </HeroPanel>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="bg-muted/20 px-4 py-3">
          <PanelTitle icon={Database}>Service copies</PanelTitle>
        </div>
        <ul className="divide-y border-t">
          {result.copies.map((copy) => (
            <CopyRow key={copy.key} copy={copy} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function SyncCheckSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-24 w-full rounded-xl" />
      <div className="space-y-3 rounded-xl border p-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}
