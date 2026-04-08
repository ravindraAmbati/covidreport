import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Box, Drawer, List, ListItemButton, ListItemIcon, ListItemText,
  Typography, Divider, useTheme, useMediaQuery,
} from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import TableChartIcon from '@mui/icons-material/TableChart';
import AssessmentIcon from '@mui/icons-material/Assessment';
import BarChartIcon from '@mui/icons-material/BarChart';
import CoronavirusIcon from '@mui/icons-material/Coronavirus';
import BatchPredictionIcon from '@mui/icons-material/BatchPrediction';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { setSidebarOpen } from '../store/uiSlice';

const SIDEBAR_WIDTH = 168;

const NAV_ITEMS = [
  { label: 'Dashboard', icon: <DashboardIcon />, path: '/' },
  { label: 'Data Entry', icon: <AddCircleOutlineIcon />, path: '/data-entry' },
  { label: 'View Data', icon: <TableChartIcon />, path: '/data' },
  { label: 'Reports', icon: <AssessmentIcon />, path: '/reports' },
  { label: 'Analytics', icon: <BarChartIcon />, path: '/analytics' },
  { label: 'Batch', icon: <BatchPredictionIcon />, path: '/batch' },
  { label: 'Import', icon: <UploadFileIcon />, path: '/import' },
];

export default function SidebarNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const open = useSelector((s) => s.ui.sidebarOpen);

  const handleClose = () => dispatch(setSidebarOpen(false));

  const drawerContent = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: '#0f172a', color: '#fff' }}>
      {/* Logo */}
      <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <CoronavirusIcon sx={{ color: '#10b981', fontSize: 24 }} />
        <Box>
          <Typography variant="caption" fontWeight={700} color="#fff" lineHeight={1.2} display="block">COVID-19</Typography>
          <Typography sx={{ fontSize: 9 }} color="#94a3b8">Report App</Typography>
        </Box>
      </Box>
      <Divider sx={{ borderColor: '#1e293b' }} />

      {/* Nav items */}
      <List sx={{ flex: 1, px: 0.5, pt: 0.5 }}>
        {NAV_ITEMS.map((item) => {
          const active = location.pathname === item.path;
          return (
            <ListItemButton
              key={item.path}
              onClick={() => { navigate(item.path); if (isMobile) handleClose(); }}
              sx={{
                borderRadius: 1.5, mb: 0.25, py: 0.75,
                bgcolor: active ? 'rgba(16,185,129,0.15)' : 'transparent',
                '&:hover': { bgcolor: 'rgba(16,185,129,0.1)' },
              }}
            >
              <ListItemIcon sx={{ color: active ? '#10b981' : '#94a3b8', minWidth: 30 }}>
                {React.cloneElement(item.icon, { sx: { fontSize: 18 } })}
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{ fontSize: 12, fontWeight: active ? 600 : 400, color: active ? '#10b981' : '#cbd5e1' }}
              />
            </ListItemButton>
          );
        })}
      </List>

      {/* Footer */}
      <Divider sx={{ borderColor: '#1e293b' }} />
      <Box sx={{ p: 1.5 }}>
        <Typography sx={{ fontSize: 9 }} color="#64748b">v1.0.0 · SQLite</Typography>
      </Box>
    </Box>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onClose={handleClose} sx={{ '& .MuiDrawer-paper': { width: SIDEBAR_WIDTH } }}>
        {drawerContent}
      </Drawer>
    );
  }

  return (
    <Drawer
      variant="permanent"
      sx={{ width: SIDEBAR_WIDTH, flexShrink: 0, '& .MuiDrawer-paper': { width: SIDEBAR_WIDTH, boxSizing: 'border-box', border: 'none' } }}
    >
      {drawerContent}
    </Drawer>
  );
}
