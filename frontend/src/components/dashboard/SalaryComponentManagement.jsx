import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { IndianRupee, Pencil, Plus, RotateCw, Search, WalletCards } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { appraisalService, employeeService, salaryComponentService } from '../../services/organizationApi';
import { getSalaryComponentCapabilities, validateSalaryComponent, visibleSalaryComponents } from '../../services/salaryComponentValidation';

const blank = { employee: '', component_type: 'allowance', name: '', amount: '', effective_start_date: '', effective_end_date: '', description: '' };
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fieldClass = 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100';
const nameSuggestions = {
  allowance: ['Basic Salary', 'HRA', 'Conveyance Allowance', 'Medical Allowance', 'Special Allowance', 'Bonus', 'Other Allowances'],
  deduction: ['Provident Fund (PF)', 'Professional Tax', 'Other Deductions'],
};
const humanize = (value) => value ? `${value[0].toUpperCase()}${value.slice(1)}` : '—';
const displayName = (employee) => `${employee?.first_name || ''} ${employee?.last_name || ''}`.trim() || employee?.email || employee?.employee_id || 'Employee';
const displayDate = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No end date';
const fieldError = (error, field) => {
  const value = error?.response?.data?.[field];
  return Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : '';
};

function Field({ label, name, error, children, ...props }) {
  return <label className="block text-xs font-medium text-slate-600">{label}{children || <input className={fieldClass} name={name} {...props} />}{error && <span className="mt-1 block text-rose-600">{error}</span>}</label>;
}

