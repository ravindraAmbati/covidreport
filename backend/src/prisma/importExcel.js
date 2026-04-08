/**
 * COVID-19 Data Import Script
 * 
 * Reads two Excel files with the Telangana format:
 *   - Rows = districts
 *   - Columns = dates (each date has Govt RTPCR | Private RTPCR | RAT | Total)
 * 
 * Usage:
 *   node src/prisma/importExcel.js --samples ./data/samples-Nov2020.xlsx --positives ./data/positives-Nov2020.xlsx
 * 
 * Options:
 *   --samples    Path to samples Excel file (required)
 *   --positives  Path to positives Excel file (optional — zeros used if not provided)
 *   --dry-run    Print what would be imported without writing to DB
 *   --state      State code to use (default: TS for Telangana)
 */

const XLSX    = require('xlsx');
const path    = require('path');
const { PrismaClient } = require('@prisma/client');
const { computeCovidTotals } = require('../utils/computeCovidTotals');

const prisma = new PrismaClient();

// ── CLI args ──────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
function getArg(name) {
  const i = args.indexOf(name);
  return i !== -1 ? args[i + 1] : null;
}
const SAMPLES_FILE  = getArg('--samples');
const POSITIVES_FILE = getArg('--positives');
const DRY_RUN       = args.includes('--dry-run');
const STATE_CODE    = getArg('--state') || 'TS';

if (!SAMPLES_FILE) {
  console.error('Usage: node importExcel.js --samples <file> [--positives <file>] [--dry-run]');
  process.exit(1);
}

// ── District name normalisation ───────────────────────────────────────────────
// Maps Excel names → DB names (handles abbreviations and old names)

const DISTRICT_MAP = {
  'adilabad':           'Adilabad',
  'badradri':           'Bhadradri Kothagudem',
  'bhadradri':          'Bhadradri Kothagudem',
  'bhadradri kothagudem': 'Bhadradri Kothagudem',
  'ghmc':               'Hyderabad',
  'ghmc(hyderabad)':    'Hyderabad',
  'hyderabad':          'Hyderabad',
  'jagtial':            'Jagtial',
  'jangaon':            'Jangaon',
  'jayashankar':        'Jayashankar Bhupalapally',
  'jayashankar bhupalapally': 'Jayashankar Bhupalapally',
  'jogulamba':          'Jogulamba Gadwal',
  'jogulamba gadwal':   'Jogulamba Gadwal',
  'kamareddy':          'Kamareddy',
  'karimnagar':         'Karimnagar',
  'khammam':            'Khammam',
  'komaram bheem':      'Komaram Bheem',
  'komaram':            'Komaram Bheem',
  'mahabubnagar':       'Mahabubnagar',
  'mahabubabad':        'Mahabubabad',
  'mancherial':         'Mancherial',
  'medak':              'Medak',
  'medchal':            'Medchal-Malkajgiri',
  'medchal malkajgiri': 'Medchal-Malkajgiri',
  'medchal-malkajgiri': 'Medchal-Malkajgiri',
  'mulugu':             'Mulugu',
  'nagarkurnool':       'Nagarkurnool',
  'nalgonda':           'Nalgonda',
  'narayanpet':         'Narayanpet',
  'nirmal':             'Nirmal',
  'nizamabad':          'Nizamabad',
  'peddapalli':         'Peddapalli',
  'rajanna':            'Rajanna Sircilla',
  'rajanna sircilla':   'Rajanna Sircilla',
  'rangareddy':         'Ranga Reddy',
  'ranga reddy':        'Ranga Reddy',
  'sangareddy':         'Sangareddy',
  'siddipet':           'Siddipet',
  'suryapet':           'Suryapet',
  'vikarabad':          'Vikarabad',
  'wanaparthy':         'Wanaparthy',
  'warangal rural':     'Warangal Rural',
  'warangal urban':     'Warangal Urban',
  'warangal':           'Warangal Urban',
  'yadadri':            'Yadadri Bhuvanagiri',
  'yadadri bhuvanagiri': 'Yadadri Bhuvanagiri',
};

function normaliseDistrict(name) {
  if (!name) return null;
  const key = String(name).toLowerCase().trim();
  return DISTRICT_MAP[key] || null;
}

