export const attendanceStatuses = ['present', 'absent', 'late', 'half_day'];

export function createAttendanceService(client) {
  return {
    list: (filters = {}) => client.get('/attendance/', { params: filters }).then((response) => response.data),
    create: (payload) => client.post('/attendance/', payload).then((response) => response.data),
    update: (id, payload) => client.patch(`/attendance/${encodeURIComponent(id)}/`, payload).then((response) => response.data),
  };
}

export function formatAttendanceDate(value) {
  if (!value) return '—';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatAttendanceTime(value) {
  if (!value) return '—';
  const [hour, minute] = value.split(':').map(Number);
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

export function attendanceErrorMessage(error) {
  const data = error?.response?.data;
  if (data && typeof data === 'object') {
    const first = Object.entries(data).find(([, messages]) => Array.isArray(messages) && messages.length);
    if (first) return `${first[0]}: ${first[1][0]}`;
    if (typeof data.detail === 'string') return data.detail;
  }
  return error?.response ? 'Could not load attendance records. Please try again.' : 'Cannot reach the server. Check your connection and retry.';
}

export function canManageAttendance(profile) {
  return profile?.can_manage === true;
}

export function attendanceViewState({ loading, error, records }) {
  if (loading) return 'loading';
  if (error) return 'error';
  return records?.length ? 'ready' : 'empty';
}
