import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLeaveDays, validateLeaveApplication } from './leaveValidation.js';

test('leave duration counts both start and end dates', () => {
  assert.equal(calculateLeaveDays('2026-11-10', '2026-11-12'), 3);
  assert.equal(calculateLeaveDays('2026-11-10', '2026-11-10'), 1);
});

test('invalid or incomplete leave ranges have no duration', () => {
  assert.equal(calculateLeaveDays('2026-11-12', '2026-11-10'), 0);
  assert.equal(calculateLeaveDays('', '2026-11-10'), 0);
});

test('half-day leave requires one date', () => {
  assert.equal(validateLeaveApplication({ leave_type: 'annual', start_date: '2026-11-10', end_date: '2026-11-11', day_part: 'am', reason: 'Appointment' }).end_date, 'Half-day leave must apply to one date.');
});

test('application validation reports required fields and invalid dates', () => {
  assert.deepEqual(Object.keys(validateLeaveApplication({})).sort(), ['end_date', 'leave_type', 'reason', 'start_date']);
  assert.equal(validateLeaveApplication({ leave_type: 'annual', start_date: '2026-11-12', end_date: '2026-11-10', reason: 'Trip' }).end_date, 'End date cannot be before the start date.');
  assert.equal(validateLeaveApplication({ leave_type: 'annual', start_date: '2026-11-10', end_date: '2026-11-10', reason: '   ' }).reason, 'Reason for leave is required.');
});
