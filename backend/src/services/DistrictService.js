const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function getStates() {
  return prisma.state.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: { id: true, code: true, name: true },
  });
}

async function getDistricts(stateId) {
  const state = await prisma.state.findUnique({ where: { id: stateId } });
  if (!state || !state.isActive) {
    const err = new Error('State not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  return prisma.district.findMany({
    where: { stateId },
    orderBy: { name: 'asc' },
    select: { id: true, code: true, name: true, stateId: true },
  });
}

function getYears() {
  const currentYear = new Date().getFullYear();
  const years = [];
  for (let y = 2020; y <= currentYear; y++) years.push(y);
  return years;
}

module.exports = { getStates, getDistricts, getYears };
