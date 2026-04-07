const { PrismaClient } = require('@prisma/client');
const ReportService = require('./ReportService');
const ScheduleService = require('./ScheduleService');
const logger = require('../utils/logger');

const prisma = new PrismaClient();

// ── SSE broadcast ─────────────────────────────────────────────────────────────
// Simple in-process event bus for SSE clients
const sseClients = new Set();

function broadcast(event) {
  const msg = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of sseClients) {
    try { res.write(msg); } catch (_) { sseClients.delete(res); }
  }
}

function addSseClient(res) { sseClients.add(res); }
function removeSseClient(res) { sseClients.delete(res); }

// ── date helpers ──────────────────────────────────────────────────────────────

function dayStart(d) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); return x;
}
function dayEnd(d) {
  const x = new Date(d); x.setHours(23, 59, 59, 999); return x;
}
function isoDate(d) { return new Date(d).toISOString().split('T')[0]; }

function lastMonday(from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7); // last week's Monday
  return dayStart(d);
}
function lastSunday(from = new Date()) {
  const mon = lastMonday(from);
  const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
  return dayEnd(sun);
}

function isWeekend(d) { const day = new Date(d).getDay(); return day === 0 || day === 6; }

function lastWorkingDayOfMonth(year, month) {
  // month is 0-indexed
  let d = new Date(year, month + 1, 0); // last day of month
  while (isWeekend(d)) d.setDate(d.getDate() - 1);
  return d;
}

function lastWorkingDayOfYear(year) {
  return lastWorkingDayOfMonth(year, 11);
}

// ── batch job helpers ─────────────────────────────────────────────────────────

async function getActiveStates() {
  return prisma.state.findMany({ where: { isActive: true }, select: { id: true, name: true } });
}

async function reportAlreadyExists(stateId, reportType, startDate, endDate) {
  const existing = await prisma.report.findFirst({
    where: {
      stateId,
      reportType,
      startDate: { gte: dayStart(startDate) },
      endDate:   { lte: dayEnd(endDate) },
    },
  });
  return !!existing;
}

async function createBatchJob(jobType, stateId, startDate, endDate, triggeredBy = 'scheduler') {
  return prisma.batchJob.create({
    data: { jobType, status: 'running', startDate, endDate, stateId, triggeredBy },
  });
}

async function completeBatchJob(id, reportId) {
  return prisma.batchJob.update({
    where: { id },
    data: { status: 'completed', completedAt: new Date(), reportId },
  });
}

async function failBatchJob(id, errorMsg) {
  return prisma.batchJob.update({
    where: { id },
    data: { status: 'failed', completedAt: new Date(), errorMsg: String(errorMsg).slice(0, 500) },
  });
}

// ── core report runner ────────────────────────────────────────────────────────

async function runReport({ stateId, reportType, startDate, endDate, jobType, triggeredBy = 'scheduler' }) {
  const job = await createBatchJob(jobType, stateId, startDate, endDate, triggeredBy);
  broadcast({ type: 'job_started', jobId: job.id, jobType, stateId, startDate: isoDate(startDate), endDate: isoDate(endDate) });

  try {
    const report = await ReportService.generate({
      stateId,
      reportType,
      reportDate: isoDate(startDate),
      startDate,
      endDate,
      fileType: 'xlsx',
      generatedBy: 'batch',
    });

    // Also generate PDF
    await ReportService.generate({
      stateId,
      reportType,
      reportDate: isoDate(startDate),
      startDate,
      endDate,
      fileType: 'pdf',
      generatedBy: 'batch',
    });

    await completeBatchJob(job.id, report.id);
    broadcast({ type: 'job_completed', jobId: job.id, jobType, stateId, reportId: report.id });
    logger.info(`Batch [${jobType}] completed for state ${stateId} ${isoDate(startDate)}→${isoDate(endDate)}`);
    return report;
  } catch (err) {
    await failBatchJob(job.id, err.message);
    broadcast({ type: 'job_failed', jobId: job.id, jobType, stateId, error: err.message });
    logger.error(`Batch [${jobType}] failed for state ${stateId}: ${err.message}`);
    throw err;
  }
}

// ── scheduled jobs ────────────────────────────────────────────────────────────

/**
 * Daily: generate report for yesterday.
 */
async function runDailyBatch() {
  if (!(await ScheduleService.isScheduleActive('daily'))) {
    logger.info('Daily batch is inactive, skipping.');
    return;
  }
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const states = await getActiveStates();
  broadcast({ type: 'batch_started', batchType: 'daily', count: states.length });

  for (const state of states) {
    const start = dayStart(yesterday);
    const end   = dayEnd(yesterday);
    if (await reportAlreadyExists(state.id, 'daily', start, end)) {
      logger.info(`Daily report already exists for state ${state.id} on ${isoDate(yesterday)}, skipping.`);
      continue;
    }
    await runReport({ stateId: state.id, reportType: 'daily', startDate: start, endDate: end, jobType: 'daily' });
  }
  await ScheduleService.updateLastRun('daily', 'completed');
  broadcast({ type: 'batch_completed', batchType: 'daily' });
}

/**
 * Weekly: generate report for last Mon–Sun.
 */
