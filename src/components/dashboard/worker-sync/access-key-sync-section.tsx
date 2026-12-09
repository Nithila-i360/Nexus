'use client';

import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { TableCell, TableRow } from '@/components/ui/table';
import { CopyButton } from '@/components/composite/copy-button';
import { AccessKeyStatusBadge } from '@/components/dashboard/access-key-status-badge';
import { accessKeyKindLabel } from '@/domain/access-keys';
import {
  KEY_FIELD_LABELS,
  keyProblems,
  type KeySyncResult,
  type KeySyncRow,
} from '@/domain/worker-sync/access-keys';
import type { AccessKeySyncSection as SectionResult } from '@/actions/worker-sync-check';
import {
  DifferencesRow,
  ExpandToggle,
  SyncSectionError,
  SyncSectionFrame,
  SyncTable,
  ToneBadge,
  type Tone,
} from './sync-section-parts';

const RESULT_BADGES: Record<KeySyncResult, { label: string; tone: Tone }> = {
  OK: { label: 'In sync', tone: 'ok' },
  OUT_OF_DATE: { label: 'Out of date', tone: 'warn' },
  MISSING_IN_EMPLOYEE: { label: 'Missing in employee', tone: 'bad' },
  NOT_IN_TPC: { label: 'Not in TPC', tone: 'bad' },
  IGT_ADDED: { label: 'Added in IGT', tone: 'muted' },
};

const RESULT_NOTES: Partial<Record<KeySyncResult, string>> = {
  MISSING_IN_EMPLOYEE:
    'Key exists in HammerTech/TPC but not in the employee service.',
  NOT_IN_TPC: 'Marked as HammerTech-synced but has no TPC record.',
};

const COLUMNS = [
  'Key',
  'Type',
  'HammerTech credential',
  'Key status',
  'Sync result',
];

function ResultBadge({ result }: { result: KeySyncResult }) {
  const { label, tone } = RESULT_BADGES[result];
  return <ToneBadge tone={tone}>{label}</ToneBadge>;
}

function KeyCell({ row }: { row: KeySyncRow }) {
  const legibleKey = row.employee?.legibleKey;
  if (!legibleKey) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex items-center gap-0.5">
      <span className="font-mono font-medium text-slate-900">{legibleKey}</span>
      <CopyButton value={legibleKey} aria-label="Copy key number" />
    </div>
  );
}

function CredentialCell({ row }: { row: KeySyncRow }) {
  if (!row.tpc) return <span className="text-muted-foreground">—</span>;
  const { legibleKey, keyType, position, identifier } = row.tpc;
  const details = [
    position && `Position ${position}`,
    identifier && `Identifier ${identifier}`,
  ].filter(Boolean);
  return (
    <div>
      <div className="font-mono text-slate-900">
        {legibleKey || '—'} / {keyType || '—'}
      </div>
      {details.length > 0 && (
        <div className="text-xs text-muted-foreground">
          {details.join(' · ')}
        </div>
      )}
      {row.unrecognisedType && (
        <div className="text-xs text-muted-foreground">
          Unrecognised credential type
        </div>
      )}
    </div>
  );
}

function KeyRow({ row }: { row: KeySyncRow }) {
  const [open, setOpen] = useState(false);
  const expandable = row.result === 'OUT_OF_DATE';
  const kind = row.employee?.kind ?? row.tpc?.type;
  const note = RESULT_NOTES[row.result];

  return (
    <>
      <TableRow>
        <TableCell>
          <div className="flex items-center gap-1">
            <ExpandToggle
              expandable={expandable}
              open={open}
              onToggle={() => setOpen(!open)}
            />
            <KeyCell row={row} />
          </div>
          {note && (
            <p className="mt-1 pl-5 text-xs text-muted-foreground">{note}</p>
          )}
        </TableCell>
        <TableCell className="text-muted-foreground">
          {kind ? accessKeyKindLabel(kind) : '—'}
        </TableCell>
        <TableCell>
          <CredentialCell row={row} />
        </TableCell>
        <TableCell>
          {row.employee ? (
            <AccessKeyStatusBadge
              status={row.employee.status}
              rawStatus={row.employee.rawStatus}
            />
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </TableCell>
        <TableCell>
          <ResultBadge result={row.result} />
        </TableCell>
      </TableRow>
      {expandable && open && (
        <DifferencesRow
          colSpan={COLUMNS.length}
          differences={row.differences.map((difference) => ({
            ...difference,
            label: KEY_FIELD_LABELS[difference.field],
          }))}
        />
      )}
    </>
  );
}

function KeyTable({ rows }: { rows: KeySyncRow[] }) {
  return (
    <SyncTable columns={COLUMNS}>
      {rows.map((row) => (
        <KeyRow key={row.tpc?.id ?? row.employee?.id} row={row} />
      ))}
    </SyncTable>
  );
}

/**
 * The sync card's "Access keys" section: TPC's HammerTech keys vs the
 * worker's employee keys. Keys added in IGT are informational and sit in a
 * collapsed group below the table.
 */
export function AccessKeySyncSection({ section }: { section: SectionResult }) {
  if (section.status === 'ERROR')
    return (
      <SyncSectionError
        title="Access keys"
        icon={KeyRound}
        message={section.message}
      />
    );
  const synced = section.rows.filter((row) => row.result !== 'IGT_ADDED');
  const igtAdded = section.rows.filter((row) => row.result === 'IGT_ADDED');
  return (
    <SyncSectionFrame
      title="Access keys"
      icon={KeyRound}
      problems={keyProblems(section.summary)}
      emptyText="No HammerTech access keys for this worker."
      table={synced.length ? <KeyTable rows={synced} /> : null}
      igtCount={igtAdded.length}
      igtTable={<KeyTable rows={igtAdded} />}
    />
  );
}
