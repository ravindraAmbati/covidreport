const { Router } = require('express');
const MasterController = require('../controllers/MasterController');

const router = Router();

router.get('/states', MasterController.getStates);
router.get('/districts/:stateId', MasterController.getDistricts);
router.get('/years', MasterController.getYears);

module.exports = router;
