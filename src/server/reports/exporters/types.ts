import 'server-only';
import type { SavedReport } from '@/server/reports/store';

export interface ExportedFile {
  filename: string;
  contentType: string;
  data: Buffer;
}

export type ExportFormat = 'pdf' | 'excel';

export interface ReportExporter {
  format: ExportFormat;
  export(report: SavedReport): Promise<ExportedFile>;
}
