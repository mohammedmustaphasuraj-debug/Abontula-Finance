import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { COMPANY_NAME, SYSTEM_NAME } from '../types/finance';
import { formatGHS, getTodayDateStr } from './format';

export interface ExportColumn {
  header: string;
  align?: 'left' | 'right';
}

export type ExportCell = string | number;

export interface ExportTablePayload {
  title: string;
  subtitle: string;
  filenameBase: string;
  columns: ExportColumn[];
  rows: ExportCell[][];
  summaryLines?: { label: string; value: string }[];
}

function sanitizeFilename(base: string): string {
  return base.toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
}

export function exportReportToCSV(payload: ExportTablePayload): void {
  const lines: string[] = [];
  lines.push(`"${COMPANY_NAME} — ${payload.title}"`);
  lines.push(`"${payload.subtitle}"`);
  lines.push(`"Generated on ${getTodayDateStr()}"`);
  lines.push('');

  const escapeCsv = (val: ExportCell) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };

  lines.push(payload.columns.map((c) => escapeCsv(c.header)).join(','));
  for (const row of payload.rows) {
    lines.push(row.map(escapeCsv).join(','));
  }

  if (payload.summaryLines && payload.summaryLines.length > 0) {
    lines.push('');
    for (const s of payload.summaryLines) {
      lines.push(`${escapeCsv(s.label)},${escapeCsv(s.value)}`);
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFilename(payload.filenameBase)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportReportToExcel(payload: ExportTablePayload): void {
  const sheetData: (string | number)[][] = [
    [COMPANY_NAME],
    [payload.title],
    [payload.subtitle],
    [`Generated: ${getTodayDateStr()}`],
    [],
    payload.columns.map((c) => c.header),
    ...payload.rows,
  ];

  if (payload.summaryLines && payload.summaryLines.length > 0) {
    sheetData.push([]);
    for (const s of payload.summaryLines) {
      sheetData.push([s.label, s.value]);
    }
  }

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Financial Report');
  XLSX.writeFile(workbook, `${sanitizeFilename(payload.filenameBase)}.xlsx`);
}

export function exportReportToPDF(payload: ExportTablePayload): void {
  const doc = new jsPDF({
    orientation: payload.columns.length > 5 ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  // Corporate header band
  doc.setFillColor(30, 64, 175); // #1E40AF Corporate Blue
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F');

  doc.setFillColor(22, 163, 74); // #16A34A Corporate Green accent bar
  doc.rect(0, 64, doc.internal.pageSize.getWidth(), 4, 'F');

  // Official Abontula Enterprise logo badge in PDF header
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(40, 13, 38, 38, 5, 5, 'F');
  // Left gold ribbon
  doc.setFillColor(213, 157, 40);
  doc.triangle(45, 45, 56, 19, 61, 19, 'F');
  doc.triangle(45, 45, 61, 19, 52, 44, 'F');
  // Bottom bronze-gold wedge
  doc.setFillColor(145, 89, 14);
  doc.triangle(45, 45, 69, 36, 73, 45, 'F');
  // Top-right folded gold ribbon
  doc.setFillColor(235, 190, 65);
  doc.triangle(56, 19, 61, 19, 68, 33, 'F');
  doc.triangle(56, 19, 68, 33, 61, 36, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(COMPANY_NAME, 88, 29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(SYSTEM_NAME, 88, 45);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(payload.title, 40, 94);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`${payload.subtitle}  |  Generated: ${getTodayDateStr()}`, 40, 112);

  const columnStyles: Record<number, { halign: 'left' | 'right' }> = {};
  payload.columns.forEach((col, idx) => {
    columnStyles[idx] = { halign: col.align ?? 'left' };
  });

  autoTable(doc, {
    startY: 128,
    head: [payload.columns.map((c) => c.header)],
    body: payload.rows.map((r) => r.map((cell) => String(cell ?? ''))),
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    margin: { left: 40, right: 40 },
  });

  if (payload.summaryLines && payload.summaryLines.length > 0) {
    const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 200;
    autoTable(doc, {
      startY: lastY + 14,
      body: payload.summaryLines.map((s) => [s.label, s.value]),
      theme: 'grid',
      styles: {
        fontSize: 9.5,
        fontStyle: 'bold',
        cellPadding: 6,
        textColor: [15, 23, 42],
        fillColor: [241, 245, 249],
      },
      columnStyles: {
        0: { halign: 'left' },
        1: { halign: 'right' },
      },
      margin: { left: 40, right: 40 },
    });
  }

  doc.save(`${sanitizeFilename(payload.filenameBase)}.pdf`);
}

export function formatMoneyForExport(amount: number): string {
  return formatGHS(amount);
}
