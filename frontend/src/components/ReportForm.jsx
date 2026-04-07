import React, { useEffect, useState } from 'react';
import {
  Box, Grid, FormControl, InputLabel, Select, MenuItem,
  TextField, Button, ToggleButtonGroup, ToggleButton, Typography, CircularProgress,
} from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import TableChartIcon from '@mui/icons-material/TableChart';
import { useDispatch, useSelector } from 'react-redux';
import { generateReport } from '../store/reportSlice';
import { showSnackbar } from '../store/uiSlice';
import { getStates } from '../services/masterService';

export default function ReportForm() {
  const dispatch = useDispatch();
  const generating = useSelector((s) => s.reports.generating);

  const [states, setStates] = useState([]);
  const [form, setForm] = useState({
    stateId: '', reportType: 'daily', reportDate: new Date().toISOString().split('T')[0], fileType: 'pdf',
  });

  useEffect(() => { getStates().then(setStates).catch(() => {}); }, []);

  const handleChange = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.stateId) { dispatch(showSnackbar({ message: 'Please select a state', severity: 'warning' })); return; }
    try {
      await dispatch(generateReport(form)).unwrap();
      dispatch(showSnackbar({ message: 'Report generated successfully!', severity: 'success' }));
    } catch (err) {
      dispatch(showSnackbar({ message: err.message || 'Failed to generate report.', severity: 'error' }));
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Grid container spacing={2} alignItems="flex-end">
        <Grid item xs={12} sm={3}>
          <FormControl fullWidth size="small">
            <InputLabel>State</InputLabel>
            <Select value={form.stateId} label="State" onChange={handleChange('stateId')}>
              {states.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
            </Select>
          </FormControl>
        </Grid>
        <Grid item xs={12} sm={2}>
          <FormControl fullWidth size="small">
            <InputLabel>Report Type</InputLabel>
            <Select value={form.reportType} label="Report Type" onChange={handleChange('reportType')}>
              <MenuItem value="daily">Daily</MenuItem>
              <MenuItem value="weekly">Weekly</MenuItem>
              <MenuItem value="monthly">Monthly</MenuItem>
            </Select>
          </FormControl>
        </Grid>
        <Grid item xs={12} sm={2}>
          <TextField label="Report Date" type="date" size="small" fullWidth
            value={form.reportDate} onChange={handleChange('reportDate')}
            inputProps={{ max: new Date().toISOString().split('T')[0] }}
            InputLabelProps={{ shrink: true }} />
        </Grid>
        <Grid item xs={12} sm="auto">
          <ToggleButtonGroup
            value={form.fileType} exclusive size="small"
            onChange={(_, v) => v && setForm((p) => ({ ...p, fileType: v }))}
          >
            <ToggleButton value="pdf"><PictureAsPdfIcon fontSize="small" sx={{ mr: 0.5 }} />PDF</ToggleButton>
            <ToggleButton value="xlsx"><TableChartIcon fontSize="small" sx={{ mr: 0.5 }} />Excel</ToggleButton>
          </ToggleButtonGroup>
        </Grid>
        <Grid item xs={12} sm="auto">
          <Button type="submit" variant="contained" disabled={generating} startIcon={generating ? <CircularProgress size={16} /> : null}>
            {generating ? 'Generating…' : 'Generate Report'}
          </Button>
        </Grid>
      </Grid>
    </Box>
  );
}
