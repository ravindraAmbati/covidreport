const { Router } = require('express');
const { getZeroFilledExportData } = require('../services/ExportDataService');

const router = Router();

// GET /api/export/data?stateId=&districtId=&startDate=&endDate=
router.get('/data', async (req, res, next) => {
  try {
    const rows = await getZeroFilledExportData(req.query);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
