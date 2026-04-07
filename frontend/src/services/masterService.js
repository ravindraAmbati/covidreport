import apiClient from './apiClient';

export const getStates = () => apiClient.get('/master/states').then((r) => r.data);
export const getDistricts = (stateId) => apiClient.get(`/master/districts/${stateId}`).then((r) => r.data);
export const getYears = () => apiClient.get('/master/years').then((r) => r.data);
