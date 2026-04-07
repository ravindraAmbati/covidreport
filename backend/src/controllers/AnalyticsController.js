const AnalyticsService = require('../services/AnalyticsService');

async function getDashboard(req, res, next) {
  try {
    const data = await AnalyticsService.getDashboard(req.params.stateId);
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function getTrends(req, res, next) {
  try {
    const { startDate, endDate, districtId } = req.query;
    const data = await AnalyticsService.getTrends(req.params.stateId, startDate, endDate, districtId);
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function getDistrictCompare(req, res, next) {
  try {
    const { districtId } = req.query;
    const data = await AnalyticsService.getDistrictCompare(req.params.stateId, districtId);
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

async function getPeriodStats(req, res, next) {
  try {
    const { period, districtId } = req.query;
    const data = await AnalyticsService.getPeriodStats(req.params.stateId, period, districtId);
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

module.exports = { getDashboard, getTrends, getDistrictCompare, getPeriodStats };
