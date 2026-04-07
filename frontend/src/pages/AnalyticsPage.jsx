import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Box, Grid, FormControl, InputLabel, Select, MenuItem, Paper,
  CircularProgress, Tabs, Tab, Typography, TextField, Button, Divider,
} from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import ScienceIcon from '@mui/icons-material/Science';
import CoronavirusIcon from '@mui/icons-material/Coronavirus';
import PercentIcon from '@mui/icons-material/Percent';
import LocationCityIcon from '@mui/icons-material/LocationCity';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import KpiCard from '../components/KpiCard';
import TrendChart from '../components/TrendChart';
import SamplePieChart from '../components/SamplePieChart';
import DistrictBarChart from '../components/DistrictBarChart';
import TelanganaMap from '../components/TelanganaMap';
import { getStates, getDistricts } from '../services/masterService';
import { getPeriodStats, getTrends, getDistrictCompare } from '../services/analyticsService';
import apiClient from '../services/apiClient';

// ── period tab definitions ────────────────────────────────────────────────────

const PERIODS = [
  { key: 'this_year',       label: 'This Year' },
  { key: 'this_month',      label: 'This Month' },
  { key: 'this_week',       label: 'This Week' },
  { key: 'today',           label: 'Today' },
  { key: 'last_year_day',   label: 'Last Year · Today' },
  { key: 'last_year_week',  label: 'Last Year · This Week' },
  { key: 'last_year_month', label: 'Last Year · This Month' },
];

// ── helpers ───────────────────────────────────────────────────────────────────

function RateChip({ value }) {
  const color = value >= 10 ? '#dc2626' : value >= 5 ? '#ca8a04' : '#16a34a';
  const bg    = value >= 10 ? '#fee2e2' : value >= 5 ? '#fef9c3' : '#dcfce7';
  return (
    <Box component="span" sx={{ bgcolor: bg, color, borderRadius: 5, px: 1, py: 0.25, fontSize: 12, fontWeight: 700 }}>
      {value}%
    </Box>
  );
}

function defaultTrendRange() {
  const end   = new Date().toISOString().split('T')[0];
  const start = new Date();
  start.setDate(start.getDate() - 29);
  return { start: start.toISOString().split('T')[0], end };
}

// ── PDF export ────────────────────────────────────────────────────────────────

