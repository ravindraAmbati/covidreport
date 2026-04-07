const { Router } = require('express');
const BatchService = require('../services/BatchService');
const ScheduleService = require('../services/ScheduleService');
const logger = require('../utils/logger');

const router = Router();

// GET /api/batch/status
router.get('/status', async (req, res, next) => {
  try {
    const status = await BatchService.getBatchStatus();
    res.json({ success: true, data: status });
  } catch (err) { next(err); }
});

// GET /api/batch/schedules — all schedule configs with last/next run
router.get('/schedules', async (req, res, next) => {
  try {
    const schedules = await ScheduleService.getSchedules();
    res.json({ success: true, data: schedules });
  } catch (err) { next(err); }
});

// PATCH /api/batch/schedules/:jobType/toggle — activate/deactivate
router.patch('/schedules/:jobType/toggle', async (req, res, next) => {
  try {
    const { isActive } = req.body;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive (boolean) is required' });
    }
    const updated = await ScheduleService.toggleSchedule(req.params.jobType, isActive);
    res.json({ success: true, data: updated });
  } catch (err) { next(err); }
});

// GET /api/batch/history — paginated job history with filters
router.get('/history', async (req, res, next) => {
  try {
    const { page, pageSize, jobType, status } = req.query;
    const result = await ScheduleService.getJobHistory({
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 20,
      jobType: jobType || undefined,
      status: status || undefined,
    });
    res.json({ success: true, ...result });
  } catch (err) { next(err); }
});

// GET /api/batch/events — SSE stream
router.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();
  res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);

  const ping = setInterval(() => {
    try { res.write(': ping\n\n'); } catch (_) { clearInterval(ping); }
  }, 20000);

  BatchService.addSseClient(res);
  req.on('close', () => { clearInterval(ping); BatchService.removeSseClient(res); });
});

// POST /api/batch/custom — manual custom date range report
router.post('/custom', async (req, res, next) => {
  try {
    const { stateId, reportType, startDate, endDate, fileType } = req.body;
    if (!stateId || !reportType || !startDate || !endDate) {
      return res.status(400).json({ success: false, message: 'stateId, reportType, startDate, endDate are required', code: 'VALIDATION_ERROR' });
    }
    BatchService.runCustomReport({ stateId, reportType, startDate, endDate, fileType: fileType || 'xlsx' })
      .catch((err) => logger.error(`Custom report error: ${err.message}`));
    res.json({ success: true, message: 'Report generation started.' });
  } catch (err) { next(err); }
});

// POST /api/batch/run/:type — manual trigger
router.post('/run/:type', async (req, res, next) => {
  try {
    const { type } = req.params;
    const runners = {
      daily:   BatchService.runDailyBatch,
      weekly:  BatchService.runWeeklyBatch,
      monthly: BatchService.runMonthlyBatch,
      yearly:  BatchService.runYearlyBatch,
      catchup: BatchService.runCatchupBatch,
    };
    if (!runners[type]) return res.status(400).json({ success: false, message: `Unknown batch type: ${type}` });
    runners[type]().catch((err) => logger.error(`Manual ${type} batch error: ${err.message}`));
    res.json({ success: true, message: `${type} batch started` });
  } catch (err) { next(err); }
});

module.exports = router;
