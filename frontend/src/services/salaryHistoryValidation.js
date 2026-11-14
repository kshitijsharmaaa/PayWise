export function validateInitialSalary(values) {
  const errors = {};
  if (!values.employee) errors.employee = 'Select an employee.';
  if (values.base_salary === '' || values.base_salary == null) errors.base_salary = 'Initial salary is required.';
  else if (!Number.isFinite(Number(values.base_salary)) || Number(values.base_salary) <= 0) errors.base_salary = 'Salary must be a positive amount.';
  if (!values.effective_from) errors.effective_from = 'Effective date is required.';
  return errors;
}

export function salaryHistoryError(error) {
  const data = error?.response?.data;
  if (!data) return { detail: 'Salary history could not be saved. Check the server connection and retry.' };
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, Array.isArray(value) ? value.join(' ') : String(value)]));
}
