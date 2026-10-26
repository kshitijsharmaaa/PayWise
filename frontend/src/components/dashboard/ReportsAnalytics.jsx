import React, { useMemo, useState } from 'react';
import { Printer, Users, Wallet, BadgeDollarSign, CalendarCheck, ChartNoAxesCombined, Building2, Activity } from 'lucide-react';
import {
  ResponsiveContainer, ComposedChart, BarChart, AreaChart, Bar, Line, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const currencyCompact = (value) => `$${Math.round(value / 1000)}k`;
const rateFormat = (value) => `${Number(value).toFixed(1)}%`;

function payrollAmount(record) {
  const gross = record.baseSalary + record.allowances;
  const deductions = Math.round(gross * record.demoDeductionRate * 100) / 100;
  return { gross, deductions, net: gross - deductions };
}

function SummaryCard({ label, value, detail, icon: Icon, iconTone }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 truncate text-xl font-semibold tracking-tight text-slate-900">{value}</p><p className="mt-1 text-[11px] text-slate-400">{detail}</p></div><span className={`rounded-lg p-2.5 ${iconTone}`}><Icon className="h-5 w-5" /></span></div></div>;
}

function ChartCard({ title, subtitle, icon: Icon, children, className = '' }) {
  return <article className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}><div className="mb-4 flex items-start gap-3"><span className="rounded-lg bg-violet-50 p-2 text-violet-700"><Icon className="h-4 w-4" /></span><div><h3 className="text-sm font-semibold text-slate-900">{title}</h3><p className="mt-1 text-xs text-slate-500">{subtitle}</p></div></div>{children}</article>;
}

const tooltipStyle = { border: '1px solid #e5ded1', borderRadius: 10, background: '#fff', fontSize: 12, boxShadow: '0 4px 16px rgb(36 34 31 / 7%)' };

