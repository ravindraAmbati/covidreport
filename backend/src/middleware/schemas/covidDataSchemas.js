const Joi = require('joi');

const countField = (label) =>
  Joi.number().integer().min(0).max(999999).required().label(label);

const baseSchema = {
  govtRtpcrSample: countField('Govt RTPCR Sample'),
  privateRtpcrSample: countField('Private RTPCR Sample'),
  ratSample: countField('RAT Sample'),
  govtRtpcrPositive: countField('Govt RTPCR Positive'),
  privateRtpcrPositive: countField('Private RTPCR Positive'),
  ratPositive: countField('RAT Positive'),
};

const crossFieldRules = (schema) =>
  schema
    .custom((value, helpers) => {
      if (value.govtRtpcrPositive > value.govtRtpcrSample) {
        return helpers.error('any.invalid', {
          message: 'Positive count cannot exceed sample count for Govt RTPCR',
        });
      }
      if (value.privateRtpcrPositive > value.privateRtpcrSample) {
        return helpers.error('any.invalid', {
          message: 'Positive count cannot exceed sample count for Private RTPCR',
        });
      }
      if (value.ratPositive > value.ratSample) {
        return helpers.error('any.invalid', {
          message: 'Positive count cannot exceed sample count for RAT',
        });
      }
      return value;
    })
    .messages({
      'any.invalid':
        '{{#message}}',
    });

const createCovidDataSchema = crossFieldRules(
  Joi.object({
    districtId: Joi.number().integer().positive().required().label('District'),
    entryDate: Joi.string()
      .isoDate()
      .required()
      .custom((value, helpers) => {
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        if (new Date(value) > today) {
          return helpers.error('date.future');
        }
        return value;
      })
      .messages({ 'date.future': 'Entry date cannot be a future date' })
      .label('Entry Date'),
    ...baseSchema,
    createdBy: Joi.string().optional().allow('', null),
  })
);

const updateCovidDataSchema = crossFieldRules(
  Joi.object({
    entryDate: Joi.string()
      .isoDate()
      .optional()
      .custom((value, helpers) => {
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        if (new Date(value) > today) {
          return helpers.error('date.future');
        }
        return value;
      })
      .messages({ 'date.future': 'Entry date cannot be a future date' })
      .label('Entry Date'),
    govtRtpcrSample: countField('Govt RTPCR Sample').optional(),
    privateRtpcrSample: countField('Private RTPCR Sample').optional(),
    ratSample: countField('RAT Sample').optional(),
    govtRtpcrPositive: countField('Govt RTPCR Positive').optional(),
    privateRtpcrPositive: countField('Private RTPCR Positive').optional(),
    ratPositive: countField('RAT Positive').optional(),
  })
);

module.exports = { createCovidDataSchema, updateCovidDataSchema };
