'use client';

import { downloadBase64 } from '@/lib/download';
import { useState, useTransition } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  generateActiveSitesReport,
  getReportHistory,
  loadSavedReport,
  exportSavedReport,
  deleteSavedReport,
  clearReportHistory,
} from '@/actions/reports';
import type {
  ActiveDaysThreshold,
  FinalCutoff,
  MonthsBack,
  SiteMonthStatus,
} from '@/domain/active-sites-report';
import {
  buildOrganizationGrids,
  formatDateTime,
  formatMonth,
} from '@/domain/active-sites-report-grid';
import type { SavedReport, SavedReportSummary } from '@/server/reports/store';
import type { ExportFormat } from '@/server/reports/exporters';

const MONTHS_BACK_OPTIONS: MonthsBack[] = [1, 2, 3, 4, 5];
const ACTIVE_DAYS_OPTIONS: ActiveDaysThreshold[] = [3, 4, 5, 6, 7];
const CUTOFF_OPTIONS: { value: FinalCutoff; label: string }[] = [
  { value: 'off', label: 'Off (day count only)' },
  { value: 'quarter', label: 'Final quarter of month' },
  { value: 'third', label: 'Final third of month' },
  { value: 'half', label: 'Final half of month' },
];
const ALL_ORGANIZATIONS = 'all';
const EXPORT_FORMATS: { value: ExportFormat; label: string }[] = [
  { value: 'pdf', label: 'PDF' },
  { value: 'excel', label: 'Excel' },
];

function cutoffLabel(cutoff: FinalCutoff): string {
  return (
    CUTOFF_OPTIONS.find((option) => option.value === cutoff)?.label ?? cutoff
  );
}

function statusCellClass(status: SiteMonthStatus | null): string {
  if (status === 'active') return 'bg-emerald-100 text-emerald-900';
  if (status === 'inactive') return 'bg-rose-100 text-rose-900';
  return '';
}

function statusLabel(status: SiteMonthStatus | null): string {
  if (status === 'active') return 'Active';
  if (status === 'inactive') return 'Inactive';
  return '';
}

