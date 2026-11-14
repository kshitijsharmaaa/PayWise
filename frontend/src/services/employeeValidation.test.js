import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEmployee } from './employeeValidation.js';

const valid = {
  first_name: 'Asha', last_name: 'Rao', email: 'asha@example.com', phone: '+91 98765 43210',
  address: '42 Example Road', department: '1', designation: '2', hire_date: '2024-01-01', date_of_birth: '1990-01-01',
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
  assert.equal(errors.address, 'Address is required.');
  assert.equal(errors.designation, 'Select a designation assigned to the chosen department.');
});
