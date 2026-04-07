const logger = require('../utils/logger');

const STATUS_MAP = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  DUPLICATE_RECORD: 409,
};

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const code = err.code || 'INTERNAL_ERROR';
  const status = STATUS_MAP[code] || 500;

  if (status === 500) {
    logger.error(`${err.message}\n${err.stack}`);
  }

  return res.status(status).json({
    success: false,
    message: err.message || 'An unexpected error occurred',
    code,
    errors: err.errors || [],
  });
}

module.exports = errorHandler;
