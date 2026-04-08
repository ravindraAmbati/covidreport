const XLSX    = require('xlsx');
const { PrismaClient } = require('@prisma/client');
const { computeCovidTotals } = require('../utils/computeCovidTotals');

const prisma = new PrismaClient();

// ── District name aliases ─────────────────────────────────────────────────────

const DISTRICT_MAP = {
  // Exact names from Excel (sl.no order)
  'adilabad':                   'Adilabad',
  'badradri':                   'Badradri',
  'ghmc':                       'GHMC(Hyderabad)',
  'ghmc(hyderabad)':            'GHMC(Hyderabad)',
  'hyderabad':                  'GHMC(Hyderabad)',
  'jagtial':                    'Jagtial',
  'jangaon':                    'Jangaon',
  'jayashankar':                'Jayashankar',
  'jayashankar bhupalapally':   'Jayashankar',
  'jogulamba':                  'Jogulamba',
  'jogulamba gadwal':           'Jogulamba',
  'kamareddy':                  'Kamareddy',
  'karimnagar':                 'Karimnagar',
  'khammam':                    'Khammam',
  'komaram bheem':              'Komaram Bheem',
  'komaram':                    'Komaram Bheem',
  'mahabubnagar':               'Mahabubnagar',
  'mahbubnagar':                'Mahabubnagar',
  'mahabubabad':                'Mahabubabad',
  'mancherial':                 'Mancherial',
  'medak':                      'Medak',
  'medchal':                    'Medchal',
  'medchal malkajgiri':         'Medchal',
  'medchal-malkajgiri':         'Medchal',
  'mulugu':                     'Mulugu',
  'nagarkurnool':               'Nagarkurnool',
  'nalgonda':                   'Nalgonda',
  'narayanpet':                 'Narayanpet',
  'nirmal':                     'Nirmal',
  'nizamabad':                  'Nizamabad',
  'peddapalli':                 'Peddapalli',
  'rajanna':                    'Rajanna',
  'rajanna sircilla':           'Rajanna',
  'rangareddy':                 'Rangareddy',
  'ranga reddy':                'Rangareddy',
  'sangareddy':                 'Sangareddy',
  'siddipet':                   'Siddipet',
  'suryapet':                   'Suryapet',
  'vikarabad':                  'Vikarabad',
  'wanaparthy':                 'Wanaparthy',
  'warangal':                   'Warangal',
  'warangal urban':             'Warangal',
  'warangal rural':             'Warangal',
  'hanumakonda':                'Hanumakonda',
  'hanamkonda':                 'Hanumakonda',
  'yadadri':                    'Yadadri',
  'yadadri bhuvanagiri':        'Yadadri',
  // Old names / alternate spellings
  'bhadradri':                  'Badradri',
  'bhadradri kothagudem':       'Badradri',
  'asifabad':                   'Komaram Bheem',
  'gadwal':                     'Jogulamba',
};

function normaliseDistrict(name) {
  if (!name) return null;
  return DISTRICT_MAP[String(name).toLowerCase().trim()] || null;
}

// ── Date helpers ──────────────────────────────────────────────────────────────

