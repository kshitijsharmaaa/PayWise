import assert from 'node:assert/strict';
import test from 'node:test';
import { accessTokenDashboardRole, accessTokenRequiresPasswordChange } from '../src/auth/tokenStorage.js';
import { dashboardPathForRole } from '../src/auth/dashboardRouting.js';

globalThis.window = { atob: globalThis.atob };

function tokenWithClaims(claims) {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `header.${payload}.signature`;
}

test('HR and employee roles map to separate dashboards', () => {
  assert.equal(dashboardPathForRole('hr'), '/');
  assert.equal(dashboardPathForRole('employee'), '/employee');
  assert.equal(dashboardPathForRole('unassigned'), '/access-required');
});

test('role and first-login requirement are restored from an access token after refresh', () => {
  const hrAccess = tokenWithClaims({ role: 'hr', must_change_password: false });
  const employeeAccess = tokenWithClaims({ role: 'employee', must_change_password: false });
  const firstLoginAccess = tokenWithClaims({ role: 'employee', must_change_password: true });

  assert.equal(dashboardPathForRole(accessTokenDashboardRole(hrAccess)), '/');
  assert.equal(dashboardPathForRole(accessTokenDashboardRole(employeeAccess)), '/employee');
  assert.equal(accessTokenRequiresPasswordChange(firstLoginAccess), true);
});
