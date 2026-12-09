'use server';

import { requireActiveDatabaseConnection } from '@/server/session';
import {
  getActiveSitesReport,
  type ActiveDaysThreshold,
  type FinalCutoff,
  type MonthsBack,
} from '@/domain/active-sites-report';
import {
  saveReport,
  listSavedReports,
  getSavedReport,
  deleteReport,
  clearAllReports,
  type SavedReport,
  type SavedReportSummary,
} from '@/server/reports/store';
import { getOrganisation } from '@/domain/organisations';
import { exportReport, type ExportFormat } from '@/server/reports/exporters';
import { isObjectId } from '@/domain/database/ids';

export async function generateActiveSitesReport(
  organizationId: string | null,
  monthsBack: MonthsBack,
  activeDaysThreshold: ActiveDaysThreshold,
  finalCutoff: FinalCutoff,
): Promise<SavedReport> {
  requireActiveDatabaseConnection();
  if (![1, 2, 3, 4, 5].includes(monthsBack)) {
    throw new Error(`Invalid monthsBack: ${monthsBack}`);
  }
  if (organizationId !== null && !isObjectId(organizationId)) {
    throw new Error(`Invalid organizationId: ${organizationId}`);
  }
  if (![3, 4, 5, 6, 7].includes(activeDaysThreshold)) {
    throw new Error(`Invalid activeDaysThreshold: ${activeDaysThreshold}`);
  }
  if (!['off', 'quarter', 'third', 'half'].includes(finalCutoff)) {
    throw new Error(`Invalid finalCutoff: ${finalCutoff}`);
  }
  const { rows, evaluatedMonths } = await getActiveSitesReport(
    organizationId,
    monthsBack,
    activeDaysThreshold,
    finalCutoff,
  );
  const organizationName = organizationId
    ? ((await getOrganisation(organizationId))?.name ?? 'Unknown organization')
    : 'All organizations';
  return saveReport({
    organizationId,
    organizationName,
    monthsBack,
    activeDaysThreshold,
    finalCutoff,
    evaluatedMonths,
    rows,
  });
}

export async function getReportHistory(): Promise<SavedReportSummary[]> {
  return listSavedReports();
}

export async function loadSavedReport(id: string): Promise<SavedReport | null> {
  return getSavedReport(id);
}

export async function exportSavedReport(
  id: string,
  format: ExportFormat,
): Promise<{ filename: string; contentType: string; base64: string } | null> {
  const report = await getSavedReport(id);
  if (!report) return null;
  const file = await exportReport(report, format);
  return {
    filename: file.filename,
    contentType: file.contentType,
    base64: file.data.toString('base64'),
  };
}

export async function deleteSavedReport(id: string): Promise<void> {
  await deleteReport(id);
}

export async function clearReportHistory(): Promise<void> {
  await clearAllReports();
}
