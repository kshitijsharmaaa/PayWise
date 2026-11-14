import test from 'node:test';
import assert from 'node:assert/strict';
import { createPayrollService } from './payrollService.js';
import { canApprovePayroll, formatInr, payrollEmployeeIdFromToken, recordsForPeriod, visiblePayrollRecords } from './payrollPresentation.js';

function mockClient() {
  const calls = [];
  const response = (method) => async (url, body) => { calls.push([method, url, body]); return { data: { id: 12, status: 'processed' } }; };
  return { calls, get: response('get'), post: response('post'), patch: response('patch'), delete: response('delete') };
}

test('payroll service lists periods and records and creates records', async () => {
  const client = mockClient(); const service = createPayrollService(client);
  await service.listPeriods(); await service.listRecords();
  await service.createPeriod({ start_date: '2026-11-01', end_date: '2026-11-30' });
  await service.createRecord({ employee: 4, period: 3, basic_salary: '42000.00' });
  assert.deepEqual(client.calls.map(([method, url]) => [method, url]), [
    ['get', '/payroll/periods/'], ['get', '/payroll/records/'],
    ['post', '/payroll/periods/'], ['post', '/payroll/records/'],
  ]);
});

test('payroll service calls workflow and adjustment endpoints', async () => {
  const client = mockClient(); const service = createPayrollService(client);
  await service.process(12); await service.approve(12); await service.markPaid(12);
  await service.listAdjustments();
  await service.createAdjustment({ payroll_record: 12, adjustment_type: 'bonus', amount: '100.00', reason: 'Spot award' });
  await service.updateAdjustment(7, { amount: '150.00' }); await service.deleteAdjustment(7);
  assert.deepEqual(client.calls.map(([method, url]) => [method, url]), [
    ['post', '/payroll/records/12/process/'], ['post', '/payroll/records/12/approve/'],
    ['post', '/payroll/records/12/mark-paid/'], ['get', '/payroll/adjustments/'],
    ['post', '/payroll/adjustments/'], ['patch', '/payroll/adjustments/7/'], ['delete', '/payroll/adjustments/7/'],
  ]);
});

test('payroll service leaves API failures available to the screen', async () => {
  const failure = new Error('Backend unavailable');
  const service = createPayrollService({ get: async () => { throw failure; } });
  await assert.rejects(service.listRecords(), (error) => error === failure);
});

test('period and status filtering handles empty periods and preserves API totals', () => {
  const records = [
    { id: 1, period: 2, status: 'draft', gross_salary: '45000.00', net_salary: '43200.00' },
    { id: 2, period: 3, status: 'paid', gross_salary: '53000.00', net_salary: '50100.00' },
  ];
  assert.deepEqual(recordsForPeriod(records, 9), []);
  assert.deepEqual(recordsForPeriod(records, 2, 'draft'), [records[0]]);
  assert.equal(recordsForPeriod(records, 2)[0].gross_salary, '45000.00');
});

test('INR formatting renders two decimal places', () => {
  assert.equal(formatInr('1234.5'), '₹1,234.50');
  assert.equal(formatInr(null), '—');
});

test('workflow permission presentation enforces processor/approver separation', () => {
  const record = { status: 'processed', processed_by: 8 };
  assert.equal(canApprovePayroll(record, true, 8), false);
  assert.equal(canApprovePayroll(record, true, 9), true);
  assert.equal(canApprovePayroll({ ...record, status: 'draft' }, true, 9), false);
  assert.equal(canApprovePayroll(record, false, 9), false);
});

test('employee payroll view filters out other employees and non-final states', () => {
  const records = [
    { id: 1, employee: 4, status: 'paid' }, { id: 2, employee: 4, status: 'draft' },
    { id: 3, employee: 5, status: 'approved' },
  ];
  assert.deepEqual(visiblePayrollRecords(records, { id: 4 }, false), [records[0]]);
  assert.deepEqual(visiblePayrollRecords(records, null, false), []);
  assert.equal(visiblePayrollRecords(records, null, true).length, 3);
});

test('JWT subject helper reads the current user id for UI workflow affordances', () => {
  const encoded = globalThis.btoa(JSON.stringify({ user_id: 8 }));
  assert.equal(payrollEmployeeIdFromToken(`header.${encoded}.signature`), 8);
  assert.equal(payrollEmployeeIdFromToken('invalid'), null);
});
