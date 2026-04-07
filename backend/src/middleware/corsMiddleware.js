const cors = require('cors');

const corsMiddleware = cors({
  origin: process.env.FRONTEND_ORIGIN,
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
});

module.exports = corsMiddleware;
