import React from 'react';
import { Card, CardContent, Typography, Box } from '@mui/material';

export default function KpiCard({ label, value, color = 'primary.main', icon }) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={600} textTransform="uppercase" letterSpacing={0.5}>
              {label}
            </Typography>
            <Typography variant="h4" fontWeight={700} color={color} mt={0.5}>
              {value ?? '—'}
            </Typography>
          </Box>
          {icon && (
            <Box sx={{ color, opacity: 0.2, fontSize: 48 }}>
              {icon}
            </Box>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}
