const path = require('path');
const fs = require('fs');
const ReportService = require('../services/ReportService');

async function generate(req, res, next) {
  try {
    const report = await ReportService.generate(req.body);
    res.status(201).json({ success: true, message: 'Report generated successfully!', data: report });
  } catch (err) {
    next(err);
  }
}

async function list(req, res, next) {
  try {
    const reports = await ReportService.listReports(req.query.stateId);
    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
}

async function download(req, res, next) {
  try {
    const report = await ReportService.getFilePath(req.params.id);
    if (!fs.existsSync(report.filePath)) {
      const e = new Error('Report file not found on disk');
      e.code = 'NOT_FOUND';
      throw e;
    }
    res.download(report.filePath, report.fileName);
  } catch (err) {
    next(err);
  }
}

module.exports = { generate, list, download };
