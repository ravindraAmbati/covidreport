import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as reportService from '../services/reportService';

export const generateReport = createAsyncThunk('reports/generate', async (params) => {
  return reportService.generateReport(params);
});

export const fetchReports = createAsyncThunk('reports/fetchAll', async (stateId) => {
  return reportService.listReports(stateId);
});

const reportSlice = createSlice({
  name: 'reports',
  initialState: {
    reports: [],
    generating: false,
    loading: false,
    error: null,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(generateReport.pending, (state) => { state.generating = true; state.error = null; })
      .addCase(generateReport.fulfilled, (state, action) => {
        state.generating = false;
        state.reports.unshift(action.payload);
      })
      .addCase(generateReport.rejected, (state, action) => { state.generating = false; state.error = action.error.message; })
      .addCase(fetchReports.pending, (state) => { state.loading = true; })
      .addCase(fetchReports.fulfilled, (state, action) => { state.loading = false; state.reports = action.payload; })
      .addCase(fetchReports.rejected, (state, action) => { state.loading = false; state.error = action.error.message; });
  },
});

export default reportSlice.reducer;
