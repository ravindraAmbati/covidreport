const { PrismaClient } = require('@prisma/client');
const { computeCovidTotals } = require('../utils/computeCovidTotals');

const prisma = new PrismaClient();

/**
 * Fetch all districts for a state and zero-fill missing CovidData
 * for the given date range. Returns one row per district per date in range.
 * If no date range given, returns one aggregated row per district.
 */
async function getZeroFilledExportData(params) {
  const { stateId, districtId, startDate, endDate } = params;

  // Resolve which districts to include
  const districtWhere = { state: { isActive: true } };
  if (stateId) districtWhere.stateId = Number(stateId);
  if (districtId) districtWhere.id = Number(districtId);

  const districts = await prisma.district.findMany({
    where: districtWhere,
    orderBy: { name: 'asc' },
    include: { state: { select: { name: true } } },
  });

  if (!districts.length) return [];

  // Build date range
  const start = startDate ? new Date(startDate) : null;
  const end = endDate ? new Date(endDate) : null;
  if (end) end.setHours(23, 59, 59, 999);

  // Fetch all CovidData for these districts in range
  const covidWhere = {
    districtId: { in: districts.map((d) => d.id) },
  };
  if (start || end) {
    covidWhere.entryDate = {};
    if (start) covidWhere.entryDate.gte = start;
    if (end) covidWhere.entryDate.lte = end;
  }

  const covidRows = await prisma.covidData.findMany({
    where: covidWhere,
    orderBy: [{ entryDate: 'asc' }, { districtId: 'asc' }],
  });

  // Build lookup: districtId -> array of CovidData rows
  const byDistrict = {};
  for (const d of districts) byDistrict[d.id] = [];
  for (const row of covidRows) {
    if (byDistrict[row.districtId]) byDistrict[row.districtId].push(row);
  }

  // Build export rows — aggregate per district, zero-fill if no data
  const result = [];
  for (const district of districts) {
    const rows = byDistrict[district.id];

    if (rows.length === 0) {
      // Zero-fill
      result.push({
        stateName: district.state.name,
        districtName: district.name,
        entryDate: start ? start.toISOString().split('T')[0] : '—',
        govtRtpcrSample: 0,
        privateRtpcrSample: 0,
        ratSample: 0,
        totalSample: 0,
        govtRtpcrPositive: 0,
        privateRtpcrPositive: 0,
        ratPositive: 0,
        totalPositive: 0,
        positivityRate: 0,
      });
    } else {
      // Aggregate all rows for this district
      const agg = rows.reduce(
        (acc, r) => ({
          govtRtpcrSample: acc.govtRtpcrSample + r.govtRtpcrSample,
          privateRtpcrSample: acc.privateRtpcrSample + r.privateRtpcrSample,
          ratSample: acc.ratSample + r.ratSample,
          govtRtpcrPositive: acc.govtRtpcrPositive + r.govtRtpcrPositive,
          privateRtpcrPositive: acc.privateRtpcrPositive + r.privateRtpcrPositive,
          ratPositive: acc.ratPositive + r.ratPositive,
        }),
        { govtRtpcrSample: 0, privateRtpcrSample: 0, ratSample: 0, govtRtpcrPositive: 0, privateRtpcrPositive: 0, ratPositive: 0 }
      );
      const totals = computeCovidTotals(agg);
      const dateLabel = rows.length === 1
        ? rows[0].entryDate.toISOString().split('T')[0]
        : `${rows[0].entryDate.toISOString().split('T')[0]} – ${rows[rows.length - 1].entryDate.toISOString().split('T')[0]}`;

      result.push({
        stateName: district.state.name,
        districtName: district.name,
        entryDate: dateLabel,
        ...agg,
        ...totals,
      });
    }
  }

  return result;
}

module.exports = { getZeroFilledExportData };
