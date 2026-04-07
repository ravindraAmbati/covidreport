import React, { useEffect, useState, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Box, Grid, TextField, FormControl, InputLabel, Select, MenuItem,
  Typography, CircularProgress, Paper,
} from '@mui/material';
import { fetchRecords, setFilters, setPage } from '../store/dataSlice';
import { getStates, getDistricts } from '../services/masterService';
import HierarchicalDataView from '../components/HierarchicalDataView';
import ExportToolbar from '../components/ExportToolbar';
import EditRecordDialog from '../components/EditRecordDialog';
import DeleteConfirmDialog from '../components/DeleteConfirmDialog';
export default function DataGridPage() {
  const dispatch = useDispatch();
  const { records, total, loading } = useSelector((s) => s.data);

  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [localFilters, setLocalFilters] = useState({
    stateId: '', districtId: '', startDate: '', endDate: '', search: '',
  });

  const [editRecord, setEditRecord] = useState(null);
  const [deleteRecords, setDeleteRecords] = useState([]);

  useEffect(() => { getStates().then(setStates).catch(() => {}); }, []);

  useEffect(() => {
    if (localFilters.stateId) {
      getDistricts(localFilters.stateId).then(setDistricts).catch(() => setDistricts([]));
    } else {
      setDistricts([]);
    }
  }, [localFilters.stateId]);

  // Load all records (large page size) so tree view has full data
  const load = useCallback(() => {
    dispatch(fetchRecords({ ...localFilters, page: 1, pageSize: 1000 }));
  }, [dispatch, localFilters]);

  useEffect(() => { load(); }, [load]);

  const handleFilterChange = (field) => (e) => {
    const updated = { ...localFilters, [field]: e.target.value };
    if (field === 'stateId') updated.districtId = '';
    setLocalFilters(updated);
    dispatch(setFilters(updated));
    dispatch(setPage(1));
  };

  return (
    <Box>
      {/* Filter toolbar — unchanged layout */}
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

      {/* Record count */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
        <Typography variant="caption" color="text.secondary">
          {total} record{total !== 1 ? 's' : ''} found
        </Typography>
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

      <EditRecordDialog
        open={!!editRecord}
        record={editRecord}
        onClose={() => { setEditRecord(null); load(); }}
      />
      <DeleteConfirmDialog
        open={deleteRecords.length > 0}
        records={deleteRecords}
        onClose={() => setDeleteRecords([])}
      />
    </Box>
  );
}
