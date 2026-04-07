import React, { useEffect, useState } from 'react';
import { Box, Grid, Card, CardContent, Typography, Paper, CircularProgress, Tooltip } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import TableChartIcon from '@mui/icons-material/TableChart';
import AssessmentIcon from '@mui/icons-material/Assessment';
import BarChartIcon from '@mui/icons-material/BarChart';
import ScienceIcon from '@mui/icons-material/Science';
import CoronavirusIcon from '@mui/icons-material/Coronavirus';
import PercentIcon from '@mui/icons-material/Percent';
import LocationCityIcon from '@mui/icons-material/LocationCity';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend, ResponsiveContainer } from 'recharts';
import { getStates } from '../services/masterService';
import { getDashboard, getTrends, getDistrictCompare } from '../services/analyticsService';
import apiClient from '../services/apiClient';
import TelanganaMap from '../components/TelanganaMap';

// ── quick-nav modules ─────────────────────────────────────────────────────────

const MODULES = [
  { label: 'Data Entry',  desc: 'Record daily test data',          icon: <AddCircleOutlineIcon sx={{ fontSize: 32 }} />, path: '/data-entry', color: '#10b981' },
  { label: 'View Data',   desc: 'Browse and manage entries',        icon: <TableChartIcon sx={{ fontSize: 32 }} />,       path: '/data',       color: '#3b82f6' },
  { label: 'Reports',     desc: 'Generate reports',                 icon: <AssessmentIcon sx={{ fontSize: 32 }} />,       path: '/reports',    color: '#f59e0b' },
  { label: 'Analytics',   desc: 'Charts and comparisons',           icon: <BarChartIcon sx={{ fontSize: 32 }} />,         path: '/analytics',  color: '#8b5cf6' },
];

// ── helpers ───────────────────────────────────────────────────────────────────

function toISO(d) { return d.toISOString().split('T')[0]; }

function rateColor(rate) {
  if (rate === null || rate === undefined) return '#f1f5f9';
  if (rate === 0) return '#f1f5f9';
  if (rate < 2)  return '#bbf7d0';
  if (rate < 5)  return '#86efac';
  if (rate < 10) return '#fde68a';
  if (rate < 15) return '#fca5a5';
  return '#f87171';
}

function rateTextColor(rate) {
  if (!rate) return '#94a3b8';
  if (rate < 5) return '#166534';
  if (rate < 10) return '#92400e';
  return '#991b1b';
}

const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAYS_SHORT   = ['Su','Mo','Tu','We','Th','Fr','Sa'];

// ── 3-month calendar heatmap ──────────────────────────────────────────────────

function MonthCalendar({ year, month, rateMap, holidays }) {
  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];

  // Empty cells before first day
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <Box>
      <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" mb={0.5} textAlign="center">
        {MONTHS_SHORT[month]} {year}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
        {DAYS_SHORT.map((d) => (
          <Box key={d} sx={{ textAlign: 'center', fontSize: 9, color: '#94a3b8', fontWeight: 600, pb: 0.3 }}>{d}</Box>
        ))}
        {cells.map((day, i) => {
          if (!day) return <Box key={`e${i}`} />;
          const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const rate    = rateMap[dateKey];
          const isHoliday = holidays?.includes(dateKey);
          const isSunday  = new Date(year, month, day).getDay() === 0;
          const bg = isHoliday || isSunday ? '#e0f2fe' : rateColor(rate);
          const textCol = isHoliday || isSunday ? '#0369a1' : rateTextColor(rate);

          return (
            <Tooltip
              key={dateKey}
              title={
                isHoliday ? `Holiday · ${dateKey}` :
                isSunday  ? `Sunday · ${dateKey}` :
                rate !== undefined ? `${dateKey}: ${rate}% positivity` :
                `${dateKey}: no data`
              }
              arrow
            >
              <Box sx={{
                bgcolor: bg, borderRadius: '3px', textAlign: 'center',
                fontSize: 9, fontWeight: rate ? 600 : 400,
                color: textCol, py: '3px', cursor: 'default',
                border: isHoliday ? '1px solid #7dd3fc' : isSunday ? '1px solid #bae6fd' : '1px solid transparent',
              }}>
                {day}
              </Box>
            </Tooltip>
          );
        })}
      </Box>
    </Box>
  );
}

// ── Telangana public holidays (static list — no external API needed) ──────────

function getTelanganaHolidays(year) {
  // Fixed holidays + approximate moveable ones for Telangana
  return [
    `${year}-01-01`, // New Year
    `${year}-01-14`, // Sankranti
    `${year}-01-26`, // Republic Day
    `${year}-04-02`, // Ugadi (approx)
    `${year}-04-14`, // Ambedkar Jayanti
    `${year}-05-01`, // Labour Day
    `${year}-06-07`, // Bonalu (approx)
    `${year}-08-15`, // Independence Day
    `${year}-08-26`, // Ganesh Chaturthi (approx)
    `${year}-10-02`, // Gandhi Jayanti
    `${year}-10-12`, // Dussehra (approx)
    `${year}-10-20`, // Diwali (approx)
    `${year}-11-01`, // Telangana Formation Day
    `${year}-12-25`, // Christmas
  ];
}

