import test from 'node:test';
import assert from 'node:assert/strict';
import { createSalaryHistoryService } from './salaryHistoryService.js';

test('salary history service requests real filtered records and creates initial entry', async () => {
  const calls = [];
  const api = {
    get: async (...args) => { calls.push(['get', ...args]); return { data: [{ id: 1 }] }; },
    post: async (...args) => { calls.push(['post', ...args]); return { data: { id: 2 } }; },
  };
  const service = createSalaryHistoryService(api);
  assert.deepEqual(await service.list({ search: 'EMP-1', employee: 7 }), [{ id: 1 }]);
  assert.deepEqual(await service.createInitial({ employee: 7, base_salary: '40000.00' }), { id: 2 });
  assert.deepEqual(calls, [
    ['get', '/appraisals/salary-history/', { params: { search: 'EMP-1', employee: 7 } }],
    ['post', '/appraisals/salary-history/', { employee: 7, base_salary: '40000.00' }],
  ]);
});