const MONTH_MAP = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function parseDateLabel(label, yearFromSheet, monthFromSheet) {
  const s = String(label).trim().replace(/\s+/g, ' ');
  if (!s) return null;
  function pad(n) { return String(n).padStart(2, '0'); }
  function makeDate(d, mo, y) {
    if (!mo || !d || d < 1 || d > 31) return null;
    return y + '-' + pad(mo) + '-' + pad(d);
  }
  // Format 1: "1st Aug 2024", "30 Aug 2024" — no anchors
  const m1 = s.match(/(\d{1,2})\s*(?:st|nd|rd|th)?\s+([a-zA-Z]+)\s+(\d{4})/i);
  if (m1) { const r = makeDate(parseInt(m1[1]), MONTH_MAP[m1[2].toLowerCase().slice(0,3)], parseInt(m1[3])); if (r) return r; }
  // Format 2: "1-Aug-24", "30-Aug-2024"
  const m2 = s.match(/(\d{1,2})[-\/]([a-zA-Z]{3,})[-\/](\d{2,4})/i);
  if (m2) { let y = parseInt(m2[3]); if (y < 100) y = y <= 50 ? 2000 + y : 1900 + y; const r = makeDate(parseInt(m2[1]), MONTH_MAP[m2[2].toLowerCase().slice(0,3)], y); if (r) return r; }
  // Format 3: "1st December" — no year
  const m3 = s.match(/(\d{1,2})\s*(?:st|nd|rd|th)?\s+([a-zA-Z]+)$/i);
  if (m3) { const r = makeDate(parseInt(m3[1]), MONTH_MAP[m3[2].toLowerCase().slice(0,3)], yearFromSheet); if (r) return r; }
  // Format 4: "1 July" — no ordinal, no year
  const m4 = s.match(/(\d{1,2})\s+([a-zA-Z]+)$/i);
  if (m4) { const r = makeDate(parseInt(m4[1]), MONTH_MAP[m4[2].toLowerCase().slice(0,3)], yearFromSheet); if (r) return r; }
  // Format 5: "1st" — day+ordinal only
  const m5 = s.match(/^(\d{1,2})\s*(?:st|nd|rd|th)$/i);
  if (m5 && monthFromSheet) { const r = makeDate(parseInt(m5[1]), monthFromSheet, yearFromSheet); if (r) return r; }
  // Format 6: plain number "1"–"31"
  const m6 = s.match(/^(\d{1,2})$/);
  if (m6 && monthFromSheet) { const r = makeDate(parseInt(m6[1]), monthFromSheet, yearFromSheet); if (r) return r; }
  return null;
}

function extractYear(sheetName, firstRow) {
  const name = String(sheetName);

  // 4-digit year anywhere in sheet name
  const m4 = name.match(/\d{4}/);
  if (m4) return parseInt(m4[0]);

  // 2-digit year after month: "Nov 20", "Nov-20", "November-20"
  const m2 = name.match(/(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-_](\d{2})\b/i);
  if (m2) {
    const yy = parseInt(m2[1]);
    return yy >= 0 && yy <= 50 ? 2000 + yy : 1900 + yy;
  }

  // Try first row cells for 4-digit year
  for (const cell of (firstRow || [])) {
    const m = String(cell).match(/\d{4}/);
    if (m) return parseInt(m[0]);
  }

  return new Date().getFullYear();
}

/**
 * Extract month number (1-12) from sheet name. Returns null if not found.
 */
function extractMonthFromSheet(sheetName) {
  const name = String(sheetName).toLowerCase();
  for (const [abbr, num] of Object.entries(MONTH_MAP)) {
    if (name.includes(abbr)) return num;
  }
  return null;
}

/**
 * Detect the column layout for a date group.
 *
 * Layout A (split): Govt RTPCR | Pvt RTPCR | RAT | Total  → 4 cols per date
 * Layout B (combined): RTPCR | RAT | Total                 → 3 cols per date
 *
 * We detect by scanning the sub-header rows (between dateRow and dataStartRow)
 * for keywords like "govt", "private", "pvt", "government".
 *
 * Returns: 'split' | 'combined'
 */
function detectLayout(raw, dateRow, dataStartRow) {
  for (let r = dateRow + 1; r < dataStartRow; r++) {
    const rowText = raw[r].map((c) => String(c).toLowerCase()).join(' ');
    if (/govt|government|pvt|private/.test(rowText)) return 'split';
  }
  return 'combined';
}

function toInt(v) {
  const n = parseInt(String(v || 0).replace(/,/g, ''), 10);
  return isNaN(n) ? 0 : Math.max(0, n);
}

// ── Sheet parser ──────────────────────────────────────────────────────────────
// Returns: Map<districtName, Map<dateStr, {govt, pvt, rat}>>
// Reads ALL sheets in the workbook and merges results.

