import 'server-only';
import type { SavedReport } from '@/server/reports/store';
import type { ExportedFile, ExportFormat, ReportExporter } from './types';
import { pdfExporter } from './pdf';
import { excelExporter } from './excel';
export { exportDeviceSyncExcel } from './device-sync-excel';

const EXPORT_PROVIDERS: Record<ExportFormat, ReportExporter> = {
  pdf: pdfExporter,
  excel: excelExporter,
};

export async function exportReport(
  report: SavedReport,
  format: ExportFormat,
): Promise<ExportedFile> {
  return EXPORT_PROVIDERS[format].export(report);
}

export type { ExportedFile, ExportFormat, ReportExporter };
