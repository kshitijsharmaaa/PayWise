import test from 'node:test';
import assert from 'node:assert/strict';
import { salaryHistoryError, validateInitialSalary } from './salaryHistoryValidation.js';

test('initial salary requires employee, positive amount, and effective date', () => {
  assert.deepEqual(validateInitialSalary({ employee: '', base_salary: '', effective_from: '' }), {
    employee: 'Select an employee.', base_salary: 'Initial salary is required.', effective_from: 'Effective date is required.',
  });
  assert.equal(validateInitialSalary({ employee: '1', base_salary: '-2', effective_from: '2026-01-01' }).base_salary, 'Salary must be a positive amount.');
  assert.deepEqual(validateInitialSalary({ employee: '1', base_salary: '40000.00', effective_from: '2026-01-01' }), {});
});

test('backend validation messages map to fields and network failures stay clear', () => {
  assert.deepEqual(salaryHistoryError({ response: { data: { base_salary: ['Must be positive.'], detail: 'Conflict.' } } }), {
    base_salary: 'Must be positive.', detail: 'Conflict.',
  });
  assert.ok(salaryHistoryError(new Error()).detail.includes('server connection'));
});
