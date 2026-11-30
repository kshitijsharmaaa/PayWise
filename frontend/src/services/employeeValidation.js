const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/;

export function validateEmployee(values, designations = []) {
  const errors = {};
  if (!values.first_name?.trim()) errors.first_name = 'First name is required.';
  if (!values.last_name?.trim()) errors.last_name = 'Last name is required.';
  if (!values.email?.trim()) errors.email = 'Email is required.';
  else if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Enter a valid email address.';
  if (!values.phone?.trim()) errors.phone = 'Phone number is required.';
  else if (!PHONE_PATTERN.test(values.phone.trim())) errors.phone = 'Enter a valid phone number.';
  if (!values.address?.trim()) errors.address = 'Please enter a valid address.';
  if (!values.same_as_permanent_address && !values.current_address?.trim()) {
    errors.current_address = 'Please enter a valid address.';
  }
  if (!values.department) errors.department = 'Department is required.';
  if (!values.designation) errors.designation = 'Designation is required.';
  if (!values.hire_date) errors.hire_date = 'Joining date is required.';
  if (!values.basic_salary || Number(values.basic_salary) <= 0) errors.basic_salary = 'Enter a basic salary greater than zero.';
  if (!values.date_of_birth) errors.date_of_birth = 'Date of birth is required.';
  else if (values.date_of_birth > new Date().toISOString().slice(0, 10)) errors.date_of_birth = 'Date of birth cannot be in the future.';
  const chosen = designations.find((item) => String(item.id) === String(values.designation));
  if (chosen?.department && String(chosen.department) !== String(values.department)) {
    errors.designation = 'Please select a designation valid for the chosen department.';
  }
  if (values.family_relationship && !values.family_member_name?.trim()) errors.family_member_name = 'Family member name is required.';
  if (values.family_relationship && !values.family_contact_number?.trim()) errors.family_contact_number = 'Family contact number is required.';
  if (!values.family_relationship && (values.family_member_name?.trim() || values.family_contact_number?.trim())) errors.family_relationship = 'Select a family relationship.';
  if (Boolean(values.emergency_contact_number?.trim()) !== Boolean(values.emergency_contact_relationship)) {
    errors.emergency_contact_relationship = 'Enter both the emergency contact relationship and number.';
  }
  return errors;
}
