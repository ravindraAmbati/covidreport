const { Router } = require('express');
const DataController = require('../controllers/DataController');
const validationMiddleware = require('../middleware/validate');
const { createCovidDataSchema, updateCovidDataSchema } = require('../middleware/schemas/covidDataSchemas');

const router = Router();

router.post('/create', validationMiddleware(createCovidDataSchema), DataController.create);
router.get('/', DataController.list);
router.get('/:id', DataController.getById);
router.put('/:id', validationMiddleware(updateCovidDataSchema), DataController.update);
router.delete('/:id', DataController.remove);

module.exports = router;
