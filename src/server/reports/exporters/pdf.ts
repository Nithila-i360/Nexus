import 'server-only';
import PDFDocument from 'pdfkit';
import {
  buildOrganizationGrids,
  formatMonth,
} from '@/domain/active-sites-report-grid';
import type { ReportExporter, ExportedFile } from './types';

// Matches Excel's standard "good"/"bad" conditional-formatting colors, so
// the PDF and Excel exports of the same report read as one visual system.
const ACTIVE_FILL = '#C6EFCE';
const ACTIVE_TEXT = '#006100';
const INACTIVE_FILL = '#FFC7CE';
const INACTIVE_TEXT = '#9C0006';

const MARGIN = 40;
// Extra room reserved below the normal margin purely for the footer. This
// is what actually keeps content off the footer: page.maxY() (the boundary
// BOTH pdfkit's own auto-flowing text and every manual row-placement check
// below respect) is height - margins.bottom, so a bigger bottom margin
// means less usable content height, with the difference left empty for
// the footer to live in.
const FOOTER_RESERVED_HEIGHT = 30;

function drawFooter(doc: PDFKit.PDFDocument, footerText: string) {
  const { x: savedX, y: savedY } = doc;
  // Drawing here would normally be refused: ANY text placed past
  // page.maxY() — even at an absolute x/y — makes pdfkit think the page is
  // full and silently call addPage(), producing a spurious trailing page
  // whose only content is the footer meant for the page before it
  // (confirmed by hand before landing this). The margin was inflated by
  // FOOTER_RESERVED_HEIGHT specifically so the footer has somewhere to go
  // that real content never reaches — but drawing IN that reserved band
  // means going past the (now smaller) maxY() ourselves. Fix: lift the
  // bottom-margin restriction just for this one draw call, since by now
  // every real content page is already finished — nothing else will be
  // added to it after this.
  const originalBottomMargin = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const y = doc.page.height - MARGIN - FOOTER_RESERVED_HEIGHT / 2 - 4;
  doc
    .fontSize(8)
    .fillColor('gray')
    .text(footerText, doc.page.margins.left, y, {
      width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
      align: 'center',
    });
  doc.fillColor('black');
  doc.page.margins.bottom = originalBottomMargin;
  doc.x = savedX;
  doc.y = savedY;
}

/** Manual page-break check for the hand-drawn grid rows below — this is
 *  ordinary pagination (unlike the footer), so calling addPage() directly
 *  here is safe. */
function ensureRoomFor(doc: PDFKit.PDFDocument, height: number) {
  if (doc.y + height > doc.page.maxY()) {
    doc.addPage();
  }
}

interface GridCell {
  text: string;
  width: number;
  align: 'left' | 'center';
  fill?: string;
  textColor?: string;
  bold?: boolean;
}

const BORDER_COLOR = '#000000';
const HEADER_FILL = '#E5E5E5';

