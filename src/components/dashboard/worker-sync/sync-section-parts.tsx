'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { badgeClass } from '@/components/dashboard/access-key-status-badge';
import { Notice, PanelTitle } from '@/components/dashboard/info-panel';

type Icon = ComponentType<{ className?: string }>;

/** Shared pieces of the sync card's per-record sections (assignments, access keys). */

export const TONES = {
  ok: 'bg-emerald-100 text-emerald-800',
  warn: 'bg-amber-100 text-amber-800',
  bad: 'bg-red-100 text-red-800',
  muted: 'bg-slate-100 text-slate-700',
} as const;

export type Tone = keyof typeof TONES;

export function ToneBadge({
  tone,
  children,
}: {
  tone: Tone;
  children: ReactNode;
}) {
  return (
    <Badge variant="outline" className={`${badgeClass} ${TONES[tone]}`}>
      {children}
    </Badge>
  );
}

/** A row's leading chevron for OUT_OF_DATE rows; a spacer otherwise. */
export function ExpandToggle({
  expandable,
  open,
  onToggle,
}: {
  expandable: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  if (!expandable) return <span className="w-4 shrink-0" />;
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={open ? 'Hide differences' : 'Show differences'}
      className="shrink-0 text-slate-500 hover:text-blue-600"
    >
      <Chevron className="size-4" />
    </button>
  );
}

/** The Field | TPC (HammerTech) | Employee table under an expanded row. */
export function DifferencesRow({
  colSpan,
  differences,
}: {
  colSpan: number;
  differences: { label: string; tpcValue: string; employeeValue: string }[];
}) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="bg-muted/20 py-3 pl-8">
        <Table containerClassName="rounded-lg border bg-background">
          <TableHeader className="bg-muted/40">
            <TableRow className="hover:bg-transparent">
              <TableHead className="text-xs">Field</TableHead>
              <TableHead className="text-xs">TPC (HammerTech)</TableHead>
              <TableHead className="text-xs">Employee</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {differences.map((difference) => (
              <TableRow key={difference.label}>
                <TableCell className="font-medium">
                  {difference.label}
                </TableCell>
                <TableCell className="break-all">
                  {difference.tpcValue || '—'}
                </TableCell>
                <TableCell className="break-all text-muted-foreground">
                  {difference.employeeValue || '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableCell>
    </TableRow>
  );
}

export function SyncTable({
  columns,
  children,
}: {
  columns: readonly string[];
  children: ReactNode;
}) {
  return (
    <Table>
      <TableHeader className="bg-muted/40">
        <TableRow className="hover:bg-transparent">
          {columns.map((column) => (
            <TableHead
              key={column}
              className="text-xs font-medium uppercase tracking-wide text-muted-foreground"
            >
              {column}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  );
}

/**
 * A section's frame: title with an "In sync" / "n problems" badge, the main
 * table (or `emptyText`), and IGT-added records in a collapsed group below.
 */
export function SyncSectionFrame({
  title,
  icon,
  problems,
  emptyText,
  table,
  igtCount,
  igtTable,
}: {
  title: string;
  icon: Icon;
  problems: number;
  emptyText: string;
  /** null when there are no HammerTech records. */
  table: ReactNode | null;
  igtCount: number;
  igtTable: ReactNode;
}) {
  const [showIgt, setShowIgt] = useState(false);
  const IgtChevron = showIgt ? ChevronDown : ChevronRight;
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="bg-muted/20 px-4 py-3">
        <PanelTitle
          icon={icon}
          aside={
            <ToneBadge tone={problems ? 'warn' : 'ok'}>
              {problems
                ? `${problems} problem${problems === 1 ? '' : 's'}`
                : 'In sync'}
            </ToneBadge>
          }
        >
          {title}
        </PanelTitle>
      </div>

      {table ? (
        <div className="border-t">{table}</div>
      ) : (
        <p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
          {emptyText}
        </p>
      )}

      {igtCount > 0 && (
        <div className="border-t">
          <button
            type="button"
            onClick={() => setShowIgt(!showIgt)}
            aria-expanded={showIgt}
            className="flex w-full items-center gap-1 bg-muted/10 px-4 py-2.5 text-sm font-medium text-slate-900 hover:text-blue-600"
          >
            <IgtChevron className="size-4" />
            Added in IGT (not from HammerTech)
            <span className="font-normal text-muted-foreground">
              ({igtCount})
            </span>
          </button>
          {showIgt && <div className="border-t">{igtTable}</div>}
        </div>
      )}
    </section>
  );
}

/** A section whose reads failed; the rest of the card still renders. */
export function SyncSectionError({
  title,
  icon,
  message,
}: {
  title: string;
  icon: Icon;
  message: string;
}) {
  return (
    <section className="space-y-3 rounded-xl border bg-muted/20 p-4">
      <PanelTitle icon={icon}>{title}</PanelTitle>
      <Notice level="error">
        Couldn&apos;t read {title.toLowerCase()}: {message}
      </Notice>
    </section>
  );
}
