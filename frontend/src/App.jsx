import React, { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Box, CircularProgress, Snackbar, Alert, useTheme, useMediaQuery } from '@mui/material';
import { useSelector, useDispatch } from 'react-redux';
import SidebarNav from './components/SidebarNav';
import HeaderBar from './components/HeaderBar';
import { hideSnackbar } from './store/uiSlice';

const DashboardPage  = lazy(() => import('./pages/DashboardPage'));
const DataEntryPage  = lazy(() => import('./pages/DataEntryPage'));
const DataGridPage   = lazy(() => import('./pages/DataGridPage'));
const ReportsPage    = lazy(() => import('./pages/ReportsPage'));
const AnalyticsPage  = lazy(() => import('./pages/AnalyticsPage'));
const BatchPage      = lazy(() => import('./pages/BatchPage'));
const ImportPage     = lazy(() => import('./pages/ImportPage'));

const SIDEBAR_WIDTH = 280;

export default function App() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const dispatch = useDispatch();
  const snackbar = useSelector((s) => s.ui.snackbar);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <SidebarNav />
      <Box
        component="main"
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          ml: isMobile ? 0 : 0,
          minWidth: 0,
        }}
      >
        <HeaderBar />
        <Box sx={{ flex: 1, p: 3, overflow: 'auto' }}>
          <Suspense fallback={<Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}><CircularProgress /></Box>}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/data-entry" element={<DataEntryPage />} />
              <Route path="/data" element={<DataGridPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/batch" element={<BatchPage />} />
              <Route path="/import" element={<ImportPage />} />
            </Routes>
          </Suspense>
        </Box>
      </Box>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => dispatch(hideSnackbar())}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert severity={snackbar.severity} onClose={() => dispatch(hideSnackbar())} variant="filled">
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
