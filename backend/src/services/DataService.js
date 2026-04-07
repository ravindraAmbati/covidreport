const { PrismaClient, Prisma } = require('@prisma/client');
const { computeCovidTotals } = require('../utils/computeCovidTotals');
const AuditLogger = require('../utils/AuditLogger');

const prisma = new PrismaClient();

const INCLUDE_DISTRICT = {
  district: { include: { state: true } },
};

function formatRecord(r) {
  return {
    id: r.id,
    districtId: r.districtId,
    districtName: r.district?.name,
    stateId: r.district?.stateId,
    stateName: r.district?.state?.name,
    entryDate: r.entryDate,
    govtRtpcrSample: r.govtRtpcrSample,
    privateRtpcrSample: r.privateRtpcrSample,
    ratSample: r.ratSample,
    totalSample: r.totalSample,
    govtRtpcrPositive: r.govtRtpcrPositive,
    privateRtpcrPositive: r.privateRtpcrPositive,
    ratPositive: r.ratPositive,
    totalPositive: r.totalPositive,
    positivityRate: r.positivityRate,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    createdBy: r.createdBy,
  };
}

function handlePrismaError(err) {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const e = new Error('A record for this district and date already exists');
      e.code = 'DUPLICATE_RECORD';
      throw e;
    }
    if (err.code === 'P2025') {
      const e = new Error('Record not found');
      e.code = 'NOT_FOUND';
      throw e;
    }
  }
  throw err;
}

async function create(dto) {
  const totals = computeCovidTotals(dto);
  try {
    const record = await prisma.covidData.create({
      data: {
        districtId: dto.districtId,
        entryDate: new Date(dto.entryDate),
        govtRtpcrSample: dto.govtRtpcrSample,
        privateRtpcrSample: dto.privateRtpcrSample,
        ratSample: dto.ratSample,
        govtRtpcrPositive: dto.govtRtpcrPositive,
        privateRtpcrPositive: dto.privateRtpcrPositive,
        ratPositive: dto.ratPositive,
        ...totals,
        createdBy: dto.createdBy || null,
      },
      include: INCLUDE_DISTRICT,
    });
    AuditLogger.log('CREATE', 'CovidData', record.id, dto);
    return formatRecord(record);
  } catch (err) {
    handlePrismaError(err);
  }
}

async function findById(id) {
  const record = await prisma.covidData.findUnique({
    where: { id },
    include: INCLUDE_DISTRICT,
  });
  if (!record) {
    const e = new Error('Record not found');
    e.code = 'NOT_FOUND';
    throw e;
  }
  return formatRecord(record);
}

async function update(id, dto) {
  const existing = await findById(id);
  const merged = { ...existing, ...dto };
  const totals = computeCovidTotals(merged);
  try {
    const record = await prisma.covidData.update({
      where: { id },
      data: {
        ...(dto.entryDate && { entryDate: new Date(dto.entryDate) }),
        ...(dto.govtRtpcrSample !== undefined && { govtRtpcrSample: dto.govtRtpcrSample }),
        ...(dto.privateRtpcrSample !== undefined && { privateRtpcrSample: dto.privateRtpcrSample }),
        ...(dto.ratSample !== undefined && { ratSample: dto.ratSample }),
        ...(dto.govtRtpcrPositive !== undefined && { govtRtpcrPositive: dto.govtRtpcrPositive }),
        ...(dto.privateRtpcrPositive !== undefined && { privateRtpcrPositive: dto.privateRtpcrPositive }),
        ...(dto.ratPositive !== undefined && { ratPositive: dto.ratPositive }),
        ...totals,
      },
      include: INCLUDE_DISTRICT,
    });
    AuditLogger.log('UPDATE', 'CovidData', id, { old: existing, new: dto });
    return formatRecord(record);
  } catch (err) {
    handlePrismaError(err);
  }
}

async function remove(id) {
  await findById(id); // throws NOT_FOUND if missing
  await prisma.covidData.delete({ where: { id } });
  AuditLogger.log('DELETE', 'CovidData', id, {});
}

async function list(params = {}) {
  const {
    page = 1,
    pageSize = 25,
    stateId,
    districtId,
    startDate,
    endDate,
    search,
    sortField = 'entryDate',
    sortOrder = 'desc',
  } = params;

  const where = {};

  if (districtId) {
    where.districtId = Number(districtId);
  } else if (stateId) {
    where.district = { stateId: Number(stateId) };
  }

  if (startDate || endDate) {
    where.entryDate = {};
    if (startDate) where.entryDate.gte = new Date(startDate);
    if (endDate) where.entryDate.lte = new Date(endDate);
  }

  if (search) {
    where.district = {
      ...(where.district || {}),
      OR: [
        { name: { contains: search } },
        { state: { name: { contains: search } } },
      ],
    };
  }

  const allowedSortFields = [
    'entryDate', 'totalSample', 'totalPositive', 'positivityRate',
  ];
  const orderField = allowedSortFields.includes(sortField) ? sortField : 'entryDate';
  const orderDir = sortOrder === 'asc' ? 'asc' : 'desc';

  const [total, records] = await Promise.all([
    prisma.covidData.count({ where }),
    prisma.covidData.findMany({
      where,
      include: INCLUDE_DISTRICT,
      orderBy: { [orderField]: orderDir },
      skip: (Number(page) - 1) * Number(pageSize),
      take: Number(pageSize),
    }),
  ]);

  return {
    data: records.map(formatRecord),
    total,
    page: Number(page),
    pageSize: Number(pageSize),
    totalPages: Math.ceil(total / Number(pageSize)),
  };
}

module.exports = { create, findById, update, remove, list };
