import test from 'node:test';
import assert from 'node:assert/strict';
import { createReportService, formatReportInr, reportErrorMessage, reportViewState } from './reportService.js';

test('report service sends selected filters to the API', async () => {
  const calls = [];
  const service = createReportService({ get: async (...args) => { calls.push(args); return { data: { scope: 'organization' } }; } });
  const filters = { start_date: '2026-01-01', end_date: '2026-01-31', department: '4', payroll_period: '8' };
  assert.deepEqual(await service.overview(filters), { scope: 'organization' });
  assert.deepEqual(calls, [['/reports/overview/', { params: filters }]]);
});

test('report service propagates API failures for the error state', async () => {
  const error = new Error('offline');
  const service = createReportService({ get: async () => { throw error; } });
  await assert.rejects(service.overview(), (caught) => caught === error);
  assert.match(reportErrorMessage(error), /Check your connection/);
  assert.equal(reportErrorMessage({ response: { data: { department: ['Invalid department.'] } } }), 'department: Invalid department.');
});

test('report payroll values use INR formatting and preserve empty states', () => {
  assert.equal(formatReportInr('1234567.5'), '₹12,34,567.50');
  assert.equal(formatReportInr(null), '—');
});

test('report screen state covers loading, API error, and empty responses', () => {
  assert.equal(reportViewState({ loading: true, error: '', report: null }), 'loading');
  assert.equal(reportViewState({ loading: false, error: 'offline', report: null }), 'error');
  assert.equal(reportViewState({ loading: false, error: '', report: null }), 'empty');
  assert.equal(reportViewState({ loading: false, error: '', report: {} }), 'ready');
});
