import React, { useMemo } from 'react';
import { AgGridReact } from 'ag-grid-react';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import { Box, IconButton, Tooltip } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';

export default function CovidDataGrid({ rows, onEdit, onDelete }) {
  const columnDefs = useMemo(() => [
    { field: 'entryDate', headerName: 'Date', sortable: true, width: 110,
      valueFormatter: (p) => p.value ? new Date(p.value).toLocaleDateString('en-IN') : '' },
    { field: 'stateName', headerName: 'State', sortable: true, width: 130 },
    { field: 'districtName', headerName: 'District', sortable: true, width: 150 },
    { field: 'govtRtpcrSample', headerName: 'Govt RTPCR Samples', sortable: true, width: 160, type: 'numericColumn' },
    { field: 'privateRtpcrSample', headerName: 'Pvt RTPCR Samples', sortable: true, width: 155, type: 'numericColumn' },
    { field: 'ratSample', headerName: 'RAT Samples', sortable: true, width: 120, type: 'numericColumn' },
    { field: 'totalSample', headerName: 'Total Samples', sortable: true, width: 130, type: 'numericColumn' },
    { field: 'govtRtpcrPositive', headerName: 'Govt RTPCR +ve', sortable: true, width: 145, type: 'numericColumn' },
    { field: 'privateRtpcrPositive', headerName: 'Pvt RTPCR +ve', sortable: true, width: 135, type: 'numericColumn' },
    { field: 'ratPositive', headerName: 'RAT +ve', sortable: true, width: 100, type: 'numericColumn' },
    { field: 'totalPositive', headerName: 'Total +ve', sortable: true, width: 110, type: 'numericColumn' },
    { field: 'positivityRate', headerName: 'Rate (%)', sortable: true, width: 100, type: 'numericColumn',
      valueFormatter: (p) => `${p.value ?? 0}%` },
    {
      headerName: 'Actions', width: 100, sortable: false, pinned: 'right',
      cellRenderer: (params) => (
        <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', height: '100%' }}>
          <Tooltip title="Edit">
            <IconButton size="small" color="primary" onClick={() => onEdit(params.data)}>
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton size="small" color="error" onClick={() => onDelete(params.data)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ], [onEdit, onDelete]);

  const defaultColDef = useMemo(() => ({
    resizable: true,
    suppressMovable: false,
  }), []);

  return (
    <Box className="ag-theme-alpine" sx={{ height: 500, width: '100%' }}>
      <AgGridReact
        rowData={rows}
        columnDefs={columnDefs}
        defaultColDef={defaultColDef}
        animateRows
        rowSelection="single"
        suppressCellFocus
      />
    </Box>
  );
}
