export function formatInr(value) {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(amount);
}

export function recordsForPeriod(records, periodId, status = 'all') {
  return records.filter((record) => String(record.period) === String(periodId)
    && (status === 'all' || record.status === status));
}

export function visiblePayrollRecords(records, profile, canManage) {
  if (canManage) return records;
  if (!profile?.id) return [];
  return records.filter((record) => String(record.employee) === String(profile.id)
    && ['approved', 'paid'].includes(record.status));
}

export function canApprovePayroll(record, canManage, currentUserId) {
  return Boolean(canManage && record?.status === 'processed'
    && String(record.processed_by) !== String(currentUserId));
}

export function payrollEmployeeIdFromToken(token) {
  try {
    const payload = token?.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(globalThis.atob(normalized));
    return claims.user_id ?? claims.sub ?? null;
  } catch {
    return null;
  }
}
