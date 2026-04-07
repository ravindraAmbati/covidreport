import React, { useEffect, useState } from 'react';
import { FormControl, InputLabel, Select, MenuItem, FormHelperText, Grid } from '@mui/material';
import { getStates, getDistricts } from '../services/masterService';

export default function StateDistrictSelector({ stateId, districtId, onStateChange, onDistrictChange, errors = {} }) {
  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);

  useEffect(() => {
    getStates().then(setStates).catch(() => {});
  }, []);

  useEffect(() => {
    if (stateId) {
      getDistricts(stateId).then(setDistricts).catch(() => setDistricts([]));
    } else {
      setDistricts([]);
    }
  }, [stateId]);

  const handleStateChange = (e) => {
    onStateChange(e.target.value);
    onDistrictChange('');
  };

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth error={!!errors.stateId}>
          <InputLabel>State</InputLabel>
          <Select value={stateId || ''} label="State" onChange={handleStateChange}>
            {states.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
          </Select>
          {errors.stateId && <FormHelperText>{errors.stateId}</FormHelperText>}
        </FormControl>
      </Grid>
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth disabled={!stateId} error={!!errors.districtId}>
          <InputLabel>District</InputLabel>
          <Select value={districtId || ''} label="District" onChange={(e) => onDistrictChange(e.target.value)}>
            {districts.map((d) => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
          </Select>
          {errors.districtId && <FormHelperText>{errors.districtId}</FormHelperText>}
        </FormControl>
      </Grid>
    </Grid>
  );
}
