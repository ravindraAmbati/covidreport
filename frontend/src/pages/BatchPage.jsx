import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Grid, Paper, Typography, Chip, IconButton, Tooltip, Button,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  FormControl, InputLabel, Select, MenuItem, Pagination, CircularProgress,
  Alert, Switch, FormControlLabel, Divider, LinearProgress,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import SyncIcon from '@mui/icons-material/Sync';
import ScheduleIcon from '@mui/icons-material/Schedule';
import PauseCircleIcon from '@mui/icons-material/PauseCircle';
import apiClient from '../services/apiClient';
import useBatchStatus from '../hooks/useBatchStatus';

// ── helpers ───────────────────────────────────────────────────────────────────

const TYPE_COLORS = {
  daily:   '#3b82f6',
  weekly:  '#8b5cf6',
  monthly: '#f59e0b',
  yearly:  '#10b981',
  catchup: '#64748b',
  custom:  '#ec4899',
};

const TYPE_LABELS = {
  daily:   'Daily',
  weekly:  'Weekly',
  monthly: 'Monthly',
  yearly:  'Yearly',
  catchup: 'Catch-up',
  custom:  'Custom',
};

function StatusChip({ status, size = 'small' }) {
  const map = {
    completed: { color: 'success', icon: <CheckCircleIcon sx={{ fontSize: 13 }} /> },
    failed:    { color: 'error',   icon: <ErrorIcon sx={{ fontSize: 13 }} /> },
    running:   { color: 'warning', icon: <SyncIcon sx={{ fontSize: 13, animation: 'spin 1s linear infinite' }} /> },
    pending:   { color: 'default', icon: <ScheduleIcon sx={{ fontSize: 13 }} /> },
  };
  const { color, icon } = map[status] || map.pending;
  return <Chip label={status} color={color} size={size} icon={icon} sx={{ fontSize: 11, height: 22, textTransform: 'capitalize' }} />;
}

function TypeChip({ type }) {
  return (
    <Chip
      label={TYPE_LABELS[type] || type}
      size="small"
      sx={{ fontSize: 11, height: 20, bgcolor: TYPE_COLORS[type] + '22', color: TYPE_COLORS[type], fontWeight: 600 }}
    />
  );
}