// ── Excel parser ──────────────────────────────────────────────────────────────
/**
 * Parse the Telangana format Excel sheet.
 * 
 * Expected layout:
 *   Row 0: Month header (ignored)
 *   Row 1: blank | blank | "1st November" | blank | blank | blank | "2nd November" ...
 *   Row 2: blank | blank | RTPCR | blank | RAT | Total | RTPCR | blank | RAT | Total ...
 *   Row 3: blank | blank | Government | Private | blank | blank | Government | Private ...
 *   Row 4+: Sl.No | District | values...
 * 
 * Returns: Map<districtName, Map<dateStr, { govt, private, rat }>>
 */
function parseSheet(filePath) {
  const wb = XLSX.readFile(filePath);
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  // Find the date header row — look for a row where a cell contains a date-like string
  // and the next group of 4 columns follows the pattern
  let dateRow = -1;
  let dataStartRow = -1;

  for (let r = 0; r < Math.min(10, raw.length); r++) {
    const row = raw[r];
    // Look for cells that look like "1st November", "2nd November", etc.
    const hasDate = row.some((cell) =>
      typeof cell === 'string' && /\d+(st|nd|rd|th)\s+\w+/i.test(cell)
    );
    if (hasDate) { dateRow = r; break; }
  }

  if (dateRow === -1) {
    // Fallback: try to find date row by looking for numeric date patterns
    for (let r = 0; r < Math.min(10, raw.length); r++) {
      const row = raw[r];
      const hasDate = row.some((cell) =>
        typeof cell === 'string' && /\d+\s*(nov|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct)/i.test(cell)
      );
      if (hasDate) { dateRow = r; break; }
    }
  }

  // Find data start row — first row where column 1 (Sl.No) is a number
  for (let r = dateRow + 1; r < raw.length; r++) {
    if (typeof raw[r][0] === 'number' || /^\d+$/.test(String(raw[r][0]).trim())) {
      dataStartRow = r;
      break;
    }
  }

  if (dateRow === -1 || dataStartRow === -1) {
    throw new Error(`Could not parse sheet structure in ${filePath}. dateRow=${dateRow}, dataStartRow=${dataStartRow}`);
  }

  // Build date → column index mapping
  // Each date occupies 4 columns: Govt RTPCR | Private RTPCR | RAT | Total
  const dateRow_data = raw[dateRow];
  const dates = []; // [{ label, colStart }]

  for (let c = 2; c < dateRow_data.length; c++) {
    const cell = String(dateRow_data[c]).trim();
    if (cell && /\d/.test(cell)) {
      dates.push({ label: cell, colStart: c });
    }
  }

  // Parse the year from the sheet name or first row
  const sheetYear = extractYear(wb.SheetNames[0], raw[0]);

  // Build result map
  const result = new Map(); // districtName → Map<dateStr, {govt, pvt, rat}>

  for (let r = dataStartRow; r < raw.length; r++) {
    const row = raw[r];
    const districtRaw = String(row[1] || '').trim();
    if (!districtRaw || districtRaw.toLowerCase() === 'total') continue;

    const districtName = normaliseDistrict(districtRaw);
    if (!districtName) {
      console.warn(`  ⚠ Unknown district: "${districtRaw}" — skipping`);
      continue;
    }

    if (!result.has(districtName)) result.set(districtName, new Map());
    const districtMap = result.get(districtName);

    for (const { label, colStart } of dates) {
      const dateStr = parseDateLabel(label, sheetYear);
      if (!dateStr) continue;

      const govt = toInt(row[colStart]);
      const pvt  = toInt(row[colStart + 1]);
      const rat  = toInt(row[colStart + 2]);

      districtMap.set(dateStr, { govt, pvt, rat });
    }
  }

  return result;
}

function toInt(v) {
  const n = parseInt(String(v).replace(/,/g, ''), 10);
  return isNaN(n) ? 0 : Math.max(0, n);
}

