const DataService = require('../services/DataService');

async function create(req, res, next) {
  try {
    const record = await DataService.create(req.body);
    res.status(201).json({ success: true, message: 'Data entry saved successfully!', data: record });
  } catch (err) {
    next(err);
  }
}

async function getById(req, res, next) {
  try {
    const record = await DataService.findById(parseInt(req.params.id, 10));
    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const record = await DataService.update(parseInt(req.params.id, 10), req.body);
    res.json({ success: true, message: 'Entry updated successfully!', data: record });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    await DataService.remove(parseInt(req.params.id, 10));
    res.json({ success: true, message: 'Entry deleted successfully!' });
  } catch (err) {
    next(err);
  }
}

async function list(req, res, next) {
  try {
    const result = await DataService.list(req.query);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

module.exports = { create, getById, update, remove, list };
