function parseScaled(value, places = 2) {
  const text = String(value ?? '').trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.replace(/^-/, '').split('.');
  const scaled = BigInt(whole) * 100n + BigInt(fraction.padEnd(places, '0'));
  return text.startsWith('-') ? -scaled : scaled;
}

function fixedCents(cents) {
  const value = cents.toString().padStart(3, '0');
  return `${value.slice(0, -2)}.${value.slice(-2)}`;
}

export function calculateAppraisalSalary(currentSalary, hikePercentage) {
  const salaryCents = parseScaled(currentSalary);
  const percentageHundredths = parseScaled(hikePercentage);
  if (salaryCents === null || percentageHundredths === null) return { error: 'Enter valid amounts with up to two decimal places.' };
  if (salaryCents < 0n) return { error: 'Salary cannot be negative.' };
  if (percentageHundredths < 0n) return { error: 'Hike percentage must be between 0 and 100.' };
  if (percentageHundredths > 10000n) return { error: 'Hike percentage must be between 0 and 100.' };
  const hikeCents = (salaryCents * percentageHundredths + 5000n) / 10000n;
  if (salaryCents + hikeCents > 99999999999999n) return { error: 'Calculated salary exceeds the supported maximum amount.' };
  return {
    hikeAmount: fixedCents(hikeCents),
    revisedSalary: fixedCents(salaryCents + hikeCents),
  };
}

export function validateAppraisal(values, employees) {
  const errors = {};
  if (!values.employee) errors.employee = 'Select an employee.';
  else if (!employees.some((employee) => String(employee.id) === String(values.employee))) errors.employee = 'Select an employee from the directory.';
  if (!values.appraisal_period?.trim()) errors.appraisal_period = 'Appraisal period is required.';
  if (!values.current_salary) errors.current_salary = 'Current salary is required.';
  else if (parseScaled(values.current_salary) === null) errors.current_salary = 'Enter a valid salary amount.';
  else if (parseScaled(values.current_salary) < 0n) errors.current_salary = 'Salary cannot be negative.';
  if (values.hike_percentage === '') errors.hike_percentage = 'Hike percentage is required.';
  else if (parseScaled(values.hike_percentage) === null || parseScaled(values.hike_percentage) < 0n || parseScaled(values.hike_percentage) > 10000n) errors.hike_percentage = 'Hike percentage must be from 0 to 100.';
  if (!values.performance_rating || Number(values.performance_rating) < 0 || Number(values.performance_rating) > 5) errors.performance_rating = 'Performance rating must be between 0 and 5.';
  if (!values.appraisal_date) errors.appraisal_date = 'Appraisal date is required.';
  if (!values.effective_date) errors.effective_date = 'Salary effective date is required.';
  else if (values.appraisal_date && values.effective_date < values.appraisal_date) errors.effective_date = 'Effective date cannot precede the appraisal date.';
  return errors;
}

export function validateAppraisalDecision(values) {
  if (values.decision === 'on_hold' && !values.hold_reason_code) return { hold_reason_code: 'Choose a hold reason.' };
  if (values.decision === 'approved' && (parseScaled(values.approved_hike_percentage) === null || parseScaled(values.approved_hike_percentage) < 0n || parseScaled(values.approved_hike_percentage) > 10000n)) return { approved_hike_percentage: 'Approved hike must be from 0 to 100.' };
  if (['approved', 'rejected'].includes(values.decision) && !values.decision_remarks?.trim()) return { decision_remarks: 'Decision remarks are required.' };
  return {};
}
