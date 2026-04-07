import apiClient from './apiClient';

export const generateReport = (params) => apiClient.post('/reports/generate', params).then((r) => r.data);
export const listReports = (stateId) => apiClient.get('/reports/list', { params: stateId ? { stateId } : {} }).then((r) => r.data);
export const downloadReport = (id) => window.open(`${import.meta.env.VITE_API_BASE_URL || '/api'}/reports/download/${id}`, '_blank');
