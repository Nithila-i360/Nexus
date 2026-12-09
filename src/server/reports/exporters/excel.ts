import 'server-only';
import writeExcelFile from 'write-excel-file/node';
import {
  buildOrganizationGrids,
  formatMonth,
} from '@/domain/active-sites-report-grid';
import type { ReportExporter, ExportedFile } from './types';

// Matches Excel's standard "good"/"bad" conditional-formatting colors, so
// this reads the same as any Excel-native active/inactive report.
const ACTIVE_BACKGROUND = '#C6EFCE';
const ACTIVE_TEXT = '#006100';
const INACTIVE_BACKGROUND = '#FFC7CE';
const INACTIVE_TEXT = '#9C0006';

type Cell =
  | string
  | {
      value: string;
      backgroundColor?: string;
      textColor?: string;
      fontWeight?: 'bold';
    };

function bold(value: string): Cell {
  return { value, fontWeight: 'bold' };
}

export const excelExporter: ReportExporter = {
  format: 'excel',
  async export(report): Promise<ExportedFile> {
    const rows: Cell[][] = [
      [`Organization: ${report.organizationName}`],
      [`Generated: ${report.generatedAt}`],
      [''],
      [
        bold('name'),
        ...report.evaluatedMonths.map((month) => bold(formatMonth(month))),
      ],
    ];

    const grids = buildOrganizationGrids(report.rows, report.evaluatedMonths);
    for (const org of grids) {
      rows.push([bold(org.organizationName)]);
      for (const site of org.sites) {
        rows.push([
          site.siteName,
          ...site.cells.map((status): Cell => {
            if (status === 'active') {
              return {
                value: 'Active',
                backgroundColor: ACTIVE_BACKGROUND,
                textColor: ACTIVE_TEXT,
              };
            }
            if (status === 'inactive') {
              return {
                value: 'Inactive',
                backgroundColor: INACTIVE_BACKGROUND,
                textColor: INACTIVE_TEXT,
              };
            }
            return '';
          }),
        ]);
      }
    }

    const columns = [
      { width: 24 },
      ...report.evaluatedMonths.map(() => ({ width: 16 })),
    ];

    const buffer = await writeExcelFile(rows, { columns }).toBuffer();

    return {
      filename: `active-sites-report-${report.id}.xlsx`,
      contentType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: Buffer.from(buffer),
    };
  },
};
