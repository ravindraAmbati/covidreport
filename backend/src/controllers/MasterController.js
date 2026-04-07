const DistrictService = require('../services/DistrictService');

async function getStates(req, res, next) {
  try {
    const states = await DistrictService.getStates();
    res.json({ success: true, data: states });
  } catch (err) {
    next(err);
  }
}

async function getDistricts(req, res, next) {
  try {
    const stateId = parseInt(req.params.stateId, 10);
    const districts = await DistrictService.getDistricts(stateId);
    res.json({ success: true, data: districts });
  } catch (err) {
    next(err);
  }
}

async function getYears(req, res, next) {
  try {
    const years = DistrictService.getYears();
    res.json({ success: true, data: years });
  } catch (err) {
    next(err);
  }
}

module.exports = { getStates, getDistricts, getYears };