function parseWorkbook(buffer) {
  const wb  = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  const merged = new Map(); // districtName → Map<dateStr, {govt,pvt,rat}>

  for (const sheetName of wb.SheetNames) {
    const ws  = wb.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });

    // Skip empty or summary sheets
    if (!raw || raw.length < 5) continue;

    // Find date header row — scan up to 15 rows
    // Handles string dates AND Excel date serial numbers (stored as JS Date or number)
    let dateRow = -1;
    for (let r = 0; r < Math.min(15, raw.length); r++) {
      const hasDate = raw[r].some((c) => {
        // Excel may store dates as JS Date objects
        if (c instanceof Date) return true;

        const s = String(c).trim();
        if (!s || s.length > 30) return false;

        // "1-Aug-24", "30-Aug-2024", "1-Jul-24"
        if (/\d{1,2}[-\/][a-zA-Z]{3}[-\/]\d{2,4}/.test(s)) return true;
        // "1st Aug 2024", "1 Aug 2024", "1st December"
        if (/\d{1,2}\s*(?:st|nd|rd|th)?\s+[a-zA-Z]{3}/.test(s)) return true;

        return false;
      });
      if (hasDate) { dateRow = r; break; }
    }
    if (dateRow === -1) {
      console.warn(`  Sheet "${sheetName}": no date header found — skipping`);
      continue;
    }

    // Find data start row
    let dataStartRow = -1;
    for (let r = dateRow + 1; r < raw.length; r++) {
      if (typeof raw[r][0] === 'number' || /^\d+$/.test(String(raw[r][0]).trim())) {
        dataStartRow = r; break;
      }
    }
    if (dataStartRow === -1) {
      console.warn(`  Sheet "${sheetName}": no data rows found — skipping`);
      continue;
    }

    // Extract year and month from sheet name — used as fallback for incomplete date labels
    const year         = extractYear(sheetName, raw[0]);
    const monthFromSheet = extractMonthFromSheet(sheetName);

    // Detect column layout: 'split' (Govt|Pvt|RAT|Total) or 'combined' (RTPCR|RAT|Total)
    const layout = detectLayout(raw, dateRow, dataStartRow);

    // Build date → column mapping — only include cells that actually parse as dates
    const dateRow_data = raw[dateRow];
    const dates = [];
    for (let c = 2; c < dateRow_data.length; c++) {
      const cell = String(dateRow_data[c]).trim();
      if (!cell) continue;
      // Must parse as a valid date — not just any cell with a digit
      const dateStr = parseDateLabel(cell, year, monthFromSheet);
      if (dateStr) {
        dates.push({ label: cell, colStart: c, layout, dateStr });
      }
    }

    if (dates.length === 0) {
      console.warn(`  Sheet "${sheetName}": no date columns found — skipping`);
      continue;
    }

    // Parse district rows — skip Total row and any summary rows
    for (let r = dataStartRow; r < raw.length; r++) {
      const row = raw[r];
      const districtRaw = String(row[1] || '').trim();

      // Skip blank rows, Total row, and any row where Sl.No is not a number
      if (!districtRaw) continue;
      if (/^total/i.test(districtRaw)) continue;
      if (!/^\d+$/.test(String(row[0]).trim()) && typeof row[0] !== 'number') continue;

      const districtName = normaliseDistrict(districtRaw);
      if (!districtName) continue;

      if (!merged.has(districtName)) merged.set(districtName, new Map());
      const dm = merged.get(districtName);

      for (const { dateStr, colStart, layout: colLayout } of dates) {
        if (!dateStr) continue;

        let govt, pvt, rat;
        if (colLayout === 'split') {
          // Govt(+0) | Pvt(+1) | RAT(+2) | Total(+3 — skip)
          govt = toInt(row[colStart]);
          pvt  = toInt(row[colStart + 1]);
          rat  = toInt(row[colStart + 2]);
        } else {
          // Combined RTPCR(+0) | RAT(+1) | Total(+2 — skip)
          govt = toInt(row[colStart]);
          pvt  = 0;
          rat  = toInt(row[colStart + 1]);
        }

        dm.set(dateStr, { govt, pvt, rat });
      }
    }

    console.log(`  Sheet "${sheetName}" [${layout}]: year=${year}, ${dates.length} date columns`);
  }

  return merged;
}

