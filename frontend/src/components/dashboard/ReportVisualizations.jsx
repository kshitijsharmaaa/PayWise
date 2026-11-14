import React from 'react';
import { Activity, BadgeDollarSign, Building2, CalendarCheck, ChartNoAxesCombined, Wallet } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatReportInr } from '../../services/reportService';

const cardClass = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5';
const tooltipStyle = { border: '1px solid #e5ded1', borderRadius: 10, background: '#fff', fontSize: 12 };
const monthLabel = (item) => new Date(`${item.period__start_date}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

function ChartCard({ title, subtitle, icon: Icon, children }) {
  return <article className={cardClass}><div className="mb-4 flex items-start gap-3"><span className="rounded-lg bg-violet-50 p-2 text-violet-700"><Icon className="h-4 w-4" /></span><div><h3 className="text-sm font-semibold text-slate-900">{title}</h3><p className="mt-1 text-xs text-slate-500">{subtitle}</p></div></div>{children}</article>;
}

function EmptyChart({ children = 'No records for this selection.' }) {
  return <div className="flex h-56 items-center justify-center rounded-lg bg-slate-50 px-4 text-center text-sm text-slate-500">{children}</div>;
}

export function ReportVisualizations({ report, canManage }) {
  const payroll = report.payroll || {};
  const trend = (payroll.trend || []).map((row) => ({ ...row, month: monthLabel(row) }));
  const attendance = Object.entries(report.attendance?.by_status || {}).map(([name, value]) => ({ name: name.replace('_', ' '), value }));
  const leaves = Object.entries(report.leave?.by_status || {}).map(([name, value]) => ({ name, value }));
  const appraisals = Object.entries(report.appraisals?.by_decision || {}).map(([name, value]) => ({ name: name.replace('_', ' '), value }));
  const salaries = report.salary_distribution || [];
  const components = report.salary_components || [];
  const salaryData = salaries.map((row) => ({ ...row, salary_label: formatReportInr(row.salary) }));
  const chart = (data, key, name, color = '#8d7154') => data.length ? <div className="h-56 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}><CartesianGrid stroke="#e9e3d8" strokeDasharray="3 3" vertical={false} /><XAxis dataKey={key} tickLine={false} axisLine={false} tick={{ fill: '#777166', fontSize: 10 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#918a7d', fontSize: 10 }} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="value" name={name} fill={color} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyChart />;

  return <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
    {canManage && <ChartCard title="Employees by department" subtitle="Active employee profiles" icon={Building2}>{chart((report.department_distribution || []).map((row) => ({ name: row.department__name, value: row.employee_count })), 'name', 'Employees')}</ChartCard>}
    <ChartCard title="Attendance summary" subtitle={`${report.attendance?.total_records || 0} matching attendance records`} icon={Activity}>{chart(attendance, 'name', 'Records', '#5c8297')}</ChartCard>
    <ChartCard title="Leave request status" subtitle={`${report.leave?.approved_days || 0} approved leave days in the selected range`} icon={CalendarCheck}>{chart(leaves, 'name', 'Requests', '#8b9b72')}</ChartCard>
    <ChartCard title="Finalized payroll trend" subtitle="Approved and paid backend payroll totals · INR" icon={ChartNoAxesCombined}>{trend.length ? <div className="h-56 w-full"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}><CartesianGrid stroke="#e9e3d8" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: '#777166', fontSize: 10 }} /><YAxis tickFormatter={(value) => `₹${Math.round(value / 1000)}k`} tickLine={false} axisLine={false} width={54} tick={{ fill: '#918a7d', fontSize: 10 }} /><Tooltip formatter={(value) => formatReportInr(value)} contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} /><Area type="monotone" dataKey="gross" name="Gross" stroke="#8d7154" fill="#eee6dc" /><Area type="monotone" dataKey="net" name="Net" stroke="#557d69" fill="#e4eee8" /></AreaChart></ResponsiveContainer></div> : <EmptyChart />}</ChartCard>
    {canManage && <ChartCard title="Appraisal decisions" subtitle="Appraisal records by decision" icon={BadgeDollarSign}>{chart(appraisals, 'name', 'Appraisals', '#9a755f')}</ChartCard>}
    {canManage && <ChartCard title="Salary distribution" subtitle="Current effective base salary · employees per exact salary · INR" icon={Wallet}>{salaryData.length ? <div className="h-56 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={salaryData}><CartesianGrid stroke="#e9e3d8" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="salary_label" tickLine={false} axisLine={false} tick={{ fill: '#777166', fontSize: 9 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} /><Tooltip formatter={(value) => [`${value} employees`, 'Employees']} contentStyle={tooltipStyle} /><Bar dataKey="employee_count" name="Employees" fill="#817b98" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyChart>Salary history is not available for this date.</EmptyChart>}</ChartCard>}
    <article className={cardClass}><div className="mb-4 flex items-start gap-3"><span className="rounded-lg bg-amber-50 p-2 text-amber-700"><Wallet className="h-4 w-4" /></span><div><h3 className="text-sm font-semibold text-slate-900">Active salary components</h3><p className="mt-1 text-xs text-slate-500">Configured amounts effective on the report date · INR</p></div></div>{components.length ? <div className="space-y-3">{components.map((row) => <div key={row.component_type} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm"><span className="capitalize">{row.component_type}s <span className="text-xs text-slate-500">({row.component_count})</span></span><span className="font-semibold">{formatReportInr(row.total_amount)}</span></div>)}</div> : <EmptyChart>There are no active salary components for this date.</EmptyChart>}</article>
  </div>;
}
