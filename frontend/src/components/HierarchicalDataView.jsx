import React, { useState, useMemo, useCallback } from 'react';
import {
  Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper, IconButton, Typography, Chip, Tooltip, Checkbox, Button, Collapse,
} from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import DateRangeIcon from '@mui/icons-material/DateRange';
import EventNoteIcon from '@mui/icons-material/EventNote';

// ── helpers ───────────────────────────────────────────────────────────────────

function getWeekNumber(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1);
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function getWeekLabel(dateStr) {
  const d = new Date(dateStr);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (dt) => dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  return `${fmt(monday)} – ${fmt(sunday)}`;
}

function sumRows(rows) {
  return rows.reduce(
    (acc, r) => ({
      govtRtpcrSample: acc.govtRtpcrSample + (r.govtRtpcrSample || 0),
      privateRtpcrSample: acc.privateRtpcrSample + (r.privateRtpcrSample || 0),
      ratSample: acc.ratSample + (r.ratSample || 0),
      totalSample: acc.totalSample + (r.totalSample || 0),
      govtRtpcrPositive: acc.govtRtpcrPositive + (r.govtRtpcrPositive || 0),
      privateRtpcrPositive: acc.privateRtpcrPositive + (r.privateRtpcrPositive || 0),
      ratPositive: acc.ratPositive + (r.ratPositive || 0),
      totalPositive: acc.totalPositive + (r.totalPositive || 0),
    }),
    { govtRtpcrSample: 0, privateRtpcrSample: 0, ratSample: 0, totalSample: 0,
      govtRtpcrPositive: 0, privateRtpcrPositive: 0, ratPositive: 0, totalPositive: 0 }
  );
}

function calcRate(totals) {
  return totals.totalSample > 0
    ? Math.round((totals.totalPositive / totals.totalSample) * 10000) / 100
    : 0;
}

function buildTree(records) {
  const tree = {};
  for (const r of records) {
    const d = new Date(r.entryDate);
    const year = d.getFullYear();
    const month = d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    const week = `W${getWeekNumber(r.entryDate)} · ${getWeekLabel(r.entryDate)}`;
    if (!tree[year]) tree[year] = {};
    if (!tree[year][month]) tree[year][month] = {};
    if (!tree[year][month][week]) tree[year][month][week] = [];
    tree[year][month][week].push(r);
  }
  return tree;
}

// ── style constants ───────────────────────────────────────────────────────────

const HEADER_BG = '#f1f5f9';
const YEAR_BG   = '#0f172a';
const MONTH_BG  = '#1e3a5f';
const WEEK_BG   = '#e8f5e9';

// ── shared data cells ─────────────────────────────────────────────────────────

function SummaryDataCells({ totals, rate }) {
  return (
    <>
      <TableCell align="right" sx={{ fontSize: 12 }}>{totals.govtRtpcrSample}</TableCell>
      <TableCell align="right" sx={{ fontSize: 12 }}>{totals.privateRtpcrSample}</TableCell>
      <TableCell align="right" sx={{ fontSize: 12 }}>{totals.ratSample}</TableCell>
      <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12 }}>{totals.totalSample}</TableCell>
      <TableCell align="right" sx={{ fontSize: 12 }}>{totals.govtRtpcrPositive}</TableCell>
      <TableCell align="right" sx={{ fontSize: 12 }}>{totals.privateRtpcrPositive}</TableCell>
      <TableCell align="right" sx={{ fontSize: 12 }}>{totals.ratPositive}</TableCell>
      <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12 }}>{totals.totalPositive}</TableCell>
      <TableCell align="right">
        <Chip
          label={`${rate}%`} size="small"
          sx={{
            fontSize: 11, fontWeight: 600,
            bgcolor: rate >= 10 ? '#fee2e2' : rate >= 5 ? '#fef9c3' : '#dcfce7',
            color:   rate >= 10 ? '#dc2626' : rate >= 5 ? '#ca8a04' : '#16a34a',
          }}
        />
      </TableCell>
    </>
  );
}

// ── day row ───────────────────────────────────────────────────────────────────

