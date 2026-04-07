const path = require('path');
const fs = require('fs');
const os = require('os');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');

// ── path helpers ──────────────────────────────────────────────────────────────

const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];

function pad2(n) { return String(n).padStart(2, '0'); }

function fmtDDMMMYYYY(d) {
  const dt = new Date(d);
  return `${pad2(dt.getDate())}-${MONTHS[dt.getMonth()]}-${dt.getFullYear()}`;
}

/**
 * Get week-of-month number (1–5) for a given date.
 */
function weekOfMonth(d) {
  const dt = new Date(d);
  return Math.ceil(dt.getDate() / 7);
}

/**
 * Build the storage path for a report.
 * C:\Users\{user}\CovidReports\{Type}\{folderName}
 */
function buildReportDir(reportType, startDate) {
  const base = path.join(os.homedir(), 'CovidReports');
  const typeFolder = reportType.charAt(0).toUpperCase() + reportType.slice(1); // Daily/Weekly/Monthly/Yearly

  let folderName;
  const d = new Date(startDate);

  if (reportType === 'daily') {
    folderName = fmtDDMMMYYYY(d); // 07-APR-2026
  } else if (reportType === 'weekly') {
    const wk = weekOfMonth(d);
    folderName = `${fmtDDMMMYYYY(d)}-${wk}`; // 07-APR-2026-2
  } else if (reportType === 'monthly') {
    folderName = `01-${MONTHS[d.getMonth()]}-${d.getFullYear()}`; // 01-APR-2026
  } else if (reportType === 'yearly') {
    folderName = `01-DEC-${d.getFullYear()}`; // 01-DEC-2025
  } else {
    // custom / catchup — use start date
    folderName = fmtDDMMMYYYY(d);
  }

  return path.join(base, typeFolder, folderName);
}

/**
 * Archive any existing files in dir to dir/archive/{timestamp}/
 */
