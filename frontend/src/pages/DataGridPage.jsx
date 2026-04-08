import React, { useEffect, useState, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Box, Grid, TextField, FormControl, InputLabel, Select, MenuItem,
  Typography, CircularProgress, Paper, Button, Pagination,
} from '@mui/material';
import { fetchRecords, setFilters, setPage } from '../store/dataSlice';
import { getStates, getDistricts } from '../services/masterService';
import HierarchicalDataView from '../components/HierarchicalDataView';
import ExportToolbar from '../components/ExportToolbar';
import EditRecordDialog from '../components/EditRecordDialog';
import DeleteConfirmDialog from '../components/DeleteConfirmDialog';

// Default to current month so initial load is always small
function currentMonthRange() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const last  = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const fmt   = (d) => d.toISOString().split('T')[0];
  return { startDate: fmt(first), endDate: fmt(last) };
}

const PAGE_SIZE = 500; // records per page in tree view

export default function DataGridPage() {
  const dispatch = useDispatch();
  const { records, total, page, totalPages, loading } = useSelector((s) => s.data);

  const [states,    setStates]    = useState([]);
  const [districts, setDistricts] = useState([]);

  const defaultRange = currentMonthRange();
  const [localFilters, setLocalFilters] = useState({
    stateId: '', districtId: '', search: '',
    startDate: defaultRange.startDate,
    endDate:   defaultRange.endDate,
  });

  const [editRecord,    setEditRecord]    = useState(null);
  const [deleteRecords, setDeleteRecords] = useState([]);

  useEffect(() => { getStates().then(setStates).catch(() => {}); }, []);

  useEffect(() => {
    if (localFilters.stateId) {
      getDistricts(localFilters.stateId).then(setDistricts).catch(() => setDistricts([]));
    } else {
      setDistricts([]);
    }
  }, [localFilters.stateId]);

  const load = useCallback((pg = 1) => {
    dispatch(fetchRecords({ ...localFilters, page: pg, pageSize: PAGE_SIZE }));
  }, [dispatch, localFilters]);

  useEffect(() => { load(1); }, [load]);

  const handleFilterChange = (field) => (e) => {
    const updated = { ...localFilters, [field]: e.target.value };
    if (field === 'stateId') updated.districtId = '';
    setLocalFilters(updated);
    dispatch(setFilters(updated));
    dispatch(setPage(1));
  };

  const handlePageChange = (_, newPage) => {
    dispatch(setPage(newPage));
    load(newPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <Box>
      {/* Filter toolbar */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={6} md={3}>
            <TextField
              label="Search district / state" size="small" fullWidth
              value={localFilters.search} onChange={handleFilterChange('search')}
            />
          </Grid>
          <Grid item xs={6} sm={3} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>State</InputLabel>
              <Select value={localFilters.stateId} label="State" onChange={handleFilterChange('stateId')}>
                <MenuItem value="">All</MenuItem>
                {states.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} sm={3} md={2}>
            <FormControl fullWidth size="small" disabled={!localFilters.stateId}>
              <InputLabel>District</InputLabel>
              <Select value={localFilters.districtId} label="District" onChange={handleFilterChange('districtId')}>
                <MenuItem value="">All</MenuItem>
                {districts.map((d) => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} sm={3} md={2}>
            <TextField
              label="From Date" type="date" size="small" fullWidth
              value={localFilters.startDate} onChange={handleFilterChange('startDate')}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={6} sm={3} md={2}>
            <TextField
              label="To Date" type="date" size="small" fullWidth
              value={localFilters.endDate} onChange={handleFilterChange('endDate')}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12} sm="auto">
            <ExportToolbar filters={localFilters} />
          </Grid>
        </Grid>
      </Paper>

      {/* Record count + pagination info */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
        <Typography variant="caption" color="text.secondary">
          {total.toLocaleString()} record{total !== 1 ? 's' : ''} found
          {totalPages > 1 && ` · Page ${page} of ${totalPages} (${PAGE_SIZE} per page)`}
        </Typography>
        {totalPages > 1 && (
          <Pagination
            count={totalPages} page={page} color="primary" size="small"
            onChange={handlePageChange}
          />
        )}
      </Box>

      {/* Hierarchical tree view */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}>
          <CircularProgress />
        </Box>
      ) : (
        <HierarchicalDataView
          records={records}
          onEdit={(row) => setEditRecord(row)}
          onDelete={(rows) => setDeleteRecords(rows)}
        />
      )}

      {/* Bottom pagination */}
      {!loading && totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
          <Pagination
            count={totalPages} page={page} color="primary"
            onChange={handlePageChange}
          />
        </Box>
      )}

      <EditRecordDialog
        open={!!editRecord}
        record={editRecord}
        onClose={() => { setEditRecord(null); load(page); }}
      />
      <DeleteConfirmDialog
        open={deleteRecords.length > 0}
        records={deleteRecords}
        onClose={() => setDeleteRecords([])}
      />
    </Box>
  );
}
