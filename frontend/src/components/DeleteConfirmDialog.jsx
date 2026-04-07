import React from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Typography, List, ListItem, ListItemText,
} from '@mui/material';
import { useDispatch } from 'react-redux';
import { deleteRecord } from '../store/dataSlice';
import { showSnackbar } from '../store/uiSlice';

// records: array of record objects
export default function DeleteConfirmDialog({ open, records = [], onClose }) {
  const dispatch = useDispatch();
  const isBulk = records.length > 1;

  const handleDelete = async () => {
    try {
      await Promise.all(records.map((r) => dispatch(deleteRecord(r.id)).unwrap()));
      dispatch(showSnackbar({
        message: isBulk
          ? `${records.length} entries deleted successfully!`
          : 'Entry deleted successfully!',
        severity: 'success',
      }));
      onClose();
    } catch (err) {
      dispatch(showSnackbar({ message: err.message || 'Failed to delete.', severity: 'error' }));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{isBulk ? `Delete ${records.length} Entries` : 'Confirm Delete'}</DialogTitle>
      <DialogContent>
        {isBulk ? (
          <>
            <Typography variant="body2" mb={1}>
              Are you sure you want to delete these <strong>{records.length}</strong> entries?
            </Typography>
            <List dense disablePadding sx={{ maxHeight: 200, overflow: 'auto', bgcolor: '#fef2f2', borderRadius: 1, px: 1 }}>
              {records.map((r) => (
                <ListItem key={r.id} disableGutters>
                  <ListItemText
                    primary={r.districtName}
                    secondary={r.entryDate ? new Date(r.entryDate).toLocaleDateString('en-IN') : ''}
                    primaryTypographyProps={{ fontSize: 13 }}
                    secondaryTypographyProps={{ fontSize: 11 }}
                  />
                </ListItem>
              ))}
            </List>
          </>
        ) : (
          <Typography variant="body2">
            Are you sure you want to delete the entry for{' '}
            <strong>{records[0]?.districtName}</strong> on{' '}
            <strong>{records[0]?.entryDate ? new Date(records[0].entryDate).toLocaleDateString('en-IN') : ''}</strong>?
          </Typography>
        )}
        <Typography variant="caption" color="text.secondary" display="block" mt={1}>
          This action cannot be undone.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" color="error" onClick={handleDelete}>
          Delete{isBulk ? ` ${records.length}` : ''}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
