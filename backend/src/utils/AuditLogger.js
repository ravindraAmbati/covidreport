const { PrismaClient } = require('@prisma/client');
const logger = require('./logger');

const prisma = new PrismaClient();

/**
 * Fire-and-forget audit log write.
 * Never throws — failures are logged to Winston only.
 */
function log(action, entity, entityId, changes, metadata = {}) {
  setImmediate(async () => {
    try {
      await prisma.auditLog.create({
        data: {
          action,
          entity,
          entityId,
          changes: JSON.stringify(changes),
          metadata: JSON.stringify({ ...metadata, timestamp: new Date().toISOString() }),
        },
      });
    } catch (err) {
      logger.error(`AuditLogger failed [${action} ${entity} ${entityId}]: ${err.message}`);
    }
  });
}

module.exports = { log };
