'use client';

import { useState } from 'react';
import { MapPinned } from 'lucide-react';
import { TableCell, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/utils';
import {
  ASSIGNMENT_FIELD_LABELS,
  assignmentProblems,
  type AssignmentSyncResult,
  type AssignmentSyncRow,
} from '@/domain/worker-sync/assignments';
import type { AssignmentSyncSection as SectionResult } from '@/actions/worker-sync-check';
import {
  DifferencesRow,
  ExpandToggle,
  SyncSectionError,
  SyncSectionFrame,
  SyncTable,
  ToneBadge,
  type Tone,
} from './sync-section-parts';

const RESULT_BADGES: Record<
  AssignmentSyncResult,
  { label: string; tone: Tone }
> = {
  OK: { label: 'In sync', tone: 'ok' },
  OUT_OF_DATE: { label: 'Out of date', tone: 'warn' },
  SITE_NOT_FOUND: { label: 'Site not found', tone: 'bad' },
  MISSING_IN_EMPLOYEE: { label: 'Missing in employee', tone: 'bad' },
  NOT_IN_TPC: { label: 'Not in TPC', tone: 'bad' },
  IGT_ADDED: { label: 'Added in IGT', tone: 'muted' },
};

const RESULT_NOTES: Partial<Record<AssignmentSyncResult, string>> = {
  SITE_NOT_FOUND:
    "HammerTech project points to a site that doesn't exist in the employee service.",
  MISSING_IN_EMPLOYEE:
    'Assignment exists in HammerTech/TPC but not in the employee service.',
  NOT_IN_TPC: 'Marked as HammerTech-synced but has no TPC record.',
};

const COLUMNS = ['Site', 'Employer', 'Job title', 'Active', 'Sync result'];

function rowNotes(row: AssignmentSyncRow) {
  const notes = [RESULT_NOTES[row.result]];
  if (row.result === 'MISSING_IN_EMPLOYEE' && row.jobStatus === 'errored')
    notes.push(`TPC sync job failed: ${row.jobError ?? 'no error recorded'}`);
  return notes.filter((note): note is string => !!note);
}

function SiteCell({ row }: { row: AssignmentSyncRow }) {
  const { site } = row;
  if (!site) return <span className="text-muted-foreground">—</span>;
  // Not in the employee service: only the project id is known.
  if (!site.found)
    return <div className="font-mono text-xs text-slate-900">{site.id}</div>;
  return (
    <div>
      <div className="font-medium text-slate-900">{site.name}</div>
      {site.alternateName && (
        <div className="text-xs text-muted-foreground">
          {site.alternateName}
        </div>
      )}
    </div>
  );
}

function ActiveCell({ row }: { row: AssignmentSyncRow }) {
  const { tpcActive, employeeActive } = row;
  const employee = !employeeActive
    ? '—'
    : !employeeActive.status
      ? 'Inactive'
      : !employeeActive.parentStatus
        ? 'Inactive (parent)'
        : 'Active';
  return (
    <div className="space-y-0.5 text-xs">
      <div>
        <span className="text-muted-foreground">HammerTech: </span>
        {tpcActive === null ? '—' : tpcActive ? 'Active' : 'Inactive'}
      </div>
      <div>
        <span className="text-muted-foreground">Employee: </span>
        {employee}
      </div>
    </div>
  );
}

function Chips({ row }: { row: AssignmentSyncRow }) {
  if (!row.chips.length && !row.jobStatus && !row.tpcLastModified) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1 pl-5">
      {row.jobStatus && (
        <ToneBadge tone={row.jobStatus === 'errored' ? 'bad' : 'warn'}>
          Job {row.jobStatus}
        </ToneBadge>
      )}
      {row.chips.map((chip) => (
        <span
          key={chip}
          className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
        >
          {chip}
        </span>
      ))}
      {row.tpcLastModified && (
        <span className="text-xs text-muted-foreground">
          HammerTech modified {formatDateTime(row.tpcLastModified)}
        </span>
      )}
    </div>
  );
}

function AssignmentRow({ row }: { row: AssignmentSyncRow }) {
  const [open, setOpen] = useState(false);
  const expandable = row.differences.length > 0;
  const { label, tone } = RESULT_BADGES[row.result];

  return (
    <>
      <TableRow>
        <TableCell>
          <div className="flex items-start gap-1">
            <ExpandToggle
              expandable={expandable}
              open={open}
              onToggle={() => setOpen(!open)}
            />
            <SiteCell row={row} />
          </div>
          {rowNotes(row).map((note) => (
            <p key={note} className="mt-1 pl-5 text-xs text-muted-foreground">
              {note}
            </p>
          ))}
          <Chips row={row} />
        </TableCell>
        <TableCell className="text-muted-foreground">
          {row.employer ?? '—'}
        </TableCell>
        <TableCell className="text-muted-foreground">
          {row.jobTitle || '—'}
        </TableCell>
        <TableCell>
          <ActiveCell row={row} />
        </TableCell>
        <TableCell>
          <ToneBadge tone={tone}>{label}</ToneBadge>
        </TableCell>
      </TableRow>
      {expandable && open && (
        <DifferencesRow
          colSpan={COLUMNS.length}
          differences={row.differences.map((difference) => ({
            ...difference,
            label: ASSIGNMENT_FIELD_LABELS[difference.field],
          }))}
        />
      )}
    </>
  );
}

function AssignmentTable({ rows }: { rows: AssignmentSyncRow[] }) {
  return (
    <SyncTable columns={COLUMNS}>
      {rows.map((row) => (
        <AssignmentRow key={row.tpcId ?? row.employeeId} row={row} />
      ))}
    </SyncTable>
  );
}

/**
 * The sync card's "Assignments" section: TPC's HammerTech assignments
 * (a project is an IronGate site) vs the worker's employee assignments.
 * Assignments added in IGT are informational and sit in a collapsed group.
 */
export function AssignmentSyncSection({ section }: { section: SectionResult }) {
  if (section.status === 'ERROR')
    return (
      <SyncSectionError
        title="Assignments"
        icon={MapPinned}
        message={section.message}
      />
    );
  const synced = section.rows.filter((row) => row.result !== 'IGT_ADDED');
  const igtAdded = section.rows.filter((row) => row.result === 'IGT_ADDED');
  return (
    <SyncSectionFrame
      title="Assignments"
      icon={MapPinned}
      problems={assignmentProblems(section.summary)}
      emptyText="No HammerTech assignments for this worker."
      table={synced.length ? <AssignmentTable rows={synced} /> : null}
      igtCount={igtAdded.length}
      igtTable={<AssignmentTable rows={igtAdded} />}
    />
  );
}