// ── main dashboard ────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate = useNavigate();
  const [kpis, setKpis]         = useState(null);
  const [trends, setTrends]     = useState([]);
  const [rateMap, setRateMap]   = useState({});
  const [loading, setLoading]   = useState(false);
  const [stateId, setStateId]   = useState(null);

  // Map state
  const [mapPeriod, setMapPeriod]       = useState('today');
  const [districtRates, setDistrictRates] = useState({});
  const [mapLoading, setMapLoading]     = useState(false);

  useEffect(() => {
    getStates().then(async (states) => {
      if (!states.length) return;
      const state = states[0];
      setStateId(state.id);
      setLoading(true);

      const end   = new Date();
      const start = new Date(); start.setDate(end.getDate() - 89);

      try {
        const [kpiData, trendData] = await Promise.all([
          getDashboard(state.id),
          apiClient.get(`/analytics/trends/${state.id}`, {
            params: { startDate: toISO(start), endDate: toISO(end) },
          }).then((r) => r.data),
        ]);
        setKpis(kpiData);
        setTrends(trendData.slice(-30));

        const map = {};
        for (const t of trendData) {
          map[t.date] = t.totalSample > 0
            ? Math.round((t.totalPositive / t.totalSample) * 10000) / 100
            : 0;
        }
        setRateMap(map);
      } catch (_) {}
      finally { setLoading(false); }
    }).catch(() => {});
  }, []);

  // Load district rates for map when period or stateId changes
  useEffect(() => {
    if (!stateId) return;
    setMapLoading(true);
    getDistrictCompare(stateId)
      .then((data) => {
        const rates = {};
        for (const d of data) {
          rates[d.districtName] = d.positivityRate;
        }
        setDistrictRates(rates);
      })
      .catch(() => {})
      .finally(() => setMapLoading(false));
  }, [stateId, mapPeriod]);
  const today = new Date();
  const calMonths = [-1, 0, 1].map((offset) => {
    const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const holidays = getTelanganaHolidays(today.getFullYear());

  return (
    <Box>
      {/* Quick nav */}
      <Grid container spacing={2} mb={3}>
        {MODULES.map((m) => (
          <Grid item xs={6} sm={3} key={m.path}>
            <Card sx={{ height: '100%', cursor: 'pointer' }} onClick={() => navigate(m.path)}>
              <CardContent sx={{ textAlign: 'center', py: 2 }}>
                <Box sx={{ color: m.color, mb: 0.5 }}>{m.icon}</Box>
                <Typography variant="subtitle2" fontWeight={600}>{m.label}</Typography>
                <Typography variant="caption" color="text.secondary">{m.desc}</Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {loading && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>}

      {!loading && kpis && (
        <>
          {/* KPI cards */}
          <Grid container spacing={2} mb={3}>
            {[
              { label: 'Total Samples (30d)',    value: kpis.totalSamples?.toLocaleString(),    color: '#3b82f6', icon: <ScienceIcon /> },
              { label: 'Total Positive (30d)',   value: kpis.totalPositives?.toLocaleString(),  color: '#ef4444', icon: <CoronavirusIcon /> },
              { label: 'Positivity Rate (30d)',  value: `${kpis.positivityRate}%`,              color: '#f59e0b', icon: <PercentIcon /> },
              { label: 'Districts Reporting',    value: kpis.totalDistrictsReporting,           color: '#10b981', icon: <LocationCityIcon /> },
            ].map((k) => (
              <Grid item xs={6} sm={3} key={k.label}>
                <Paper sx={{ p: 2, borderLeft: `4px solid ${k.color}` }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" display="block">{k.label}</Typography>
                      <Typography variant="h5" fontWeight={700} color={k.color}>{k.value ?? '—'}</Typography>
                    </Box>
                    <Box sx={{ color: k.color, opacity: 0.25, fontSize: 36 }}>{k.icon}</Box>
                  </Box>
                </Paper>
              </Grid>
            ))}
          </Grid>

          {/* Trend chart + Map */}
          <Grid container spacing={2} mb={3}>
            <Grid item xs={12} md={7}>
              <Paper sx={{ p: 2 }}>
                <Typography variant="subtitle2" color="text.secondary" mb={1}>30-Day Trend</Typography>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={trends} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <RTooltip />
                    <Legend />
                    <Line type="monotone" dataKey="totalSample"   name="Samples"  stroke="#3b82f6" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="totalPositive" name="Positive" stroke="#ef4444" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>
            <Grid item xs={12} md={5}>
              <Paper sx={{ p: 2 }}>
                <TelanganaMap
                  districtRates={districtRates}
                  loading={mapLoading}
                  showDatePicker={false}
                />
              </Paper>
            </Grid>
          </Grid>
        </>
      )}

      {/* 3-month calendar heatmap */}
      <Paper sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
          <Typography variant="subtitle2" color="text.secondary">Positivity Rate Calendar</Typography>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            {[
              { bg: '#bbf7d0', label: '<2%' },
              { bg: '#86efac', label: '2–5%' },
              { bg: '#fde68a', label: '5–10%' },
              { bg: '#fca5a5', label: '10–15%' },
              { bg: '#f87171', label: '>15%' },
              { bg: '#e0f2fe', label: 'Holiday/Sun' },
            ].map((l) => (
              <Box key={l.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                <Box sx={{ width: 10, height: 10, bgcolor: l.bg, borderRadius: '2px' }} />
                <Typography variant="caption" color="text.secondary" fontSize={10}>{l.label}</Typography>
              </Box>
            ))}
          </Box>
        </Box>
        <Grid container spacing={3}>
          {calMonths.map(({ year, month }) => (
            <Grid item xs={12} sm={4} key={`${year}-${month}`}>
              <MonthCalendar year={year} month={month} rateMap={rateMap} holidays={holidays} />
            </Grid>
          ))}
        </Grid>
      </Paper>
    </Box>
  );
}
