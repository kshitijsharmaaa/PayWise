export function dashboardPathForRole(role) {
  if (role === 'hr') return '/';
  if (role === 'employee') return '/employee';
  return '/access-required';
}