function fmt(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtDate(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ── Schedule card ─────────────────────────────────────────────────────────────

function ScheduleCard({ schedule, onToggle, onRun, running }) {
  const { jobType, isActive, cronExpr, description, lastJob, stats, nextRunAt } = schedule;
  const color = TYPE_COLORS[jobType] || '#64748b';

  return (
    <Paper sx={{ p: 2.5, borderLeft: `4px solid ${color}`, height: '100%' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
        <Box>
          <Typography variant="subtitle1" fontWeight={700} color={color} textTransform="capitalize">
            {TYPE_LABELS[jobType]}
          </Typography>
          <Typography variant="caption" color="text.secondary">{description}</Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <Tooltip title={isActive ? 'Deactivate schedule' : 'Activate schedule'}>
            <Switch
              size="small"
              checked={isActive}
              onChange={(e) => onToggle(jobType, e.target.checked)}
              color="primary"
            />
          </Tooltip>
          <Chip
            label={isActive ? 'Active' : 'Archived'}
            size="small"
            color={isActive ? 'success' : 'default'}
            sx={{ fontSize: 10, height: 18 }}
          />
        </Box>
      </Box>

      <Divider sx={{ my: 1 }} />

      <Grid container spacing={1} mb={1}>
        <Grid item xs={6}>
          <Typography variant="caption" color="text.secondary" display="block">Last Run</Typography>
          <Typography variant="body2" fontWeight={500} fontSize={12}>
            {lastJob ? fmt(lastJob.startedAt) : '—'}
          </Typography>
          {lastJob && <StatusChip status={lastJob.status} />}
        </Grid>
        <Grid item xs={6}>
          <Typography variant="caption" color="text.secondary" display="block">Next Run</Typography>
          <Typography variant="body2" fontWeight={500} fontSize={12}>
            {nextRunAt ? fmt(nextRunAt) : <span style={{ color: '#94a3b8' }}>Scheduled by cron</span>}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace', fontSize: 10 }}>
            {cronExpr}
          </Typography>
        </Grid>
      </Grid>

      {lastJob?.errorMsg && (
        <Alert severity="error" sx={{ py: 0, mb: 1, fontSize: 11 }}>{lastJob.errorMsg}</Alert>
      )}

      {/* Stats row */}
      <Box sx={{ display: 'flex', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
        <Chip label={`✓ ${stats.completed}`} size="small" color="success" variant="outlined" sx={{ fontSize: 10, height: 18 }} />
        <Chip label={`✗ ${stats.failed}`}    size="small" color="error"   variant="outlined" sx={{ fontSize: 10, height: 18 }} />
        {stats.running > 0 && <Chip label={`⟳ ${stats.running}`} size="small" color="warning" variant="outlined" sx={{ fontSize: 10, height: 18 }} />}
        <Chip label={`Total: ${stats.total}`} size="small" variant="outlined" sx={{ fontSize: 10, height: 18 }} />
      </Box>

      <Button
        fullWidth variant="outlined" size="small"
        startIcon={running ? <CircularProgress size={14} /> : <PlayArrowIcon />}
        disabled={!isActive || running}
        onClick={() => onRun(jobType)}
        sx={{ textTransform: 'none', fontSize: 12 }}
      >
        {running ? 'Running…' : `Run ${TYPE_LABELS[jobType]} Now`}
      </Button>
    </Paper>
  );
}

// ── main page ─────────────────────────────────────────────────────────────────

export default function BatchPage() {
  const { isRunning, runningCount, lastEvent, refresh: refreshStatus } = useBatchStatus();

  const [schedules, setSchedules]   = useState([]);
  const [schedLoading, setSchedLoading] = useState(false);
  const [runningType, setRunningType] = useState(null);

  const [history, setHistory]       = useState([]);
  const [histTotal, setHistTotal]   = useState(0);
  const [histPage, setHistPage]     = useState(1);
  const [histType, setHistType]     = useState('');
  const [histStatus, setHistStatus] = useState('');
  const [histLoading, setHistLoading] = useState(false);

  const loadSchedules = useCallback(async () => {
    setSchedLoading(true);
    try {
      const res = await apiClient.get('/batch/schedules');
      setSchedules(res.data);
    } catch (_) {} finally { setSchedLoading(false); }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistLoading(true);
    try {
      const params = { page: histPage, pageSize: 15 };
      if (histType)   params.jobType = histType;
      if (histStatus) params.status  = histStatus;
      const res = await apiClient.get('/batch/history', { params });
      setHistory(res.jobs);
      setHistTotal(res.total);
    } catch (_) {} finally { setHistLoading(false); }
  }, [histPage, histType, histStatus]);

  useEffect(() => { loadSchedules(); }, [loadSchedules]);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  // Refresh on SSE events
  useEffect(() => {
    if (lastEvent && ['job_completed', 'job_failed', 'batch_completed'].includes(lastEvent.type)) {
      loadSchedules();
      loadHistory();
      setRunningType(null);
    }
    if (lastEvent?.type === 'job_started') {
      setRunningType(lastEvent.jobType);
    }
  }, [lastEvent]);

  const handleToggle = async (jobType, isActive) => {
    try {
      await apiClient.patch(`/batch/schedules/${jobType}/toggle`, { isActive });
      loadSchedules();
    } catch (_) {}
  };

  const handleRun = async (jobType) => {
    setRunningType(jobType);
    try {
      await apiClient.post(`/batch/run/${jobType}`);
    } catch (_) { setRunningType(null); }
  };

  const totalPages = Math.ceil(histTotal / 15);

  return (
    <Box>
      {/* Running banner */}
      {isRunning && (
        <Alert severity="warning" sx={{ mb: 2 }}
          icon={<CircularProgress size={18} color="inherit" />}
        >
          {runningCount} batch job{runningCount > 1 ? 's' : ''} currently running…
          <LinearProgress sx={{ mt: 0.5, borderRadius: 1 }} />
        </Alert>
      )}

      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6" fontWeight={700}>Batch Schedule Management</Typography>
        <Button size="small" startIcon={<RefreshIcon />} onClick={() => { loadSchedules(); loadHistory(); refreshStatus(); }}>
          Refresh
        </Button>
      </Box>

      {/* Schedule cards */}
      {schedLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
      ) : (
        <Grid container spacing={2} mb={3}>
          {schedules.map((s) => (
            <Grid item xs={12} sm={6} md={3} key={s.jobType}>
              <ScheduleCard
                schedule={s}
                onToggle={handleToggle}
                onRun={handleRun}
                running={runningType === s.jobType || (isRunning && s.lastJob?.status === 'running')}
              />
            </Grid>
          ))}
        </Grid>
      )}

      {/* Job history */}
      <Paper sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="subtitle1" fontWeight={600}>Job History</Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <FormControl size="small" sx={{ minWidth: 120 }}>
              <InputLabel>Type</InputLabel>
              <Select value={histType} label="Type" onChange={(e) => { setHistType(e.target.value); setHistPage(1); }}>
                <MenuItem value="">All</MenuItem>
                {Object.entries(TYPE_LABELS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 120 }}>
              <InputLabel>Status</InputLabel>
              <Select value={histStatus} label="Status" onChange={(e) => { setHistStatus(e.target.value); setHistPage(1); }}>
                <MenuItem value="">All</MenuItem>
                <MenuItem value="completed">Completed</MenuItem>
                <MenuItem value="failed">Failed</MenuItem>
                <MenuItem value="running">Running</MenuItem>
              </Select>
            </FormControl>
          </Box>
        </Box>

        {histLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress /></Box>
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: '#f1f5f9' }}>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>ID</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Type</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Period</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Started</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Completed</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Triggered By</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 12 }}>Error</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {history.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary', fontSize: 13 }}>
                        No batch jobs found.
                      </TableCell>
                    </TableRow>
                  ) : history.map((job) => (
                    <TableRow key={job.id} hover sx={{ '&:hover': { bgcolor: '#f8fafc' } }}>
                      <TableCell sx={{ fontSize: 12, color: '#94a3b8' }}>#{job.id}</TableCell>
                      <TableCell><TypeChip type={job.jobType} /></TableCell>
                      <TableCell sx={{ fontSize: 12 }}>
                        {fmtDate(job.startDate)} → {fmtDate(job.endDate)}
                      </TableCell>
                      <TableCell><StatusChip status={job.status} /></TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{fmt(job.startedAt)}</TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{fmt(job.completedAt)}</TableCell>
                      <TableCell>
                        <Chip
                          label={job.triggeredBy}
                          size="small"
                          variant="outlined"
                          sx={{ fontSize: 10, height: 18, textTransform: 'capitalize' }}
                        />
                      </TableCell>
                      <TableCell sx={{ fontSize: 11, color: '#ef4444', maxWidth: 200 }}>
                        {job.errorMsg ? (
                          <Tooltip title={job.errorMsg}>
                            <span style={{ cursor: 'help', textDecoration: 'underline dotted' }}>
                              {job.errorMsg.slice(0, 40)}{job.errorMsg.length > 40 ? '…' : ''}
                            </span>
                          </Tooltip>
                        ) : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            {totalPages > 1 && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 2 }}>
                <Typography variant="caption" color="text.secondary">{histTotal} total jobs</Typography>
                <Pagination count={totalPages} page={histPage} color="primary" size="small"
                  onChange={(_, p) => setHistPage(p)} />
              </Box>
            )}
          </>
        )}
      </Paper>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </Box>
  );
}
