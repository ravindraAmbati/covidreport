const { Router } = require('express');
const multer = require('multer');
const { previewSamples, runSamplesImport, previewPositives, runPositivesImport } = require('../services/ImportService');

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.includes('spreadsheet') || file.originalname.match(/\.(xlsx|xls)$/i)) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel files (.xlsx, .xls) are allowed'));
    }
  },
});

const single = upload.single('file');

// ── Samples ───────────────────────────────────────────────────────────────────

router.post('/samples/preview', single, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'File is required', code: 'VALIDATION_ERROR' });
    const result = await previewSamples(req.file.buffer, req.body.stateCode || 'TS');
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

router.post('/samples/run', single, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'File is required', code: 'VALIDATION_ERROR' });
    const result = await runSamplesImport(req.file.buffer, req.body.stateCode || 'TS');
    res.json({ success: true, message: `Samples import complete. ${result.imported} records saved.`, data: result });
  } catch (err) { next(err); }
});

// ── Positives ─────────────────────────────────────────────────────────────────

router.post('/positives/preview', single, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'File is required', code: 'VALIDATION_ERROR' });
    const result = await previewPositives(req.file.buffer, req.body.stateCode || 'TS');
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

router.post('/positives/run', single, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'File is required', code: 'VALIDATION_ERROR' });
    const result = await runPositivesImport(req.file.buffer, req.body.stateCode || 'TS');
    res.json({ success: true, message: `Positives import complete. ${result.imported} records updated.`, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
