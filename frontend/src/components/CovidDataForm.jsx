import React, { useState, useEffect } from 'react';
import {
  Box, Grid, TextField, Typography, Button, Paper, Divider, Alert,
} from '@mui/material';
import { useDispatch } from 'react-redux';
import { computeCovidTotals } from '../utils/computeCovidTotals';
import StateDistrictSelector from './StateDistrictSelector';
import { createRecord, updateRecord } from '../store/dataSlice';
import { showSnackbar } from '../store/uiSlice';

const EMPTY_FORM = {
  stateId: '', districtId: '', entryDate: new Date().toISOString().split('T')[0],
  govtRtpcrSample: '', privateRtpcrSample: '', ratSample: '',
  govtRtpcrPositive: '', privateRtpcrPositive: '', ratPositive: '',
};

function validate(form) {
  const errors = {};
  if (!form.stateId) errors.stateId = 'Please select a state';
  if (!form.districtId) errors.districtId = 'Please select a district';
  if (!form.entryDate) errors.entryDate = 'This field is required';
  else if (new Date(form.entryDate) > new Date()) errors.entryDate = 'Cannot select future dates';

  const numFields = ['govtRtpcrSample', 'privateRtpcrSample', 'ratSample', 'govtRtpcrPositive', 'privateRtpcrPositive', 'ratPositive'];
  for (const f of numFields) {
    const v = Number(form[f]);
    if (form[f] === '' || isNaN(v) || v < 0 || !Number.isInteger(v)) {
      errors[f] = 'Must be a non-negative whole number';
    }
  }

  if (!errors.govtRtpcrPositive && !errors.govtRtpcrSample && Number(form.govtRtpcrPositive) > Number(form.govtRtpcrSample))
    errors.govtRtpcrPositive = 'Positive count cannot exceed sample count for Govt RTPCR';
  if (!errors.privateRtpcrPositive && !errors.privateRtpcrSample && Number(form.privateRtpcrPositive) > Number(form.privateRtpcrSample))
    errors.privateRtpcrPositive = 'Positive count cannot exceed sample count for Private RTPCR';
  if (!errors.ratPositive && !errors.ratSample && Number(form.ratPositive) > Number(form.ratSample))
    errors.ratPositive = 'Positive count cannot exceed sample count for RAT';

  return errors;
}

export default function CovidDataForm({ initialData, editMode = false, onSuccess }) {
  const dispatch = useDispatch();
  const [form, setForm] = useState(initialData ? { ...EMPTY_FORM, ...initialData } : EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');

  const computed = computeCovidTotals({
    govtRtpcrSample: Number(form.govtRtpcrSample) || 0,
    privateRtpcrSample: Number(form.privateRtpcrSample) || 0,
    ratSample: Number(form.ratSample) || 0,
    govtRtpcrPositive: Number(form.govtRtpcrPositive) || 0,
    privateRtpcrPositive: Number(form.privateRtpcrPositive) || 0,
    ratPositive: Number(form.ratPositive) || 0,
  });

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setServerError('');

    const dto = {
      districtId: Number(form.districtId),
      entryDate: form.entryDate,
      govtRtpcrSample: Number(form.govtRtpcrSample),
      privateRtpcrSample: Number(form.privateRtpcrSample),
      ratSample: Number(form.ratSample),
      govtRtpcrPositive: Number(form.govtRtpcrPositive),
      privateRtpcrPositive: Number(form.privateRtpcrPositive),
      ratPositive: Number(form.ratPositive),
    };

    try {
      if (editMode && initialData?.id) {
        await dispatch(updateRecord({ id: initialData.id, dto })).unwrap();
        dispatch(showSnackbar({ message: 'Entry updated successfully!', severity: 'success' }));
      } else {
        await dispatch(createRecord(dto)).unwrap();
        dispatch(showSnackbar({ message: 'Data entry saved successfully!', severity: 'success' }));
        setForm(EMPTY_FORM);
      }
      onSuccess?.();
    } catch (err) {
      setServerError(err.message || 'Failed to save entry. Please try again.');
    }
  };

  const numField = (label, field) => (
    <TextField
      label={label} type="number" fullWidth
      value={form[field]} onChange={handleChange(field)}
      error={!!errors[field]} helperText={errors[field]}
      inputProps={{ min: 0, step: 1 }}
    />
  );

  return (
    <Paper sx={{ p: 3, maxWidth: 800, mx: 'auto' }}>
      {serverError && <Alert severity="error" sx={{ mb: 2 }}>{serverError}</Alert>}
      <Box component="form" onSubmit={handleSubmit}>
        {/* Basic Info */}
        <Typography variant="subtitle2" color="text.secondary" mb={1.5}>Basic Information</Typography>
        <Grid container spacing={2} mb={2}>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Entry Date" type="date" fullWidth
              value={form.entryDate} onChange={handleChange('entryDate')}
              error={!!errors.entryDate} helperText={errors.entryDate}
              inputProps={{ max: new Date().toISOString().split('T')[0] }}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12} sm={8}>
            <StateDistrictSelector
              stateId={form.stateId} districtId={form.districtId}
              onStateChange={(v) => setForm((p) => ({ ...p, stateId: v, districtId: '' }))}
              onDistrictChange={(v) => setForm((p) => ({ ...p, districtId: v }))}
              errors={errors}
            />
          </Grid>
        </Grid>

        <Divider sx={{ my: 2 }} />

        {/* Sample Counts */}
        <Typography variant="subtitle2" color="text.secondary" mb={1.5}>Sample Counts</Typography>
        <Grid container spacing={2} mb={1}>
          <Grid item xs={12} sm={4}>{numField('Govt RTPCR Samples', 'govtRtpcrSample')}</Grid>
          <Grid item xs={12} sm={4}>{numField('Private RTPCR Samples', 'privateRtpcrSample')}</Grid>
          <Grid item xs={12} sm={4}>{numField('RAT Samples', 'ratSample')}</Grid>
        </Grid>
        <Box sx={{ bgcolor: '#f0fdf4', borderRadius: 2, px: 2, py: 1, mb: 2 }}>
          <Typography variant="body2" color="success.dark">
            Total Samples: <strong>{computed.totalSample}</strong>
          </Typography>
        </Box>

        <Divider sx={{ my: 2 }} />

        {/* Positive Cases */}
        <Typography variant="subtitle2" color="text.secondary" mb={1.5}>Positive Cases</Typography>
        <Grid container spacing={2} mb={1}>
          <Grid item xs={12} sm={4}>{numField('Govt RTPCR Positive', 'govtRtpcrPositive')}</Grid>
          <Grid item xs={12} sm={4}>{numField('Private RTPCR Positive', 'privateRtpcrPositive')}</Grid>
          <Grid item xs={12} sm={4}>{numField('RAT Positive', 'ratPositive')}</Grid>
        </Grid>
        <Box sx={{ bgcolor: '#fef2f2', borderRadius: 2, px: 2, py: 1, mb: 3 }}>
          <Typography variant="body2" color="error.dark">
            Total Positive: <strong>{computed.totalPositive}</strong> &nbsp;|&nbsp;
            Positivity Rate: <strong>{computed.positivityRate}%</strong>
          </Typography>
        </Box>

        {/* Actions */}
        <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
          {!editMode && (
            <Button variant="outlined" onClick={() => { setForm(EMPTY_FORM); setErrors({}); setServerError(''); }}>
              Clear
            </Button>
          )}
          <Button type="submit" variant="contained" color="primary">
            {editMode ? 'Update Entry' : 'Save Entry'}
          </Button>
        </Box>
      </Box>
    </Paper>
  );
}
