import { createSlice } from '@reduxjs/toolkit';

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    sidebarOpen: true,
    loading: false,
    snackbar: { open: false, message: '', severity: 'success' },
  },
  reducers: {
    toggleSidebar(state) { state.sidebarOpen = !state.sidebarOpen; },
    setSidebarOpen(state, action) { state.sidebarOpen = action.payload; },
    setLoading(state, action) { state.loading = action.payload; },
    showSnackbar(state, action) {
      state.snackbar = { open: true, message: action.payload.message, severity: action.payload.severity || 'success' };
    },
    hideSnackbar(state) { state.snackbar.open = false; },
  },
});

export const { toggleSidebar, setSidebarOpen, setLoading, showSnackbar, hideSnackbar } = uiSlice.actions;
export default uiSlice.reducer;
