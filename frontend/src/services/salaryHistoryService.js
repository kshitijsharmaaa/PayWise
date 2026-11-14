export function createSalaryHistoryService(api) {
  return {
    list: (params = {}) => api.get('/appraisals/salary-history/', { params }).then((response) => response.data),
    createInitial: (payload) => api.post('/appraisals/salary-history/', payload).then((response) => response.data),
  };
}
