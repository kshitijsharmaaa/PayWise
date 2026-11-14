import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSidebarModel, sidebarNavigation } from './sidebarModel.js';

const itemIds = (model) => model.groups.flatMap((group) => group.items.map((item) => item.id));
const itemById = (model, id) => model.groups.flatMap((group) => group.items).find((item) => item.id === id);

test('HR/admin navigation includes management actions and uses actual report badges', () => {
  const model = buildSidebarModel({
    identity: { can_manage: true, profile: null, user: { first_name: 'Alex', last_name: 'HR' } },
    report: { employee_count: 24, leave: { by_status: { pending: 3 } } },
  });
  assert.ok(itemIds(model).includes('employees'));
  assert.ok(itemIds(model).includes('appraisals'));
  assert.equal(itemById(model, 'employees').badge, '24');
  assert.equal(itemById(model, 'leaves').badge, '3 Pending');
  assert.equal(model.name, 'Alex HR');
  assert.equal(model.role, 'HR / Administrator');
});

test('employee navigation hides HR-only management actions and organization badges', () => {
  const model = buildSidebarModel({
    identity: { can_manage: false, profile: { first_name: 'Sam', last_name: 'Employee', employee_id: 'PW-123', department: 2 } },
    departmentName: 'Operations',
    report: { employee_count: 99, leave: { by_status: { pending: 8 } } },
  });
  assert.deepEqual(itemIds(model).filter((id) => ['departments', 'appraisals', 'settings'].includes(id)), []);
  assert.equal(itemById(model, 'employees').label, 'My Profile');
  assert.equal(itemById(model, 'leaves').badge, undefined);
  assert.equal(itemById(model, 'employees').badge, undefined);
  assert.equal(model.name, 'Sam Employee');
  assert.equal(model.employeeId, 'PW-123');
  assert.equal(model.department, 'Operations');
  assert.equal(model.role, 'Employee');
});

test('loading, missing profile, and API failure never imply management access', () => {
  const loading = buildSidebarModel({ loading: true });
  assert.equal(loading.name, 'Loading profile…');
  assert.equal(loading.canManage, false);
  const missing = buildSidebarModel({ identity: { can_manage: false, profile: null, user: {} } });
  assert.equal(missing.name, 'Signed-in account');
  assert.equal(missing.role, 'Account');
  const failed = buildSidebarModel({ error: 'offline' });
  assert.equal(failed.name, 'Profile unavailable');
  assert.equal(failed.canManage, false);
  assert.equal(itemById(failed, 'employees').badge, undefined);
});

test('manager badges are omitted when report values are unavailable or invalid', () => {
  const model = buildSidebarModel({ identity: { can_manage: true }, report: { employee_count: 'unknown', leave: {} } });
  assert.equal(itemById(model, 'employees').badge, undefined);
  assert.equal(itemById(model, 'leaves').badge, undefined);
  assert.ok(sidebarNavigation(false).flatMap((group) => group.items).every((item) => !('badge' in item)));
});
