function countBadge(value, suffix = '') {
  const count = Number(value);
  return Number.isInteger(count) && count >= 0 ? `${count}${suffix}` : null;
}

export function sidebarNavigation(canManage, canReviewLeave = canManage, canReviewAppraisals = canManage) {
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
        { id: 'leaves', label: canReviewLeave ? 'Leave Requests' : 'My Leave' },
      ],
    },
    {
      group: 'Payroll & Compensation',
      items: [
        { id: 'salaries', label: 'Salary Components' },
        { id: 'salary-history', label: canManage ? 'Salary History' : 'My Salary History' },
        ...(canReviewAppraisals ? [{ id: 'appraisals', label: 'Appraisals & Hikes' }] : []),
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
  const canReviewLeave = identity?.can_review_leave === true || canManage;
  const canReviewAppraisals = identity?.can_review_appraisals === true || canManage;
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
    role: loading ? 'Loading' : canManage ? 'HR / Administrator' : canReviewLeave ? 'Reporting Manager' : profile ? 'Employee' : 'Account',
    groups: sidebarNavigation(canManage, canReviewLeave, canReviewAppraisals).map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        ...(canManage && item.id === 'employees' && employeeCount !== null ? { badge: employeeCount } : {}),
        ...(canReviewLeave && item.id === 'leaves' && pendingCount !== null ? { badge: pendingCount, badgeVariant: 'warning' } : {}),
      })),
    })),
  };
}
