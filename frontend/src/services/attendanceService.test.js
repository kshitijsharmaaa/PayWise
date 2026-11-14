import test from 'node:test';
import assert from 'node:assert/strict';
import { attendanceErrorMessage, attendanceViewState, canManageAttendance, createAttendanceService, formatAttendanceDate, formatAttendanceTime } from './attendanceService.js';

function mockClient() {
  const calls = [];
  return {
    calls,
    get: async (...args) => { calls.push(['get', ...args]); return { data: [] }; },
    post: async (...args) => { calls.push(['post', ...args]); return { data: { id: 1 } }; },
    patch: async (...args) => { calls.push(['patch', ...args]); return { data: { id: 1 } }; },
  };
}

test('attendance API sends date, department, status, and search filters to the backend', async () => {
  const client = mockClient();
  await createAttendanceService(client).list({ start_date: '2026-06-01', end_date: '2026-06-30', status: 'late', department: '4', search: 'PW-4' });
  assert.deepEqual(client.calls, [['get', '/attendance/', { params: { start_date: '2026-06-01', end_date: '2026-06-30', status: 'late', department: '4', search: 'PW-4' } }]]);
});

test('attendance API supports staff create and edit actions', async () => {
  const client = mockClient(); const service = createAttendanceService(client);
  await service.create({ employee: 2, attendance_date: '2026-06-04', status: 'present' });
  await service.update(9, { check_out: '17:00:00' });
  assert.deepEqual(client.calls.map(([method, url]) => [method, url]), [['post', '/attendance/'], ['patch', '/attendance/9/']]);
});

test('attendance loading keeps API errors available for retry UI', async () => {
  const failure = new Error('offline');
  await assert.rejects(createAttendanceService({ get: async () => { throw failure; } }).list(), (error) => error === failure);
  assert.match(attendanceErrorMessage(failure), /Check your connection/);
  assert.equal(attendanceErrorMessage({ response: { data: { check_out: ['Must be after check-in.'] } } }), 'check_out: Must be after check-in.');
});

test('attendance date and time formatting handles empty values', () => {
  assert.equal(formatAttendanceDate('2026-06-04'), '04 Jun 2026');
  assert.equal(formatAttendanceTime('09:05:00'), '09:05 AM');
  assert.equal(formatAttendanceTime(null), '—');
});

test('only backend-authorized HR/admin profiles expose attendance management', () => {
  assert.equal(canManageAttendance({ can_manage: true }), true);
  assert.equal(canManageAttendance({ can_manage: false }), false);
  assert.equal(canManageAttendance(null), false);
});

test('attendance workspace distinguishes loading, API error, empty, and populated results', () => {
  assert.equal(attendanceViewState({ loading: true, error: '', records: [] }), 'loading');
  assert.equal(attendanceViewState({ loading: false, error: 'offline', records: [] }), 'error');
  assert.equal(attendanceViewState({ loading: false, error: '', records: [] }), 'empty');
  assert.equal(attendanceViewState({ loading: false, error: '', records: [{ id: 1 }] }), 'ready');
});