// ── Shared DB helpers ─────────────────────────────────────────────────────────

async function getDistrictMap(stateCode) {
  const state = await prisma.state.findFirst({ where: { code: stateCode } });
  if (!state) throw new Error(`State "${stateCode}" not found`);
  const districts = await prisma.district.findMany({ where: { stateId: state.id } });
  return new Map(districts.map((d) => [d.name.toLowerCase(), d]));
}

async function checkExists(districtId, dateStr) {
  return prisma.covidData.findFirst({
    where: { districtId, entryDate: { gte: new Date(dateStr), lte: new Date(dateStr + 'T23:59:59') } },
  });
}

function buildPreviewRow(districtName, dateStr, s, p, existing) {
  const totals = computeCovidTotals({
    govtRtpcrSample: s.govt, privateRtpcrSample: s.pvt, ratSample: s.rat,
    govtRtpcrPositive: p.govt, privateRtpcrPositive: p.pvt, ratPositive: p.rat,
  });
  return {
    district: districtName, date: dateStr,
    govtRtpcrSample: s.govt, privateRtpcrSample: s.pvt, ratSample: s.rat,
    govtRtpcrPositive: p.govt, privateRtpcrPositive: p.pvt, ratPositive: p.rat,
    totalSample: totals.totalSample, totalPositive: totals.totalPositive,
    positivityRate: totals.positivityRate,
    status: existing ? 'update' : 'new',
  };
}

// ── SAMPLES — preview ─────────────────────────────────────────────────────────

async function previewSamples(buffer, stateCode = 'TS') {
  const dataMap = parseWorkbook(buffer);
  const districtByName = await getDistrictMap(stateCode);
  const preview = [];
  const unknownDistricts = new Set();

  for (const [districtName, dateDates] of dataMap) {
    const dbDistrict = districtByName.get(districtName.toLowerCase());
    if (!dbDistrict) { unknownDistricts.add(districtName); continue; }

    for (const [dateStr, s] of dateDates) {
      const existing = await checkExists(dbDistrict.id, dateStr);
      // For samples preview, show existing positive values if record exists
      const p = existing
        ? { govt: existing.govtRtpcrPositive, pvt: existing.privateRtpcrPositive, rat: existing.ratPositive }
        : { govt: 0, pvt: 0, rat: 0 };
      preview.push(buildPreviewRow(districtName, dateStr, s, p, existing));
    }
  }

  return {
    type: 'samples',
    totalRows: preview.length,
    newRows: preview.filter((r) => r.status === 'new').length,
    updateRows: preview.filter((r) => r.status === 'update').length,
    unknownDistricts: [...unknownDistricts],
    preview: preview.slice(0, 50),
  };
}

// ── SAMPLES — import ──────────────────────────────────────────────────────────

