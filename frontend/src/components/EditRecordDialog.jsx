import React from 'react';
import { Dialog, DialogTitle, DialogContent, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CovidDataForm from './CovidDataForm';

export default function EditRecordDialog({ open, record, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        Edit Entry
        <IconButton onClick={onClose}><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        {record && (
          <CovidDataForm
            initialData={record}
            editMode
            onSuccess={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
