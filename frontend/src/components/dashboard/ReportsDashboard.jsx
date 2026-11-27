import React from 'react';
import { Users, Wallet, CalendarCheck, BadgeDollarSign } from 'lucide-react';
import { formatReportInr, reportViewState } from '../../services/reportService';
import { useReportsWorkspace } from '../../services/useReportsWorkspace';
import { ReportVisualizations } from './ReportVisualizations';

function Card({ title, value, subtitle, Icon }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between"><div><p className="text-xs text-slate-500">{title}</p><p className="mt-1 text-xl font-semibold text-slate-900">{value}</p><p className="mt-1 text-[11px] text-slate-400">{subtitle}</p></div><span className="rounded-lg bg-violet-50 p-2 text-violet-700"><Icon className="h-5 w-5" /></span></div></article>;
}

export default function ReportsDashboard({ identity }) {
  const workspace = useReportsWorkspace(undefined, { identity, loadFilterOptions: false });
  const viewState = reportViewState(workspace);
  if (viewState === 'loading') return <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading workforce analytics…</div>;
  if (viewState === 'error') return <div className="rounded-xl border border-rose-200 bg-white p-5"><p role="alert" className="text-sm text-rose-700">{workspace.error}</p><button onClick={workspace.retry} className="mt-2 text-sm text-indigo-700 underline">Retry</button></div>;
  const report = workspace.report;
  if (!report) return null;
  return <section className="space-y-5"><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5"><Card title={report.scope === 'employee' ? 'Your profile' : 'Active employees'} value={report.employee_count} subtitle={report.scope === 'employee' ? 'Your employee record' : 'From employee records'} Icon={Users} /><Card title="Payroll gross" value={formatReportInr(report.payroll.summary.gross)} subtitle={`${report.payroll.summary.record_count} approved or paid records`} Icon={Wallet} /><Card title="Payroll deductions" value={formatReportInr(report.payroll.summary.deductions)} subtitle="Recorded by payroll backend" Icon={BadgeDollarSign} /><Card title="Payroll net" value={formatReportInr(report.payroll.summary.net)} subtitle="Approved and paid records" Icon={Wallet} /><Card title="Attendance and leave" value={`${report.attendance.total_records} / ${report.leave.total_requests}`} subtitle={`${report.leave.approved_days} approved leave days`} Icon={CalendarCheck} /></div><ReportVisualizations report={report} canManage={workspace.canManage} /></section>;
}
