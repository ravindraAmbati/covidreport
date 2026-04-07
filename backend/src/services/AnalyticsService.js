const { PrismaClient } = require('@prisma/client');
const { computeCovidTotals } = require('../utils/computeCovidTotals');

const prisma = new PrismaClient();

// ── date range helpers ────────────────────────────────────────────────────────

function todayRange() {
  const s = new Date(); s.setHours(0, 0, 0, 0);
  const e = new Date(); e.setHours(23, 59, 59, 999);
  return { start: s, end: e };
}

function thisWeekRange() {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return { start: monday, end: sunday };
}

function thisMonthRange() {
  const now = new Date();
  const s = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const e = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start: s, end: e };
}

function thisYearRange() {
  const y = new Date().getFullYear();
  return { start: new Date(y, 0, 1, 0, 0, 0, 0), end: new Date(y, 11, 31, 23, 59, 59, 999) };
}

function lastYearDayRange() {
  const now = new Date();
  const s = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const e = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return { start: s, end: e };
}

function lastYearWeekRange() {
  const { start, end } = thisWeekRange();
  return {
    start: new Date(start.getFullYear() - 1, start.getMonth(), start.getDate()),
    end: new Date(end.getFullYear() - 1, end.getMonth(), end.getDate(), 23, 59, 59, 999),
  };
}

function lastYearMonthRange() {
  const now = new Date();
  const y = now.getFullYear() - 1;
  const m = now.getMonth();
  return {
    start: new Date(y, m, 1, 0, 0, 0, 0),
    end: new Date(y, m + 1, 0, 23, 59, 59, 999),
  };
}

const PERIOD_RANGES = {
  today:           todayRange,
  this_week:       thisWeekRange,
  this_month:      thisMonthRange,
  this_year:       thisYearRange,
  last_year_day:   lastYearDayRange,
  last_year_week:  lastYearWeekRange,
  last_year_month: lastYearMonthRange,
};

// ── shared aggregation ────────────────────────────────────────────────────────

async function aggregateForPeriod(stateId, start, end, districtId) {
  const where = {};
  if (districtId) {
    where.districtId = Number(districtId);
  } else {
    where.district = { stateId: Number(stateId) };
  }
  if (start || end) {
    where.entryDate = {};
    if (start) where.entryDate.gte = start;
    if (end)   where.entryDate.lte = end;
  }

  const rows = await prisma.covidData.findMany({ where });

  const agg = rows.reduce(
    (acc, r) => ({
      govtRtpcrSample:      acc.govtRtpcrSample      + r.govtRtpcrSample,
      privateRtpcrSample:   acc.privateRtpcrSample   + r.privateRtpcrSample,
      ratSample:            acc.ratSample             + r.ratSample,
      govtRtpcrPositive:    acc.govtRtpcrPositive     + r.govtRtpcrPositive,
      privateRtpcrPositive: acc.privateRtpcrPositive  + r.privateRtpcrPositive,
      ratPositive:          acc.ratPositive           + r.ratPositive,
      totalSamples:         acc.totalSamples          + r.totalSample,
      totalPositives:       acc.totalPositives        + r.totalPositive,
    }),
    { govtRtpcrSample: 0, privateRtpcrSample: 0, ratSample: 0,
      govtRtpcrPositive: 0, privateRtpcrPositive: 0, ratPositive: 0,
      totalSamples: 0, totalPositives: 0 }
  );

  const { positivityRate } = computeCovidTotals({
    govtRtpcrSample: agg.totalSamples, privateRtpcrSample: 0, ratSample: 0,
    govtRtpcrPositive: agg.totalPositives, privateRtpcrPositive: 0, ratPositive: 0,
  });

  const distinctDistricts = new Set(rows.map((r) => r.districtId)).size;

  return {
    ...agg,
    positivityRate,
    totalDistrictsReporting: distinctDistricts,
    recordCount: rows.length,
    // sample breakdown for pie chart
    pieData: [
      { name: 'Govt RTPCR', value: agg.govtRtpcrSample },
      { name: 'Pvt RTPCR',  value: agg.privateRtpcrSample },
      { name: 'RAT',        value: agg.ratSample },
    ],
  };
}

