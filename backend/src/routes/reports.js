const { Router } = require('express');
const ReportController = require('../controllers/ReportController');
const validationMiddleware = require('../middleware/validate');
const { generateReportSchema } = require('../middleware/schemas/reportSchemas');

const router = Router();

router.post('/generate', validationMiddleware(generateReportSchema), ReportController.generate);
router.get('/list', ReportController.list);
router.get('/download/:id', ReportController.download);

module.exports = router;