export default function SalaryComponentManagement() {
  const [components, setComponents] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [baseSalaryEmployee, setBaseSalaryEmployee] = useState('');
  const [baseSalaryValue, setBaseSalaryValue] = useState(null);
  const [baseSalaryLoading, setBaseSalaryLoading] = useState(false);
  const [baseSalaryError, setBaseSalaryError] = useState('');
  const [editor, setEditor] = useState(null);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [me, records] = await Promise.all([employeeService.me(), salaryComponentService.list()]);
      const manager = Boolean(me.can_manage);
      const employeeRows = manager ? await employeeService.list() : (me.profile ? [me.profile] : []);
      setCanManage(manager);
      setEmployees(employeeRows);
      setComponents(visibleSalaryComponents(Array.isArray(records) ? records : records.results || [], me.profile, manager));
    } catch (error) {
      setLoadError(error.response?.status === 403
        ? 'Your account is not permitted to view salary components.'
        : 'Salary components could not be loaded. Check the server connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const capabilities = getSalaryComponentCapabilities(canManage);
  const employeeById = useMemo(() => new Map(employees.map((employee) => [String(employee.id), employee])), [employees]);
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return components.filter((component) => {
      const employee = employeeById.get(String(component.employee));
      const matchesQuery = !search || [employee?.employee_id, displayName(employee), component.name].some((value) => String(value || '').toLowerCase().includes(search));
      return matchesQuery
        && (typeFilter === 'all' || component.component_type === typeFilter)
        && (statusFilter === 'all' || (statusFilter === 'active' ? component.is_active : !component.is_active));
    });
  }, [components, employeeById, query, typeFilter, statusFilter]);

  const openForm = (component = null) => {
    setErrors({}); setActionError(''); setNotice('');
    setForm(component ? {
      employee: String(component.employee), component_type: component.component_type, name: component.name,
      amount: String(component.amount), effective_start_date: component.effective_start_date,
      effective_end_date: component.effective_end_date || '', description: component.description || '',
    } : { ...blank, employee: employees.length === 1 ? String(employees[0].id) : '' });
    setEditor(component || {});
  };

  const change = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: '' }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = validateSalaryComponent(form);
    if (form.name.trim().toLowerCase() === 'basic salary') {
      nextErrors.name = 'Basic salary is maintained in approved Salary History, not as an allowance component.';
    }
    if (Object.keys(nextErrors).length) { setErrors(nextErrors); return; }
    setSaving(true); setErrors({}); setActionError(''); setNotice('');
    const payload = {
      employee: Number(form.employee), component_type: form.component_type, name: form.name.trim(),
      amount: form.amount.trim(),
      effective_start_date: form.effective_start_date, effective_end_date: form.effective_end_date || null,
      description: form.description.trim(),
    };
    try {
      if (editor?.id) await salaryComponentService.update(editor.id, payload);
      else await salaryComponentService.create(payload);
      setEditor(null);
      setNotice(editor?.id ? 'Salary component updated.' : 'Salary component created.');
      await load();
    } catch (error) {
      const fields = ['employee', 'component_type', 'name', 'amount', 'effective_start_date', 'effective_end_date', 'description']
        .reduce((result, field) => { const message = fieldError(error, field); if (message) result[field] = message; return result; }, {});
      setErrors(fields);
      setActionError(error.response?.data?.detail || (Object.keys(fields).length ? 'Please correct the highlighted fields.' : 'The salary component could not be saved. Please retry.'));
    } finally { setSaving(false); }
  };

  const setActive = async (component, activate) => {
    setActionError(''); setNotice(''); setSaving(true);
    try {
      if (activate) await salaryComponentService.activate(component.id);
      else await salaryComponentService.deactivate(component.id);
      setNotice(activate ? 'Salary component activated.' : 'Salary component deactivated.');
      await load();
    } catch (error) {
      const nameError = fieldError(error, 'name');
      setActionError(nameError || error.response?.data?.detail || 'The status could not be changed. Check for an overlapping active component and retry.');
    } finally { setSaving(false); }
  };

  const inspectBaseSalary = async (employeeId) => {
    setBaseSalaryEmployee(employeeId);
    setBaseSalaryValue(null);
    setBaseSalaryError('');
    if (!employeeId) return;
    setBaseSalaryLoading(true);
    try {
      const asOf = new Date().toLocaleDateString('en-CA');
      const result = await appraisalService.currentSalary(employeeId, asOf);
      setBaseSalaryValue(result.current_salary);
    } catch {
      setBaseSalaryError('Base salary history could not be loaded.');
    } finally {
      setBaseSalaryLoading(false);
    }
  };

  const activeCount = components.filter((component) => component.is_active).length;

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading salary components…</div>;
  if (loadError && !components.length) return <div role="alert" className="rounded-xl border border-rose-200 bg-white p-6"><p className="text-sm text-rose-700">{loadError}</p><button onClick={load} className="mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><RotateCw size={15} />Retry</button></div>;

  return <section className="space-y-6">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Payroll & compensation</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">Salary components</h2><p className="mt-1 text-sm text-slate-500">{capabilities.canManage ? 'Configure effective-dated earnings and deductions.' : 'View your salary components.'}</p></div>{capabilities.canManage && <button onClick={() => openForm()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"><Plus size={16} />Add component</button>}</header>
    {loadError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</div>}
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}<button onClick={() => setNotice('')} className="ml-3 font-semibold">Dismiss</button></div>}
    {actionError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{actionError}<button onClick={() => setActionError('')} className="ml-3 font-semibold">Dismiss</button></div>}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><article className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div><p className="text-xs font-medium text-slate-500">{capabilities.canManage ? 'Salary components' : 'Your components'}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{components.length}</p></div><WalletCards className="rounded-lg bg-indigo-50 p-2 text-indigo-700" size={40} /></article><article className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div><p className="text-xs font-medium text-slate-500">Active components</p><p className="mt-1 text-2xl font-semibold text-slate-900">{activeCount}</p></div><IndianRupee className="rounded-lg bg-emerald-50 p-2 text-emerald-700" size={40} /></article></div>
    {capabilities.canManage && <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[minmax(220px,1fr)_minmax(180px,0.7fr)] sm:items-end"><label className="block text-xs font-medium text-slate-600">Basic salary history (read-only)<select className={fieldClass} value={baseSalaryEmployee} onChange={(event) => inspectBaseSalary(event.target.value)}><option value="">Select employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{displayName(employee)} · {employee.employee_id}</option>)}</select></label><div aria-live="polite" className="rounded-lg bg-slate-50 px-4 py-3"><p className="text-xs text-slate-500">Current effective base salary</p><p className="mt-1 text-lg font-semibold text-slate-900">{baseSalaryLoading ? 'Loading…' : baseSalaryError ? 'Unavailable' : baseSalaryValue == null ? '—' : money.format(Number(baseSalaryValue))}</p>{baseSalaryError && <p className="mt-1 text-xs text-rose-600">{baseSalaryError}</p>}{baseSalaryEmployee && baseSalaryValue == null && !baseSalaryLoading && !baseSalaryError && <p className="mt-1 text-xs text-slate-500">No salary history or finalized payroll baseline was found.</p>}</div></div>}
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900"><b>Salary rules:</b> Basic salary is maintained separately through approved salary history. PF and Professional Tax below are explicit configured amounts; this page does not calculate statutory rates. Bonus entries here are effective-dated allowance components, not one-time payroll adjustments.</div>
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-3"><label className="relative block"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className={`${fieldClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee or ID…" aria-label="Search components by employee" /></label><select className={fieldClass} aria-label="Filter component type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">All component types</option><option value="allowance">Earnings / Allowances</option><option value="deduction">Deductions</option></select><select className={fieldClass} aria-label="Filter component status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>{['Employee', 'Category', 'Amount', 'Effective dates', 'Status', ...(capabilities.canManage ? ['Actions'] : [])].map((heading) => <th key={heading} className="px-4 py-3">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((component) => { const employee = employeeById.get(String(component.employee)); return <tr key={component.id} className="hover:bg-slate-50"><td className="px-4 py-3"><b className="block text-slate-800">{displayName(employee)}</b><span className="text-xs text-slate-500">{employee?.employee_id || '—'}</span></td><td className="px-4 py-3"><span className="block font-medium text-slate-700">{component.name}</span><span className="text-xs text-slate-500">{humanize(component.component_type)}</span></td><td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-slate-800">{money.format(Number(component.amount))}</td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{displayDate(component.effective_start_date)} – {displayDate(component.effective_end_date)}</td><td className="px-4 py-3"><Badge variant={component.is_active ? 'success' : 'neutral'}>{component.is_active ? 'Active' : 'Inactive'}</Badge></td>{capabilities.canManage && <td className="px-4 py-3"><div className="flex items-center gap-1"><button onClick={() => openForm(component)} aria-label={`Edit ${component.name} for ${displayName(employee)}`} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50"><Pencil size={14} />Edit</button><button disabled={saving} onClick={() => setActive(component, !component.is_active)} className={`rounded-lg px-2.5 py-2 text-xs font-medium disabled:opacity-50 ${component.is_active ? 'text-rose-700 hover:bg-rose-50' : 'text-emerald-700 hover:bg-emerald-50'}`}>{component.is_active ? 'Deactivate' : 'Activate'}</button></div></td>}</tr>; })}{filtered.length === 0 && <tr><td colSpan={capabilities.canManage ? 6 : 5} className="px-5 py-14 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><WalletCards size={20} /></div><p className="mt-3 text-sm font-medium text-slate-700">No salary components found</p><p className="mt-1 text-xs text-slate-500">{query || typeFilter !== 'all' || statusFilter !== 'all' ? 'Adjust your search or filters.' : 'Components will appear here when they are configured.'}</p></td></tr>}</tbody></table></div>
    </div>

    <Modal isOpen={Boolean(editor)} onClose={() => !saving && setEditor(null)} title={editor?.id ? 'Edit salary component' : 'Add salary component'} maxWidth="max-w-2xl"><form onSubmit={submit} className="space-y-4">
      <Field label="Employee" name="employee" error={errors.employee}><select className={fieldClass} name="employee" value={form.employee} onChange={change}><option value="">Select employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{displayName(employee)} · {employee.employee_id}</option>)}</select></Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Field label="Component type" name="component_type" error={errors.component_type}><select className={fieldClass} name="component_type" value={form.component_type} onChange={change}><option value="allowance">Allowance / Earnings</option><option value="deduction">Deduction</option></select></Field><Field label="Component name" name="name" error={errors.name} value={form.name} onChange={change} list="salary-component-name-suggestions" placeholder="Select or enter a component name" required><input className={fieldClass} name="name" value={form.name} onChange={change} list="salary-component-name-suggestions" placeholder="Select or enter a component name" maxLength={100} required /><datalist id="salary-component-name-suggestions">{nameSuggestions[form.component_type].map((name) => <option key={name} value={name} />)}</datalist></Field></div>
      {form.component_type === 'allowance' && <p className="-mt-2 text-[11px] text-slate-500">Basic Salary is maintained via approved salary history and cannot be entered as an allowance here.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><Field label="Amount (INR)" name="amount" error={errors.amount} type="number" min="0.01" step="0.01" value={form.amount} onChange={change} placeholder="0.00" required /><Field label="Effective start date" name="effective_start_date" error={errors.effective_start_date} type="date" value={form.effective_start_date} onChange={change} required /><Field label="Effective end date (optional)" name="effective_end_date" error={errors.effective_end_date} type="date" min={form.effective_start_date || undefined} value={form.effective_end_date} onChange={change} /></div>
      <Field label="Description (optional)" name="description" error={errors.description}><textarea className={`${fieldClass} min-h-20`} name="description" value={form.description} onChange={change} maxLength={5000} /></Field>
      {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" disabled={saving} onClick={() => setEditor(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : editor?.id ? 'Save changes' : 'Create component'}</button></div>
    </form></Modal>
  </section>;
}
