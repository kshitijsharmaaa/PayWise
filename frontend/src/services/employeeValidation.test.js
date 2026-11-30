import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEmployee } from './employeeValidation.js';

const valid = {
  first_name: 'Asha', last_name: 'Rao', email: 'asha@example.com', phone: '+91 98765 43210',
  address: '42 Example Road', current_address: '42 Example Road', basic_salary: '35000', department: '1', designation: '2', hire_date: '2024-01-01', date_of_birth: '1990-01-01',
};

test('employee validation accepts valid required fields and matching designation', () => {
  assert.deepEqual(validateEmployee(valid, [{ id: 2, department: 1 }]), {});
});

test('employee validation reports required, malformed and mismatched fields', () => {
  const errors = validateEmployee({ ...valid, first_name: '', email: 'bad', address: '', designation: '3' }, [
    { id: 3, department: 9 },
  ]);
  assert.equal(errors.first_name, 'First name is required.');
  assert.equal(errors.email, 'Enter a valid email address.');
  assert.equal(errors.address, 'Please enter a valid address.');
  assert.equal(errors.designation, 'Please select a designation valid for the chosen department.');
});

test('employee registration requires a positive basic salary and current address', () => {
  const errors = validateEmployee({ ...valid, basic_salary: '0', current_address: '  ' });
  assert.equal(errors.basic_salary, 'Enter a basic salary greater than zero.');
  assert.equal(errors.current_address, 'Please enter a valid address.');
});
