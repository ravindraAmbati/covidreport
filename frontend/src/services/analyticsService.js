import apiClient from './apiClient';

export const getDashboard = (stateId) =>
  apiClient.get(`/analytics/dashboard/${stateId}`).then((r) => r.data);

export const getTrends = (stateId, startDate, endDate, districtId) => {
  const params = {};
  if (startDate)  params.startDate  = startDate;
  if (endDate)    params.endDate    = endDate;
  if (districtId) params.districtId = districtId;
  return apiClient.get(`/analytics/trends/${stateId}`, { params }).then((r) => r.data);
};

export const getDistrictCompare = (stateId, districtId) => {
  const params = districtId ? { districtId } : {};
  return apiClient.get(`/analytics/district-compare/${stateId}`, { params }).then((r) => r.data);
};

export const getPeriodStats = (stateId, period, districtId) => {
  const params = { period };
  if (districtId) params.districtId = districtId;
  return apiClient.get(`/analytics/period/${stateId}`, { params }).then((r) => r.data);
};