function drawGridRow(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  height: number,
  cells: GridCell[],
) {
  let cx = x;
  doc.strokeColor(BORDER_COLOR).lineWidth(0.5);
  for (const cell of cells) {
    if (cell.fill) doc.rect(cx, y, cell.width, height).fill(cell.fill);
    // Vertical divider on the left edge of every cell, so columns stay
    // visually separated even where there's no fill (blank/no-data cells).
    doc
      .moveTo(cx, y)
      .lineTo(cx, y + height)
      .stroke();
    doc
      .font(cell.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(9)
      .fillColor(cell.textColor ?? 'black')
      .text(cell.text, cx + 4, y + height / 2 - 5, {
        width: cell.width - 8,
        align: cell.align,
        lineBreak: false,
        ellipsis: true,
      });
    cx += cell.width;
  }
  // Closing edge on the right of the last column, and top/bottom edges
  // across the full row width — together with the per-cell verticals
  // above, this closes every cell into a real grid, not just column
  // dividers. Adjacent rows redraw the same horizontal line twice (this
  // row's bottom, the next row's top); harmless, same position and color.
  doc
    .strokeColor(BORDER_COLOR)
    .lineWidth(0.5)
    .moveTo(cx, y)
    .lineTo(cx, y + height)
    .stroke()
    .moveTo(x, y)
    .lineTo(cx, y)
    .stroke()
    .moveTo(x, y + height)
    .lineTo(cx, y + height)
    .stroke();
  doc.font('Helvetica').fillColor('black');
}

export const pdfExporter: ReportExporter = {
  format: 'pdf',
  async export(report): Promise<ExportedFile> {
    // bufferPages so every page can be revisited after all content is
    // written, to draw the footer on each one in a separate pass below.
    // Drawing it live from a 'pageAdded' listener instead is NOT safe:
    // when pdfkit auto-paginates mid-flow (a long .text() call wrapping
    // onto a new page), 'pageAdded' fires synchronously from inside that
    // in-progress call, and pdfkit's line-wrapper is not reentrant —
    // calling .text() again from the handler corrupts its state and
    // causes infinite recursion (confirmed by hand before landing this).
    const doc = new PDFDocument({
      margins: {
        top: MARGIN,
        left: MARGIN,
        right: MARGIN,
        bottom: MARGIN + FOOTER_RESERVED_HEIGHT,
      },
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const finished = new Promise<void>((resolve, reject) => {
      doc.on('end', resolve);
      doc.on('error', reject);
    });

    const left = doc.page.margins.left;
    const availableWidth =
      doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const nameColWidth = 160;
    const monthColWidth =
      (availableWidth - nameColWidth) / report.evaluatedMonths.length;
    const rowHeight = 18;

    doc
      .fontSize(16)
      .text('Active Sites Report', { underline: true })
      .moveDown();

    const grids = buildOrganizationGrids(report.rows, report.evaluatedMonths);
    if (grids.length === 0) {
      doc.fontSize(11).text('No site activity found for this window.');
    } else {
      const drawHeaderRow = (months: string[]) => {
        const headerY = doc.y;
        drawGridRow(doc, left, headerY, rowHeight, [
          {
            text: 'Site',
            width: nameColWidth,
            align: 'left',
            bold: true,
            fill: HEADER_FILL,
          },
          ...months.map((month) => ({
            text: formatMonth(month),
            width: monthColWidth,
            align: 'center' as const,
            bold: true,
            fill: HEADER_FILL,
          })),
        ]);
        doc.y = headerY + rowHeight;
      };

      for (const org of grids) {
        ensureRoomFor(doc, rowHeight * 2);
        doc.fontSize(12).text(org.organizationName, left, doc.y);
        doc.moveDown(0.2);
        ensureRoomFor(doc, rowHeight);
        drawHeaderRow(org.months);

        for (const site of org.sites) {
          // A page break partway through one organization's site list
          // would otherwise leave the continuation page with no column
          // headers and no indication which organization it belongs to —
          // repeat both whenever that happens.
          if (doc.y + rowHeight > doc.page.maxY()) {
            doc.addPage();
            doc
              .fontSize(12)
              .text(`${org.organizationName} (continued)`, left, doc.y);
            doc.moveDown(0.2);
            drawHeaderRow(org.months);
          }
          const rowY = doc.y;
          drawGridRow(doc, left, rowY, rowHeight, [
            { text: site.siteName, width: nameColWidth, align: 'left' },
            ...site.cells.map((status) => ({
              text:
                status === 'active'
                  ? 'Active'
                  : status === 'inactive'
                    ? 'Inactive'
                    : '',
              width: monthColWidth,
              align: 'center' as const,
              fill:
                status === 'active'
                  ? ACTIVE_FILL
                  : status === 'inactive'
                    ? INACTIVE_FILL
                    : undefined,
              textColor:
                status === 'active'
                  ? ACTIVE_TEXT
                  : status === 'inactive'
                    ? INACTIVE_TEXT
                    : undefined,
            })),
          ]);
          doc.y = rowY + rowHeight;
        }
        doc.moveDown(0.8);
      }
    }

    const footerText = `Generated: ${report.generatedAt}  ·  Scope: ${report.organizationName}`;
    const pageRange = doc.bufferedPageRange();
    for (let i = pageRange.start; i < pageRange.start + pageRange.count; i++) {
      doc.switchToPage(i);
      drawFooter(doc, footerText);
    }

    doc.end();
    await finished;

    return {
      filename: `active-sites-report-${report.id}.pdf`,
      contentType: 'application/pdf',
      data: Buffer.concat(chunks),
    };
  },
};
