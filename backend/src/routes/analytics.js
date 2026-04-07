const { Router } = require('express');
const AnalyticsController = require('../controllers/AnalyticsController');

const router = Router();

router.get('/dashboard/:stateId', AnalyticsController.getDashboard);
router.get('/trends/:stateId', AnalyticsController.getTrends);
router.get('/district-compare/:stateId', AnalyticsController.getDistrictCompare);
router.get('/period/:stateId', AnalyticsController.getPeriodStats);

module.exports = router;
