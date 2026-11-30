import React, { useState } from 'react';
import { Printer, Users, Wallet, CalendarCheck, BadgeDollarSign, Download } from 'lucide-react';
import { formatReportInr, reportViewState } from '../../services/reportService';
import { useReportsWorkspace } from '../../services/useReportsWorkspace';
import { reportService } from '../../services/reportApi';
import { ReportVisualizations } from './ReportVisualizations';

const selectClass = 'block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700';
const initialFilters = { start_date: '', end_date: '', department: '', employee: '', payroll_period: '', leave_status: '', payroll_status: '', appraisal_decision: '', attendance_status: '' };

function SummaryCard({ label, value, detail, icon: Icon, tone }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 truncate text-xl font-semibold text-slate-900">{value}</p><p className="mt-1 text-[11px] text-slate-400">{detail}</p></div><span className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span></div></article>;
}

export default function ReportsAnalyticsApi() {
  const [filters, setFilters] = useState(initialFilters);
  const workspace = useReportsWorkspace(filters);
  const report = workspace.report;
  const change = (name, value) => { setFilters((current) => ({ ...current, [name]: value })); workspace.retry(); };
  const employeeScope = report?.scope === 'employee';

  const exportReport = async (type, format = 'csv') => {
    try {
      const result = await reportService.exportFile(type, format);
      const blobUrl = URL.createObjectURL(result.data);
      const anchor = document.createElement('a'); anchor.href = blobUrl;
      anchor.download = `paywise-${type}.${format}`; anchor.click(); URL.revokeObjectURL(blobUrl);
    } catch { /* workspace error state is reserved for the live summary request */ }
  };

  const viewState = reportViewState(workspace);
  if (viewState === 'loading') return <section className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading report data…</section>;
  if (viewState === 'error') return <section className="rounded-xl border border-rose-200 bg-white p-6"><p role="alert" className="text-sm text-rose-700">{workspace.error}</p><button className="mt-3 rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white" onClick={workspace.retry}>Retry</button></section>;
  if (viewState === 'empty') return <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No report data is available.</div>;

  return <section className="reports-screen space-y-6">
    <header className="no-print flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Intelligence & insights</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{employeeScope ? 'My reports' : 'Reports & analytics'}</h2><p className="mt-1 text-sm text-slate-500">Live summaries from employee, attendance, leave, appraisal, salary component, and payroll records.</p></div><button type="button" onClick={() => window.print()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"><Printer className="h-4 w-4" />Print / Save as PDF</button></header>
    <div className="no-print flex flex-wrap gap-2">{(employeeScope ? ['payroll','leaves','salary_history'] : ['payroll','leaves','appraisals','salary_history','departments']).flatMap((type) => ['csv','xlsx'].map((format) => <button key={`${type}-${format}`} type="button" onClick={() => exportReport(type, format)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium capitalize text-slate-700"><Download size={14} />{format.toUpperCase()} · {type.replace('_',' ')}</button>))}</div>
    {workspace.error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{workspace.error}</div>}
    <div className="no-print grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <label className="space-y-1 text-[11px] font-medium text-slate-500">Start date<input className={selectClass} type="date" value={filters.start_date} onChange={(event) => change('start_date', event.target.value)} /></label>
      <label className="space-y-1 text-[11px] font-medium text-slate-500">End date<input className={selectClass} type="date" value={filters.end_date} onChange={(event) => change('end_date', event.target.value)} /></label>
      {workspace.canManage && <label className="space-y-1 text-[11px] font-medium text-slate-500">Department<select className={selectClass} value={filters.department} onChange={(event) => change('department', event.target.value)}><option value="">All departments</option>{workspace.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {workspace.canManage && <label className="space-y-1 text-[11px] font-medium text-slate-500">Employee<select className={selectClass} value={filters.employee} onChange={(event) => change('employee', event.target.value)}><option value="">All employees</option>{workspace.employees.map((item) => <option key={item.id} value={item.id}>{item.first_name} {item.last_name} · {item.employee_id}</option>)}</select></label>}
      <label className="space-y-1 text-[11px] font-medium text-slate-500">Payroll period<select className={selectClass} value={filters.payroll_period} onChange={(event) => change('payroll_period', event.target.value)}><option value="">All periods</option>{workspace.periods.map((item) => <option key={item.id} value={item.id}>{item.start_date} – {item.end_date}</option>)}</select></label>
      <label className="space-y-1 text-[11px] font-medium text-slate-500">Attendance status<select className={selectClass} value={filters.attendance_status} onChange={(event) => change('attendance_status', event.target.value)}><option value="">All</option><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="half_day">Half-day</option></select></label>
      <label className="space-y-1 text-[11px] font-medium text-slate-500">Leave status<select className={selectClass} value={filters.leave_status} onChange={(event) => change('leave_status', event.target.value)}><option value="">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label>
      <label className="space-y-1 text-[11px] font-medium text-slate-500">Finalized payroll status<select className={selectClass} value={filters.payroll_status} onChange={(event) => change('payroll_status', event.target.value)}><option value="">Approved and paid</option><option value="approved">Approved</option><option value="paid">Paid</option></select></label>
      {workspace.canManage && <label className="space-y-1 text-[11px] font-medium text-slate-500">Appraisal decision<select className={selectClass} value={filters.appraisal_decision} onChange={(event) => change('appraisal_decision', event.target.value)}><option value="">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="on_hold">On hold</option></select></label>}
      <button type="button" onClick={() => { setFilters(initialFilters); workspace.retry(); }} className="self-end rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">Clear filters</button>
    </div>
    {workspace.loading && <p role="status" className="text-xs text-slate-500">Updating report…</p>}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <SummaryCard label={employeeScope ? 'Your profile' : 'Active employees'} value={report.employee_count} detail={employeeScope ? 'Your employee record' : 'Matching active employee records'} icon={Users} tone="bg-violet-50 text-violet-700" />
      <SummaryCard label="Payroll gross" value={formatReportInr(report.payroll.summary.gross)} detail={`${report.payroll.summary.record_count} approved or paid records`} icon={Wallet} tone="bg-emerald-50 text-emerald-700" />
      <SummaryCard label="Payroll deductions" value={formatReportInr(report.payroll.summary.deductions)} detail="Recorded by payroll backend" icon={BadgeDollarSign} tone="bg-amber-50 text-amber-700" />
      <SummaryCard label="Payroll net" value={formatReportInr(report.payroll.summary.net)} detail="Approved and paid records" icon={Wallet} tone="bg-teal-50 text-teal-700" />
      <SummaryCard label="Attendance records" value={report.attendance.total_records} detail="Matching date and status filters" icon={CalendarCheck} tone="bg-sky-50 text-sky-700" />
      <SummaryCard label="Leave requests" value={report.leave.total_requests} detail={`${report.leave.approved_days} approved days`} icon={CalendarCheck} tone="bg-violet-50 text-violet-700" />
    </div>
    <ReportVisualizations report={report} canManage={workspace.canManage} />
    {workspace.canManage && <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-4"><h3 className="text-sm font-semibold text-slate-900">Finalized payroll by department</h3><p className="mt-1 text-xs text-slate-500">Backend totals include approved and paid records only · INR</p></div><div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-3">Department</th><th className="px-4 py-3 text-right">Records</th><th className="px-4 py-3 text-right">Gross</th><th className="px-4 py-3 text-right">Net</th></tr></thead><tbody className="divide-y divide-slate-100">{report.payroll.by_department.map((row) => <tr key={row.employee__department_id}><td className="px-4 py-3">{row.employee__department__name}</td><td className="px-4 py-3 text-right">{row.record_count}</td><td className="px-4 py-3 text-right">{formatReportInr(row.gross)}</td><td className="px-4 py-3 text-right font-semibold">{formatReportInr(row.net)}</td></tr>)}{!report.payroll.by_department.length && <tr><td colSpan="4" className="p-8 text-center text-sm text-slate-500">No finalized payroll records match these filters.</td></tr>}</tbody></table></div></article>}
  </section>;
}