async function runWeeklyBatch() {
  if (!(await ScheduleService.isScheduleActive('weekly'))) {
    logger.info('Weekly batch is inactive, skipping.');
    return;
  }
  const start = lastMonday();
  const end   = lastSunday();
  const states = await getActiveStates();
  broadcast({ type: 'batch_started', batchType: 'weekly', count: states.length });

  for (const state of states) {
    if (await reportAlreadyExists(state.id, 'weekly', start, end)) {
      logger.info(`Weekly report already exists for state ${state.id}, skipping.`);
      continue;
    }
    await runReport({ stateId: state.id, reportType: 'weekly', startDate: start, endDate: end, jobType: 'weekly' });
  }
  await ScheduleService.updateLastRun('weekly', 'completed');
  broadcast({ type: 'batch_completed', batchType: 'weekly' });
}

/**
 * Monthly: generate report for last calendar month.
 */
async function runMonthlyBatch() {
  if (!(await ScheduleService.isScheduleActive('monthly'))) {
    logger.info('Monthly batch is inactive, skipping.');
    return;
  }
  const now = new Date();
  const prevMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
  const prevYear  = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const start = dayStart(new Date(prevYear, prevMonth, 1));
  const end   = dayEnd(new Date(prevYear, prevMonth + 1, 0));
  const states = await getActiveStates();
  broadcast({ type: 'batch_started', batchType: 'monthly', count: states.length });

  for (const state of states) {
    if (await reportAlreadyExists(state.id, 'monthly', start, end)) {
      logger.info(`Monthly report already exists for state ${state.id}, skipping.`);
      continue;
    }
    await runReport({ stateId: state.id, reportType: 'monthly', startDate: start, endDate: end, jobType: 'monthly' });
  }
  await ScheduleService.updateLastRun('monthly', 'completed');
  broadcast({ type: 'batch_completed', batchType: 'monthly' });
}

/**
 * Yearly: generate report for last calendar year.
 */
async function runYearlyBatch() {
  if (!(await ScheduleService.isScheduleActive('yearly'))) {
    logger.info('Yearly batch is inactive, skipping.');
    return;
  }
  const prevYear = new Date().getFullYear() - 1;
  const start = dayStart(new Date(prevYear, 0, 1));
  const end   = dayEnd(new Date(prevYear, 11, 31));
  const states = await getActiveStates();
  broadcast({ type: 'batch_started', batchType: 'yearly', count: states.length });

  for (const state of states) {
    if (await reportAlreadyExists(state.id, 'yearly', start, end)) {
      logger.info(`Yearly report already exists for state ${state.id}, skipping.`);
      continue;
    }
    await runReport({ stateId: state.id, reportType: 'yearly', startDate: start, endDate: end, jobType: 'yearly' });
  }
  await ScheduleService.updateLastRun('yearly', 'completed');
  broadcast({ type: 'batch_completed', batchType: 'yearly' });
}

/**
 * Catch-up: scan for any missing daily reports from earliest data date to yesterday.
 */
async function runCatchupBatch() {
  const states = await getActiveStates();
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);

  for (const state of states) {
    // Find earliest CovidData entry for this state
    const earliest = await prisma.covidData.findFirst({
      where: { district: { stateId: state.id } },
      orderBy: { entryDate: 'asc' },
    });
    if (!earliest) continue;

    const cursor = dayStart(earliest.entryDate);
    const limit  = dayEnd(yesterday);
    let missed = 0;

    while (cursor <= limit) {
      const start = new Date(cursor);
      const end   = dayEnd(cursor);

      if (!(await reportAlreadyExists(state.id, 'daily', start, end))) {
        // Check if there's any data for this day
        const hasData = await prisma.covidData.findFirst({
          where: { district: { stateId: state.id }, entryDate: { gte: start, lte: end } },
        });
        if (hasData) {
          await runReport({ stateId: state.id, reportType: 'daily', startDate: start, endDate: end, jobType: 'catchup' });
          missed++;
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    if (missed > 0) {
      logger.info(`Catch-up: generated ${missed} missing daily reports for state ${state.id}`);
    }
  }
  broadcast({ type: 'catchup_completed' });
}

/**
 * Custom date range report (manual trigger from UI).
 */
async function runCustomReport({ stateId, reportType, startDate, endDate, fileType = 'xlsx' }) {
  const job = await createBatchJob('custom', stateId, new Date(startDate), new Date(endDate), 'manual');
  broadcast({ type: 'job_started', jobId: job.id, jobType: 'custom', stateId });

  try {
    const report = await ReportService.generate({
      stateId,
      reportType,
      reportDate: startDate,
      startDate,
      endDate,
      fileType,
      generatedBy: 'manual',
    });
    await completeBatchJob(job.id, report.id);
    broadcast({ type: 'job_completed', jobId: job.id, jobType: 'custom', stateId, reportId: report.id });
    return report;
  } catch (err) {
    await failBatchJob(job.id, err.message);
    broadcast({ type: 'job_failed', jobId: job.id, jobType: 'custom', error: err.message });
    throw err;
  }
}

/**
 * Get current batch status (any running jobs?).
 */
async function getBatchStatus() {
  const running = await prisma.batchJob.count({ where: { status: 'running' } });
  const recent  = await prisma.batchJob.findMany({
    orderBy: { startedAt: 'desc' },
    take: 20,
  });
  return { isRunning: running > 0, runningCount: running, recentJobs: recent };
}

module.exports = {
  runDailyBatch,
  runWeeklyBatch,
  runMonthlyBatch,
  runYearlyBatch,
  runCatchupBatch,
  runCustomReport,
  getBatchStatus,
  addSseClient,
  removeSseClient,
};
