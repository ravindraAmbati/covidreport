/**
 * Wipe script — clears CovidData, Reports, BatchJobs
 * Does NOT touch: States, Districts, BatchSchedule (schedulers)
 *
 * Usage:
 *   node src/prisma/wipeData.js           — interactive confirmation
 *   node src/prisma/wipeData.js --confirm  — skip confirmation prompt
 */

const { PrismaClient } = require('@prisma/client');
const readline = require('readline');

const prisma = new PrismaClient();

async function wipe() {
  // Count before wipe
  const [covidCount, reportCount, batchCount, auditCount] = await Promise.all([
    prisma.covidData.count(),
    prisma.report.count(),
    prisma.batchJob.count(),
    prisma.auditLog.count(),
  ]);

  console.log('\n⚠️  DATA TO BE WIPED:');
  console.log(`   CovidData  : ${covidCount.toLocaleString()} records`);
  console.log(`   Reports    : ${reportCount.toLocaleString()} records`);
  console.log(`   BatchJobs  : ${batchCount.toLocaleString()} records`);
  console.log(`   AuditLog   : ${auditCount.toLocaleString()} records`);
  console.log('\n✅  PRESERVED:');
  console.log('   States, Districts, BatchSchedule (schedulers)\n');

  if (covidCount + reportCount + batchCount + auditCount === 0) {
    console.log('Nothing to wipe — all tables already empty.');
    return;
  }

  const skipConfirm = process.argv.includes('--confirm');

  if (!skipConfirm) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    await new Promise((resolve, reject) => {
      rl.question('Type YES to confirm wipe: ', (answer) => {
        rl.close();
        if (answer.trim().toUpperCase() !== 'YES') {
          console.log('Aborted.');
          reject(new Error('Aborted'));
        } else {
          resolve();
        }
      });
    });
  }

  console.log('\nWiping...');

  // Order matters — delete dependents first
  const [d1, d2, d3, d4] = await Promise.all([
    prisma.auditLog.deleteMany(),
    prisma.batchJob.deleteMany(),
    prisma.report.deleteMany(),
    prisma.covidData.deleteMany(),
  ]);

  console.log(`✅  Wiped:`);
  console.log(`   CovidData  : ${d4.count} records deleted`);
  console.log(`   Reports    : ${d3.count} records deleted`);
  console.log(`   BatchJobs  : ${d2.count} records deleted`);
  console.log(`   AuditLog   : ${d1.count} records deleted`);
  console.log('\nDone. Schedulers and master data untouched.\n');
}

wipe()
  .catch((err) => {
    if (err.message !== 'Aborted') console.error('Error:', err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