export default function ReportsAnalytics({ employees, salaryRecords, payrollTrendData, attendanceTrendData }) {
  const [period, setPeriod] = useState('6');
  const [department, setDepartment] = useState('All departments');
  const employeeById = useMemo(() => new Map(employees.map((employee) => [employee.id, employee])), [employees]);
  const departments = useMemo(() => [...new Set(employees.map((employee) => employee.department))].sort(), [employees]);
  const visiblePayrollTrend = payrollTrendData.slice(-Number(period));
  const visibleAttendanceTrend = attendanceTrendData.slice(-Number(period));
  const filteredEmployees = employees.filter((employee) => department === 'All departments' || employee.department === department);
  const filteredPayroll = salaryRecords.flatMap((record) => {
    const employee = employeeById.get(record.employeeId);
    return employee && (department === 'All departments' || employee.department === department)
      ? [{ ...record, employee, ...payrollAmount(record) }]
      : [];
  });
  const departmentRows = departments
    .filter((name) => department === 'All departments' || name === department)
    .map((name) => {
      const departmentEmployees = employees.filter((employee) => employee.department === name);
      const departmentPayroll = salaryRecords.flatMap((record) => {
        const employee = employeeById.get(record.employeeId);
        return employee?.department === name ? [payrollAmount(record)] : [];
      });
      return {
        name,
        employeeCount: departmentEmployees.length,
        salaryRecordCount: departmentPayroll.length,
        gross: departmentPayroll.reduce((sum, row) => sum + row.gross, 0),
        deductions: departmentPayroll.reduce((sum, row) => sum + row.deductions, 0),
        net: departmentPayroll.reduce((sum, row) => sum + row.net, 0),
      };
    });
  const reportNetTotal = visiblePayrollTrend.reduce((sum, item) => sum + item.net, 0);
  const averageGrossSalary = filteredPayroll.length
    ? filteredPayroll.reduce((sum, row) => sum + row.gross, 0) / filteredPayroll.length
    : 0;
  const companyAttendanceRate = visibleAttendanceTrend.length
    ? visibleAttendanceTrend.reduce((sum, item) => sum + item.rate, 0) / visibleAttendanceTrend.length
    : 0;
  const compactPeriod = period === '3' ? 'last 3 months' : 'last 6 months';

  return (
    <section className="reports-screen space-y-6">
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Intelligence & insights</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Reports & analytics</h2><p className="mt-1 text-sm text-slate-500">Explore payroll, team distribution, and attendance trends.</p></div><button type="button" onClick={() => window.print()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"><Printer className="h-4 w-4" />Print / Save as PDF</button></div>
      <div className="no-print rounded-lg border border-violet-100 bg-violet-50/70 px-4 py-3 text-xs leading-relaxed text-violet-800"><strong>Demo report ·</strong> Historical trends use synthetic sample values. Department totals are calculated from the available sample salary records; some employees do not have a sample salary record.</div>
      <div className="report-controls no-print flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end sm:justify-between"><p className="text-xs text-slate-500">Showing {compactPeriod} · attendance and payroll trend series are illustrative.</p><div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><label className="space-y-1 text-[11px] font-medium text-slate-500">Report period<select value={period} onChange={(event) => setPeriod(event.target.value)} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option value="3">Last 3 months</option><option value="6">Last 6 months</option></select></label><label className="space-y-1 text-[11px] font-medium text-slate-500">Department filter<select value={department} onChange={(event) => setDepartment(event.target.value)} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option>All departments</option>{departments.map((name) => <option key={name}>{name}</option>)}</select></label></div></div>

      <div className="report-print-content space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"><SummaryCard label="Employees" value={filteredEmployees.length} detail={department === 'All departments' ? 'In sample directory' : department} icon={Users} iconTone="bg-violet-50 text-violet-700" /><SummaryCard label="Total payroll" value={currency.format(reportNetTotal)} detail={`Net payroll · ${compactPeriod}`} icon={Wallet} iconTone="bg-emerald-50 text-emerald-700" /><SummaryCard label="Average salary" value={filteredPayroll.length ? currency.format(averageGrossSalary) : '—'} detail="Average gross · available salary samples" icon={BadgeDollarSign} iconTone="bg-amber-50 text-amber-700" /><SummaryCard label="Attendance rate" value={rateFormat(companyAttendanceRate)} detail={`Company average · ${compactPeriod}`} icon={CalendarCheck} iconTone="bg-sky-50 text-sky-700" /></div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <ChartCard title="Payroll trend" subtitle={`Illustrative gross and net totals · ${compactPeriod}`} icon={ChartNoAxesCombined} className="xl:col-span-2"><div className="h-72 w-full"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={visiblePayrollTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}><CartesianGrid stroke="#e9e3d8" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tickLine={false} axisLine={{ stroke: '#ded7ca' }} tick={{ fill: '#777166', fontSize: 11 }} /><YAxis tickFormatter={currencyCompact} tickLine={false} axisLine={false} width={52} tick={{ fill: '#918a7d', fontSize: 10 }} /><Tooltip formatter={(value, name) => [currency.format(Number(value)), name]} contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11, color: '#777166' }} /><Bar isAnimationActive animationDuration={650} animationEasing="ease-out" dataKey="gross" name="Gross payroll" fill="#8d7154" radius={[5, 5, 0, 0]} maxBarSize={34} /><Line isAnimationActive animationDuration={650} animationEasing="ease-out" dataKey="net" name="Net payroll" stroke="#827c69" strokeWidth={2.5} dot={{ r: 3, fill: '#827c69' }} activeDot={{ r: 5 }} /></ComposedChart></ResponsiveContainer></div></ChartCard>
          <ChartCard title="Employees by department" subtitle={department === 'All departments' ? 'Sample employee directory distribution' : `Filtered to ${department}`} icon={Building2}><div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={departmentRows} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 0 }}><CartesianGrid stroke="#e9e3d8" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#918a7d', fontSize: 10 }} /><YAxis type="category" dataKey="name" width={112} tickLine={false} axisLine={false} tick={{ fill: '#777166', fontSize: 10 }} /><Tooltip formatter={(value) => [`${value} employees`, 'Employees']} contentStyle={tooltipStyle} /><Bar isAnimationActive animationDuration={650} animationEasing="ease-out" dataKey="employeeCount" name="Employees" fill="#8d7154" radius={[0, 5, 5, 0]} maxBarSize={22} /></BarChart></ResponsiveContainer></div></ChartCard>
          <ChartCard title="Attendance trend" subtitle={`Company-wide sample attendance rate · ${compactPeriod}`} icon={Activity}><div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><AreaChart data={visibleAttendanceTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}><CartesianGrid stroke="#e9e3d8" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tickLine={false} axisLine={{ stroke: '#ded7ca' }} tick={{ fill: '#777166', fontSize: 10 }} /><YAxis domain={[90, 100]} tickFormatter={rateFormat} tickLine={false} axisLine={false} width={44} tick={{ fill: '#918a7d', fontSize: 10 }} /><Tooltip formatter={(value) => [rateFormat(value), 'Attendance']} contentStyle={tooltipStyle} /><Area isAnimationActive animationDuration={650} animationEasing="ease-out" type="monotone" dataKey="rate" name="Attendance rate" stroke="#827c69" strokeWidth={2.5} fill="#edf0e8" activeDot={{ r: 5 }} /></AreaChart></ResponsiveContainer></div></ChartCard>
        </div>

        <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-1 border-b border-slate-100 p-4 sm:flex-row sm:items-end sm:justify-between"><div><h3 className="text-sm font-semibold text-slate-900">Department payroll summary</h3><p className="mt-1 text-xs text-slate-500">Illustrative payroll totals by department</p></div><span className="text-[11px] text-slate-400">{department === 'All departments' ? 'All departments' : department}</span></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Department</th><th className="px-5 py-3 text-right">Employees</th><th className="px-5 py-3 text-right">Salary records</th><th className="px-5 py-3 text-right">Gross salary</th><th className="px-5 py-3 text-right">Deductions</th><th className="px-5 py-3 text-right">Net payroll</th></tr></thead><tbody className="divide-y divide-slate-100">{departmentRows.map((row) => <tr key={row.name} className="hover:bg-slate-50/70"><td className="whitespace-nowrap px-5 py-3.5 font-medium text-slate-800">{row.name}</td><td className="px-5 py-3.5 text-right tabular-nums text-slate-600">{row.employeeCount}</td><td className="px-5 py-3.5 text-right tabular-nums text-slate-600">{row.salaryRecordCount}</td><td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums text-slate-700">{row.salaryRecordCount ? currency.format(row.gross) : '—'}</td><td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums text-slate-700">{row.salaryRecordCount ? currency.format(row.deductions) : '—'}</td><td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums font-semibold text-slate-900">{row.salaryRecordCount ? currency.format(row.net) : '—'}</td></tr>)}{departmentRows.length === 0 && <tr><td colSpan="6" className="px-5 py-10 text-center text-sm text-slate-500">No departments match the selected filter.</td></tr>}</tbody></table></div><div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">A dash means no sample salary records are available for that department; it does not mean a zero payroll.</div></article>
      </div>
    </section>
  );
}
