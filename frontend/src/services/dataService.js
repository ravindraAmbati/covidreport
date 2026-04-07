import apiClient from './apiClient';

export const createRecord = (dto) => apiClient.post('/data/create', dto).then((r) => r.data);
export const getRecord = (id) => apiClient.get(`/data/${id}`).then((r) => r.data);
export const updateRecord = (id, dto) => apiClient.put(`/data/${id}`, dto).then((r) => r.data);
export const deleteRecord = (id) => apiClient.delete(`/data/${id}`);
export const listRecords = (params) => apiClient.get('/data', { params });
