import React, { useMemo, useState } from 'react';
import { Calculator, Search, Users, CircleDollarSign, Wallet, BadgeDollarSign, Info, CheckCircle2, Play } from 'lucide-react';
import Badge from '../common/Badge';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const statusVariant = { 'Not calculated': 'neutral', Calculated: 'info', 'Demo processed': 'success' };

function calculate(record) {
  const grossSalary = record.baseSalary + record.allowances;
  const deductions = Math.round(grossSalary * record.demoDeductionRate * 100) / 100;
  return { ...record, grossSalary, deductions, netSalary: grossSalary - deductions };
}

function SummaryCard({ label, value, detail, icon: Icon, tone }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{value}</p><p className="mt-1 text-[11px] text-slate-400">{detail}</p></div><span className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span></div></div>;
}

export default function PayrollManagement({ employees, salaryRecords, period, setPeriod, batch, onCalculate, onProcess }) {
  const [query, setQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All departments');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [feedback, setFeedback] = useState('');
  const employeeById = useMemo(() => new Map(employees.map((employee) => [employee.id, employee])), [employees]);
  const payrollRows = useMemo(() => salaryRecords.flatMap((record) => {
    const employee = employeeById.get(record.employeeId);
    return employee ? [{ ...calculate(record), employee }] : [];
  }), [salaryRecords, employeeById]);
  const departments = useMemo(() => [...new Set(payrollRows.map((row) => row.employee.department))].sort(), [payrollRows]);
  const filteredRows = useMemo(() => {
    const search = query.trim().toLowerCase();
    return payrollRows.filter((row) => {
      const status = batch?.processed ? 'Demo processed' : batch?.calculated ? 'Calculated' : 'Not calculated';
      const matchesSearch = !search || [row.employee.id, row.employee.name, row.employee.department].some((value) => value.toLowerCase().includes(search));
      return matchesSearch && (departmentFilter === 'All departments' || row.employee.department === departmentFilter) && (statusFilter === 'All statuses' || status === statusFilter);
    });
  }, [payrollRows, query, departmentFilter, statusFilter, batch]);
  const totals = payrollRows.reduce((sum, row) => ({ gross: sum.gross + row.grossSalary, deductions: sum.deductions + row.deductions, net: sum.net + row.netSalary }), { gross: 0, deductions: 0, net: 0 });

  const handleCalculate = () => {
    if (!/^\\d{4}-\\d{2}$/.test(period)) {
      setFeedback('Select a valid pay period before calculating payroll.');
      return;
    }
    if (payrollRows.length === 0) {
      setFeedback('No sample salary records are available for this payroll run.');
      return;
    }
    onCalculate(period);
    setFeedback(`Demo calculation completed for ${period}. No records were sent to a backend.`);
  };

  const handleProcess = () => {
    if (!batch?.calculated) {
      setFeedback('Calculate payroll before marking this demo batch processed.');
      return;
    }
    if (!window.confirm(`Mark the ${period} batch as demo processed? This only updates local page state; no salary is paid or sent to a bank.`)) return;
    onProcess(period);
    setFeedback(`Demo batch for ${period} marked processed locally. No payment was made.`);
  };

  const currentStatus = batch?.processed ? 'Demo processed' : batch?.calculated ? 'Calculated' : 'Not calculated';
  const selectClass = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100';

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Payroll & compensation</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Payroll management</h2><p className="mt-1 text-sm text-slate-500">Review illustrative salary totals and run a local demo calculation.</p></div><label className="space-y-1 text-xs font-medium text-slate-500">Pay period<input type="month" value={period} onChange={(event) => { setPeriod(event.target.value); setFeedback(''); }} className="block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label></div>
      <div className="rounded-lg border border-violet-100 bg-violet-50/70 px-4 py-3 text-xs leading-relaxed text-violet-800"><strong>Sample payroll data ·</strong> Figures are illustrative and do not represent verified salaries. Demo deductions use each sample row’s flat 10–13% rate on gross pay; this is not tax advice, statutory payroll logic, or a payment.</div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"><SummaryCard label="Total gross salary" value={money.format(totals.gross)} detail="Base salary + allowances" icon={CircleDollarSign} tone="bg-violet-50 text-violet-700" /><SummaryCard label="Total deductions" value={money.format(totals.deductions)} detail="Illustrative flat rates" icon={Wallet} tone="bg-amber-50 text-amber-700" /><SummaryCard label="Total net payroll" value={money.format(totals.net)} detail="Gross less demo deductions" icon={BadgeDollarSign} tone="bg-emerald-50 text-emerald-700" /><SummaryCard label="Employees included" value={payrollRows.length} detail="Employees with sample salary data" icon={Users} tone="bg-sky-50 text-sky-700" /></div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,1fr)]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-semibold text-slate-900">Salary records <span className="ml-1 font-medium text-slate-400">{filteredRows.length}</span></h3><p className="mt-1 text-xs text-slate-500">Period: {period} · Sample entries only</p></div><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={handleCalculate} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"><Calculator className="h-4 w-4" />Calculate payroll</button><button type="button" onClick={handleProcess} disabled={!batch?.calculated || batch?.processed} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"><Play className="h-3.5 w-3.5" />{batch?.processed ? 'Demo processed' : 'Process demo batch'}</button></div></div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_200px_170px]"><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee or ID..." aria-label="Search payroll records" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label><select aria-label="Filter payroll department" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className={selectClass}><option>All departments</option>{departments.map((department) => <option key={department}>{department}</option>)}</select><select aria-label="Filter payroll status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={selectClass}><option>All statuses</option><option>Not calculated</option><option>Calculated</option><option>Demo processed</option></select></div>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[1120px] text-left text-sm"><thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Department</th><th className="px-4 py-3 text-right">Base salary</th><th className="px-4 py-3 text-right">Allowances</th><th className="px-4 py-3 text-right">Deductions</th><th className="px-4 py-3 text-right">Gross salary</th><th className="px-4 py-3 text-right">Net salary</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredRows.map((row) => <tr key={row.employeeId} className="hover:bg-slate-50/70"><td className="whitespace-nowrap px-4 py-3"><span className="block font-medium text-slate-800">{row.employee.name}</span><span className="mt-0.5 block font-mono text-[10px] text-slate-400">{row.employeeId}</span></td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{row.employee.department}</td><td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600">{money.format(row.baseSalary)}</td><td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600">{money.format(row.allowances)}</td><td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600">{money.format(row.deductions)}</td><td className="whitespace-nowrap px-4 py-3 text-right tabular-nums font-medium text-slate-700">{money.format(row.grossSalary)}</td><td className="whitespace-nowrap px-4 py-3 text-right tabular-nums font-semibold text-slate-900">{money.format(row.netSalary)}</td><td className="whitespace-nowrap px-4 py-3"><Badge variant={statusVariant[currentStatus]}>{currentStatus}</Badge></td></tr>)}{filteredRows.length === 0 && <tr><td colSpan="8" className="px-4 py-12 text-center text-sm text-slate-500">No salary records match those filters.</td></tr>}</tbody></table></div>
          {feedback && <div role="status" className="border-t border-slate-100 px-4 py-3 text-xs text-slate-600">{feedback}</div>}
          <div className="flex items-start gap-2 border-t border-slate-100 px-4 py-3 text-[11px] leading-relaxed text-slate-400"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />Only five employees have illustrative salary inputs. Other employee directory entries are intentionally excluded until salary data is verified.</div>
        </div>

        <div className="h-fit rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start gap-3"><span className="rounded-lg bg-violet-50 p-2 text-violet-700"><Calculator className="h-4 w-4" /></span><div><h3 className="text-sm font-semibold text-slate-900">Calculation breakdown</h3><p className="mt-1 text-xs text-slate-500">Illustrative rules for this demo</p></div></div><div className="mt-5 space-y-3 text-xs"><div className="flex justify-between gap-3"><span className="text-slate-500">Base salary</span><span className="font-medium text-slate-800">{money.format(totals.gross - payrollRows.reduce((sum, row) => sum + row.allowances, 0))}</span></div><div className="flex justify-between gap-3"><span className="text-slate-500">Allowances</span><span className="font-medium text-slate-800">+ {money.format(payrollRows.reduce((sum, row) => sum + row.allowances, 0))}</span></div><div className="flex justify-between gap-3 border-t border-slate-100 pt-3"><span className="text-slate-600">Gross salary</span><span className="font-semibold text-slate-900">{money.format(totals.gross)}</span></div><div className="rounded-lg bg-slate-50 p-3 leading-relaxed text-slate-600">Per employee: <strong>gross = base + allowances</strong>; <strong>deductions = gross × sample rate</strong>; <strong>net = gross − deductions</strong>.</div><div className="flex justify-between gap-3"><span className="text-slate-500">Demo deductions</span><span className="font-medium text-amber-700">− {money.format(totals.deductions)}</span></div><div className="flex justify-between gap-3 border-t border-slate-100 pt-3"><span className="font-semibold text-slate-700">Net payroll</span><span className="font-semibold text-slate-900">{money.format(totals.net)}</span></div></div><div className="mt-4 rounded-lg border border-amber-100 bg-amber-50/70 p-3 text-[11px] leading-relaxed text-amber-800">Rates between 10% and 13% are demonstration inputs only. This is not a tax, benefits, attendance, or bank disbursement calculation.</div>{batch?.calculated && <div className="mt-3 flex items-center gap-2 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-4 w-4" />{batch.processed ? 'Demo batch marked processed' : 'Calculation ready for demo processing'}</div>}</div>
      </div>
    </section>
  );
}