import api from './api';

const policies = '/leave-requests/policies/';
const holidays = '/leave-requests/holidays/';
const balances = '/leave-requests/balances/';

export const leavePolicyService = {
  listPolicies: () => api.get(policies).then(({ data }) => data),
  createPolicy: (data) => api.post(policies, data).then(({ data: result }) => result),
  listHolidays: () => api.get(holidays).then(({ data }) => data),
  createHoliday: (data) => api.post(holidays, data).then(({ data: result }) => result),
  deleteHoliday: (id) => api.delete(`${holidays}${encodeURIComponent(id)}/`),
  listBalances: () => api.get(balances).then(({ data }) => data),
  createBalance: (data) => api.post(balances, data).then(({ data: result }) => result),
};
