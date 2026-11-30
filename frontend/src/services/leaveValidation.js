export function calculateLeaveDays(startDate, endDate) {
  if (!startDate || !endDate || endDate < startDate) return 0;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.floor((end - start) / 86400000) + 1;
}

export function validateLeaveApplication(form) {
  const errors = {};
  if (!form.leave_type) errors.leave_type = 'Select a leave type.';
  if (!form.start_date) errors.start_date = 'Start date is required.';
  if (!form.end_date) errors.end_date = 'End date is required.';
  else if (form.start_date && form.end_date < form.start_date) errors.end_date = 'End date cannot be before the start date.';
  if (form.day_part && form.day_part !== 'full' && form.start_date && form.start_date !== form.end_date) errors.end_date = 'Half-day leave must apply to one date.';
  if (!form.reason?.trim()) errors.reason = 'Reason for leave is required.';
  return errors;
}
