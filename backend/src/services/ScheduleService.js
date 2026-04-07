const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const SCHEDULE_DEFAULTS = [
  {
    jobType: 'daily',
    cronExpr: '0 6 * * *',
    description: 'Daily at 06:00 — generates yesterday\'s report. Data pulled: previous calendar day.',
    isActive: true,
  },
  {
    jobType: 'weekly',
    cronExpr: '0 6 * * 1',
    description: 'Every Monday at 06:00 — generates last Mon–Sun report. Data pulled: previous Mon to Sun (7 days).',
    isActive: true,
  },
  {
    jobType: 'monthly',
    cronExpr: '5 6 * * *',
    description: 'Last working day of month at 06:05 — generates previous month report. Data pulled: 1st to last day of previous month.',
    isActive: true,
  },
  {
    jobType: 'yearly',
    cronExpr: '5 6 * * *',
    description: 'Last working day of December at 06:05 — generates previous year report. Data pulled: 1 Jan to 31 Dec of previous year.',
    isActive: true,
  },
];

/**
 * Seed default schedule rows if they don't exist.
 */
async function seedSchedules() {
  for (const s of SCHEDULE_DEFAULTS) {
    await prisma.batchSchedule.upsert({
      where: { jobType: s.jobType },
      update: {},
      create: s,
    });
  }
}

/**
 * Get all schedules with last/next run info and recent job stats.
 */
async function getSchedules() {
  const schedules = await prisma.batchSchedule.findMany({ orderBy: { id: 'asc' } });

  // Enrich with last job info per type
  const enriched = await Promise.all(schedules.map(async (s) => {
    const lastJob = await prisma.batchJob.findFirst({
      where: { jobType: s.jobType },
      orderBy: { startedAt: 'desc' },
    });

    const stats = await prisma.batchJob.groupBy({
      by: ['status'],
      where: { jobType: s.jobType },
      _count: { status: true },
    });

    const statMap = {};
    for (const st of stats) statMap[st.status] = st._count.status;

    return {
      ...s,
      lastJob: lastJob ? {
        id: lastJob.id,
        status: lastJob.status,
        startedAt: lastJob.startedAt,
        completedAt: lastJob.completedAt,
        errorMsg: lastJob.errorMsg,
        startDate: lastJob.startDate,
        endDate: lastJob.endDate,
      } : null,
      stats: {
        completed: statMap.completed || 0,
        failed: statMap.failed || 0,
        running: statMap.running || 0,
        total: Object.values(statMap).reduce((a, b) => a + b, 0),
      },
    };
  }));

  return enriched;
}

/**
 * Toggle active/inactive for a schedule.
 */
async function toggleSchedule(jobType, isActive) {
  return prisma.batchSchedule.update({
    where: { jobType },
    data: { isActive },
  });
}

/**
 * Update last run info after a batch completes.
 */
async function updateLastRun(jobType, status) {
  await prisma.batchSchedule.updateMany({
    where: { jobType },
    data: { lastRunAt: new Date(), lastStatus: status },
  });
}

/**
 * Update next run time for a schedule.
 */
async function updateNextRun(jobType, nextRunAt) {
  await prisma.batchSchedule.updateMany({
    where: { jobType },
    data: { nextRunAt },
  });
}

/**
 * Get all batch jobs with pagination and filters.
 */
async function getJobHistory({ page = 1, pageSize = 20, jobType, status } = {}) {
  const where = {};
  if (jobType) where.jobType = jobType;
  if (status)  where.status  = status;

  const [total, jobs] = await Promise.all([
    prisma.batchJob.count({ where }),
    prisma.batchJob.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { jobs, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

/**
 * Check if a schedule is active.
 */
async function isScheduleActive(jobType) {
  const s = await prisma.batchSchedule.findUnique({ where: { jobType } });
  return s ? s.isActive : true;
}

module.exports = {
  seedSchedules,
  getSchedules,
  toggleSchedule,
  updateLastRun,
  updateNextRun,
  getJobHistory,
  isScheduleActive,
};
