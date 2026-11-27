function countBadge(value, suffix = '') {
  const count = Number(value);
  return Number.isInteger(count) && count >= 0 ? `${count}${suffix}` : null;
}

export function sidebarNavigation(canManage) {
  const groups = [
    { group: 'Overview', items: [{ id: 'dashboard', label: 'Dashboard' }] },
    {
      group: 'Organization',
      items: canManage
        ? [{ id: 'employees', label: 'Employees' }, { id: 'departments', label: 'Departments' }]
        : [{ id: 'employees', label: 'My Profile' }],
    },
    {
      group: 'Time & Attendance',
      items: [
        { id: 'attendance', label: 'Attendance' },
        { id: 'leaves', label: canManage ? 'Leave Requests' : 'My Leave' },
      ],
    },
    {
      group: 'Salary Details',
      items: [
        { id: 'salaries', label: 'Salary Components' },
        { id: 'salary-history', label: canManage ? 'Salary History' : 'My Salary History' },
        ...(canManage ? [{ id: 'appraisals', label: 'Appraisals & Hikes' }] : []),
      ],
    },
    {
      group: 'Payroll',
      items: [
        { id: 'payroll', label: canManage ? 'Payroll Processing' : 'My Payroll' },
        { id: 'payslips', label: 'Employee Payslips' },
      ],
    },
    {
      group: 'Intelligence',
      items: [{ id: 'reports', label: canManage ? 'Reports & Analytics' : 'My Reports' }],
    },
  ];
  if (canManage) groups.push({ group: 'Configuration', items: [{ id: 'settings', label: 'Settings' }] });
  return groups;
}

export function buildSidebarModel({ identity, departmentName, report, loading = false, error = '' }) {
  const canManage = identity?.can_manage === true;
  const profile = identity?.profile || null;
  const apiUser = identity?.user || {};
  const name = [profile?.first_name || apiUser.first_name, profile?.last_name || apiUser.last_name]
    .filter(Boolean).join(' ').trim() || apiUser.username || profile?.email || '';
  const employeeCount = canManage ? countBadge(report?.employee_count) : null;
  const pendingCount = canManage ? countBadge(report?.leave?.by_status?.pending, ' Pending') : null;

  return {
    canManage,
    loading,
    error,
    name: loading ? 'Loading profile…' : name || (error ? 'Profile unavailable' : 'Signed-in account'),
    employeeId: profile?.employee_id || '',
    department: departmentName || '',
    role: loading ? 'Loading' : canManage ? 'HR / Administrator' : profile ? 'Employee' : 'Account',
    groups: sidebarNavigation(canManage).map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        ...(canManage && item.id === 'employees' && employeeCount !== null ? { badge: employeeCount } : {}),
        ...(canManage && item.id === 'leaves' && pendingCount !== null ? { badge: pendingCount, badgeVariant: 'warning' } : {}),
      })),
    })),
  };
}
