import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  Coins,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  RotateCw,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import Badge from '../common/Badge';
import EmployeeSidebar from '../layout/EmployeeSidebar';
import StatCard from './StatCard';
import {
  attendanceService,
  currentAccountService,
  leaveRequestService,
  payrollPeriodService,
  payrollRecordService,
  salaryAssignmentService,
  salaryComponentService,
} from '../../services/organizationApi';
import { formatINR } from '../../utils/currency';

const tabTitles = {
  'my-dashboard': 'My Dashboard',
  'my-attendance': 'My Attendance',
  'my-leave': 'My Leave',
  'my-salary': 'My Salary',
  'my-payslips': 'My Payslips',
  'my-profile': 'My Profile',
};

const initialLeaveForm = { leave_type: 'annual', start_date: '', end_date: '', reason: '' };

function recordsFrom(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function prettyDate(value) {
  if (!value) return '—';
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function decimalCents(value) {
  const [whole = '0', fraction = ''] = String(value ?? '0').split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
}

function centsToINR(cents) {
  return formatINR(Number(cents) / 100);
}

function SectionHeading({ eyebrow, title, detail, action }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">{eyebrow}</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
        {detail && <p className="mt-1 text-sm text-slate-500">{detail}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptyState({ children }) {
  return <p className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-6 text-center text-sm text-slate-500">{children}</p>;
}

function StatusBadge({ value }) {
  const variant = value === 'approved' || value === 'paid' || value === 'present'
    ? 'success'
    : value === 'rejected' || value === 'absent'
      ? 'danger'
      : value === 'late' || value === 'pending'
        ? 'warning'
        : 'neutral';
  return <Badge variant={variant}>{String(value || '—').replaceAll('_', ' ')}</Badge>;
}

export default function EmployeeDashboard() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('my-dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [account, setAccount] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [salaryComponents, setSalaryComponents] = useState([]);
  const [payrollRecords, setPayrollRecords] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [salaryAssignments, setSalaryAssignments] = useState([]);
  const [dataWarnings, setDataWarnings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [leaveForm, setLeaveForm] = useState(initialLeaveForm);
  const [leaveSaving, setLeaveSaving] = useState(false);
  const [leaveMessage, setLeaveMessage] = useState('');
  const [leaveError, setLeaveError] = useState('');
  const [monthContext] = useState(() => {
    const today = new Date();
    return { month: today.getMonth(), year: today.getFullYear(), date: localDateKey(today) };
  });

  const loadData = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) setLoading(true);
    setLoadError('');
    const results = await Promise.allSettled([
      currentAccountService.retrieve(),
      attendanceService.list(),
      leaveRequestService.list(),
      salaryComponentService.list(),
      payrollRecordService.list(),
      payrollPeriodService.list(),
      salaryAssignmentService.list(),
    ]);
    const sourceNames = ['attendance', 'leave requests', 'salary components', 'payroll records', 'pay periods', 'salary assignments'];
    setDataWarnings(results.slice(1).flatMap((result, index) => (
      result.status === 'rejected' ? [sourceNames[index]] : []
    )));

    if (results[0].status === 'fulfilled') {
      setAccount(results[0].value);
    } else {
      setAccount(null);
      setLoadError('Your employee profile could not be loaded. Try refreshing the page.');
    }
    setAttendance(results[1].status === 'fulfilled' ? recordsFrom(results[1].value) : []);
    setLeaveRequests(results[2].status === 'fulfilled' ? recordsFrom(results[2].value) : []);
    setSalaryComponents(results[3].status === 'fulfilled' ? recordsFrom(results[3].value) : []);
    setPayrollRecords(results[4].status === 'fulfilled' ? recordsFrom(results[4].value) : []);
    setPeriods(results[5].status === 'fulfilled' ? recordsFrom(results[5].value) : []);
    setSalaryAssignments(results[6].status === 'fulfilled' ? recordsFrom(results[6].value) : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData({ showLoading: false }));
  }, [loadData]);

  const employee = account?.employee;
  const periodById = useMemo(() => new Map(periods.map((period) => [period.id, period])), [periods]);
  const finalizedPayroll = useMemo(
    () => payrollRecords.filter((record) => ['approved', 'paid'].includes(record.status)),
    [payrollRecords],
  );
  const currentMonthAttendance = useMemo(() => {
    return attendance.filter((record) => {
      const date = new Date(`${record.attendance_date}T00:00:00`);
      return date.getMonth() === monthContext.month && date.getFullYear() === monthContext.year;
    });
  }, [attendance, monthContext]);
  const activeComponents = salaryComponents.filter((component) => (
    component.is_active
    && component.effective_start_date <= monthContext.date
    && (!component.effective_end_date || component.effective_end_date >= monthContext.date)
  ));
  const currentSalaryAssignment = salaryAssignments.find((assignment) => (
    assignment.effective_start_date <= monthContext.date
    && (!assignment.effective_end_date || assignment.effective_end_date >= monthContext.date)
  ));
  const futureSalaryAssignment = salaryAssignments
    .filter((assignment) => assignment.effective_start_date > monthContext.date)
    .sort((left, right) => left.effective_start_date.localeCompare(right.effective_start_date))[0];
  const currentAllowances = activeComponents
    .filter((component) => component.component_type === 'allowance')
    .reduce((total, component) => total + decimalCents(component.amount), 0n);
  const currentDeductions = activeComponents
    .filter((component) => component.component_type === 'deduction')
    .reduce((total, component) => total + decimalCents(component.amount), 0n);
  const currentBasic = currentSalaryAssignment ? decimalCents(currentSalaryAssignment.basic_salary) : 0n;
  const currentGross = currentBasic + currentAllowances;
  const currentNet = currentGross - currentDeductions;
  const pendingLeaveCount = leaveRequests.filter((request) => request.status === 'pending').length;
  const latestPayroll = finalizedPayroll[0];
  const fullName = employee?.full_name || [account?.first_name, account?.last_name].filter(Boolean).join(' ') || 'there';

  async function submitLeave(event) {
    event.preventDefault();
    setLeaveSaving(true);
    setLeaveError('');
    setLeaveMessage('');
    try {
      await leaveRequestService.create(leaveForm);
      setLeaveForm(initialLeaveForm);
      setLeaveMessage('Your leave request was submitted and is pending review.');
      await loadData();
    } catch (error) {
      const data = error.response?.data;
      setLeaveError(data ? Object.values(data).flat().join(' ') : 'Could not submit the leave request. Try again.');
    } finally {
      setLeaveSaving(false);
    }
  }

  const changeTab = (tab) => setActiveTab(tab);
  const quickAction = (tab) => { setActiveTab(tab); setMobileOpen(false); };

  function renderPayrollRows(rows) {
    if (!rows.length) return <EmptyState>No approved or paid payroll records are available yet.</EmptyState>;
    return (
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead><tr><th className="px-4 py-3">Pay period</th><th className="px-4 py-3">Net salary</th><th className="px-4 py-3">Status</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((record) => {
              const period = periodById.get(record.period);
              return <tr key={record.id}>
                <td className="px-4 py-3 text-slate-700">{period ? `${prettyDate(period.start_date)} – ${prettyDate(period.end_date)}` : 'Payroll period'}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">{formatINR(record.net_salary)}</td>
                <td className="px-4 py-3"><StatusBadge value={record.status} /></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    );
  }

  function renderContent() {
    if (activeTab === 'my-attendance') {
      const present = attendance.filter((record) => record.status === 'present').length;
      const late = attendance.filter((record) => record.status === 'late').length;
      return <div className="space-y-6">
        <SectionHeading eyebrow="Time & attendance" title="My Attendance" detail="Attendance records linked to your employee profile." action={<button type="button" onClick={loadData} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"><RotateCw className="h-4 w-4" /> Refresh</button>} />
        <div className="grid gap-4 sm:grid-cols-3"><StatCard title="Records this month" value={currentMonthAttendance.length} icon={CalendarCheck} colorScheme="indigo" /><StatCard title="Present records" value={present} icon={Clock3} colorScheme="emerald" /><StatCard title="Late records" value={late} icon={CalendarDays} colorScheme="amber" /></div>
        {attendance.length ? <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Check-in</th><th className="px-4 py-3">Check-out</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{attendance.map((record) => <tr key={record.id}><td className="px-4 py-3 text-slate-700">{prettyDate(record.attendance_date)}</td><td className="px-4 py-3 text-slate-600">{record.check_in || '—'}</td><td className="px-4 py-3 text-slate-600">{record.check_out || '—'}</td><td className="px-4 py-3"><StatusBadge value={record.status} /></td></tr>)}</tbody></table></div> : <EmptyState>No attendance records have been added for your profile yet.</EmptyState>}
      </div>;
    }

    if (activeTab === 'my-leave') {
      return <div className="space-y-6">
        <SectionHeading eyebrow="Time away" title="My Leave" detail="Submit and track your own leave requests. Leave balances are not provided by the current API." />
        <div className="grid gap-4 sm:grid-cols-3"><StatCard title="Pending" value={pendingLeaveCount} icon={Clock3} colorScheme="amber" /><StatCard title="Approved" value={leaveRequests.filter((request) => request.status === 'approved').length} icon={CalendarCheck} colorScheme="emerald" /><StatCard title="Rejected" value={leaveRequests.filter((request) => request.status === 'rejected').length} icon={CalendarDays} colorScheme="rose" /></div>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">Apply for leave</h3>
          <form onSubmit={submitLeave} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium text-slate-600">Leave type<select required value={leaveForm.leave_type} onChange={(event) => setLeaveForm((form) => ({ ...form, leave_type: event.target.value }))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5"><option value="annual">Annual</option><option value="sick">Sick</option><option value="personal">Personal</option><option value="unpaid">Unpaid</option><option value="other">Other</option></select></label>
            <div className="grid grid-cols-2 gap-3"><label className="space-y-1.5 text-sm font-medium text-slate-600">Start date<input required type="date" value={leaveForm.start_date} onChange={(event) => setLeaveForm((form) => ({ ...form, start_date: event.target.value }))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5" /></label><label className="space-y-1.5 text-sm font-medium text-slate-600">End date<input required type="date" min={leaveForm.start_date || undefined} value={leaveForm.end_date} onChange={(event) => setLeaveForm((form) => ({ ...form, end_date: event.target.value }))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5" /></label></div>
            <label className="space-y-1.5 text-sm font-medium text-slate-600 sm:col-span-2">Reason<textarea required rows="3" maxLength={4000} value={leaveForm.reason} onChange={(event) => setLeaveForm((form) => ({ ...form, reason: event.target.value }))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5" /></label>
            {leaveError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 sm:col-span-2">{leaveError}</p>}
            {leaveMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 sm:col-span-2">{leaveMessage}</p>}
            <div className="sm:col-span-2"><button disabled={leaveSaving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60"><Plus className="h-4 w-4" />{leaveSaving ? 'Submitting…' : 'Submit request'}</button></div>
          </form>
        </section>
        {leaveRequests.length ? <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr><th className="px-4 py-3">Type</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3">Submitted</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{leaveRequests.map((request) => <tr key={request.id}><td className="px-4 py-3 capitalize text-slate-700">{request.leave_type}</td><td className="px-4 py-3 text-slate-600">{prettyDate(request.start_date)} – {prettyDate(request.end_date)}</td><td className="px-4 py-3 text-slate-600">{prettyDate(request.submitted_at)}</td><td className="px-4 py-3"><StatusBadge value={request.status} /></td></tr>)}</tbody></table></div> : <EmptyState>You have not submitted any leave requests yet.</EmptyState>}
      </div>;
    }

    if (activeTab === 'my-salary') {
      return <div className="space-y-6">
        <SectionHeading eyebrow="Compensation" title="My Salary" detail="Current effective salary and finalized payroll history." />
        {loading ? <EmptyState>Loading your salary information…</EmptyState> : !currentSalaryAssignment ? <EmptyState>{futureSalaryAssignment ? `Your salary assignment is scheduled to start ${prettyDate(futureSalaryAssignment.effective_start_date)}.` : 'Your salary has not been assigned yet.'}</EmptyState> : <>
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">Monthly assignment effective from {prettyDate(currentSalaryAssignment.effective_start_date)}. Amounts use components effective today; tax and proration rules are not applied.</div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><StatCard title="Basic salary" value={centsToINR(currentBasic)} subvalue="Monthly basic" icon={CircleDollarSign} colorScheme="indigo" /><StatCard title="Allowances" value={centsToINR(currentAllowances)} subvalue="Applicable components" icon={Coins} colorScheme="emerald" /><StatCard title="Gross salary" value={centsToINR(currentGross)} subvalue="Basic + allowances" icon={CircleDollarSign} colorScheme="cyan" /><StatCard title="Deductions" value={centsToINR(currentDeductions)} subvalue="Applicable components" icon={CircleDollarSign} colorScheme="amber" /><StatCard title="Estimated net" value={centsToINR(currentNet)} subvalue="Gross minus deductions" icon={CircleDollarSign} colorScheme="rose" /></div>
        </>}
        <div className="grid gap-4 sm:grid-cols-2"><StatCard title="Latest net salary" value={latestPayroll ? formatINR(latestPayroll.net_salary) : 'Not available'} subvalue={latestPayroll ? `${periodById.get(latestPayroll.period)?.start_date || 'Finalized'} • ${latestPayroll.status}` : 'No approved or paid payroll record yet'} icon={CircleDollarSign} colorScheme="emerald" /><StatCard title="Active salary components" value={activeComponents.length} subvalue="Allowances and deductions assigned to your account" icon={Coins} colorScheme="indigo" /></div>
        <div className="space-y-3"><h3 className="text-base font-semibold text-slate-900">Assigned components</h3>{activeComponents.length ? <div className="grid gap-3 md:grid-cols-2">{activeComponents.map((component) => <article key={component.id} className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div><h4 className="font-semibold text-slate-800">{component.name}</h4><p className="mt-1 text-xs capitalize text-slate-500">{component.component_type}</p></div><strong className="text-base text-slate-900">{formatINR(component.amount)}</strong></div><p className="mt-3 text-xs text-slate-500">Effective {prettyDate(component.effective_start_date)}{component.effective_end_date ? ` to ${prettyDate(component.effective_end_date)}` : ' onward'}</p></article>)}</div> : <EmptyState>No active salary components are assigned to your profile.</EmptyState>}</div>
        <div className="space-y-3"><h3 className="text-base font-semibold text-slate-900">Payroll history</h3>{renderPayrollRows(finalizedPayroll)}</div>
      </div>;
    }

    if (activeTab === 'my-payslips') {
      return <div className="space-y-6">
        <SectionHeading eyebrow="Pay records" title="My Payslips" detail="View finalized payroll history associated with your account." />
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">The backend currently provides payroll records, but does not provide downloadable payslip documents.</div>
        {renderPayrollRows(finalizedPayroll)}
      </div>;
    }

    if (activeTab === 'my-profile') {
      return <div className="space-y-6">
        <SectionHeading eyebrow="Personal information" title="My Profile" detail="Profile information linked to your authenticated employee account." />
        {employee ? <div className="grid gap-4 sm:grid-cols-2">{[
          ['Full name', employee.full_name], ['Employee ID', employee.employee_id],
          ['Department', employee.department], ['Designation', employee.designation],
          ['Email', employee.email], ['Phone', employee.phone || 'Not provided'],
          ['Joining date', prettyDate(employee.hire_date)], ['Employment status', employee.employment_status],
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1.5 break-words text-sm font-semibold capitalize text-slate-800">{value || '—'}</p></div>)}</div> : <EmptyState>Employee profile information is unavailable.</EmptyState>}
      </div>;
    }

    return <div className="space-y-6">
      <SectionHeading eyebrow="Employee workspace" title={`Welcome, ${fullName}`} detail="Your personal attendance, leave, and payroll information." action={<button type="button" onClick={loadData} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"><RotateCw className="h-4 w-4" /> Refresh</button>} />
      {loadError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{loadError}</div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Attendance this month" value={loading ? '…' : currentMonthAttendance.length} subvalue="Records on your attendance profile" icon={CalendarCheck} colorScheme="indigo" />
        <StatCard title="Leave requests" value={loading ? '…' : leaveRequests.length} subvalue={pendingLeaveCount ? `${pendingLeaveCount} pending review` : 'Your submitted requests'} icon={CalendarDays} colorScheme="amber" />
        <StatCard title="Latest net salary" value={latestPayroll ? formatINR(latestPayroll.net_salary) : '—'} subvalue={latestPayroll ? `Status: ${latestPayroll.status}` : 'No finalized payroll record'} icon={CircleDollarSign} colorScheme="emerald" />
        <StatCard title="Active components" value={loading ? '…' : activeComponents.length} subvalue="Assigned allowances and deductions" icon={Coins} colorScheme="rose" />
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-slate-900">Your profile</h3><p className="mt-1 text-sm text-slate-500">{employee ? `${employee.employee_id} · ${employee.department} · ${employee.designation}` : 'Employee profile is not available.'}</p></div><button type="button" onClick={() => quickAction('my-profile')} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"><UserRound className="h-4 w-4" /> View profile</button></div>
      </section>
      <section>
        <h3 className="mb-3 text-base font-semibold text-slate-900">Quick actions</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <button type="button" onClick={() => quickAction('my-leave')} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-indigo-300"><span className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600"><Plus className="h-5 w-5" /></span><span><strong className="block text-sm text-slate-800">Apply for leave</strong><small className="text-xs text-slate-500">Submit a request for review</small></span></button>
          <button type="button" onClick={() => quickAction('my-attendance')} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-indigo-300"><span className="rounded-lg bg-emerald-50 p-2.5 text-emerald-700"><CalendarCheck className="h-5 w-5" /></span><span><strong className="block text-sm text-slate-800">View attendance</strong><small className="text-xs text-slate-500">Review your attendance records</small></span></button>
          <button type="button" onClick={() => quickAction('my-payslips')} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-indigo-300"><span className="rounded-lg bg-amber-50 p-2.5 text-amber-700"><ReceiptText className="h-5 w-5" /></span><span><strong className="block text-sm text-slate-800">Access payslips</strong><small className="text-xs text-slate-500">View finalized payroll history</small></span></button>
        </div>
      </section>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="space-y-3"><div className="flex items-center justify-between"><h3 className="text-base font-semibold text-slate-900">Recent attendance</h3><button type="button" onClick={() => quickAction('my-attendance')} className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">View all</button></div>{attendance.slice(0, 4).length ? <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">{attendance.slice(0, 4).map((record) => <div key={record.id} className="flex items-center justify-between border-b border-slate-100 px-4 py-3 last:border-0"><span className="text-sm text-slate-700">{prettyDate(record.attendance_date)}</span><StatusBadge value={record.status} /></div>)}</div> : <EmptyState>{loading ? 'Loading your attendance…' : 'No attendance records are available yet.'}</EmptyState>}</section>
        <section className="space-y-3"><div className="flex items-center justify-between"><h3 className="text-base font-semibold text-slate-900">Recent leave requests</h3><button type="button" onClick={() => quickAction('my-leave')} className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">View all</button></div>{leaveRequests.slice(0, 4).length ? <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">{leaveRequests.slice(0, 4).map((request) => <div key={request.id} className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 last:border-0"><span className="min-w-0"><strong className="block truncate text-sm capitalize text-slate-700">{request.leave_type} leave</strong><small className="text-xs text-slate-500">{prettyDate(request.start_date)} – {prettyDate(request.end_date)}</small></span><StatusBadge value={request.status} /></div>)}</div> : <EmptyState>{loading ? 'Loading your leave requests…' : 'You have no leave requests yet.'}</EmptyState>}</section>
      </div>
      <section className="space-y-3"><div className="flex items-center justify-between"><h3 className="text-base font-semibold text-slate-900">Recent payroll</h3><button type="button" onClick={() => quickAction('my-payslips')} className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">View history</button></div>{renderPayrollRows(finalizedPayroll.slice(0, 3))}</section>
    </div>;
  }

  return (
    <div className="paywise-workspace relative isolate flex min-h-screen text-slate-900">
      <EmployeeSidebar currentTab={activeTab} setCurrentTab={changeTab} isMobileOpen={mobileOpen} setIsMobileOpen={setMobileOpen} onChangePassword={() => navigate('/change-password')} onLogout={logout} />
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="paywise-topbar sticky top-0 z-30 flex min-h-[66px] items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open navigation" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"><Menu className="h-5 w-5" /></button>
            <div><h1 className="text-base font-semibold text-slate-900">{tabTitles[activeTab]}</h1><p className="hidden text-[11px] text-slate-500 sm:block">Your PayWise employee workspace</p></div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => navigate('/change-password')} aria-label="Change password" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"><KeyRound className="h-4 w-4" /><span className="hidden sm:inline">Password</span></button>
            <button type="button" onClick={logout} aria-label="Log out" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Logout</span></button>
          </div>
        </header>
        <main className="paywise-page flex-1 space-y-6 p-4 lg:p-8">
          {dataWarnings.length > 0 && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Some personal data could not be loaded: {dataWarnings.join(', ')}. Use Refresh to try again.</div>}
          {renderContent()}
        </main>
      </div>
    </div>
  );
}
