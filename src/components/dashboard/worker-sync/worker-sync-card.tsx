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
import { formatDateTime } from '@/lib/utils';
import {
  checkWorkerSync,
  type AccessKeySyncSection as AccessKeySectionResult,
  type AssignmentSyncSection as AssignmentSectionResult,
} from '@/actions/worker-sync-check';
import {
  FIELD_LABELS,
  summarize,
  type CopyResult,
  type CopyStatus,
} from '@/domain/worker-sync/compare';
import { COPY_LABELS, type SyncCopyKey } from '@/domain/worker-sync/copies';
import { keyProblems } from '@/domain/worker-sync/access-keys';
import { assignmentProblems } from '@/domain/worker-sync/assignments';
import { AccessKeySyncSection } from './access-key-sync-section';
import { AssignmentSyncSection } from './assignment-sync-section';

const badgeClass = 'border-none px-2.5 py-0.5 text-xs font-medium rounded-full';

const STATUS_BADGES: Record<CopyStatus, { label: string; className: string }> =
  {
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

/** A per-record section's problem count, or `null` when it couldn't be read. */
function sectionProblems<Summary>(
  section: { status: 'OK'; summary: Summary } | { status: 'ERROR' },
  problems: (summary: Summary) => number,
) {
  return section.status === 'ERROR' ? null : problems(section.summary);
}

function OverallBadges({
  copies,
  assignments,
  accessKeys,
}: {
  copies: CopyResult[];
  assignments: AssignmentSectionResult;
  accessKeys: AccessKeySectionResult;
}) {
  const { outOfDate, missing, errors } = summarize(copies);
  const sections = [
    {
      noun: 'assignment',
      title: 'Assignments',
      problems: sectionProblems(assignments, assignmentProblems),
    },
    {
      noun: 'access key',
      title: 'Access keys',
      problems: sectionProblems(accessKeys, keyProblems),
    },
  ];
  const services = (n: number) => `${n} service${n === 1 ? '' : 's'}`;
  if (
    !outOfDate &&
    !missing &&
    !errors &&
    sections.every((section) => section.problems === 0)
  )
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
      {sections.map(({ noun, title, problems }) =>
        problems === null ? (
          <Badge
            key={noun}
            variant="outline"
            className={`${badgeClass} bg-slate-100 text-slate-700`}
          >
            {title} couldn&apos;t be read
          </Badge>
        ) : problems > 0 ? (
          <Badge
            key={noun}
            variant="outline"
            className={`${badgeClass} bg-amber-100 text-amber-800`}
          >
            {problems} {noun} problem{problems === 1 ? '' : 's'}
          </Badge>
        ) : null,
      )}
    </>
  );
}

function CopyRow({ copy }: { copy: CopyResult<SyncCopyKey> }) {
  const [open, setOpen] = useState(false);
  const label = COPY_LABELS[copy.key];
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
        {copy.inherited && (
          <span className="text-xs text-muted-foreground">
            Inherited from employee
          </span>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          Updated {formatDateTime(copy.updatedAt)}
        </span>
      </div>

      {copy.status === 'MISSING' && (
        <p className="mt-1 pl-5 text-muted-foreground">
          Worker not found in {label}. The sync to this service may have failed.
        </p>
      )}
      {copy.status === 'ERROR' && (
        <p className="mt-1 pl-5 text-muted-foreground">
          Couldn&apos;t read {label}: {copy.error}
        </p>
      )}
      {copy.notes.map((note) => (
        <p key={note} className="mt-1 pl-5 text-xs text-muted-foreground">
          {note}
        </p>
      ))}

      {expandable && open && (
        <div className="mt-2 pl-5">
          <Table containerClassName="rounded-lg border">
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs">Field</TableHead>
                <TableHead className="text-xs">TPC (HammerTech)</TableHead>
                <TableHead className="text-xs">This service</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {copy.mismatches.map((mismatch) => (
                <TableRow key={mismatch.field}>
                  <TableCell className="font-medium">
                    {FIELD_LABELS[mismatch.field]}
                    {mismatch.inherited && !copy.inherited && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        Inherited from employee
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="break-all">
                    {mismatch.tpcValue}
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
 * Runs the sync check on demand (never on page load) and shows one row per
 * service copy, in data-flow order.
 */
export function WorkerSyncCard({
  orgId,
  workerId,
}: {
  orgId: string;
  workerId: string;
}) {
  const check = useMutation({
    mutationFn: () => checkWorkerSync(orgId, workerId),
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
          Compare this worker&apos;s HammerTech record in TPC with every
          service&apos;s copy, their assignments and their access keys.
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
        {result.tpcFound ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <OverallBadges
                copies={result.copies}
                assignments={result.assignments}
                accessKeys={result.accessKeys}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              HammerTech last modified this worker{' '}
              {formatDateTime(result.tpcLastModified)}
            </p>
          </>
        ) : (
          <p className="text-sm text-amber-800">
            No TPC record found. This worker&apos;s HammerTech sync link is
            missing.
          </p>
        )}
      </HeroPanel>

      {result.tpcFound && (
        <>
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
          <AssignmentSyncSection section={result.assignments} />
          <AccessKeySyncSection section={result.accessKeys} />
        </>
      )}
    </div>
  );
}

function SyncCheckSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-24 w-full rounded-xl" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="space-y-3 rounded-xl border p-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}
