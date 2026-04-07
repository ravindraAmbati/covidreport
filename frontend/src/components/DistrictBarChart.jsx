import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Typography, Box } from '@mui/material';

export default function DistrictBarChart({ data = [] }) {
  return (
    <Box>
      <Typography variant="subtitle2" color="text.secondary" mb={1}>District Comparison</Typography>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 60 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="districtName" tick={{ fontSize: 10 }} angle={-40} textAnchor="end" interval={0} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Legend />
          <Bar dataKey="totalSample" name="Total Samples" fill="#3b82f6" />
          <Bar dataKey="totalPositive" name="Total Positive" fill="#ef4444" />
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}
