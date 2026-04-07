-- CreateTable
CREATE TABLE "BatchJob" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "jobType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "stateId" INTEGER NOT NULL,
    "reportId" INTEGER,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "errorMsg" TEXT,
    "triggeredBy" TEXT NOT NULL DEFAULT 'scheduler'
);

-- CreateIndex
CREATE INDEX "BatchJob_status_idx" ON "BatchJob"("status");

-- CreateIndex
CREATE INDEX "BatchJob_jobType_idx" ON "BatchJob"("jobType");

-- CreateIndex
CREATE INDEX "BatchJob_startedAt_idx" ON "BatchJob"("startedAt");
