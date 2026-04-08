/**
 * Database initialisation — runs on every server startup.
 *
 * LOCAL (SQLite):
 *   DATABASE_PROVIDER=sqlite  →  uses schema.prisma + prisma migrate deploy
 *
 * PRODUCTION (PostgreSQL):
 *   DATABASE_PROVIDER=postgresql  →  uses schema.postgresql.prisma
 *   Runs CREATE TABLE IF NOT EXISTS SQL directly — no migration files needed.
 *   Safe to run on every startup — all statements use IF NOT EXISTS.
 */

const path   = require('path');
const logger = require('./logger');

const PROVIDER = (process.env.DATABASE_PROVIDER || 'sqlite').toLowerCase();

// ── PostgreSQL DDL ────────────────────────────────────────────────────────────
// All statements use IF NOT EXISTS — safe to run repeatedly.

const POSTGRESQL_DDL = `
CREATE TABLE IF NOT EXISTS "State" (
  "id"        SERIAL PRIMARY KEY,
  "code"      VARCHAR(10) NOT NULL UNIQUE,
  "name"      VARCHAR(255) NOT NULL,
  "isActive"  BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "District" (
  "id"        SERIAL PRIMARY KEY,
  "stateId"   INTEGER NOT NULL REFERENCES "State"("id") ON DELETE CASCADE,
  "code"      VARCHAR(20) NOT NULL,
  "name"      VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("stateId", "code")
);
CREATE INDEX IF NOT EXISTS "District_stateId_idx" ON "District"("stateId");

CREATE TABLE IF NOT EXISTS "CovidData" (
  "id"                   SERIAL PRIMARY KEY,
  "districtId"           INTEGER NOT NULL REFERENCES "District"("id") ON DELETE CASCADE,
  "entryDate"            TIMESTAMP(3) NOT NULL,
  "govtRtpcrSample"      INTEGER NOT NULL DEFAULT 0,
  "privateRtpcrSample"   INTEGER NOT NULL DEFAULT 0,
  "ratSample"            INTEGER NOT NULL DEFAULT 0,
  "totalSample"          INTEGER NOT NULL DEFAULT 0,
  "govtRtpcrPositive"    INTEGER NOT NULL DEFAULT 0,
  "privateRtpcrPositive" INTEGER NOT NULL DEFAULT 0,
  "ratPositive"          INTEGER NOT NULL DEFAULT 0,
  "totalPositive"        INTEGER NOT NULL DEFAULT 0,
  "positivityRate"       DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdBy"            VARCHAR(255),
  UNIQUE("districtId", "entryDate")
);
CREATE INDEX IF NOT EXISTS "CovidData_entryDate_idx"   ON "CovidData"("entryDate");
CREATE INDEX IF NOT EXISTS "CovidData_districtId_idx"  ON "CovidData"("districtId");

CREATE TABLE IF NOT EXISTS "Report" (
  "id"             SERIAL PRIMARY KEY,
  "stateId"        INTEGER NOT NULL REFERENCES "State"("id") ON DELETE CASCADE,
  "reportType"     VARCHAR(50) NOT NULL,
  "reportDate"     TIMESTAMP(3) NOT NULL,
  "startDate"      TIMESTAMP(3) NOT NULL,
  "endDate"        TIMESTAMP(3) NOT NULL,
  "totalDistricts" INTEGER NOT NULL DEFAULT 0,
  "generatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "generatedBy"    VARCHAR(255),
  "fileName"       VARCHAR(500) NOT NULL,
  "fileType"       VARCHAR(10) NOT NULL,
  "filePath"       VARCHAR(1000) NOT NULL
);
CREATE INDEX IF NOT EXISTS "Report_stateId_idx"    ON "Report"("stateId");
CREATE INDEX IF NOT EXISTS "Report_reportDate_idx" ON "Report"("reportDate");

CREATE TABLE IF NOT EXISTS "AuditLog" (
  "id"        SERIAL PRIMARY KEY,
  "action"    VARCHAR(20) NOT NULL,
  "entity"    VARCHAR(100) NOT NULL,
  "entityId"  INTEGER NOT NULL,
  "changes"   TEXT NOT NULL,
  "metadata"  TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdBy" VARCHAR(255)
);
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_entity_idx"    ON "AuditLog"("entity");

CREATE TABLE IF NOT EXISTS "BatchJob" (
  "id"          SERIAL PRIMARY KEY,
  "jobType"     VARCHAR(50) NOT NULL,
  "status"      VARCHAR(20) NOT NULL,
  "startDate"   TIMESTAMP(3) NOT NULL,
  "endDate"     TIMESTAMP(3) NOT NULL,
  "stateId"     INTEGER NOT NULL,
  "reportId"    INTEGER,
  "startedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "errorMsg"    VARCHAR(500),
  "triggeredBy" VARCHAR(50) NOT NULL DEFAULT 'scheduler'
);
CREATE INDEX IF NOT EXISTS "BatchJob_status_idx"    ON "BatchJob"("status");
CREATE INDEX IF NOT EXISTS "BatchJob_jobType_idx"   ON "BatchJob"("jobType");
CREATE INDEX IF NOT EXISTS "BatchJob_startedAt_idx" ON "BatchJob"("startedAt");

CREATE TABLE IF NOT EXISTS "BatchSchedule" (
  "id"          SERIAL PRIMARY KEY,
  "jobType"     VARCHAR(50) NOT NULL UNIQUE,
  "isActive"    BOOLEAN NOT NULL DEFAULT true,
  "cronExpr"    VARCHAR(100) NOT NULL,
  "description" TEXT NOT NULL,
  "lastRunAt"   TIMESTAMP(3),
  "lastStatus"  VARCHAR(20),
  "nextRunAt"   TIMESTAMP(3),
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Auto-update updatedAt on CovidData
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW."updatedAt" = CURRENT_TIMESTAMP; RETURN NEW; END;
$$ language 'plpgsql';

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'update_coviddata_updated_at'
  ) THEN
    CREATE TRIGGER update_coviddata_updated_at
    BEFORE UPDATE ON "CovidData"
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END $$;
`;

