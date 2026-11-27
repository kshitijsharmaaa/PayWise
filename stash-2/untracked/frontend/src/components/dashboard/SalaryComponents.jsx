import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleDollarSign, LoaderCircle, Plus, RotateCw, Search, Trash2 } from 'lucide-react';
import Badge from '../common/Badge';
import { salaryAssignmentService, salaryComponentService } from '../../services/organizationApi';
import { formatINR } from '../../utils/currency';

function readRows(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  throw new Error('Salary API returned an unexpected response.');
}

function localDateString() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function toCents(value) {
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(String(value || '0'));
  if (!match) return null;
  return BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0'));
}

function fromCents(value) {
  const whole = value / 100n;
  const cents = String(value % 100n).padStart(2, '0');
  return `${whole}.${cents}`;
}

function friendlyApiError(error) {
  const data = error.response?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return 'Salary assignment could not be saved. Please try again; contact an administrator if the problem continues.';
  }
  const messages = Object.values(data).flatMap((value) => (
    Array.isArray(value) ? value : [value]
  )).filter((value) => typeof value === 'string' && value.length < 240);
  const message = messages.join(' ');
  if (!message || /traceback|programmingerror|django|<html|<body/i.test(message)) {
    return 'Salary assignment could not be saved. Please try again; contact an administrator if the problem continues.';
  }
  return message;
}

const emptyComponent = () => ({ component_type: 'allowance', name: '', amount: '', description: '' });