function archiveExisting(dir, baseName) {
  if (!fs.existsSync(dir)) return;
  const existing = fs.readdirSync(dir).filter(
    (f) => f.startsWith(baseName) && !f.includes('archive')
  );
  if (!existing.length) return;

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const archiveDir = path.join(dir, 'archive', ts);
  fs.mkdirSync(archiveDir, { recursive: true });
  for (const f of existing) {
    fs.renameSync(path.join(dir, f), path.join(archiveDir, f));
  }
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// ── date range label helpers ──────────────────────────────────────────────────

function dateRangeLabel(startDate, endDate) {
  const s = fmtDDMMMYYYY(startDate);
  const e = fmtDDMMMYYYY(endDate);
  return s === e ? s : `${s} to ${e}`;
}

// ── Excel export ──────────────────────────────────────────────────────────────

/**
 * @param {string[][]} rows - first row = headers
 * @param {string} fileName - base name without extension
 * @param {object} meta - { reportType, startDate, endDate, stateName, title }
 * @returns {string} absolute file path
 */
function toExcel(rows, fileName, meta = {}) {
  const { reportType, startDate, endDate, stateName, title } = meta;
  const dir = reportType && startDate
    ? buildReportDir(reportType, startDate)
    : path.join(os.homedir(), 'CovidReports', 'Custom');

  ensureDir(dir);
  archiveExisting(dir, fileName);

  // Build workbook with metadata rows at top
  const metaRows = [
    ['COVID-19 Report'],
    ['State:', stateName || ''],
    ['Report Type:', reportType ? (reportType.charAt(0).toUpperCase() + reportType.slice(1)) : ''],
    ['Period:', startDate && endDate ? dateRangeLabel(startDate, endDate) : ''],
    ['Generated:', new Date().toLocaleString('en-IN')],
    [],
  ];

  const ws = XLSX.utils.aoa_to_sheet([...metaRows, ...rows]);

  // Style the title cell
  if (!ws['!merges']) ws['!merges'] = [];
  ws['!merges'].push({ s: { r: 0, c: 0 }, e: { r: 0, c: rows[0]?.length - 1 || 9 } });

  // Auto column widths
  const allRows = [...metaRows, ...rows];
  ws['!cols'] = (rows[0] || []).map((_, ci) => ({
    wch: Math.max(...allRows.map((r) => String(r[ci] ?? '').length), 10),
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');

  const filePath = path.join(dir, `${fileName}.xlsx`);
  XLSX.writeFile(wb, filePath);
  return filePath;
}

// ── PDF export ────────────────────────────────────────────────────────────────

/**
 * @param {string[]} headers
 * @param {string[][]} dataRows
 * @param {string} fileName - base name without extension
 * @param {object} meta - { reportType, startDate, endDate, stateName, title }
 * @returns {Promise<string>} absolute file path
 */
function toPdf(headers, dataRows, fileName, meta = {}) {
  const { reportType, startDate, endDate, stateName, title = 'COVID-19 Report' } = meta;
  const dir = reportType && startDate
    ? buildReportDir(reportType, startDate)
    : path.join(os.homedir(), 'CovidReports', 'Custom');

  ensureDir(dir);
  archiveExisting(dir, fileName);

  return new Promise((resolve, reject) => {
    const filePath = path.join(dir, `${fileName}.pdf`);
    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // ── Title block ──
    doc.fontSize(15).fillColor('#0f172a').text(title, { align: 'center' });
    doc.moveDown(0.3);

    // ── Metadata line ──
    const rangeLabel = startDate && endDate ? dateRangeLabel(startDate, endDate) : '';
    const metaLine = [
      stateName ? `State: ${stateName}` : '',
      reportType ? `Type: ${reportType.charAt(0).toUpperCase() + reportType.slice(1)}` : '',
      rangeLabel ? `Period: ${rangeLabel}` : '',
      `Generated: ${new Date().toLocaleString('en-IN')}`,
    ].filter(Boolean).join('   |   ');

    doc.fontSize(8).fillColor('#64748b').text(metaLine, { align: 'center' });
    doc.moveDown(0.5);

    // ── Divider ──
    doc.moveTo(30, doc.y).lineTo(doc.page.width - 30, doc.y).strokeColor('#e2e8f0').stroke();
    doc.moveDown(0.4);

    // ── Table ──
    const colCount  = headers.length;
    const pageWidth = doc.page.width - 60;
    const colWidth  = pageWidth / colCount;

    // Header row
    const headerY = doc.y;
    doc.rect(30, headerY, pageWidth, 15).fill('#10b981');
    headers.forEach((h, i) => {
      doc.fillColor('#ffffff').fontSize(7).text(
        String(h), 30 + i * colWidth, headerY + 4,
        { width: colWidth, lineBreak: false }
      );
    });
    doc.y = headerY + 17;

    // Data rows
    dataRows.forEach((row, rowIdx) => {
      if (doc.y > doc.page.height - 60) {
        doc.addPage();
        // Repeat header on new page
        const hy = doc.y;
        doc.rect(30, hy, pageWidth, 15).fill('#10b981');
        headers.forEach((h, i) => {
          doc.fillColor('#ffffff').fontSize(7).text(String(h), 30 + i * colWidth, hy + 4, { width: colWidth, lineBreak: false });
        });
        doc.y = hy + 17;
      }

      const rowY = doc.y;
      if (rowIdx % 2 === 0) {
        doc.rect(30, rowY, pageWidth, 13).fill('#f8fafc');
      }
      row.forEach((cell, i) => {
        doc.fillColor('#0f172a').fontSize(7).text(
          String(cell ?? ''), 30 + i * colWidth, rowY + 3,
          { width: colWidth, lineBreak: false }
        );
      });
      doc.y = rowY + 14;
    });

    // ── Footer ──
    doc.fontSize(7).fillColor('#94a3b8')
      .text(`COVID-19 Report Application  ·  ${rangeLabel}  ·  Page 1`, 30, doc.page.height - 25, { align: 'center' });

    doc.end();
    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
  });
}

module.exports = { toExcel, toPdf, buildReportDir, dateRangeLabel, fmtDDMMMYYYY };