function StatusGrid({ report }: { report: SavedReport }) {
  const grids = buildOrganizationGrids(report.rows, report.evaluatedMonths);
  if (grids.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No site activity found for this window.
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      <Accordion type="multiple" className="rounded-md border px-3">
        {grids.map((org) => (
          <AccordionItem key={org.organizationId} value={org.organizationId}>
            <AccordionTrigger>
              <span className="flex flex-1 items-center justify-between gap-2 pr-2">
                <span>{org.organizationName}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {org.sites.length} {org.sites.length === 1 ? 'site' : 'sites'}
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Site</TableHead>
                      {org.months.map((month) => (
                        <TableHead key={month} className="text-center">
                          {formatMonth(month)}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {org.sites.map((site) => (
                      <TableRow key={site.siteId}>
                        <TableCell>{site.siteName}</TableCell>
                        {site.cells.map((status, i) => (
                          <TableCell
                            key={org.months[i]}
                            className={`text-center ${statusCellClass(status)}`}
                          >
                            {statusLabel(status)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

function ExportControls({ reportId }: { reportId: string }) {
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const runExport = () => {
    startTransition(async () => {
      try {
        const file = await exportSavedReport(reportId, format);
        if (!file) {
          setError(
            'That report could not be found — it may have been deleted.',
          );
          return;
        }
        downloadBase64(file.filename, file.contentType, file.base64);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Select
          value={format}
          onValueChange={(next) => setFormat(next as ExportFormat)}
        >
          <SelectTrigger className="w-28" aria-label="Export format">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXPORT_FORMATS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          onClick={runExport}
          disabled={isPending}
          variant="outline"
          size="sm"
        >
          {isPending ? 'Exporting…' : 'Export'}
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function ActiveSitesReportClient({
  organisationOptions,
  initialHistory,
}: {
  organisationOptions: { id: string; name: string }[];
  initialHistory: SavedReportSummary[];
}) {
  const [monthsBack, setMonthsBack] = useState<MonthsBack>(1);
  const [organizationId, setOrganizationId] = useState(ALL_ORGANIZATIONS);
  const [activeDaysThreshold, setActiveDaysThreshold] =
    useState<ActiveDaysThreshold>(5);
  const [finalCutoff, setFinalCutoff] = useState<FinalCutoff>('third');
  const [currentReport, setCurrentReport] = useState<SavedReport | null>(null);
  const [history, setHistory] = useState<SavedReportSummary[]>(initialHistory);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const runGenerate = () => {
    startTransition(async () => {
      try {
        const report = await generateActiveSitesReport(
          organizationId === ALL_ORGANIZATIONS ? null : organizationId,
          monthsBack,
          activeDaysThreshold,
          finalCutoff,
        );
        setCurrentReport(report);
        setHistory(await getReportHistory());
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    });
  };

  const loadFromHistory = (id: string) => {
    startTransition(async () => {
      try {
        const report = await loadSavedReport(id);
        if (report) {
          setCurrentReport(report);
          setError(null);
        } else {
          setError(
            'That report could not be found — it may have been deleted.',
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    });
  };

  const deleteFromHistory = (id: string) => {
    startTransition(async () => {
      try {
        await deleteSavedReport(id);
        setHistory(await getReportHistory());
        if (currentReport?.id === id) setCurrentReport(null);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    });
  };

  const clearHistory = () => {
    if (!window.confirm('Delete all previously generated reports?')) return;
    startTransition(async () => {
      try {
        await clearReportHistory();
        setHistory([]);
        setCurrentReport(null);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    });
  };

  return (
    <div className="space-y-8">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="months-back-select">
              Months to check
            </label>
            <Select
              value={String(monthsBack)}
              onValueChange={(next) =>
                setMonthsBack(Number(next) as MonthsBack)
              }
            >
              <SelectTrigger id="months-back-select" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS_BACK_OPTIONS.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option} {option === 1 ? 'month' : 'months'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              className="text-sm font-medium"
              htmlFor="organization-select"
            >
              Organization
            </label>
            <Select value={organizationId} onValueChange={setOrganizationId}>
              <SelectTrigger id="organization-select" className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_ORGANIZATIONS}>
                  All organizations
                </SelectItem>
                {organisationOptions.map((org) => (
                  <SelectItem key={org.id} value={org.id}>
                    {org.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="active-days-select">
              Active days
            </label>
            <Select
              value={String(activeDaysThreshold)}
              onValueChange={(next) =>
                setActiveDaysThreshold(Number(next) as ActiveDaysThreshold)
              }
            >
              <SelectTrigger id="active-days-select" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ACTIVE_DAYS_OPTIONS.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option} days
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="cutoff-select">
              Cutoff
            </label>
            <Select
              value={finalCutoff}
              onValueChange={(next) => setFinalCutoff(next as FinalCutoff)}
            >
              <SelectTrigger id="cutoff-select" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CUTOFF_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button onClick={runGenerate} disabled={isPending}>
            {isPending ? 'Generating…' : 'Generate report'}
          </Button>
        </div>

        {currentReport && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Active days: {currentReport.activeDaysThreshold} · Cutoff:{' '}
              {cutoffLabel(currentReport.finalCutoff)}
            </p>
            <ExportControls reportId={currentReport.id} />
            <StatusGrid report={currentReport} />
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            Previously Generated Reports
          </h2>
          {history.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={clearHistory}
              disabled={isPending}
            >
              Clear all
            </Button>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No reports generated yet.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Generated</TableHead>
                <TableHead>Organization</TableHead>
                <TableHead>Months</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((report) => (
                <TableRow key={report.id}>
                  <TableCell>{formatDateTime(report.generatedAt)}</TableCell>
                  <TableCell>{report.organizationName}</TableCell>
                  <TableCell>{report.monthsBack}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadFromHistory(report.id)}
                      >
                        Load
                      </Button>
                      <ExportControls reportId={report.id} />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => deleteFromHistory(report.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
