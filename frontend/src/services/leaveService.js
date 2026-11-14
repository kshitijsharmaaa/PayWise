import api from './api';

const path = '/leave-requests/';

export const leaveService = {
  list: (params = {}) => api.get(path, { params }).then(({ data }) => data),
  create: (payload) => api.post(path, payload).then(({ data }) => data),
  approve: (id, remarks) => api.post(`${path}${encodeURIComponent(id)}/approve/`, { remarks }).then(({ data }) => data),
  reject: (id, remarks) => api.post(`${path}${encodeURIComponent(id)}/reject/`, { remarks }).then(({ data }) => data),
};
