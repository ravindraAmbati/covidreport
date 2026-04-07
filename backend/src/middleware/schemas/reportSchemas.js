const Joi = require('joi');

const generateReportSchema = Joi.object({
  stateId: Joi.number().integer().positive().required().label('State'),
  reportType: Joi.string().valid('daily', 'weekly', 'monthly').required().label('Report Type'),
  reportDate: Joi.string().isoDate().required().label('Report Date'),
  fileType: Joi.string().valid('pdf', 'xlsx').required().label('File Type'),
  generatedBy: Joi.string().optional().allow('', null),
});

module.exports = { generateReportSchema };