// ── public API ────────────────────────────────────────────────────────────────

/**
 * GET /api/analytics/period/:stateId?period=today|this_week|this_month|this_year|last_year_day|last_year_week|last_year_month
 */
async function getPeriodStats(stateId, period, districtId) {
  const rangeFn = PERIOD_RANGES[period];
  if (!rangeFn) {
    const err = new Error(`Unknown period: ${period}`);
    err.code = 'VALIDATION_ERROR';
    throw err;
  }
  const { start, end } = rangeFn();
  return aggregateForPeriod(stateId, start, end, districtId);
}

/**
 * Dashboard KPIs for a state (last 30 days) — kept for backward compat.
 */
async function getDashboard(stateId) {
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const result = await aggregateForPeriod(stateId, since, null);
  return {
    totalSamples: result.totalSamples,
    totalPositives: result.totalPositives,
    positivityRate: result.positivityRate,
    totalDistrictsReporting: result.totalDistrictsReporting,
  };
}

/**
 * Daily aggregated totals for a state.
 * Defaults to last 7 days if no range provided.
 */
async function getTrends(stateId, startDate, endDate, districtId) {
  let start, end;

  if (startDate && endDate) {
    start = new Date(startDate); start.setHours(0, 0, 0, 0);
    end   = new Date(endDate);   end.setHours(23, 59, 59, 999);
  } else {
    start = new Date(); start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0);
    end   = new Date(); end.setHours(23, 59, 59, 999);
  }

  const where = {};
  if (districtId) {
    where.districtId = Number(districtId);
  } else {
    where.district = { stateId: Number(stateId) };
  }
  where.entryDate = { gte: start, lte: end };

  const rows = await prisma.covidData.findMany({
    where,
    orderBy: { entryDate: 'asc' },
  });

  const byDate = {};
  for (const row of rows) {
    const key = row.entryDate.toISOString().split('T')[0];
    if (!byDate[key]) byDate[key] = { totalSample: 0, totalPositive: 0 };
    byDate[key].totalSample   += row.totalSample;
    byDate[key].totalPositive += row.totalPositive;
  }

  // Fill every day in range
  const result = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const key = cursor.toISOString().split('T')[0];
    result.push({ date: key, ...(byDate[key] || { totalSample: 0, totalPositive: 0 }) });
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

/**
 * Per-district aggregated totals for a state (last 30 days).
 */
async function getDistrictCompare(stateId, districtId) {
  const since = new Date();
  since.setDate(since.getDate() - 30);

  const districtWhere = { stateId: Number(stateId) };
  if (districtId) districtWhere.id = Number(districtId);

  const districts = await prisma.district.findMany({
    where: districtWhere,
    orderBy: { name: 'asc' },
  });

  const dataWhere = { entryDate: { gte: since } };
  if (districtId) {
    dataWhere.districtId = Number(districtId);
  } else {
    dataWhere.district = { stateId: Number(stateId) };
  }

  const rows = await prisma.covidData.findMany({ where: dataWhere });

  const districtMap = {};
  for (const d of districts) {
    districtMap[d.id] = { districtId: d.id, districtName: d.name, totalSample: 0, totalPositive: 0 };
  }
  for (const row of rows) {
    if (!districtMap[row.districtId]) continue;
    districtMap[row.districtId].totalSample  += row.totalSample;
    districtMap[row.districtId].totalPositive += row.totalPositive;
  }

  return Object.values(districtMap).map((d) => {
    const { positivityRate } = computeCovidTotals({
      govtRtpcrSample: d.totalSample, privateRtpcrSample: 0, ratSample: 0,
      govtRtpcrPositive: d.totalPositive, privateRtpcrPositive: 0, ratPositive: 0,
    });
    return { ...d, positivityRate };
  });
}

module.exports = { getDashboard, getTrends, getDistrictCompare, getPeriodStats };