export default function SalaryComponents({ employees }) {
  const [records, setRecords] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ employee: '', basic_salary: '', effective_start_date: localDateString(), components: [] });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [componentRows, assignmentRows] = await Promise.all([
        salaryComponentService.list(),
        salaryAssignmentService.list(),
      ]);
      setRecords(readRows(componentRows));
      setAssignments(readRows(assignmentRows));
    } catch (requestError) {
      setRecords([]);
      setAssignments([]);
      if (requestError.response?.status === 401) setError('Your session expired. Sign in again to view salary information.');
      else if (requestError.response?.status === 403) setError('Your account cannot view salary information.');
      else setError(requestError.response ? `Salary information could not be loaded (HTTP ${requestError.response.status}).` : 'Could not reach the salary API.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  const employeeById = useMemo(() => new Map(employees.map((employee) => [String(employee.recordPk), employee])), [employees]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter((row) => {
      const employee = employeeById.get(String(row.employee));
      return !needle || [row.name, row.component_type, employee?.name, employee?.id].some((value) => String(value || '').toLowerCase().includes(needle));
    });
  }, [records, employeeById, query]);

  const preview = useMemo(() => {
    const basic = toCents(form.basic_salary);
    const entered = form.components.filter((component) => component.name.trim() && component.amount !== '');
    const enteredAmounts = entered.map((component) => toCents(component.amount));
    if (basic === null || enteredAmounts.some((amount) => amount === null)) return null;
    const replacements = new Set(entered.map((component) => `${component.component_type}:${component.name.trim().toLocaleLowerCase()}`));
    const existing = records.filter((component) => (
      String(component.employee) === form.employee
      && component.is_active
      && component.effective_start_date <= form.effective_start_date
      && (!component.effective_end_date || component.effective_end_date >= form.effective_start_date)
      && !replacements.has(`${component.component_type}:${component.name.trim().toLocaleLowerCase()}`)
    ));
    const lines = [
      ...existing.map((component) => ({ component_type: component.component_type, amount: toCents(component.amount) })),
      ...entered.map((component, index) => ({ component_type: component.component_type, amount: enteredAmounts[index] })),
    ];
    const allowance = lines.reduce((total, component) => total + (component.component_type === 'allowance' ? component.amount : 0n), 0n);
    const deductions = lines.reduce((total, component) => total + (component.component_type === 'deduction' ? component.amount : 0n), 0n);
    return { basic, allowance, deductions, gross: basic + allowance, net: basic + allowance - deductions };
  }, [form.basic_salary, form.components, form.employee, form.effective_start_date, records]);

  function openAssignment(employeeId = '') {
    setForm({ employee: employeeId ? String(employeeId) : '', basic_salary: '', effective_start_date: localDateString(), components: [] });
    setError('');
    setMessage('');
    setDialogOpen(true);
  }

  async function saveAssignment(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!preview || preview.net < 0n) {
      setError('Enter valid amounts and ensure deductions do not exceed gross salary.');
      return;
    }
    const componentRows = form.components.filter((component) => component.name.trim() && component.amount !== '').map((component) => ({
      ...component,
      name: component.name.trim(),
      amount: fromCents(toCents(component.amount)),
    }));
    const employeeAssignments = assignments.filter((item) => String(item.employee) === form.employee);
    const overlappingAssignment = employeeAssignments.find((item) => (
      item.effective_start_date <= form.effective_start_date
      && (!item.effective_end_date || item.effective_end_date >= form.effective_start_date)
    ));
    if (overlappingAssignment && !window.confirm('This change will end the current salary assignment the day before the new effective date. Finalized payroll records will keep their saved amounts. Continue?')) return;

    setSaving(true);
    try {
      await salaryAssignmentService.create({
        employee: Number(form.employee),
        basic_salary: fromCents(preview.basic),
        effective_start_date: form.effective_start_date,
        components: componentRows,
      });
      setDialogOpen(false);
      setMessage('Salary assignment saved to PayWise.');
      await load();
    } catch (requestError) {
      setError(friendlyApiError(requestError));
    } finally { setSaving(false); }
  }

  function updateComponent(index, key, value) {
    setForm((current) => ({
      ...current,
      components: current.components.map((component, row) => row === index ? { ...component, [key]: value } : component),
    }));
  }

  return <section className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Payroll &amp; compensation</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Salary components</h2><p className="mt-1 text-sm text-slate-500">Manage effective-dated salary assignments, allowances, and deductions.</p></div>
      <button type="button" onClick={() => openAssignment()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4" />Assign Salary</button>
    </div>
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">Assignments are stored in the database. A salary revision takes effect on its effective date; existing finalized payroll snapshots are preserved.</div>
    {message && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{message}</p>}
    {error && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-rose-800">{error}</p><button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-800"><RotateCw className="h-3.5 w-3.5" />Retry</button></div>}

    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h3 className="text-sm font-semibold text-slate-900">Salary assignments</h3><p className="text-xs text-slate-500">Monthly basic salary history by employee</p></div><span className="text-xs text-slate-500">{loading ? 'Loading…' : assignments.length}</span></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3 text-right">Basic monthly salary</th><th className="px-5 py-3">Effective period</th><th className="px-5 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{assignments.map((item) => { const employee = employeeById.get(String(item.employee)); const current = item.effective_start_date <= localDateString() && (!item.effective_end_date || item.effective_end_date >= localDateString()); return <tr key={item.id}><td className="px-5 py-3.5"><span className="block font-medium text-slate-800">{employee?.name || item.employee_name}</span><span className="text-[11px] text-slate-400">{employee?.id || item.employee_identifier}</span></td><td className="px-5 py-3.5 text-right font-semibold tabular-nums text-slate-800">{formatINR(item.basic_salary)}</td><td className="px-5 py-3.5 text-slate-600">{item.effective_start_date} – {item.effective_end_date || 'Open'} {current && <Badge variant="success">Current</Badge>}</td><td className="px-5 py-3.5"><button type="button" onClick={() => openAssignment(item.employee)} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">Create revision</button></td></tr>; })}{!loading && assignments.length === 0 && <tr><td colSpan="4" className="px-5 py-12 text-center text-sm text-slate-500">No salary assignments yet. Assign a monthly salary to an employee to get started.</td></tr>}</tbody></table></div>
    </div>

    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3"><span className="rounded-lg bg-amber-50 p-2 text-amber-700"><CircleDollarSign className="h-5 w-5" /></span><div><h3 className="text-sm font-semibold text-slate-900">Salary components <span className="ml-1 font-medium text-slate-400">{loading ? '…' : filtered.length}</span></h3><p className="text-xs text-slate-500">Effective-dated employee allowances and deductions</p></div></div><label className="relative block sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search component or employee…" aria-label="Search salary components" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Component</th><th className="px-5 py-3">Type</th><th className="px-5 py-3 text-right">Amount</th><th className="px-5 py-3">Effective period</th><th className="px-5 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan="6" className="px-5 py-14 text-center"><span className="inline-flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading salary components…</span></td></tr> : filtered.map((row) => { const employee = employeeById.get(String(row.employee)); return <tr key={row.id} className="hover:bg-slate-50/70"><td className="px-5 py-3.5"><span className="block font-medium text-slate-800">{employee?.name || `Employee #${row.employee}`}</span><span className="text-[11px] text-slate-400">{employee?.id || 'Employee'}</span></td><td className="px-5 py-3.5"><span className="block font-medium text-slate-800">{row.name}</span><span className="text-xs text-slate-500">{row.description || ''}</span></td><td className="px-5 py-3.5 capitalize text-slate-600">{row.component_type}</td><td className="px-5 py-3.5 text-right tabular-nums text-slate-700">{formatINR(row.amount)}</td><td className="px-5 py-3.5 text-slate-600">{row.effective_start_date} – {row.effective_end_date || 'Open'}</td><td className="px-5 py-3.5"><Badge variant={row.is_active ? 'success' : 'neutral'}>{row.is_active ? 'Active' : 'Inactive'}</Badge></td></tr>; })}{!loading && filtered.length === 0 && <tr><td colSpan="6" className="px-5 py-14 text-center text-sm text-slate-500">No salary components found.</td></tr>}</tbody></table></div>
    </div>

    {dialogOpen && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDialogOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="salary-assignment-title" className="my-6 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-7"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Compensation setup</p><h3 id="salary-assignment-title" className="mt-1 text-xl font-semibold text-slate-900">Assign Salary</h3><p className="mt-1 text-sm text-slate-500">Basic salary is monthly. Payroll periods determine when it is paid.</p></div><button type="button" disabled={saving} onClick={() => setDialogOpen(false)} aria-label="Close salary assignment form" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">×</button></div>
      <form onSubmit={saveAssignment} className="mt-5 space-y-5">
        <div className="grid gap-4 sm:grid-cols-3"><label className="space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-1">Employee<select required value={form.employee} onChange={(event) => setForm((current) => ({ ...current, employee: event.target.value }))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5"><option value="">Select employee</option>{employees.map((employee) => <option key={employee.recordPk} value={employee.recordPk}>{employee.name} · {employee.id}</option>)}</select></label><label className="space-y-1.5 text-sm font-medium text-slate-700">Basic monthly salary (INR)<input required type="number" min="0" step="0.01" value={form.basic_salary} onChange={(event) => setForm((current) => ({ ...current, basic_salary: event.target.value }))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5" /></label><label className="space-y-1.5 text-sm font-medium text-slate-700">Effective date<input required type="date" value={form.effective_start_date} onChange={(event) => setForm((current) => ({ ...current, effective_start_date: event.target.value }))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5" /></label></div>
        <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-semibold text-slate-900">Allowances and deductions</h4><p className="text-xs text-slate-500">Optional component amounts begin on the salary effective date.</p></div><button type="button" onClick={() => setForm((current) => ({ ...current, components: [...current.components, emptyComponent()] }))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"><Plus className="h-3.5 w-3.5" />Add component</button></div>
          {form.components.map((component, index) => <div key={index} className="grid items-end gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-[1fr_1.3fr_1fr_auto]"><label className="space-y-1 text-xs font-medium text-slate-600">Type<select value={component.component_type} onChange={(event) => updateComponent(index, 'component_type', event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2"><option value="allowance">Allowance</option><option value="deduction">Deduction</option></select></label><label className="space-y-1 text-xs font-medium text-slate-600">Name<input required value={component.name} onChange={(event) => updateComponent(index, 'name', event.target.value)} maxLength="100" className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2" /></label><label className="space-y-1 text-xs font-medium text-slate-600">Amount (INR)<input required type="number" min="0.01" step="0.01" value={component.amount} onChange={(event) => updateComponent(index, 'amount', event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2" /></label><button type="button" onClick={() => setForm((current) => ({ ...current, components: current.components.filter((_, row) => row !== index) }))} aria-label={`Remove component ${index + 1}`} className="mb-1 rounded-lg p-2 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button></div>)}
        </section>
        {preview && <div className="grid gap-3 rounded-xl border border-slate-200 bg-[#faf8f3] p-4 sm:grid-cols-4"><div><p className="text-xs text-slate-500">Gross salary</p><p className="mt-1 font-semibold text-slate-800">{formatINR(Number(preview.gross) / 100)}</p></div><div><p className="text-xs text-slate-500">Total deductions</p><p className="mt-1 font-semibold text-slate-800">{formatINR(Number(preview.deductions) / 100)}</p></div><div><p className="text-xs text-slate-500">Net salary</p><p className="mt-1 font-semibold text-slate-900">{formatINR(Number(preview.net) / 100)}</p></div><div><p className="text-xs text-slate-500">Components</p><p className="mt-1 text-sm text-slate-700">{formatINR(Number(preview.allowance) / 100)} allowance</p></div></div>}
        <p className="text-xs leading-5 text-slate-500">Preview includes the salary and components entered here. Component amounts follow the existing payroll rule: the full amount is counted once when effective dates overlap a payroll period; no proration or tax policy is applied.</p>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end"><button type="button" disabled={saving} onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Cancel</button><button type="submit" disabled={saving || !preview || preview.net < 0n} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60">{saving && <LoaderCircle className="h-4 w-4 animate-spin" />}{saving ? 'Saving assignment…' : 'Save salary assignment'}</button></div>
      </form></section></div>}
  </section>;
}
