const cron = require('node-cron');
const logger = require('./utils/logger');
const BatchService = require('./services/BatchService');

function isLastWorkingDayOfMonth() {
  const today = new Date();
  const month = today.getMonth();
  let last = new Date(today.getFullYear(), month + 1, 0);
  while (last.getDay() === 0 || last.getDay() === 6) last.setDate(last.getDate() - 1);
  return today.getDate() === last.getDate() && today.getMonth() === last.getMonth();
}

function isLastWorkingDayOfYear() {
  const today = new Date();
  return today.getMonth() === 11 && isLastWorkingDayOfMonth();
}

function initScheduler() {
  // Daily at 06:00 — yesterday's report + catch-up
  cron.schedule('0 6 * * *', async () => {
    logger.info('Scheduler: running daily batch');
    try {
      await BatchService.runDailyBatch();
      await BatchService.runCatchupBatch();
    } catch (err) {
      logger.error(`Scheduler daily error: ${err.message}`);
    }
  });

  // Weekly — every Monday at 06:00
  cron.schedule('0 6 * * 1', async () => {
    logger.info('Scheduler: running weekly batch');
    try { await BatchService.runWeeklyBatch(); }
    catch (err) { logger.error(`Scheduler weekly error: ${err.message}`); }
  });

  // Monthly + Yearly — every day at 06:05, check if it's the last working day
  cron.schedule('5 6 * * *', async () => {
    if (isLastWorkingDayOfMonth()) {
      logger.info('Scheduler: running monthly batch (last working day)');
      try { await BatchService.runMonthlyBatch(); }
      catch (err) { logger.error(`Scheduler monthly error: ${err.message}`); }
    }
    if (isLastWorkingDayOfYear()) {
      logger.info('Scheduler: running yearly batch (last working day of year)');
      try { await BatchService.runYearlyBatch(); }
      catch (err) { logger.error(`Scheduler yearly error: ${err.message}`); }
    }
  });

  logger.info('Scheduler initialised: daily@06:00, weekly Mon@06:00, monthly/yearly last working day@06:05');
}

// Run catch-up on startup (async, non-blocking)
async function runStartupCatchup() {
  logger.info('Startup: running catch-up batch for any missed daily reports');
  try { await BatchService.runCatchupBatch(); }
  catch (err) { logger.error(`Startup catch-up error: ${err.message}`); }
}

module.exports = { initScheduler, runStartupCatchup };
