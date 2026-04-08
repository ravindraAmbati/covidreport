import React, { useState, useRef } from 'react';
import {
  Box, Paper, Typography, Button, Grid, Alert, AlertTitle,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Chip, LinearProgress, Divider, CircularProgress, Tab, Tabs,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PreviewIcon from '@mui/icons-material/Preview';
import DownloadDoneIcon from '@mui/icons-material/DownloadDone';
import ScienceIcon from '@mui/icons-material/Science';
import CoronavirusIcon from '@mui/icons-material/Coronavirus';
import apiClient from '../services/apiClient';

// ── Shared components ─────────────────────────────────────────────────────────

function DropZone({ label, hint, file, onFile, color }) {
  const inputRef = useRef();
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  };

  return (
    <Box
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current.click()}
      sx={{
        border: `2px dashed ${dragging ? color : file ? color : '#cbd5e1'}`,
        borderRadius: 2, p: 4, textAlign: 'center', cursor: 'pointer',
        bgcolor: dragging ? `${color}12` : file ? `${color}08` : '#f8fafc',
        transition: 'all 0.2s',
        '&:hover': { borderColor: color, bgcolor: `${color}08` },
      }}
    >
      <input ref={inputRef} type="file" accept=".xlsx,.xls" hidden
        onChange={(e) => onFile(e.target.files[0])} />
      <UploadFileIcon sx={{ fontSize: 40, color: file ? color : '#94a3b8', mb: 1 }} />
      <Typography variant="subtitle2" fontWeight={600} color={file ? 'text.primary' : 'text.secondary'}>
        {file ? file.name : label}
      </Typography>
      <Typography variant="caption" color="text.secondary" display="block">{hint}</Typography>
      {file && (
        <Box sx={{ mt: 1, display: 'flex', gap: 1, justifyContent: 'center' }}>
          <Chip label={`${(file.size / 1024).toFixed(1)} KB`} size="small" color="success" />
          <Button size="small" variant="text" color="error" onClick={(e) => { e.stopPropagation(); onFile(null); }}>
            Remove
          </Button>
        </Box>
      )}
    </Box>
  );
}

function StepBar({ step }) {
  const steps = ['Upload', 'Preview', 'Done'];
  return (
    <Box sx={{ display: 'flex', gap: 1, mb: 3, alignItems: 'center' }}>
      {steps.map((s, i) => {
        const active = i === step;
        const done   = i < step;
        return (
          <React.Fragment key={s}>
            <Chip
              label={s} size="small"
              color={active ? 'primary' : done ? 'success' : 'default'}
              icon={done ? <CheckCircleIcon /> : undefined}
              sx={{ fontWeight: active ? 700 : 400 }}
            />
            {i < steps.length - 1 && (
              <Box sx={{ flex: 1, height: 2, bgcolor: done ? '#10b981' : '#e2e8f0', borderRadius: 1 }} />
            )}
          </React.Fragment>
        );
      })}
    </Box>
  );
}

function RateChip({ rate }) {
  const color = rate >= 10 ? 'error' : rate >= 5 ? 'warning' : 'success';
  return <Chip label={`${rate}%`} size="small" color={color} sx={{ fontSize: 11, height: 20 }} />;
}

function SummaryCards({ preview }) {
  const cards = [
    { label: 'Total Records',       value: preview.totalRows,              color: '#0f172a' },
    { label: 'New Records',         value: preview.newRows,                color: '#10b981' },
    { label: 'Will Update',         value: preview.updateRows,             color: '#f59e0b' },
    { label: 'Unknown Districts',   value: preview.unknownDistricts.length, color: '#ef4444' },
  ];
  return (
    <Grid container spacing={2} mb={2}>
      {cards.map((c) => (
        <Grid item xs={6} sm={3} key={c.label}>
          <Paper sx={{ p: 2, textAlign: 'center', borderLeft: `4px solid ${c.color}` }}>
            <Typography variant="h5" fontWeight={700} color={c.color}>{c.value}</Typography>
            <Typography variant="caption" color="text.secondary">{c.label}</Typography>
          </Paper>
        </Grid>
      ))}
    </Grid>
  );
}

