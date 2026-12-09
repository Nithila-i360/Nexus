import 'server-only';
import writeExcelFile from 'write-excel-file/node';
import type {
  DeviceCardReport,
  DeviceCardStatus,
  DeviceSyncReport,
  DeviceSyncStatus,
} from '@/domain/device-sync-report';
import type { ExportedFile } from './types';

export interface DeviceSyncExportMeta {
  deviceName: string;
  deviceIp: string | null;
  gateName: string;
  siteName: string;
  generatedAt: string;
}

const STATUS_LABEL: Record<DeviceSyncStatus, string> = {
  synced: 'In sync',
  missing: 'Not on device',
  stale: 'Outdated entry',
  unexpected: 'Not on access list',
  unresolved: 'Unknown user',
};

// Excel's standard good / neutral / bad colours, as the Active Sites export.
const STATUS_COLOURS: Record<DeviceSyncStatus, [string, string]> = {
  synced: ['#C6EFCE', '#006100'],
  missing: ['#FFC7CE', '#9C0006'],
  stale: ['#FFEB9C', '#9C5700'],
  unexpected: ['#FFEB9C', '#9C5700'],
  unresolved: ['#EDEDED', '#404040'],
};

const CARD_STATUS_LABEL: Record<DeviceCardStatus, string> = {
  expected: 'On access list',
  unexpected: 'Not on access list',
  unresolved: 'Unknown user',
  orphan: 'No matching user',
};

const CARD_STATUS_COLOURS: Record<DeviceCardStatus, [string, string]> = {
  expected: ['#C6EFCE', '#006100'],
  unexpected: ['#FFEB9C', '#9C5700'],
  unresolved: ['#EDEDED', '#404040'],
  orphan: ['#FFC7CE', '#9C0006'],
};

type Cell =
  | string
  | {
      value: string;
      backgroundColor?: string;
      textColor?: string;
      fontWeight?: 'bold';
    };

const bold = (value: string): Cell => ({ value, fontWeight: 'bold' });

/** Two sheets: Users (a header block, then a row per worker or device entry)
 *  and, when the cards were read, Cards (a row per card on the device). */
export async function exportDeviceSyncExcel(
  report: DeviceSyncReport,
  cardReport: DeviceCardReport | null,
  meta: DeviceSyncExportMeta,
): Promise<ExportedFile> {
  const { counts } = report;
  const rows: Cell[][] = [
    [`Device: ${meta.deviceName}${meta.deviceIp ? ` (${meta.deviceIp})` : ''}`],
    [`Gate: ${meta.gateName} · Site: ${meta.siteName}`],
    [`Generated: ${meta.generatedAt}`],
    [
      `Read from device ${counts.onDevice} · On access list ${counts.expected} · ` +
        `In sync ${counts.synced} · Not on device ${counts.missing} · ` +
        `Outdated entry ${counts.stale} · Not on access list ${counts.unexpected} · ` +
        `Unknown user ${counts.unresolved} · No employee no. ${counts.noKey}`,
    ],
    [''],
    [
      'Status',
      'Name',
      'Employee no.',
      'Worker id',
      'Valid from',
      'Valid to',
    ].map(bold),
    ...report.rows.map((row): Cell[] => {
      const [backgroundColor, textColor] = STATUS_COLOURS[row.status];
      return [
        { value: STATUS_LABEL[row.status], backgroundColor, textColor },
        row.name,
        row.employeeNo ?? '',
        row.workerId ?? '',
        row.validFrom ?? '',
        row.validTo ?? '',
      ];
    }),
  ];

  const sheets = [
    {
      sheet: 'Users',
      data: rows,
      columns: [
        { width: 14 },
        { width: 32 },
        { width: 28 },
        { width: 28 },
        { width: 22 },
        { width: 22 },
      ],
    },
  ];
  if (cardReport) {
    sheets.push({
      sheet: 'Cards',
      data: [
        [
          'Card owner',
          'Card number',
          'Type',
          'Leader card',
          'Name',
          'Employee no.',
          'Worker id',
        ].map(bold),
        ...cardReport.rows.map((row): Cell[] => {
          const [backgroundColor, textColor] = CARD_STATUS_COLOURS[row.status];
          return [
            {
              value: CARD_STATUS_LABEL[row.status],
              backgroundColor,
              textColor,
            },
            row.cardNo,
            row.cardType ?? '',
            row.leaderCard ?? '',
            row.name,
            row.employeeNo,
            row.workerId ?? '',
          ];
        }),
      ],
      columns: [
        { width: 20 },
        { width: 20 },
        { width: 14 },
        { width: 12 },
        { width: 32 },
        { width: 28 },
        { width: 28 },
      ],
    });
  }
  const buffer = await writeExcelFile(sheets).toBuffer();

  const stamp = meta.generatedAt.slice(0, 10);
  const safeName = meta.deviceName.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  return {
    filename: `device-sync-${safeName || 'device'}-${stamp}.xlsx`,
    contentType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    data: Buffer.from(buffer),
  };
}
