import 'server-only';
import { randomUUID } from 'crypto';
import {
  mkdir,
  readFile,
  readdir,
  rename,
  unlink,
  writeFile,
} from 'fs/promises';
import { homedir } from 'os';
import { join } from 'path';
import type {
  ActiveDaysThreshold,
  FinalCutoff,
  MonthsBack,
  SiteMonthStatusRow,
} from '@/domain/active-sites-report';

export interface SavedReport {
  id: string;
  generatedAt: string;
  organizationId: string | null;
  organizationName: string;
  monthsBack: MonthsBack;
  /** The active/inactive rule this report was generated with — stored so
   *  reloading or exporting it later always reflects the rule actually
   *  used, even if the presets' defaults change afterward. */
  activeDaysThreshold: ActiveDaysThreshold;
  finalCutoff: FinalCutoff;
  /** Every month this report evaluated, oldest first — fixed at generation
   *  time (see `monthsInWindow`), not recomputed on later load/export. */
  evaluatedMonths: string[];
  rows: SiteMonthStatusRow[];
}

export type SavedReportSummary = Omit<SavedReport, 'rows'> & {
  rowCount: number;
};

const REPORT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function reportsDir(): string {
  return join(homedir(), '.nexus', 'reports');
}

async function ensureReportsDir(): Promise<string> {
  const dir = reportsDir();
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function saveReport(
  input: Omit<SavedReport, 'id' | 'generatedAt'>,
): Promise<SavedReport> {
  const dir = await ensureReportsDir();
  const report: SavedReport = {
    ...input,
    id: randomUUID(),
    generatedAt: new Date().toISOString(),
  };
  const finalPath = join(dir, `${report.id}.json`);
  const tempPath = join(dir, `${report.id}.json.tmp`);
  await writeFile(tempPath, JSON.stringify(report, null, 2), 'utf8');
  await rename(tempPath, finalPath);
  return report;
}

export async function listSavedReports(): Promise<SavedReportSummary[]> {
  const dir = await ensureReportsDir();
  const files = await readdir(dir);
  const reports = await Promise.all(
    files
      .filter((file) => file.endsWith('.json'))
      .map(async (file) => {
        try {
          const raw = await readFile(join(dir, file), 'utf8');
          const report = JSON.parse(raw) as SavedReport;
          const { rows, ...rest } = report;
          return { ...rest, rowCount: rows.length };
        } catch {
          // Skip files that are missing, unreadable, or contain invalid
          // JSON (e.g. a write that was interrupted mid-flight) rather
          // than failing the whole listing.
          return null;
        }
      }),
  );
  return reports
    .filter((report): report is SavedReportSummary => report !== null)
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
}

export async function getSavedReport(id: string): Promise<SavedReport | null> {
  if (!REPORT_ID_PATTERN.test(id)) return null;
  const dir = await ensureReportsDir();
  try {
    const raw = await readFile(join(dir, `${id}.json`), 'utf8');
    return JSON.parse(raw) as SavedReport;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function deleteReport(id: string): Promise<void> {
  if (!REPORT_ID_PATTERN.test(id)) return;
  const dir = await ensureReportsDir();
  try {
    await unlink(join(dir, `${id}.json`));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
}

export async function clearAllReports(): Promise<void> {
  const dir = await ensureReportsDir();
  const files = await readdir(dir);
  await Promise.all(
    files
      .filter((file) => file.endsWith('.json'))
      .map((file) => unlink(join(dir, file))),
  );
}
