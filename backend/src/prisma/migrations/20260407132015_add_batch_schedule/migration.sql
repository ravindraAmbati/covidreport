-- CreateTable
CREATE TABLE "BatchSchedule" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "jobType" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "cronExpr" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "lastRunAt" DATETIME,
    "lastStatus" TEXT,
    "nextRunAt" DATETIME,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "BatchSchedule_jobType_key" ON "BatchSchedule"("jobType");