function extractYear(sheetName, firstRow) {
  // Try sheet name first: "Nov-2020", "November 2020"
  const m = String(sheetName).match(/\d{4}/);
  if (m) return parseInt(m[0]);
  // Try first row
  for (const cell of (firstRow || [])) {
    const m2 = String(cell).match(/\d{4}/);
    if (m2) return parseInt(m2[0]);
  }
  return new Date().getFullYear();
}

const MONTH_MAP = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  january: 1, february: 2, march: 3, april: 4, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};

function parseDateLabel(label, year) {
  // "1st November", "2nd Nov", "15 November", "15-Nov"
  const m = String(label).match(/(\d+)\s*(?:st|nd|rd|th)?\s*[-\s]?\s*([a-zA-Z]+)/i);
  if (!m) return null;
  const day   = parseInt(m[1]);
  const month = MONTH_MAP[m[2].toLowerCase().slice(0, 3)];
  if (!month || !day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// ── Main import ───────────────────────────────────────────────────────────────

async function main() {
  console.log(`\n📂 Loading samples from: ${SAMPLES_FILE}`);
  const samplesMap = parseSheet(SAMPLES_FILE);

  let positivesMap = new Map();
  if (POSITIVES_FILE) {
    console.log(`📂 Loading positives from: ${POSITIVES_FILE}`);
    positivesMap = parseSheet(POSITIVES_FILE);
  } else {
    console.log('ℹ  No positives file provided — positive counts will be 0');
  }

  // Load state and districts from DB
  const state = await prisma.state.findFirst({ where: { code: STATE_CODE } });
  if (!state) {
    console.error(`❌ State with code "${STATE_CODE}" not found in database. Run seed first.`);
    process.exit(1);
  }

  const districts = await prisma.district.findMany({ where: { stateId: state.id } });
  const districtByName = new Map(districts.map((d) => [d.name.toLowerCase(), d]));

  // Collect all unique dates across both files
  const allDistricts = new Set([...samplesMap.keys(), ...positivesMap.keys()]);

  let imported = 0, skipped = 0, errors = 0;

  for (const districtName of allDistricts) {
    const dbDistrict = districtByName.get(districtName.toLowerCase());
    if (!dbDistrict) {
      console.warn(`  ⚠ District "${districtName}" not found in DB — skipping`);
      skipped++;
      continue;
    }

    const sampleDates  = samplesMap.get(districtName)  || new Map();
    const positiveDates = positivesMap.get(districtName) || new Map();
    const allDates = new Set([...sampleDates.keys(), ...positiveDates.keys()]);

    for (const dateStr of allDates) {
      const s = sampleDates.get(dateStr)   || { govt: 0, pvt: 0, rat: 0 };
      const p = positiveDates.get(dateStr) || { govt: 0, pvt: 0, rat: 0 };

      const dto = {
        govtRtpcrSample:      s.govt,
        privateRtpcrSample:   s.pvt,
        ratSample:            s.rat,
        govtRtpcrPositive:    p.govt,
        privateRtpcrPositive: p.pvt,
        ratPositive:          p.rat,
      };
      const totals = computeCovidTotals(dto);

      if (DRY_RUN) {
        console.log(`  [DRY] ${districtName} | ${dateStr} | samples=${totals.totalSample} positives=${totals.totalPositive} rate=${totals.positivityRate}%`);
        imported++;
        continue;
      }

      try {
        await prisma.covidData.upsert({
          where: {
            districtId_entryDate: {
              districtId: dbDistrict.id,
              entryDate:  new Date(dateStr),
            },
          },
          update: {
            ...dto, ...totals, createdBy: 'import',
          },
          create: {
            districtId: dbDistrict.id,
            entryDate:  new Date(dateStr),
            ...dto, ...totals,
            createdBy: 'import',
          },
        });
        imported++;
      } catch (err) {
        console.error(`  ❌ ${districtName} | ${dateStr}: ${err.message}`);
        errors++;
      }
    }
  }

  console.log(`\n✅ Done.`);
  console.log(`   Imported : ${imported}`);
  console.log(`   Skipped  : ${skipped}`);
  console.log(`   Errors   : ${errors}`);
  if (DRY_RUN) console.log('   (DRY RUN — nothing written to DB)');
}

main()
  .catch((err) => { console.error('Fatal:', err); process.exit(1); })
  .finally(() => prisma.$disconnect());
