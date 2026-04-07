const { PrismaClient } = require('@prisma/client');
const { computeCovidTotals } = require('../utils/computeCovidTotals');
const ExportService = require('./ExportService');

const prisma = new PrismaClient();

function isoDate(d) { return new Date(d).toISOString().split('T')[0]; }

const HEADERS = [
  'District', 'Govt RTPCR Samples', 'Private RTPCR Samples', 'RAT Samples',
  'Total Samples', 'Govt RTPCR Positive', 'Private RTPCR Positive', 'RAT Positive',
  'Total Positive', 'Positivity Rate (%)',
];

/**
 * Derive startDate and endDate from reportDate + reportType.
 */
function getDateRange(reportDate, reportType) {
  const anchor = new Date(reportDate);
  anchor.setHours(0, 0, 0, 0);

  if (reportType === 'daily') {
    const end = new Date(anchor);
    end.setHours(23, 59, 59, 999);
    return { startDate: anchor, endDate: end };
  }

  if (reportType === 'weekly') {
    const day = anchor.getDay(); // 0=Sun
    const diffToMon = (day === 0 ? -6 : 1 - day);
    const start = new Date(anchor);
    start.setDate(anchor.getDate() + diffToMon);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { startDate: start, endDate: end };
  }

  // monthly
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 23, 59, 59, 999);
  return { startDate: start, endDate: end };
}

/**
 * Generate a report for a state and date range.
 * If startDate/endDate are provided explicitly they take precedence over
 * the range derived from reportDate + reportType.
 */
async function generate(params) {
  const { stateId, reportType, reportDate, fileType, generatedBy, startDate: explicitStart, endDate: explicitEnd } = params;

  // Use explicit range if provided (batch jobs pass these directly),
  // otherwise derive from reportDate + reportType (legacy / manual form path)
  let startDate, endDate;
  if (explicitStart && explicitEnd) {
    startDate = new Date(explicitStart);
    endDate   = new Date(explicitEnd);
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);
  } else {
    ({ startDate, endDate } = getDateRange(reportDate, reportType));
  }

  // Fetch all districts for the state
  const districts = await prisma.district.findMany({
    where: { stateId: Number(stateId) },
    orderBy: { name: 'asc' },
  });

  if (!districts.length) {
    const e = new Error('State not found or has no districts');
    e.code = 'NOT_FOUND';
    throw e;
  }

  // Fetch all CovidData for the state in the date range
  const covidRows = await prisma.covidData.findMany({
    where: {
      district: { stateId: Number(stateId) },
      entryDate: { gte: startDate, lte: endDate },
    },
  });

  // Aggregate per district (zero-fill missing)
  const districtMap = {};
  for (const d of districts) {
    districtMap[d.id] = {
      name: d.name,
      govtRtpcrSample: 0,
      privateRtpcrSample: 0,
      ratSample: 0,
      govtRtpcrPositive: 0,
      privateRtpcrPositive: 0,
      ratPositive: 0,
    };
  }

  for (const row of covidRows) {
    if (!districtMap[row.districtId]) continue;
    const agg = districtMap[row.districtId];
    agg.govtRtpcrSample += row.govtRtpcrSample;
    agg.privateRtpcrSample += row.privateRtpcrSample;
    agg.ratSample += row.ratSample;
    agg.govtRtpcrPositive += row.govtRtpcrPositive;
    agg.privateRtpcrPositive += row.privateRtpcrPositive;
    agg.ratPositive += row.ratPositive;
  }

  // Build rows for export
  const reportRows = Object.values(districtMap).map((agg) => {
    const totals = computeCovidTotals(agg);
    return [
      agg.name,
      agg.govtRtpcrSample,
      agg.privateRtpcrSample,
      agg.ratSample,
      totals.totalSample,
      agg.govtRtpcrPositive,
      agg.privateRtpcrPositive,
      agg.ratPositive,
      totals.totalPositive,
      totals.positivityRate,
    ];
  });

  const state = await prisma.state.findUnique({ where: { id: Number(stateId) } });
  const title = `COVID-19 ${reportType.charAt(0).toUpperCase() + reportType.slice(1)} Report — ${state?.name || stateId}`;

  // Build a clean base file name (no path separators)
  const rangeStr = `${isoDate(startDate)}_${isoDate(endDate)}`;
  const fileName = `${state?.name || stateId}_${reportType}_${rangeStr}`.replace(/[^a-zA-Z0-9_\-]/g, '_');

  const meta = {
    reportType,
    startDate,
    endDate,
    stateName: state?.name || String(stateId),
    title,
  };

  let filePath;
  if (fileType === 'xlsx') {
    filePath = ExportService.toExcel([HEADERS, ...reportRows], fileName, meta);
  } else {
    filePath = await ExportService.toPdf(HEADERS, reportRows, fileName, meta);
  }

  // Persist report metadata
  const report = await prisma.report.create({
    data: {
      stateId: Number(stateId),
      reportType,
      reportDate: new Date(reportDate || startDate),
      startDate,
      endDate,
      totalDistricts: districts.length,
      generatedBy: generatedBy || null,
      fileName: `${fileName}.${fileType === 'xlsx' ? 'xlsx' : 'pdf'}`,
      fileType,
      filePath,
    },
  });

  return report;
}

async function listReports(stateId) {
  const where = stateId ? { stateId: Number(stateId) } : {};
  return prisma.report.findMany({
    where,
    orderBy: { generatedAt: 'desc' },
    include: { state: { select: { name: true } } },
  });
}

async function getFilePath(id) {
  const report = await prisma.report.findUnique({ where: { id: Number(id) } });
  if (!report) {
    const e = new Error('Report not found');
    e.code = 'NOT_FOUND';
    throw e;
  }
  return report;
}

module.exports = { generate, listReports, getFilePath };
