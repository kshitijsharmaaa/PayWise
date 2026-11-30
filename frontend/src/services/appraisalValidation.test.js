import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAppraisalSalary, validateAppraisal, validateAppraisalDecision } from './appraisalValidation.js';

test('₹40,000 with 10% returns ₹4,000 hike and ₹44,000 revised salary', () => {
  assert.deepEqual(calculateAppraisalSalary('40000.00', '10'), {
    hikeAmount: '4000.00', revisedSalary: '44000.00',
  });
});

test('zero hike leaves the salary unchanged', () => {
  assert.deepEqual(calculateAppraisalSalary('40000', '0'), {
    hikeAmount: '0.00', revisedSalary: '40000.00',
  });
});

test('hike calculation rounds half a paisa up', () => {
  assert.deepEqual(calculateAppraisalSalary('0.01', '50'), {
    hikeAmount: '0.01', revisedSalary: '0.02',
  });
});

test('salary calculation rejects malformed and out-of-range values', () => {
  assert.match(calculateAppraisalSalary('-1', '5').error, /cannot be negative/);
  assert.match(calculateAppraisalSalary('100', '101').error, /between 0 and 100/);
  assert.match(calculateAppraisalSalary('invalid', '10').error, /valid amounts/);
});

test('appraisal validation requires an existing employee and valid effective dates', () => {
  const errors = validateAppraisal({ employee: '9', appraisal_period: '', current_salary: '-10', hike_percentage: '105', performance_rating: '6', appraisal_date: '2026-04-01', effective_date: '2026-03-01' }, []);
  assert.equal(errors.employee, 'Select an employee from the directory.');
  assert.ok(errors.appraisal_period);
  assert.ok(errors.current_salary);
  assert.ok(errors.hike_percentage);
  assert.ok(errors.performance_rating);
  assert.ok(errors.effective_date);
});

test('appraisal decision validation requires coded hold reason and approved hike', () => {
  assert.ok(validateAppraisalDecision({ decision: 'on_hold' }).hold_reason_code);
  assert.ok(validateAppraisalDecision({ decision: 'approved', approved_hike_percentage: '' }).approved_hike_percentage);
  assert.ok(validateAppraisalDecision({ decision: 'approved', approved_hike_percentage: '5' }).decision_remarks);
  assert.ok(validateAppraisalDecision({ decision: 'rejected' }).decision_remarks);
  assert.deepEqual(validateAppraisalDecision({ decision: 'on_hold', hold_reason_code: 'budget_constraints' }), {});
  assert.deepEqual(validateAppraisalDecision({ decision: 'approved', approved_hike_percentage: '8', decision_remarks: 'Approved' }), {});
});
