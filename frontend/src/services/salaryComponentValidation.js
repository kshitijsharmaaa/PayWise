export const allowanceNames = ['HRA', 'Conveyance Allowance', 'Medical Allowance', 'Special Allowance', 'Bonus'];
export const deductionNames = ['Provident Fund (PF)', 'Professional Tax'];

export function validateSalaryComponent(form) {
  const errors = {};
  if (!form.employee) errors.employee = 'Select an employee.';
  if (!form.component_type || !['allowance', 'deduction'].includes(form.component_type)) errors.component_type = 'Select Allowance or Deduction.';
  if (!form.name?.trim()) errors.name = 'Component name is required.';
  const amount = String(form.amount ?? '').trim();
  if (!amount) errors.amount = 'Amount is required.';
  else if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) errors.amount = 'Enter a positive amount with up to two decimal places.';
  if (!form.effective_start_date) errors.effective_start_date = 'Effective start date is required.';
  if (form.effective_end_date && form.effective_start_date && form.effective_end_date < form.effective_start_date) {
    errors.effective_end_date = 'End date cannot precede start date.';
  }
  return errors;
}

export function visibleSalaryComponents(components, profile, canManage) {
  if (canManage) return components;
  if (!profile?.id) return [];
  return components.filter((component) => String(component.employee) === String(profile.id));
}

export function getSalaryComponentCapabilities(canManage) {
  return { canView: true, canManage: Boolean(canManage) };
}