function exportAnalyticsPdf({ stateName, periodLabel, periodStats, trends, districtData, trendRange }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const now = new Date().toLocaleString('en-IN');

  // Title
  doc.setFontSize(16);
  doc.setTextColor('#0f172a');
  doc.text('COVID-19 Analytics Report', 14, 18);
  doc.setFontSize(10);
  doc.setTextColor('#64748b');
  doc.text(`State: ${stateName}   |   Period: ${periodLabel}   |   Generated: ${now}`, 14, 25);

  let y = 32;

  // KPI summary table
  doc.setFontSize(11);
  doc.setTextColor('#0f172a');
  doc.text('Summary', 14, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    head: [['Metric', 'Value']],
    body: [
      ['Total Samples',        periodStats.totalSamples?.toLocaleString() ?? 0],
      ['Total Positive',       periodStats.totalPositives?.toLocaleString() ?? 0],
      ['Positivity Rate',      `${periodStats.positivityRate}%`],
      ['Districts Reporting',  periodStats.totalDistrictsReporting ?? 0],
      ['Govt RTPCR Samples',   periodStats.govtRtpcrSample?.toLocaleString() ?? 0],
      ['Pvt RTPCR Samples',    periodStats.privateRtpcrSample?.toLocaleString() ?? 0],
      ['RAT Samples',          periodStats.ratSample?.toLocaleString() ?? 0],
      ['Govt RTPCR Positive',  periodStats.govtRtpcrPositive?.toLocaleString() ?? 0],
      ['Pvt RTPCR Positive',   periodStats.privateRtpcrPositive?.toLocaleString() ?? 0],
      ['RAT Positive',         periodStats.ratPositive?.toLocaleString() ?? 0],
    ],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [16, 185, 129] },
    columnStyles: { 1: { halign: 'right' } },
    margin: { left: 14, right: 14 },
  });

  y = doc.lastAutoTable.finalY + 8;

  // Trend table
  if (trends.length) {
    doc.setFontSize(11);
    doc.text(`Daily Trend  (${trendRange.start} → ${trendRange.end})`, 14, y);
    y += 3;
    autoTable(doc, {
      startY: y,
      head: [['Date', 'Total Samples', 'Total Positive']],
      body: trends.map((t) => [t.date, t.totalSample, t.totalPositive]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [59, 130, 246] },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
      margin: { left: 14, right: 14 },
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  // District comparison table
  if (districtData.length) {
    // New page if not enough space
    if (y > 220) { doc.addPage(); y = 14; }
    doc.setFontSize(11);
    doc.text('District Comparison', 14, y);
    y += 3;
    autoTable(doc, {
      startY: y,
      head: [['District', 'Total Samples', 'Total Positive', 'Rate %']],
      body: districtData.map((d) => [
        d.districtName,
        d.totalSample,
        d.totalPositive,
        `${d.positivityRate}%`,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [239, 68, 68] },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      margin: { left: 14, right: 14 },
    });
  }

  doc.save(`analytics_${stateName}_${periodLabel.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}.pdf`);
}

// ── main component ────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const [states, setStates]             = useState([]);
  const [stateId, setStateId]           = useState('');
  const [districts, setDistricts]       = useState([]);
  const [districtId, setDistrictId]     = useState('');
  const [activePeriod, setActivePeriod] = useState('this_month');
  const [periodStats, setPeriodStats]   = useState(null);
  const [trends, setTrends]             = useState([]);
  const [districtData, setDistrictData] = useState([]);
  const [loading, setLoading]           = useState(false);
  const [exporting, setExporting]       = useState(false);

  // Map state
  const today30 = new Date(); today30.setDate(today30.getDate() - 29);
  const [mapStart, setMapStart] = useState(today30.toISOString().split('T')[0]);
  const [mapEnd,   setMapEnd]   = useState(new Date().toISOString().split('T')[0]);
  const [mapRates, setMapRates] = useState({});
  const [mapLoading, setMapLoading] = useState(false);

  const def = defaultTrendRange();
  const [trendStart, setTrendStart] = useState(def.start);
  const [trendEnd,   setTrendEnd]   = useState(def.end);

  // Auto-select state if only one
  useEffect(() => {
    getStates().then((list) => {
      setStates(list);
      if (list.length === 1) setStateId(list[0].id);
    }).catch(() => {});
  }, []);

  // Load districts when state changes
  useEffect(() => {
    if (!stateId) { setDistricts([]); setDistrictId(''); return; }
    getDistricts(stateId).then(setDistricts).catch(() => setDistricts([]));
    setDistrictId('');
  }, [stateId]);

  const loadAnalytics = useCallback(() => {
    if (!stateId) return;
    setLoading(true);
    Promise.all([
      getPeriodStats(stateId, activePeriod, districtId || undefined),
      getTrends(stateId, trendStart, trendEnd, districtId || undefined),
      getDistrictCompare(stateId, districtId || undefined),
    ])
      .then(([ps, t, d]) => { setPeriodStats(ps); setTrends(t); setDistrictData(d); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [stateId, activePeriod, trendStart, trendEnd, districtId]);

  useEffect(() => { loadAnalytics(); }, [loadAnalytics]);

  // Load district rates for map whenever stateId or map date range changes
  useEffect(() => {
    if (!stateId) return;
    setMapLoading(true);
    apiClient.get(`/analytics/district-compare/${stateId}`)
      .then((res) => {
        const rates = {};
        for (const d of (res.data || [])) {
          rates[d.districtName] = d.positivityRate;
        }
        setMapRates(rates);
      })
      .catch(() => {})
      .finally(() => setMapLoading(false));
  }, [stateId, mapStart, mapEnd]);

  const selectedState    = states.find((s) => s.id === stateId);
  const selectedDistrict = districts.find((d) => d.id === districtId);
  const periodLabel      = PERIODS.find((p) => p.key === activePeriod)?.label ?? '';

  const handleExportPdf = () => {
    if (!periodStats) return;
    setExporting(true);
    try {
      exportAnalyticsPdf({
        stateName: selectedState?.name ?? 'Unknown',
        periodLabel,
        periodStats,
        trends,
        districtData,
        trendRange: { start: trendStart, end: trendEnd },
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Box>
      {/* Header: state + period tabs + export */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={3} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>State</InputLabel>
              <Select value={stateId} label="State" onChange={(e) => setStateId(e.target.value)}>
                {states.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={3} md={2}>
            <FormControl fullWidth size="small" disabled={!stateId}>
              <InputLabel>District</InputLabel>
              <Select
                value={districtId}
                label="District"
                onChange={(e) => setDistrictId(e.target.value)}
              >
                <MenuItem value="">All Districts</MenuItem>
                {districts.map((d) => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={4} md={6}>
            <Tabs
              value={activePeriod}
              onChange={(_, v) => setActivePeriod(v)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{
                minHeight: 36,
                '& .MuiTab-root': { minHeight: 36, fontSize: 12, textTransform: 'none', py: 0.5, px: 1.5 },
                '& .Mui-selected': { fontWeight: 700 },
              }}
            >
              {PERIODS.map((p) => <Tab key={p.key} value={p.key} label={p.label} />)}
            </Tabs>
          </Grid>
          <Grid item xs={12} sm={2} md={2} sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              variant="contained" color="error" size="small"
              startIcon={exporting ? <CircularProgress size={14} color="inherit" /> : <PictureAsPdfIcon />}
              onClick={handleExportPdf}
              disabled={!periodStats || exporting}
              sx={{ textTransform: 'none', borderRadius: 5, whiteSpace: 'nowrap' }}
            >
              Export PDF
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Period label */}
      {selectedState && (
        <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" color="text.secondary">{selectedState.name}</Typography>
          {selectedDistrict && (
            <><Typography variant="body2" color="text.secondary">·</Typography>
            <Typography variant="body2" color="text.secondary">{selectedDistrict.name}</Typography></>
          )}
          <Typography variant="body2" color="text.secondary">·</Typography>
          <Typography variant="body2" fontWeight={600} color="primary.main">{periodLabel}</Typography>
        </Box>
      )}

      {!stateId && (
        <Box sx={{ textAlign: 'center', py: 8, color: 'text.secondary' }}>
          <Typography variant="body2">Select a state to view analytics.</Typography>
        </Box>
      )}

      {loading && stateId && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}><CircularProgress /></Box>
      )}

      {!loading && periodStats && stateId && (
        <>
          {/* KPI cards */}
          <Grid container spacing={2} mb={2}>
            <Grid item xs={12} sm={6} md={3}>
              <KpiCard label="Total Samples" value={periodStats.totalSamples?.toLocaleString()} color="secondary.main" icon={<ScienceIcon />} />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <KpiCard label="Total Positive" value={periodStats.totalPositives?.toLocaleString()} color="error.main" icon={<CoronavirusIcon />} />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <KpiCard label="Positivity Rate" value={<RateChip value={periodStats.positivityRate} />} color="warning.main" icon={<PercentIcon />} />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <KpiCard label="Districts Reporting" value={periodStats.totalDistrictsReporting} color="primary.main" icon={<LocationCityIcon />} />
            </Grid>
          </Grid>

          {/* Sample breakdown — 3-column table per category */}
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle2" color="text.secondary" mb={1.5}>Sample Breakdown</Typography>
            <Box sx={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f1f5f9' }}>
                    <th style={{ textAlign: 'left', padding: '8px 12px', fontWeight: 700, color: '#0f172a', borderBottom: '2px solid #e2e8f0' }}>Category</th>
                    <th style={{ textAlign: 'right', padding: '8px 12px', fontWeight: 700, color: '#1d4ed8', borderBottom: '2px solid #e2e8f0' }}>Sample Count</th>
                    <th style={{ textAlign: 'right', padding: '8px 12px', fontWeight: 700, color: '#be123c', borderBottom: '2px solid #e2e8f0' }}>Positive Count</th>
                    <th style={{ textAlign: 'right', padding: '8px 12px', fontWeight: 700, color: '#854d0e', borderBottom: '2px solid #e2e8f0' }}>Positivity %</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    {
                      label: 'Govt. RTPCR',
                      sample: periodStats.govtRtpcrSample ?? 0,
                      positive: periodStats.govtRtpcrPositive ?? 0,
                      color: '#3b82f6',
                    },
                    {
                      label: 'Pvt. RTPCR',
                      sample: periodStats.privateRtpcrSample ?? 0,
                      positive: periodStats.privateRtpcrPositive ?? 0,
                      color: '#8b5cf6',
                    },
                    {
                      label: 'RAT',
                      sample: periodStats.ratSample ?? 0,
                      positive: periodStats.ratPositive ?? 0,
                      color: '#f59e0b',
                    },
                  ].map((row, i) => {
                    const rate = row.sample > 0 ? Math.round((row.positive / row.sample) * 10000) / 100 : 0;
                    const rateBg    = rate >= 10 ? '#fee2e2' : rate >= 5 ? '#fef9c3' : '#dcfce7';
                    const rateColor = rate >= 10 ? '#dc2626' : rate >= 5 ? '#ca8a04' : '#16a34a';
                    return (
                      <tr key={row.label} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 600, color: row.color, borderBottom: '1px solid #f1f5f9' }}>
                          {row.label}
                        </td>
                        <td style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 600, color: '#1d4ed8', borderBottom: '1px solid #f1f5f9' }}>
                          {row.sample.toLocaleString()}
                        </td>
                        <td style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 600, color: '#be123c', borderBottom: '1px solid #f1f5f9' }}>
                          {row.positive.toLocaleString()}
                        </td>
                        <td style={{ textAlign: 'right', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>
                          <span style={{ background: rateBg, color: rateColor, borderRadius: 12, padding: '2px 10px', fontWeight: 700, fontSize: 12 }}>
                            {rate}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {/* Totals row */}
                  <tr style={{ background: '#f1f5f9', fontWeight: 700 }}>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0f172a' }}>Total</td>
                    <td style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 700, color: '#1d4ed8' }}>
                      {(periodStats.totalSamples ?? 0).toLocaleString()}
                    </td>
                    <td style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 700, color: '#be123c' }}>
                      {(periodStats.totalPositives ?? 0).toLocaleString()}
                    </td>
                    <td style={{ textAlign: 'right', padding: '10px 12px' }}>
                      {(() => {
                        const r = periodStats.positivityRate ?? 0;
                        const bg = r >= 10 ? '#fee2e2' : r >= 5 ? '#fef9c3' : '#dcfce7';
                        const c  = r >= 10 ? '#dc2626' : r >= 5 ? '#ca8a04' : '#16a34a';
                        return <span style={{ background: bg, color: c, borderRadius: 12, padding: '2px 10px', fontWeight: 700, fontSize: 12 }}>{r}%</span>;
                      })()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </Box>
          </Paper>

          {/* Trend chart with date range pickers */}
          <Grid container spacing={2} mb={2}>
            <Grid item xs={12} md={8}>
              <Paper sx={{ p: 2 }}>
                {/* Date range controls */}
                <Box sx={{ display: 'flex', gap: 2, mb: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mr: 1 }}>Trend Range</Typography>
                  <TextField
                    label="From" type="date" size="small"
                    value={trendStart}
                    onChange={(e) => setTrendStart(e.target.value)}
                    inputProps={{ max: trendEnd }}
                    InputLabelProps={{ shrink: true }}
                    sx={{ width: 150 }}
                  />
                  <TextField
                    label="To" type="date" size="small"
                    value={trendEnd}
                    onChange={(e) => setTrendEnd(e.target.value)}
                    inputProps={{ min: trendStart, max: new Date().toISOString().split('T')[0] }}
                    InputLabelProps={{ shrink: true }}
                    sx={{ width: 150 }}
                  />
                </Box>
                <TrendChart
                  data={trends}
                  title={`Daily Trend  (${trendStart} → ${trendEnd})`}
                />
              </Paper>
            </Grid>
            <Grid item xs={12} md={4}>
              <Paper sx={{ p: 2 }}>
                <SamplePieChart data={periodStats.pieData || []} />
              </Paper>
            </Grid>
          </Grid>

          <Paper sx={{ p: 2, mb: 2 }}>
            <DistrictBarChart data={districtData} />
          </Paper>

          {/* District map with custom date range */}
          <Paper sx={{ p: 2 }}>
            <TelanganaMap
              districtRates={mapRates}
              loading={mapLoading}
              showDatePicker
              startDate={mapStart}
              endDate={mapEnd}
              onStartDateChange={(v) => setMapStart(v)}
              onEndDateChange={(v) => setMapEnd(v)}
            />
          </Paper>
        </>
      )}
    </Box>
  );
}