function DayRow({ record, selected, onToggle, onEdit, onDeleteSingle }) {
  const rate = calcRate(record);
  return (
    <TableRow
      hover
      selected={selected}
      sx={{
        '&:hover': { bgcolor: '#f8fafc' },
        '&.Mui-selected': { bgcolor: '#eff6ff' },
        '&.Mui-selected:hover': { bgcolor: '#dbeafe' },
      }}
    >
      {/* Checkbox */}
      <TableCell padding="checkbox" sx={{ pl: 6 }}>
        <Checkbox
          size="small"
          checked={selected}
          onChange={() => onToggle(record.id)}
          onClick={(e) => e.stopPropagation()}
        />
      </TableCell>

      {/* Date */}
      <TableCell sx={{ fontSize: 12 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <CalendarTodayIcon sx={{ fontSize: 12, color: '#94a3b8' }} />
          {new Date(record.entryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
        </Box>
      </TableCell>

      {/* District */}
      <TableCell sx={{ fontSize: 12, fontWeight: 500 }}>{record.districtName}</TableCell>

      {/* Data */}
      <SummaryDataCells totals={record} rate={rate} />

      {/* Actions — edit (single only) + delete (single) */}
      <TableCell>
        <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
          <Tooltip title="Edit this entry">
            <Button
              size="small" variant="outlined" color="primary"
              startIcon={<EditIcon sx={{ fontSize: 13 }} />}
              onClick={() => onEdit(record)}
              sx={{ fontSize: 11, py: 0.25, px: 1, minWidth: 0, borderRadius: 5, textTransform: 'none' }}
            >
              Edit
            </Button>
          </Tooltip>
          <Tooltip title="Delete this entry">
            <Button
              size="small" variant="outlined" color="error"
              startIcon={<DeleteIcon sx={{ fontSize: 13 }} />}
              onClick={() => onDeleteSingle(record)}
              sx={{ fontSize: 11, py: 0.25, px: 1, minWidth: 0, borderRadius: 5, textTransform: 'none' }}
            >
              Del
            </Button>
          </Tooltip>
        </Box>
      </TableCell>
    </TableRow>
  );
}

// ── week section ──────────────────────────────────────────────────────────────

function WeekSection({ weekLabel, records, selectedIds, onToggle, onEdit, onDeleteSingle }) {
  const [open, setOpen] = useState(false);
  const totals = sumRows(records);
  const rate = calcRate(totals);

  return (
    <>
      <TableRow
        sx={{ bgcolor: WEEK_BG, cursor: 'pointer', '&:hover': { filter: 'brightness(0.97)' } }}
        onClick={() => setOpen((p) => !p)}
      >
        <TableCell sx={{ pl: 5 }}>
          <IconButton size="small">
            {open ? <KeyboardArrowDownIcon fontSize="small" /> : <KeyboardArrowRightIcon fontSize="small" />}
          </IconButton>
        </TableCell>
        <TableCell colSpan={2} sx={{ fontSize: 12, fontWeight: 600, color: '#166534' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <DateRangeIcon sx={{ fontSize: 13 }} />
            {weekLabel}
            <Chip label={`${records.length} entries`} size="small" sx={{ ml: 1, fontSize: 10, height: 18 }} />
          </Box>
        </TableCell>
        <SummaryDataCells totals={totals} rate={rate} />
        <TableCell />
      </TableRow>
      {open && records.map((r) => (
        <DayRow
          key={r.id} record={r}
          selected={selectedIds.has(r.id)}
          onToggle={onToggle} onEdit={onEdit} onDeleteSingle={onDeleteSingle}
        />
      ))}
    </>
  );
}

// ── month section ─────────────────────────────────────────────────────────────

function MonthSection({ monthLabel, weeks, selectedIds, onToggle, onEdit, onDeleteSingle }) {
  const [open, setOpen] = useState(false);
  const allRecords = Object.values(weeks).flat();
  const totals = sumRows(allRecords);
  const rate = calcRate(totals);

  return (
    <>
      <TableRow
        sx={{ bgcolor: MONTH_BG, cursor: 'pointer', '&:hover': { filter: 'brightness(1.1)' } }}
        onClick={() => setOpen((p) => !p)}
      >
        <TableCell sx={{ pl: 3 }}>
          <IconButton size="small" sx={{ color: '#fff' }}>
            {open ? <KeyboardArrowDownIcon fontSize="small" /> : <KeyboardArrowRightIcon fontSize="small" />}
          </IconButton>
        </TableCell>
        <TableCell colSpan={2} sx={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <EventNoteIcon sx={{ fontSize: 14 }} />
            {monthLabel}
            <Chip label={`${Object.keys(weeks).length} weeks`} size="small"
              sx={{ ml: 1, fontSize: 10, height: 18, bgcolor: 'rgba(255,255,255,0.2)', color: '#fff' }} />
          </Box>
        </TableCell>
        <SummaryDataCells totals={totals} rate={rate} />
        <TableCell />
      </TableRow>
      {open && Object.entries(weeks).map(([weekLabel, records]) => (
        <WeekSection
          key={weekLabel} weekLabel={weekLabel} records={records}
          selectedIds={selectedIds} onToggle={onToggle} onEdit={onEdit} onDeleteSingle={onDeleteSingle}
        />
      ))}
    </>
  );
}

// ── year section ──────────────────────────────────────────────────────────────

function YearSection({ year, months, selectedIds, onToggle, onEdit, onDeleteSingle }) {
  const [open, setOpen] = useState(true);
  const allRecords = Object.values(months).flatMap((w) => Object.values(w).flat());
  const totals = sumRows(allRecords);
  const rate = calcRate(totals);

  return (
    <>
      <TableRow
        sx={{ bgcolor: YEAR_BG, cursor: 'pointer', '&:hover': { filter: 'brightness(1.15)' } }}
        onClick={() => setOpen((p) => !p)}
      >
        <TableCell>
          <IconButton size="small" sx={{ color: '#fff' }}>
            {open ? <KeyboardArrowDownIcon /> : <KeyboardArrowRightIcon />}
          </IconButton>
        </TableCell>
        <TableCell colSpan={2} sx={{ fontSize: 14, fontWeight: 700, color: '#10b981' }}>
          {year}
          <Chip label={`${allRecords.length} records`} size="small"
            sx={{ ml: 1.5, fontSize: 10, height: 18, bgcolor: 'rgba(16,185,129,0.2)', color: '#10b981' }} />
        </TableCell>
        <SummaryDataCells totals={totals} rate={rate} />
        <TableCell />
      </TableRow>
      {open && Object.entries(months).map(([monthLabel, weeks]) => (
        <MonthSection
          key={monthLabel} monthLabel={monthLabel} weeks={weeks}
          selectedIds={selectedIds} onToggle={onToggle} onEdit={onEdit} onDeleteSingle={onDeleteSingle}
        />
      ))}
    </>
  );
}

// ── main component ────────────────────────────────────────────────────────────

export default function HierarchicalDataView({ records, onEdit, onDelete }) {
  const tree = useMemo(() => buildTree(records), [records]);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const handleToggle = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const handleDeleteSingle = useCallback((record) => {
    setSelectedIds(new Set());
    onDelete([record]);
  }, [onDelete]);

  const handleDeleteSelected = useCallback(() => {
    const toDelete = records.filter((r) => selectedIds.has(r.id));
    setSelectedIds(new Set());
    onDelete(toDelete);
  }, [records, selectedIds, onDelete]);

  const handleSelectAll = () => {
    if (selectedIds.size === records.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(records.map((r) => r.id)));
    }
  };

  if (!records.length) {
    return (
      <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
        <Typography variant="body2">No records found. Adjust filters or add data.</Typography>
      </Box>
    );
  }

  return (
    <Box>
      {/* Multi-delete action bar */}
      <Collapse in={selectedIds.size > 0}>
        <Box sx={{
          display: 'flex', alignItems: 'center', gap: 2, px: 2, py: 1, mb: 1,
          bgcolor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 2,
        }}>
          <Typography variant="body2" color="error.main" fontWeight={600}>
            {selectedIds.size} row{selectedIds.size > 1 ? 's' : ''} selected
          </Typography>
          <Button
            variant="contained" color="error" size="small"
            startIcon={<DeleteSweepIcon />}
            onClick={handleDeleteSelected}
            sx={{ borderRadius: 5, textTransform: 'none', fontSize: 12 }}
          >
            Delete {selectedIds.size} selected
          </Button>
          <Button
            variant="text" size="small" color="inherit"
            onClick={() => setSelectedIds(new Set())}
            sx={{ fontSize: 12, textTransform: 'none' }}
          >
            Clear selection
          </Button>
        </Box>
      </Collapse>

      <TableContainer component={Paper} sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {/* Select-all checkbox */}
              <TableCell padding="checkbox" sx={{ bgcolor: HEADER_BG }}>
                <Tooltip title={selectedIds.size === records.length ? 'Deselect all' : 'Select all'}>
                  <Checkbox
                    size="small"
                    indeterminate={selectedIds.size > 0 && selectedIds.size < records.length}
                    checked={selectedIds.size === records.length && records.length > 0}
                    onChange={handleSelectAll}
                  />
                </Tooltip>
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: 12, bgcolor: HEADER_BG }}>Date</TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: 12, bgcolor: HEADER_BG }}>District</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#eff6ff', color: '#1d4ed8' }}>Govt RTPCR</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#eff6ff', color: '#1d4ed8' }}>Pvt RTPCR</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#eff6ff', color: '#1d4ed8' }}>RAT</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#dbeafe', color: '#1e40af' }}>Total Samples</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#fff1f2', color: '#be123c' }}>Govt RTPCR +ve</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#fff1f2', color: '#be123c' }}>Pvt RTPCR +ve</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#fff1f2', color: '#be123c' }}>RAT +ve</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#ffe4e6', color: '#9f1239' }}>Total +ve</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#fefce8', color: '#854d0e' }}>Rate %</TableCell>
              <TableCell sx={{ bgcolor: HEADER_BG, width: 130 }}>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {Object.entries(tree)
              .sort(([a], [b]) => Number(b) - Number(a))
              .map(([year, months]) => (
                <YearSection
                  key={year} year={year} months={months}
                  selectedIds={selectedIds} onToggle={handleToggle}
                  onEdit={onEdit} onDeleteSingle={handleDeleteSingle}
                />
              ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}