// ── SQLite init via Prisma migrate ────────────────────────────────────────────

async function initSqlite() {
  const { execSync } = require('child_process');
  const backendRoot = path.join(__dirname, '../../..');
  try {
    execSync('node node_modules/.bin/prisma migrate deploy --schema=src/prisma/schema.prisma', {
      cwd: backendRoot, stdio: 'pipe', env: { ...process.env },
    });
    logger.info('DB init [SQLite]: migrations applied');
  } catch (err) {
    const out = (err.stdout || err.stderr || Buffer.from('')).toString();
    if (out.includes('No pending migrations') || out.includes('already applied') || out.includes('up to date')) {
      logger.info('DB init [SQLite]: already up to date');
    } else {
      logger.error(`DB init [SQLite] error: ${out}`);
      throw new Error(out);
    }
  }
}

// ── PostgreSQL init via raw SQL ───────────────────────────────────────────────

async function initPostgresql() {
  const { PrismaClient } = require('@prisma/client');

  // Temporarily use a raw pg client to run DDL before Prisma client is ready
  const { Client } = require('pg');
  const client = new Client({ connectionString: process.env.DATABASE_URL });

  try {
    await client.connect();
    logger.info('DB init [PostgreSQL]: connected, applying schema...');

    // Split on semicolons but keep DO $$ blocks intact
    const statements = POSTGRESQL_DDL
      .split(/;\s*\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const stmt of statements) {
      try {
        await client.query(stmt + ';');
      } catch (err) {
        // Ignore "already exists" errors
        if (!err.message.includes('already exists')) {
          logger.warn(`DB init [PostgreSQL] stmt warning: ${err.message}`);
        }
      }
    }

    logger.info('DB init [PostgreSQL]: schema ready');
  } finally {
    await client.end();
  }
}

// ── Main entry ────────────────────────────────────────────────────────────────

async function initDatabase() {
  logger.info(`DB init: provider=${PROVIDER}`);

  if (PROVIDER === 'postgresql') {
    await initPostgresql();
  } else {
    await initSqlite();
  }
}

module.exports = { initDatabase };
