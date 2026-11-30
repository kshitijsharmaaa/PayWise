export function createReportService(client) {
  return {
    overview: (filters = {}) => client.get('/reports/overview/', { params: filters }).then(({ data }) => data),
    exportFile: (type, format = 'csv') => client.get(`/reports/export.${format}`, { params: { type }, responseType: 'blob' }).then(({ data, headers }) => ({ data, filename: headers?.['content-disposition'] || `paywise-${type}.${format}` })),
    exportCsv: (type) => client.get('/reports/export.csv', { params: { type }, responseType: 'blob' }).then(({ data }) => data),
  };
}

export function formatReportInr(value) {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(amount);
}

export function reportErrorMessage(error) {
  const data = error?.response?.data;
  if (typeof data === 'string') return data;
  if (data && typeof data === 'object') {
    return Object.entries(data).map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(', ') : messages}`).join(' ');
  }
  return 'Reports could not be loaded. Check your connection and try again.';
}

export function reportViewState({ loading, error, report }) {
  if (loading && !report) return 'loading';
  if (error && !report) return 'error';
  return report ? 'ready' : 'empty';
}

