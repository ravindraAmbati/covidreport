import React, { useState } from 'react';
import { ComposableMap, Geographies, Geography, ZoomableGroup } from 'react-simple-maps';
import { Box, Typography, CircularProgress, TextField } from '@mui/material';

const GEO_URL = 'https://raw.githubusercontent.com/adarshbiradar/maps-geojson/master/states/telangana.json';

// District name aliases — GeoJSON 2016 census names vs DB names
const DISTRICT_ALIASES = {
  'Komaram Bheem':              'Asifabad',
  'Jayashankar Bhupalapally':   'Peddapalli',
  'Jogulamba Gadwal':           'Gadwal',
  'Medchal Malkajgiri':         'Medchal-Malkajgiri',
};

function normalise(name) {
  return (DISTRICT_ALIASES[name] || name).toLowerCase().trim();
}

/**
 * Sequential 7-step colour ramp — muted, easy to compare.
 * Uses a blue-white-red diverging palette at reduced saturation.
 *
 * 0 data  → #d1d5db  (neutral grey)
 * 0%      → #dbeafe  (very light blue — zero positivity)
 * <2%     → #93c5fd  (light blue)
 * 2–5%    → #6ee7b7  (teal-green — low)
 * 5–10%   → #fcd34d  (muted amber — moderate)
 * 10–15%  → #f97316  (muted orange — high)
 * >15%    → #dc2626  (muted red — critical)
 */
function rateToColor(rate) {
  if (rate === null || rate === undefined) return '#d1d5db';
  if (rate === 0)  return '#dbeafe';
  if (rate < 2)   return '#93c5fd';
  if (rate < 5)   return '#6ee7b7';
  if (rate < 10)  return '#fcd34d';
  if (rate < 15)  return '#f97316';
  return '#dc2626';
}

function rateToBorder(rate) {
  if (rate === null || rate === undefined) return '#9ca3af';
  if (rate === 0)  return '#93c5fd';
  if (rate < 2)   return '#60a5fa';
  if (rate < 5)   return '#34d399';
  if (rate < 10)  return '#f59e0b';
  if (rate < 15)  return '#ea580c';
  return '#b91c1c';
}

const LEGEND = [
  { color: '#d1d5db', label: 'No data' },
  { color: '#dbeafe', label: '0%' },
  { color: '#93c5fd', label: '<2%' },
  { color: '#6ee7b7', label: '2–5%' },
  { color: '#fcd34d', label: '5–10%' },
  { color: '#f97316', label: '10–15%' },
  { color: '#dc2626', label: '>15%' },
];

export default function TelanganaMap({
  districtRates = {},
  loading = false,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  showDatePicker = false,
}) {
  const [tooltip, setTooltip] = useState(null);

  return (
    <Box>
      {/* Header row */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5, flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="subtitle2" color="text.secondary">District Positivity Map</Typography>

        {showDatePicker && (
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <TextField
              label="From" type="date" size="small"
              value={startDate || ''}
              onChange={(e) => onStartDateChange?.(e.target.value)}
              inputProps={{ max: endDate || new Date().toISOString().split('T')[0] }}
              InputLabelProps={{ shrink: true }}
              sx={{ width: 145 }}
            />
            <TextField
              label="To" type="date" size="small"
              value={endDate || ''}
              onChange={(e) => onEndDateChange?.(e.target.value)}
              inputProps={{ min: startDate, max: new Date().toISOString().split('T')[0] }}
              InputLabelProps={{ shrink: true }}
              sx={{ width: 145 }}
            />
          </Box>
        )}
      </Box>

      {/* Map container */}
      <Box sx={{ position: 'relative', bgcolor: '#f0f9ff', borderRadius: 2, overflow: 'hidden', border: '1px solid #bae6fd' }}>
        {loading && (
          <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'rgba(255,255,255,0.75)', zIndex: 10 }}>
            <CircularProgress size={32} />
          </Box>
        )}

        <ComposableMap
          projection="geoMercator"
          projectionConfig={{ center: [79.5, 17.8], scale: 4200 }}
          width={500}
          height={420}
          style={{ width: '100%', height: 'auto' }}
        >
          <ZoomableGroup>
            <Geographies geography={GEO_URL}>
              {({ geographies }) =>
                geographies.map((geo) => {
                  const geoName = geo.properties.district;
                  const normName = normalise(geoName);
                  const rateEntry = Object.entries(districtRates).find(
                    ([k]) => normalise(k) === normName
                  );
                  const rate = rateEntry ? rateEntry[1] : null;
                  const fill   = rateToColor(rate);
                  const border = rateToBorder(rate);

                  return (
                    <Geography
                      key={geo.rsmKey}
                      geography={geo}
                      fill={fill}
                      stroke={border}
                      strokeWidth={0.8}
                      style={{
                        default: { outline: 'none', cursor: 'pointer', transition: 'fill 0.15s' },
                        hover:   { fill: '#0ea5e9', stroke: '#0369a1', strokeWidth: 1.5, outline: 'none' },
                        pressed: { outline: 'none' },
                      }}
                      onMouseEnter={() => setTooltip({ name: geoName, rate })}
                      onMouseLeave={() => setTooltip(null)}
                    />
                  );
                })
              }
            </Geographies>
          </ZoomableGroup>
        </ComposableMap>

        {/* Hover tooltip */}
        {tooltip && (
          <Box sx={{
            position: 'absolute', bottom: 12, left: 12,
            bgcolor: 'rgba(15,23,42,0.88)', color: '#fff',
            borderRadius: 1.5, px: 1.5, py: 0.75, pointerEvents: 'none',
            backdropFilter: 'blur(4px)',
          }}>
            <Typography variant="caption" fontWeight={700} display="block">{tooltip.name}</Typography>
            <Typography variant="caption" color={tooltip.rate >= 10 ? '#fca5a5' : tooltip.rate >= 5 ? '#fcd34d' : '#6ee7b7'}>
              {tooltip.rate !== null && tooltip.rate !== undefined
                ? `Positivity: ${tooltip.rate}%`
                : 'No data for this period'}
            </Typography>
          </Box>
        )}
      </Box>

      {/* Legend */}
      <Box sx={{ display: 'flex', gap: 1.5, mt: 1.5, flexWrap: 'wrap', justifyContent: 'center' }}>
        {LEGEND.map((l) => (
          <Box key={l.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{ width: 14, height: 14, bgcolor: l.color, borderRadius: '3px', border: '1px solid rgba(0,0,0,0.12)' }} />
            <Typography variant="caption" color="text.secondary" fontSize={11}>{l.label}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
