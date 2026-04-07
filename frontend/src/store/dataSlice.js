import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as dataService from '../services/dataService';

export const fetchRecords = createAsyncThunk('data/fetchRecords', async (params) => {
  return dataService.listRecords(params);
});

export const createRecord = createAsyncThunk('data/createRecord', async (dto) => {
  return dataService.createRecord(dto);
});

export const updateRecord = createAsyncThunk('data/updateRecord', async ({ id, dto }) => {
  return dataService.updateRecord(id, dto);
});

export const deleteRecord = createAsyncThunk('data/deleteRecord', async (id) => {
  await dataService.deleteRecord(id);
  return id;
});

const dataSlice = createSlice({
  name: 'data',
  initialState: {
    records: [],
    total: 0,
    page: 1,
    pageSize: 25,
    totalPages: 0,
    filters: {},
    loading: false,
    error: null,
  },
  reducers: {
    setFilters(state, action) { state.filters = action.payload; state.page = 1; },
    setPage(state, action) { state.page = action.payload; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchRecords.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchRecords.fulfilled, (state, action) => {
        state.loading = false;
        state.records = action.payload.data;
        state.total = action.payload.total;
        state.page = action.payload.page;
        state.pageSize = action.payload.pageSize;
        state.totalPages = action.payload.totalPages;
      })
      .addCase(fetchRecords.rejected, (state, action) => { state.loading = false; state.error = action.error.message; })
      .addCase(deleteRecord.fulfilled, (state, action) => {
        state.records = state.records.filter((r) => r.id !== action.payload);
        state.total -= 1;
      });
  },
});

export const { setFilters, setPage } = dataSlice.actions;
export default dataSlice.reducer;
