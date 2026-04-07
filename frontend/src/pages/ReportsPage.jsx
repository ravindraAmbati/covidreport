import React, { useEffect, useState, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Box, Paper, Typography, Divider, List, ListItem, ListItemText,
  ListItemSecondaryAction, IconButton, Chip, CircularProgress,
  Alert, AlertTitle, Grid, FormControl, InputLabel, Select, MenuItem,
  TextField, Button, ToggleButtonGroup, ToggleButton, LinearProgress, Tooltip,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import TableChartIcon from '@mui/icons-material/TableChart';
import SyncIcon from '@mui/icons-material/Sync';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import { fetchReports } from '../store/reportSlice';
import { downloadReport } from '../services/reportService';
import { getStates } from '../services/masterService';
import useBatchStatus from '../hooks/useBatchStatus';
import apiClient from '../services/apiClient';

const REPORT_TYPES = [
  { value: 'daily',   label: 'Daily',   hint: 'Start = End (same day)' },
  { value: 'weekly',  label: 'Weekly',  hint: 'Any 7-day range' },
  { value: 'monthly', label: 'Monthly', hint: 'Full calendar month' },
  { value: 'yearly',  label: 'Yearly',  hint: 'Full calendar year' },
];

// ── date helpers ──────────────────────────────────────────────────────────────

function toISO(d) { return d.toISOString().split('T')[0]; }

function getAutoRange(reportType, anchor = new Date()) {
  const d = new Date(anchor);
  if (reportType === 'daily') {
    const s = toISO(d);
    return { startDate: s, endDate: s };
  }
  if (reportType === 'weekly') {
    const mon = new Date(d);
    mon.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    return { startDate: toISO(mon), endDate: toISO(sun) };
  }
  if (reportType === 'monthly') {
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const last  = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { startDate: toISO(first), endDate: toISO(last) };
  }
  if (reportType === 'yearly') {
    return {
      startDate: `${d.getFullYear()}-01-01`,
      endDate:   `${d.getFullYear()}-12-31`,
    };
  }
  return { startDate: toISO(d), endDate: toISO(d) };
}

// Enforce constraints when user changes a date
function enforceRange(reportType, field, value, current) {
  if (reportType === 'daily') {
    return { startDate: value, endDate: value };
  }
  if (reportType === 'weekly') {
    if (field === 'startDate') {
      const start = new Date(value);
      const end   = new Date(start); end.setDate(start.getDate() + 6);
      return { startDate: value, endDate: toISO(end) };
    } else {
      const end   = new Date(value);
      const start = new Date(end); start.setDate(end.getDate() - 6);
      return { startDate: toISO(start), endDate: value };
    }
  }
  if (reportType === 'monthly') {
    const d = new Date(value);
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const last  = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { startDate: toISO(first), endDate: toISO(last) };
  }
  if (reportType === 'yearly') {
    const year = new Date(value).getFullYear();
    return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
  }
  return { ...current, [field]: value };
}

// ── batch status chip ─────────────────────────────────────────────────────────

function JobStatusChip({ status }) {
  const map = {
    running:   { color: 'warning', icon: <SyncIcon sx={{ fontSize: 13, animation: 'spin 1s linear infinite' }} /> },
    completed: { color: 'success', icon: <CheckCircleIcon sx={{ fontSize: 13 }} /> },
    failed:    { color: 'error',   icon: <ErrorIcon sx={{ fontSize: 13 }} /> },
    pending:   { color: 'default', icon: null },
  };
  const { color, icon } = map[status] || map.pending;
  return <Chip label={status} color={color} size="small" icon={icon} sx={{ fontSize: 10, height: 20 }} />;
}

// ── date input label per type ─────────────────────────────────────────────────

function dateInputProps(reportType, field) {
  if (reportType === 'monthly' || reportType === 'yearly') {
    return { type: field === 'startDate' ? 'month' : 'month' };
  }
  return { type: 'date' };
}

// ── main component ────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const dispatch = useDispatch();
  const { reports, loading } = useSelector((s) => s.reports);
  const { isRunning, runningCount, recentJobs, lastEvent, refresh } = useBatchStatus();

  const [states, setStates] = useState([]);
  const today = toISO(new Date());
  const [form, setForm] = useState({
    stateId: '',
    reportType: 'daily',
    ...getAutoRange('daily'),
    fileType: 'xlsx',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState(null);

  useEffect(() => { dispatch(fetchReports()); }, [dispatch]);

  // Load states and auto-select if only one
  useEffect(() => {
    getStates().then((list) => {
      setStates(list);
      if (list.length === 1) setForm((p) => ({ ...p, stateId: list[0].id }));
    }).catch(() => {});
  }, []);

  // Refresh report list on batch completion
  useEffect(() => {
    if (lastEvent?.type === 'job_completed' || lastEvent?.type === 'batch_completed') {
      dispatch(fetchReports());
    }
  }, [lastEvent, dispatch]);

  // When report type changes, auto-set the date range
  const handleTypeChange = (e) => {
    const reportType = e.target.value;
    setForm((p) => ({ ...p, reportType, ...getAutoRange(reportType) }));
  };

  // When a date changes, enforce range constraints
  const handleDateChange = (field) => (e) => {
    const value = e.target.value;
    if (!value) return;
    // For month/year pickers, expand to full range
    let expanded = value;
    if (form.reportType === 'monthly' && value.length === 7) {
      expanded = `${value}-01`; // YYYY-MM → YYYY-MM-01
    }
    if (form.reportType === 'yearly' && value.length === 4) {
      expanded = `${value}-01-01`;
    }
    const newRange = enforceRange(form.reportType, field, expanded, form);
    setForm((p) => ({ ...p, ...newRange }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.stateId) { setSubmitMsg({ type: 'error', text: 'Please select a state.' }); return; }
    setSubmitting(true);
    setSubmitMsg(null);
    try {
      await apiClient.post('/batch/custom', form);
      setSubmitMsg({ type: 'success', text: 'Report generation started. It will appear in the list below when ready.' });
    } catch (err) {
      setSubmitMsg({ type: 'error', text: err.message || 'Failed to start report generation.' });
    } finally {
      setSubmitting(false);
    }
  };

  const rangeHint = REPORT_TYPES.find((t) => t.value === form.reportType)?.hint || '';

  return (
    <Box>
      {/* Batch status banner */}
      {isRunning && (
        <Alert severity="warning" sx={{ mb: 2 }}
          icon={<CircularProgress size={18} color="inherit" />}
          action={<Button size="small" onClick={refresh} startIcon={<SyncIcon />}>Refresh</Button>}
        >
          <AlertTitle>Reports generating ({runningCount} job{runningCount > 1 ? 's' : ''} running)</AlertTitle>
          Downloads are temporarily unavailable. Please wait.
          <LinearProgress sx={{ mt: 1, borderRadius: 1 }} />
        </Alert>
      )}

      {/* Custom report form */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="subtitle1" fontWeight={600} mb={0.5}>Generate Report</Typography>
        <Typography variant="caption" color="text.secondary" display="block" mb={2}>
          Select report type — date range auto-adjusts. You can override the dates.
        </Typography>
        {submitMsg && (
          <Alert severity={submitMsg.type} sx={{ mb: 2 }} onClose={() => setSubmitMsg(null)}>
            {submitMsg.text}
          </Alert>
        )}
        <Box component="form" onSubmit={handleSubmit}>
          <Grid container spacing={2} alignItems="flex-end">
            {/* State */}
            <Grid item xs={12} sm={3}>
              <FormControl fullWidth size="small">
                <InputLabel>State</InputLabel>
                <Select value={form.stateId} label="State"
                  onChange={(e) => setForm((p) => ({ ...p, stateId: e.target.value }))}>
                  {states.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>

            {/* Report type */}
            <Grid item xs={12} sm={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Report Type</InputLabel>
                <Select value={form.reportType} label="Report Type" onChange={handleTypeChange}>
                  {REPORT_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>

            {/* Start date */}
            <Grid item xs={6} sm={2}>
              {form.reportType === 'monthly' ? (
                <TextField label="Month" type="month" size="small" fullWidth
                  value={form.startDate.slice(0, 7)}
                  onChange={handleDateChange('startDate')}
                  inputProps={{ max: today.slice(0, 7) }}
                  InputLabelProps={{ shrink: true }} />
              ) : form.reportType === 'yearly' ? (
                <TextField label="Year" type="number" size="small" fullWidth
                  value={form.startDate.slice(0, 4)}
                  onChange={(e) => handleDateChange('startDate')({ target: { value: e.target.value } })}
                  inputProps={{ min: 2020, max: new Date().getFullYear() }}
                  InputLabelProps={{ shrink: true }} />
              ) : (
                <TextField label="Start Date" type="date" size="small" fullWidth
                  value={form.startDate}
                  onChange={handleDateChange('startDate')}
                  inputProps={{ max: today }}
                  InputLabelProps={{ shrink: true }} />
              )}
            </Grid>

            {/* End date — read-only for daily/monthly/yearly, editable for weekly */}
            <Grid item xs={6} sm={2}>
              <TextField
                label="End Date" type="date" size="small" fullWidth
                value={form.endDate}
                onChange={handleDateChange('endDate')}
                inputProps={{ max: today }}
                InputLabelProps={{ shrink: true }}
                disabled={form.reportType === 'daily' || form.reportType === 'monthly' || form.reportType === 'yearly'}
                helperText={rangeHint}
              />
            </Grid>

            {/* Format */}
            <Grid item xs={12} sm="auto">
              <ToggleButtonGroup value={form.fileType} exclusive size="small"
                onChange={(_, v) => v && setForm((p) => ({ ...p, fileType: v }))}>
                <ToggleButton value="pdf"><PictureAsPdfIcon fontSize="small" sx={{ mr: 0.5 }} />PDF</ToggleButton>
                <ToggleButton value="xlsx"><TableChartIcon fontSize="small" sx={{ mr: 0.5 }} />Excel</ToggleButton>
              </ToggleButtonGroup>
            </Grid>

            {/* Submit */}
            <Grid item xs={12} sm="auto">
              <Button type="submit" variant="contained" disabled={submitting || isRunning}
                startIcon={submitting ? <CircularProgress size={16} /> : null}
                sx={{ textTransform: 'none' }}>
                {submitting ? 'Starting…' : 'Generate'}
              </Button>
            </Grid>
          </Grid>
        </Box>
      </Paper>

      {/* Recent batch jobs */}
      {recentJobs.length > 0 && (
        <Paper sx={{ p: 2, mb: 3 }}>
          <Typography variant="subtitle2" color="text.secondary" mb={1}>Recent Batch Jobs</Typography>
          <List dense disablePadding>
            {recentJobs.slice(0, 6).map((job) => (
              <ListItem key={job.id} disableGutters divider sx={{ py: 0.5 }}>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Chip label={job.jobType} size="small" variant="outlined" sx={{ fontSize: 10, height: 18 }} />
                      <Typography variant="caption">
                        {new Date(job.startDate).toLocaleDateString('en-IN')} → {new Date(job.endDate).toLocaleDateString('en-IN')}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">· {job.triggeredBy}</Typography>
                    </Box>
                  }
                  secondary={job.errorMsg || new Date(job.startedAt).toLocaleString('en-IN')}
                  secondaryTypographyProps={{ fontSize: 11 }}
                />
                <ListItemSecondaryAction><JobStatusChip status={job.status} /></ListItemSecondaryAction>
              </ListItem>
            ))}
          </List>
        </Paper>
      )}

      {/* Generated reports */}
      <Paper sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography variant="subtitle1" fontWeight={600}>Generated Reports</Typography>
          <Button size="small" startIcon={<SyncIcon />} onClick={() => dispatch(fetchReports())}>Refresh</Button>
        </Box>
        <Divider sx={{ mb: 1 }} />
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress /></Box>
        ) : reports.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>No reports yet.</Typography>
        ) : (
          <List dense>
            {reports.map((r) => (
              <ListItem key={r.id} divider>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2" fontWeight={500}>
                        {r.state?.name || r.stateId} — {r.reportType.charAt(0).toUpperCase() + r.reportType.slice(1)}
                      </Typography>
                      <Chip label={r.fileType.toUpperCase()} size="small"
                        color={r.fileType === 'pdf' ? 'error' : 'success'}
                        sx={{ fontSize: 10, height: 18 }} />
                    </Box>
                  }
                  secondary={`${new Date(r.startDate).toLocaleDateString('en-IN')} → ${new Date(r.endDate).toLocaleDateString('en-IN')} · ${new Date(r.generatedAt).toLocaleString('en-IN')}`}
                  secondaryTypographyProps={{ fontSize: 11 }}
                />
                <ListItemSecondaryAction>
                  <Tooltip title={isRunning ? 'Batch in progress — please wait' : 'Download'}>
                    <span>
                      <IconButton edge="end" disabled={isRunning} onClick={() => downloadReport(r.id)}>
                        <DownloadIcon color={isRunning ? 'disabled' : 'primary'} />
                      </IconButton>
                    </span>
                  </Tooltip>
                </ListItemSecondaryAction>
              </ListItem>
            ))}
          </List>
        )}
      </Paper>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </Box>
  );
}