function PreviewTable({ rows, showPositives }) {
  return (
    <TableContainer sx={{ maxHeight: 380 }}>
      <Table size="small" stickyHeader>
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#f1f5f9' }}>Status</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#f1f5f9' }}>District</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#f1f5f9' }}>Date</TableCell>
            <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#eff6ff', color: '#1d4ed8' }}>Govt RTPCR</TableCell>
            <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#eff6ff', color: '#1d4ed8' }}>Pvt RTPCR</TableCell>
            <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#eff6ff', color: '#1d4ed8' }}>RAT</TableCell>
            <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#dbeafe', color: '#1e40af' }}>Total</TableCell>
            {showPositives && <>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#fff1f2', color: '#be123c' }}>+ve Govt</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#fff1f2', color: '#be123c' }}>+ve Pvt</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#fff1f2', color: '#be123c' }}>+ve RAT</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#ffe4e6', color: '#9f1239' }}>Total +ve</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#fefce8', color: '#854d0e' }}>Rate %</TableCell>
            </>}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={i} hover sx={{ '&:hover': { bgcolor: '#f8fafc' } }}>
              <TableCell>
                <Chip label={row.status} size="small"
                  color={row.status === 'new' ? 'success' : 'warning'}
                  sx={{ fontSize: 10, height: 18 }} />
              </TableCell>
              <TableCell sx={{ fontSize: 12, fontWeight: 500 }}>{row.district}</TableCell>
              <TableCell sx={{ fontSize: 12 }}>{row.date}</TableCell>
              <TableCell align="right" sx={{ fontSize: 12 }}>{row.govtRtpcrSample}</TableCell>
              <TableCell align="right" sx={{ fontSize: 12 }}>{row.privateRtpcrSample}</TableCell>
              <TableCell align="right" sx={{ fontSize: 12 }}>{row.ratSample}</TableCell>
              <TableCell align="right" sx={{ fontSize: 12, fontWeight: 600 }}>{row.totalSample}</TableCell>
              {showPositives && <>
                <TableCell align="right" sx={{ fontSize: 12 }}>{row.govtRtpcrPositive}</TableCell>
                <TableCell align="right" sx={{ fontSize: 12 }}>{row.privateRtpcrPositive}</TableCell>
                <TableCell align="right" sx={{ fontSize: 12 }}>{row.ratPositive}</TableCell>
                <TableCell align="right" sx={{ fontSize: 12, fontWeight: 600 }}>{row.totalPositive}</TableCell>
                <TableCell align="right"><RateChip rate={row.positivityRate} /></TableCell>
              </>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function DonePanel({ result, onReset }) {
  return (
    <Paper sx={{ p: 4, textAlign: 'center' }}>
      <CheckCircleIcon sx={{ fontSize: 64, color: '#10b981', mb: 2 }} />
      <Typography variant="h5" fontWeight={700} mb={1}>Import Complete</Typography>
      <Grid container spacing={2} justifyContent="center" mb={3}>
        {[
          { label: 'Imported', value: result.imported, color: '#10b981', bg: '#f0fdf4' },
          { label: 'Skipped',  value: result.skipped,  color: '#ca8a04', bg: '#fef9c3' },
          { label: 'Errors',   value: result.errors?.length || 0, color: result.errors?.length ? '#dc2626' : '#10b981', bg: result.errors?.length ? '#fef2f2' : '#f0fdf4' },
        ].map((c) => (
          <Grid item xs={4} key={c.label}>
            <Paper sx={{ p: 2, bgcolor: c.bg }}>
              <Typography variant="h4" fontWeight={700} color={c.color}>{c.value}</Typography>
              <Typography variant="caption" color="text.secondary">{c.label}</Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>
      {result.errors?.length > 0 && (
        <Alert severity="error" sx={{ mb: 2, textAlign: 'left' }}>
          <AlertTitle>Some records failed</AlertTitle>
          {result.errors.map((e, i) => <div key={i}>{e.district} | {e.date}: {e.error}</div>)}
        </Alert>
      )}
      <Button variant="contained" onClick={onReset} sx={{ textTransform: 'none' }}>
        Import Another File
      </Button>
    </Paper>
  );
}

// ── Single import flow (reused for both tabs) ─────────────────────────────────

function ImportFlow({ type, color, previewEndpoint, runEndpoint, showPositives, hint }) {
  const [file,    setFile]    = useState(null);
  const [preview, setPreview] = useState(null);
  const [result,  setResult]  = useState(null);
  const [loading, setLoading] = useState(false);
  const [step,    setStep]    = useState(0); // 0=upload, 1=preview, 2=done
  const [error,   setError]   = useState('');

  const buildFD = () => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('stateCode', 'TS');
    return fd;
  };

  const handlePreview = async () => {
    if (!file) { setError('Please select a file.'); return; }
    setError(''); setLoading(true);
    try {
      const res = await apiClient.post(previewEndpoint, buildFD(), { headers: { 'Content-Type': 'multipart/form-data' } });
      setPreview(res.data);
      setStep(1);
    } catch (err) {
      setError(err.message || 'Failed to parse file.');
    } finally { setLoading(false); }
  };

  const handleImport = async () => {
    setError(''); setLoading(true);
    try {
      const res = await apiClient.post(runEndpoint, buildFD(), { headers: { 'Content-Type': 'multipart/form-data' } });
      setResult(res.data);
      setStep(2);
    } catch (err) {
      setError(err.message || 'Import failed.');
    } finally { setLoading(false); }
  };

  const handleReset = () => {
    setFile(null); setPreview(null); setResult(null);
    setStep(0); setError('');
  };

  return (
    <Box>
      <StepBar step={step} />
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {/* Step 0: Upload */}
      {step === 0 && (
        <Paper sx={{ p: 3 }}>
          <DropZone label={`Drop ${type} Excel here`} hint={hint} file={file} onFile={setFile} color={color} />
          <Box sx={{ mt: 2 }}>
            <Button
              variant="contained" disabled={!file || loading}
              startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <PreviewIcon />}
              onClick={handlePreview} sx={{ textTransform: 'none' }}
              style={{ backgroundColor: file && !loading ? color : undefined }}
            >
              {loading ? 'Parsing…' : 'Preview Import'}
            </Button>
          </Box>
        </Paper>
      )}

      {/* Step 1: Preview */}
      {step === 1 && preview && (
        <Box>
          <SummaryCards preview={preview} />

          {preview.unknownDistricts?.length > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              <AlertTitle>Unknown districts — will be skipped</AlertTitle>
              {preview.unknownDistricts.join(', ')}
            </Alert>
          )}

          {preview.noSampleRecord?.length > 0 && (
            <Alert severity="info" sx={{ mb: 2 }}>
              <AlertTitle>No sample record found — these will be skipped</AlertTitle>
              Import samples first before importing positives for these dates.
              <Box sx={{ mt: 0.5, fontSize: 12 }}>
                {preview.noSampleRecord.map((r, i) => <span key={i}>{r.district} ({r.date}){i < preview.noSampleRecord.length - 1 ? ', ' : ''}</span>)}
              </Box>
            </Alert>
          )}

          <Paper sx={{ mb: 2 }}>
            <Box sx={{ p: 2 }}>
              <Typography variant="subtitle2" fontWeight={600}>
                Preview — first {preview.preview.length} of {preview.totalRows} records
              </Typography>
            </Box>
            <Divider />
            <PreviewTable rows={preview.preview} showPositives={showPositives} />
          </Paper>

          {loading && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}

          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button variant="outlined" onClick={handleReset} sx={{ textTransform: 'none' }}>Back</Button>
            <Button
              variant="contained" disabled={loading || preview.totalRows === 0}
              startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <DownloadDoneIcon />}
              onClick={handleImport} sx={{ textTransform: 'none' }}
              style={{ backgroundColor: !loading && preview.totalRows > 0 ? color : undefined }}
            >
              {loading ? 'Importing…' : `Import ${preview.totalRows} Records`}
            </Button>
          </Box>
        </Box>
      )}

      {/* Step 2: Done */}
      {step === 2 && result && <DonePanel result={result} onReset={handleReset} />}
    </Box>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ImportPage() {
  const [tab, setTab] = useState(0);

  return (
    <Box>
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: '1px solid #e2e8f0' }}>
          <Tab
            icon={<ScienceIcon />} iconPosition="start"
            label="Sample Counts" sx={{ textTransform: 'none', fontWeight: 600 }}
          />
          <Tab
            icon={<CoronavirusIcon />} iconPosition="start"
            label="Positive Cases" sx={{ textTransform: 'none', fontWeight: 600 }}
          />
        </Tabs>

        <Box sx={{ p: 3 }}>
          {tab === 0 && (
            <>
              <Typography variant="body2" color="text.secondary" mb={2}>
                Upload the <strong>samples</strong> Excel file. Contains Govt RTPCR, Private RTPCR, and RAT sample counts per district per day.
                Positive case counts will be preserved if the record already exists.
              </Typography>
              <ImportFlow
                type="Samples"
                color="#10b981"
                previewEndpoint="/import/samples/preview"
                runEndpoint="/import/samples/run"
                showPositives={false}
                hint="e.g. samples-Nov2020.xlsx — districts as rows, dates as columns"
              />
            </>
          )}

          {tab === 1 && (
            <>
              <Typography variant="body2" color="text.secondary" mb={2}>
                Upload the <strong>positive cases</strong> Excel file. Sample records must already exist before importing positives.
                Only existing records will be updated — no new records are created.
              </Typography>
              <ImportFlow
                type="Positives"
                color="#ef4444"
                previewEndpoint="/import/positives/preview"
                runEndpoint="/import/positives/run"
                showPositives
                hint="e.g. positives-Nov2020.xlsx — same format as samples file"
              />
            </>
          )}
        </Box>
      </Paper>
    </Box>
  );
}
