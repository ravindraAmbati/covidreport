require('dotenv').config();

const express = require('express');
const corsMiddleware = require('./src/middleware/corsMiddleware');
const requestLogger = require('./src/middleware/requestLogger');
const errorHandler = require('./src/middleware/errorHandler');

const app = express();

// Middleware stack
app.use(corsMiddleware);
app.use(express.json());
app.use(requestLogger);

// Health check
app.get('/health', (req, res) => {
  res.json({ success: true, message: 'OK' });
});

// API routes
const masterRouter   = require('./src/routes/master');
const dataRouter     = require('./src/routes/data');
const reportsRouter  = require('./src/routes/reports');
const analyticsRouter = require('./src/routes/analytics');
const exportRouter   = require('./src/routes/export');
const batchRouter    = require('./src/routes/batch');
const importRouter   = require('./src/routes/import');

app.use('/api/master',    masterRouter);
app.use('/api/data',      dataRouter);
app.use('/api/reports',   reportsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/export',    exportRouter);
app.use('/api/batch',     batchRouter);
app.use('/api/import',    importRouter);

// Centralised error handler (must be last)
app.use(errorHandler);

const PORT = process.env.PORT || 3001;

if (require.main === module) {
  const logger = require('./src/utils/logger');
  const { initDatabase } = require('./src/utils/dbInit');
  const { initScheduler, runStartupCatchup } = require('./src/scheduler');

  app.listen(PORT, async () => {
    logger.info(`Server listening on port ${PORT}`);

    // Initialise DB — apply pending migrations (works for SQLite + PostgreSQL)
    try {
      await initDatabase();
    } catch (err) {
      logger.error(`Fatal: DB init failed — ${err.message}`);
      process.exit(1);
    }

    // Seed batch schedule defaults
    const ScheduleService = require('./src/services/ScheduleService');
    ScheduleService.seedSchedules().catch((e) => logger.error(`Schedule seed error: ${e.message}`));
    initScheduler();
    setTimeout(runStartupCatchup, 5000);
  });
}

module.exports = app;
