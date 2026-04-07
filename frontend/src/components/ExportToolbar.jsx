import React, { useState } from 'react';
import { Box, Button, CircularProgress } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import apiClient from '../services/apiClient';

const HEADERS = [
  'Date / Period', 'State', 'District',
  'Govt RTPCR Samples', 'Pvt RTPCR Samples', 'RAT Samples', 'Total Samples',
  'Govt RTPCR +ve', 'Pvt RTPCR +ve', 'RAT +ve', 'Total +ve', 'Rate (%)',
];

function rowToArray(r) {
  return [
    r.entryDate ?? '—',
    r.stateName, r.districtName,
    r.govtRtpcrSample, r.privateRtpcrSample, r.ratSample, r.totalSample,
    r.govtRtpcrPositive, r.privateRtpcrPositive, r.ratPositive, r.totalPositive,
    `${r.positivityRate ?? 0}%`,
  ];
}

async function fetchExportRows(filters) {
  const params = {};
  if (filters.stateId) params.stateId = filters.stateId;
  if (filters.districtId) params.districtId = filters.districtId;
  if (filters.startDate) params.startDate = filters.startDate;
  if (filters.endDate) params.endDate = filters.endDate;
  const result = await apiClient.get('/export/data', { params });
  return result.data;
}

export default function ExportToolbar({ filters = {} }) {
  const [loading, setLoading] = useState(false);

  const handleExcel = async () => {
    setLoading(true);
    try {
      const rows = await fetchExportRows(filters);
      const ws = XLSX.utils.aoa_to_sheet([HEADERS, ...rows.map(rowToArray)]);
      // Auto-width columns
      ws['!cols'] = HEADERS.map((h) => ({ wch: Math.max(h.length, 12) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'COVID Data');
      XLSX.writeFile(wb, `covid_data_export_${Date.now()}.xlsx`);
    } catch (err) {
      console.error('Excel export failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePdf = async () => {
    setLoading(true);
    try {
      const rows = await fetchExportRows(filters);
      const doc = new jsPDF({ orientation: 'landscape' });
      const period = filters.startDate && filters.endDate
        ? `${filters.startDate} to ${filters.endDate}`
        : filters.startDate || filters.endDate || 'All dates';
      doc.setFontSize(13);
      doc.text('COVID-19 Data Export', 14, 14);
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(`Period: ${period}  |  Total districts: ${rows.length}`, 14, 21);
      autoTable(doc, {
        head: [HEADERS],
        body: rows.map(rowToArray),
        startY: 26,
        styles: { fontSize: 7, cellPadding: 2 },
        headStyles: { fillColor: [16, 185, 129], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
      doc.save(`covid_data_export_${Date.now()}.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', gap: 1 }}>
      <Button size="small" variant="outlined" startIcon={loading ? <CircularProgress size={14} /> : <DownloadIcon />}
        onClick={handleExcel} disabled={loading}>
        Export Excel
      </Button>
      <Button size="small" variant="outlined" color="error"
        startIcon={loading ? <CircularProgress size={14} /> : <PictureAsPdfIcon />}
        onClick={handlePdf} disabled={loading}>
        Export PDF
      </Button>
    </Box>
  );
}
