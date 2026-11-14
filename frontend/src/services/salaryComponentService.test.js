import test from 'node:test';
import assert from 'node:assert/strict';
import { createSalaryComponentService } from './salaryComponentService.js';
import { getSalaryComponentCapabilities, validateSalaryComponent, visibleSalaryComponents } from './salaryComponentValidation.js';

function fakeClient() {
  const calls = [];
  return {
    calls,
    get: async (url) => { calls.push(['get', url]); return { data: [{ id: 9, employee: 4 }] }; },
    post: async (url, body) => { calls.push(['post', url, body]); return { data: { id: 9, employee: 4, is_active: false } }; },
    patch: async (url, body) => { calls.push(['patch', url, body]); return { data: { id: 9, employee: 4, ...body } }; },
  };
}

test('component loading calls the salary component collection endpoint', async () => {
  const client = fakeClient();
  const rows = await createSalaryComponentService(client).list();
  assert.equal(rows[0].id, 9);
  assert.deepEqual(client.calls[0], ['get', '/salary-components/']);
});

test('component creation sends configured values to the collection endpoint', async () => {
  const client = fakeClient();
  const payload = { employee: 4, component_type: 'allowance', name: 'HRA', amount: '12000.00', effective_start_date: '2026-04-01' };
  const result = await createSalaryComponentService(client).create(payload);
  assert.equal(result.id, 9);
  assert.deepEqual(client.calls[0], ['post', '/salary-components/', payload]);
});

test('component edits and activation use partial updates; deactivation uses the action endpoint', async () => {
  const client = fakeClient();
  const service = createSalaryComponentService(client);
  await service.update(9, { amount: '13500.00' });
  await service.activate(9);
  await service.deactivate(9);
  assert.deepEqual(client.calls, [
    ['patch', '/salary-components/9/', { amount: '13500.00' }],
    ['patch', '/salary-components/9/', { is_active: true }],
    ['post', '/salary-components/9/deactivate/', undefined],
  ]);
});

test('component API failures stay rejected for the interface to display', async () => {
  const error = new Error('Network unavailable');
  const service = createSalaryComponentService({ get: async () => { throw error; } });
  await assert.rejects(service.list(), (received) => received === error);
});

test('component validation requires employee, name, type, positive amount, and valid dates', () => {
  const errors = validateSalaryComponent({});
  for (const field of ['employee', 'name', 'component_type', 'amount', 'effective_start_date']) assert.ok(errors[field]);
  assert.ok(validateSalaryComponent({ employee: '4', component_type: 'allowance', name: 'HRA', amount: '0', effective_start_date: '2026-05-01', effective_end_date: '2026-04-30' }).amount);
  assert.ok(validateSalaryComponent({ employee: '4', component_type: 'allowance', name: 'HRA', amount: '100', effective_start_date: '2026-05-01', effective_end_date: '2026-04-30' }).effective_end_date);
});

test('employees can view only components tied to their own employee profile', () => {
  const records = [{ id: 1, employee: 4 }, { id: 2, employee: 5 }];
  assert.deepEqual(visibleSalaryComponents(records, { id: 4 }, false), [records[0]]);
  assert.deepEqual(visibleSalaryComponents(records, null, false), []);
  assert.equal(getSalaryComponentCapabilities(false).canManage, false);
  assert.equal(getSalaryComponentCapabilities(true).canManage, true);
});