async function runSamplesImport(buffer, stateCode = 'TS') {
  const dataMap = parseWorkbook(buffer);
  const districtByName = await getDistrictMap(stateCode);
  let imported = 0, skipped = 0;
  const errors = [];

  for (const [districtName, dateDates] of dataMap) {
    const dbDistrict = districtByName.get(districtName.toLowerCase());
    if (!dbDistrict) { skipped++; continue; }

    for (const [dateStr, s] of dateDates) {
      try {
        const existing = await checkExists(dbDistrict.id, dateStr);
        // Preserve existing positive values; only update sample fields
        const p = existing
          ? { govt: existing.govtRtpcrPositive, pvt: existing.privateRtpcrPositive, rat: existing.ratPositive }
          : { govt: 0, pvt: 0, rat: 0 };

        const totals = computeCovidTotals({
          govtRtpcrSample: s.govt, privateRtpcrSample: s.pvt, ratSample: s.rat,
          govtRtpcrPositive: p.govt, privateRtpcrPositive: p.pvt, ratPositive: p.rat,
        });

        await prisma.covidData.upsert({
          where: { districtId_entryDate: { districtId: dbDistrict.id, entryDate: new Date(dateStr) } },
          update: {
            govtRtpcrSample: s.govt, privateRtpcrSample: s.pvt, ratSample: s.rat,
            ...totals, createdBy: 'samples-import',
          },
          create: {
            districtId: dbDistrict.id, entryDate: new Date(dateStr),
            govtRtpcrSample: s.govt, privateRtpcrSample: s.pvt, ratSample: s.rat,
            govtRtpcrPositive: p.govt, privateRtpcrPositive: p.pvt, ratPositive: p.rat,
            ...totals, createdBy: 'samples-import',
          },
        });
        imported++;
      } catch (err) {
        errors.push({ district: districtName, date: dateStr, error: err.message });
      }
    }
  }

  return { type: 'samples', imported, skipped, errors: errors.slice(0, 20) };
}

// ── POSITIVES — preview ───────────────────────────────────────────────────────

async function previewPositives(buffer, stateCode = 'TS') {
  const dataMap = parseWorkbook(buffer);
  const districtByName = await getDistrictMap(stateCode);
  const preview = [];
  const unknownDistricts = new Set();
  const noSampleRecord = []; // dates where no sample record exists yet

  for (const [districtName, dateDates] of dataMap) {
    const dbDistrict = districtByName.get(districtName.toLowerCase());
    if (!dbDistrict) { unknownDistricts.add(districtName); continue; }

    for (const [dateStr, p] of dateDates) {
      const existing = await checkExists(dbDistrict.id, dateStr);
      if (!existing) {
        noSampleRecord.push({ district: districtName, date: dateStr });
        continue; // can't import positives without a sample record
      }
      const s = { govt: existing.govtRtpcrSample, pvt: existing.privateRtpcrSample, rat: existing.ratSample };
      preview.push(buildPreviewRow(districtName, dateStr, s, p, existing));
    }
  }

  return {
    type: 'positives',
    totalRows: preview.length,
    newRows: 0, // positives always update existing records
    updateRows: preview.length,
    unknownDistricts: [...unknownDistricts],
    noSampleRecord: noSampleRecord.slice(0, 20),
    preview: preview.slice(0, 50),
  };
}

// ── POSITIVES — import ────────────────────────────────────────────────────────

async function runPositivesImport(buffer, stateCode = 'TS') {
  const dataMap = parseWorkbook(buffer);
  const districtByName = await getDistrictMap(stateCode);
  let imported = 0, skipped = 0;
  const errors = [];

  for (const [districtName, dateDates] of dataMap) {
    const dbDistrict = districtByName.get(districtName.toLowerCase());
    if (!dbDistrict) { skipped++; continue; }

    for (const [dateStr, p] of dateDates) {
      try {
        const existing = await checkExists(dbDistrict.id, dateStr);
        if (!existing) { skipped++; continue; } // no sample record — skip

        const s = { govt: existing.govtRtpcrSample, pvt: existing.privateRtpcrSample, rat: existing.ratSample };
        const totals = computeCovidTotals({
          govtRtpcrSample: s.govt, privateRtpcrSample: s.pvt, ratSample: s.rat,
          govtRtpcrPositive: p.govt, privateRtpcrPositive: p.pvt, ratPositive: p.rat,
        });

        await prisma.covidData.update({
          where: { id: existing.id },
          data: {
            govtRtpcrPositive: p.govt, privateRtpcrPositive: p.pvt, ratPositive: p.rat,
            ...totals, createdBy: 'positives-import',
          },
        });
        imported++;
      } catch (err) {
        errors.push({ district: districtName, date: dateStr, error: err.message });
      }
    }
  }

  return { type: 'positives', imported, skipped, errors: errors.slice(0, 20) };
}

module.exports = {
  previewSamples, runSamplesImport,
  previewPositives, runPositivesImport,
};
