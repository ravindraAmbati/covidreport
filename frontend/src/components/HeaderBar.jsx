import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { AppBar, Toolbar, Typography, IconButton, Box, useTheme, useMediaQuery } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import ThermostatIcon from '@mui/icons-material/Thermostat';
import { toggleSidebar } from '../store/uiSlice';

const PAGE_TITLES = {
  '/':           { title: 'Dashboard',        subtitle: 'Overview of COVID-19 data' },
  '/data-entry': { title: 'Data Entry',        subtitle: 'Record daily COVID-19 test data' },
  '/data':       { title: 'View Data',         subtitle: 'Browse and manage all entries' },
  '/reports':    { title: 'Reports',           subtitle: 'Generate and download reports' },
  '/analytics':  { title: 'Analytics',         subtitle: 'Charts and district comparisons' },
  '/batch':      { title: 'Batch Management',  subtitle: 'Schedule, monitor and manage batch report jobs' },
  '/import':     { title: 'Import Data',       subtitle: 'Upload Excel files to bulk import COVID-19 data' },
};

// Open-Meteo is free, no API key needed
const HYDERABAD_LAT = 17.385;
const HYDERABAD_LON = 78.4867;

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function useWeather() {
  const [weather, setWeather] = useState(null);
  useEffect(() => {
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${HYDERABAD_LAT}&longitude=${HYDERABAD_LON}&current_weather=true&temperature_unit=celsius`
    )
      .then((r) => r.json())
      .then((d) => {
        if (d.current_weather) {
          setWeather({ temp: Math.round(d.current_weather.temperature), unit: '°C' });
        }
      })
      .catch(() => {});
  }, []);
  return weather;
}

export default function HeaderBar() {
  const location = useLocation();
  const dispatch = useDispatch();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { title, subtitle } = PAGE_TITLES[location.pathname] || { title: 'COVID-19 App', subtitle: '' };

  const now     = useClock();
  const weather = useWeather();

  const dateStr = now.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <AppBar position="static" elevation={0} sx={{ bgcolor: '#fff', borderBottom: '1px solid #e2e8f0' }}>
      <Toolbar sx={{ minHeight: 64, gap: 1 }}>
        {isMobile && (
          <IconButton edge="start" onClick={() => dispatch(toggleSidebar())} sx={{ mr: 1, color: '#0f172a' }}>
            <MenuIcon />
          </IconButton>
        )}

        {/* Page title */}
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" color="text.primary" fontWeight={700} lineHeight={1.2}>{title}</Typography>
          {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
        </Box>

        {/* Right side info strip */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
          {/* Location */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
            <LocationOnIcon sx={{ fontSize: 14, color: '#10b981' }} />
            <Typography variant="caption" color="text.secondary" fontWeight={500}>Hyderabad, Telangana</Typography>
          </Box>

          {/* Temperature */}
          {weather && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
              <ThermostatIcon sx={{ fontSize: 14, color: '#f59e0b' }} />
              <Typography variant="caption" color="text.secondary" fontWeight={600}>
                {weather.temp}{weather.unit}
              </Typography>
            </Box>
          )}

          {/* Date + time */}
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="caption" color="text.secondary" display="block" lineHeight={1.3}>
              {dateStr}
            </Typography>
            <Typography variant="caption" color="primary.main" fontWeight={700} display="block" lineHeight={1.3}
              sx={{ fontFamily: 'monospace', fontSize: 12 }}>
              {timeStr}
            </Typography>
          </Box>
        </Box>
      </Toolbar>
    </AppBar>
  );
}
