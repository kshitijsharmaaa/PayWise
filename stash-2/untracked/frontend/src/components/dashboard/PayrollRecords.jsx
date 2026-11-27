import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, LoaderCircle, RotateCw, Search } from 'lucide-react';
import Badge from '../common/Badge';
import { payrollPeriodService, payrollRecordService } from '../../services/organizationApi';
import { formatINR } from '../../utils/currency';

const statusVariant = { draft: 'neutral', processed: 'info', approved: 'success', paid: 'success' };
const statusLabel = (value) => value ? value[0].toUpperCase() + value.slice(1) : '—';
const money = formatINR;
function readRows(data, label) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  throw new Error(`${label} API returned an unexpected response.`);
}
function date(value) {
  if (!value) return '—';
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function PayrollRecords({ employees }) {
  const [records, setRecords] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recordData, periodData] = await Promise.all([payrollRecordService.list(), payrollPeriodService.list()]);
      setRecords(readRows(recordData, 'Payroll record'));
      setPeriods(readRows(periodData, 'Payroll period'));
    } catch (requestError) {
      setRecords([]);
      setPeriods([]);
      if (requestError.response?.status === 401) setError('Your session expired. Sign in again to view payroll.');
      else if (requestError.response?.status === 403) setError('Your account cannot view payroll records.');
      else setError(requestError.response ? `Payroll could not be loaded (HTTP ${requestError.response.status}).` : 'Could not reach the payroll API.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  const employeeById = useMemo(() => new Map(employees.map((employee) => [employee.recordPk, employee])), [employees]);
  const periodById = useMemo(() => new Map(periods.map((period) => [period.id, period])), [periods]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter((record) => {
      const employee = employeeById.get(record.employee);
      return !needle || [employee?.name, employee?.employee_id, record.status].some((value) => String(value || '').toLowerCase().includes(needle));
    });
  }, [records, employeeById, query]);

  return <section className="space-y-6"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Payroll &amp; compensation</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Payroll records</h2><p className="mt-1 text-sm text-slate-500">Payroll snapshots and workflow status from the authenticated backend.</p></div><div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">Live records. Employees are limited by the backend to their own approved or paid payroll; authorized staff can view the records allowed by their role. This screen does not simulate payroll processing.</div>{error && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-rose-800">{error}</p><button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-800"><RotateCw className="h-3.5 w-3.5" />Retry</button></div>}<div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-700"><FileSpreadsheet className="h-5 w-5" /></span><div><h3 className="text-sm font-semibold text-slate-900">Payroll history <span className="ml-1 font-medium text-slate-400">{loading ? '…' : filtered.length}</span></h3><p className="text-xs text-slate-500">Stored salary values and period snapshots</p></div></div><label className="relative block sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search employee or status..." aria-label="Search payroll records" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label></div><div className="overflow-x-auto"><table className="w-full min-w-[1150px] text-left text-sm"><thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Payroll period</th><th className="px-4 py-3 text-right">Basic</th><th className="px-4 py-3 text-right">Allowances</th><th className="px-4 py-3 text-right">Bonuses</th><th className="px-4 py-3 text-right">Deductions</th><th className="px-4 py-3 text-right">Net salary</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan="8" className="px-5 py-14 text-center"><span className="inline-flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading payroll records…</span></td></tr> : filtered.map((record) => { const employee = employeeById.get(record.employee); const period = periodById.get(record.period); return <tr key={record.id} className="hover:bg-slate-50/70"><td className="px-4 py-3.5"><span className="block font-medium text-slate-800">{employee?.name || `Employee #${record.employee}`}</span><span className="text-[11px] text-slate-400">{employee?.employee_id || ''}</span></td><td className="whitespace-nowrap px-4 py-3.5 text-slate-600">{period ? `${date(period.start_date)} – ${date(period.end_date)}` : `Period #${record.period}`}</td><td className="px-4 py-3.5 text-right tabular-nums text-slate-600">{money(record.basic_salary)}</td><td className="px-4 py-3.5 text-right tabular-nums text-slate-600">{money(record.total_allowances)}</td><td className="px-4 py-3.5 text-right tabular-nums text-slate-600">{money(record.total_bonuses)}</td><td className="px-4 py-3.5 text-right tabular-nums text-slate-600">{money(record.total_deductions)}</td><td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-800">{money(record.net_salary)}</td><td className="px-4 py-3.5"><Badge variant={statusVariant[record.status] || 'neutral'}>{statusLabel(record.status)}</Badge></td></tr>; })}{!loading && filtered.length === 0 && <tr><td colSpan="8" className="px-5 py-14 text-center text-sm text-slate-500">No payroll records are available for this account or search.</td></tr>}</tbody></table></div></div></section>;
}
