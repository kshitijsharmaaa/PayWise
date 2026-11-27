import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { History, Plus, RotateCw, Search } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { employeeService, salaryHistoryService } from '../../services/organizationApi';
import { salaryHistoryError, validateInitialSalary } from '../../services/salaryHistoryValidation';

const blank = { employee: '', base_salary: '', effective_from: '', remarks: '', components: [], is_assignment_revision: false };
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fieldClass = 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100';
const showDate = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const employeeName = (row) => `${row?.first_name || ''} ${row?.last_name || ''}`.trim() || row?.email || 'Employee';
const errorText = (error, key) => error?.[key] || '';

function Field({ label, name, errors, children, ...props }) {
  return <label className="block text-xs font-medium text-slate-600">{label}{children || <input className={fieldClass} name={name} aria-invalid={Boolean(errors[name])} {...props} />}{errors[name] && <span className="mt-1 block text-rose-600">{errors[name]}</span>}</label>;
}

export default function SalaryHistoryManagement({ identity }) {
  const canManage = identity?.can_manage === true;
  const ownProfile = identity?.profile;
  const [employees, setEmployees] = useState([]);
  const [records, setRecords] = useState([]);
  const [query, setQuery] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editor, setEditor] = useState(false);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const [history, employeeRows] = await Promise.all([
        salaryHistoryService.list({ ...(query.trim() ? { search: query.trim() } : {}), ...(selectedEmployee ? { employee: selectedEmployee } : {}) }),
        canManage ? employeeService.list() : Promise.resolve(ownProfile ? [ownProfile] : []),
      ]);
      setRecords(Array.isArray(history) ? history : history.results || []);
      setEmployees(Array.isArray(employeeRows) ? employeeRows : employeeRows.results || []);
    } catch (error) {
      setLoadError(error.response?.status === 403 ? 'Your account cannot view this salary history.' : 'Salary history could not be loaded. Check the server connection and retry.');
    } finally { setLoading(false); }
  }, [canManage, ownProfile, query, selectedEmployee]);

  useEffect(() => { const timer = setTimeout(load, 200); return () => clearTimeout(timer); }, [load]);
  const employeeById = useMemo(() => new Map(employees.map((employee) => [String(employee.id), employee])), [employees]);
  const openForm = () => {
    setForm({ ...blank, employee: selectedEmployee || '' }); setErrors({}); setNotice(''); setEditor(true);
  };
  const change = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value })); setErrors((current) => ({ ...current, [name]: '' }));
  };
  const setComponents = (update) => {
    setForm((current) => ({ ...current, components: update(current.components) }));
    setErrors((current) => ({ ...current, components: '' }));
  };
  const submit = async (event) => {
    event.preventDefault();
    const validation = validateInitialSalary(form);
    if (Object.keys(validation).length) { setErrors(validation); return; }
    setSaving(true); setErrors({});
    try {
      await salaryHistoryService.createInitial({ ...form, base_salary: String(form.base_salary).trim() });
      setEditor(false); setNotice('Salary assignment recorded.'); setSelectedEmployee(form.employee); await load();
    } catch (error) { setErrors(salaryHistoryError(error)); }
    finally { setSaving(false); }
  };

  if (loading && !records.length && !loadError) return <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading salary history…</div>;
  if (loadError && !records.length) return <div role="alert" className="rounded-xl border border-rose-200 bg-white p-6"><p className="text-sm text-rose-700">{loadError}</p><button onClick={load} className="mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><RotateCw size={15} />Retry</button></div>;

  return <section className="space-y-6">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Payroll & compensation</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">{canManage ? 'Salary history management' : 'My salary history'}</h2><p className="mt-1 text-sm text-slate-500">Verified base salary entries and effective-dated appraisal revisions.</p></div>{canManage && <button onClick={openForm} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"><Plus size={16} />Assign salary</button>}</header>
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {loadError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}<button onClick={load} className="ml-3 font-semibold">Retry</button></div>}
    <div className={`grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${canManage ? 'sm:grid-cols-2' : ''}`}>
      <label className="relative block"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className={`${fieldClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee name or ID" aria-label="Search salary history" /></label>
      {canManage && <select className={fieldClass} aria-label="Filter by employee" value={selectedEmployee} onChange={(event) => setSelectedEmployee(event.target.value)}><option value="">All employees</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employeeName(employee)} · {employee.employee_id}</option>)}</select>}
    </div>
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>{['Employee', 'Entry type', 'Previous salary', 'Revised / initial salary', 'Effective date', 'Recorded by', 'Created'].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{records.map((row) => { const employee = employeeById.get(String(row.employee)); const initial = row.entry_type === 'initial'; return <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3"><b className="block text-slate-800">{row.employee_name || employeeName(employee)}</b><span className="text-xs text-slate-500">{row.employee_id || employee?.employee_id || '—'}{row.department ? ` · ${row.department}` : ''}</span></td><td className="px-4 py-3"><Badge variant={initial ? 'info' : 'success'}>{initial ? 'Initial Salary' : row.entry_type === 'assignment_revision' ? 'Salary Assignment Revision' : 'Appraisal Revision'}</Badge>{row.remarks && <p className="mt-1 max-w-44 truncate text-xs text-slate-500" title={row.remarks}>{row.remarks}</p>}</td><td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">{row.previous_salary == null ? '—' : money.format(Number(row.previous_salary))}</td><td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-slate-800">{money.format(Number(row.base_salary))}</td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{showDate(row.effective_from)}</td><td className="px-4 py-3 text-slate-600">{row.created_by_name || '—'}</td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{row.created_at ? new Date(row.created_at).toLocaleString('en-IN') : '—'}</td></tr>; })}{!records.length && <tr><td colSpan="7" className="px-5 py-14 text-center"><History className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-700">No salary history found</p><p className="mt-1 text-xs text-slate-500">Unverified salaries are not estimated. An authorized HR user must record an initial salary.</p></td></tr>}</tbody></table></div>
    <Modal isOpen={editor} onClose={() => !saving && setEditor(false)} title="Assign salary"><form onSubmit={submit} className="space-y-4"><p className="text-xs leading-relaxed text-slate-500">Enter the verified monthly basic salary and its effective date. Existing history and finalized payroll will be preserved.</p>
      <Field label="Employee" name="employee" errors={errors}><select className={fieldClass} name="employee" value={form.employee} onChange={change} required><option value="">Select employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employeeName(employee)} · {employee.employee_id}</option>)}</select></Field>
      {form.employee && (() => { const employee = employeeById.get(String(form.employee)); return employee ? <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{employee.employee_id} · {employeeName(employee)}</div> : null; })()}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Field label="Monthly basic salary (INR)" name="base_salary" errors={errors} type="number" min="0.01" step="0.01" value={form.base_salary} onChange={change} required placeholder="0.00" /><Field label="Effective date" name="effective_from" errors={errors} type="date" value={form.effective_from} onChange={change} required /></div>
      <Field label="Remarks / source reference" name="remarks" errors={errors}><textarea className={`${fieldClass} min-h-20`} name="remarks" value={form.remarks} onChange={change} maxLength={5000} placeholder="Verified document reference" /></Field>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={form.is_assignment_revision}
          onChange={(event) => setForm((current) => ({ ...current, is_assignment_revision: event.target.checked }))} />
        Revise an existing assignment
      </label>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-800">Allowances and deductions</legend>
        {form.components.map(({ component_type, name, amount }, index) => {
          const update = (field, value) => setComponents((rows) => rows.map((row, position) =>
            position === index ? { ...row, [field]: value } : row));
          return <div key={index} className="grid gap-2 sm:grid-cols-4">
            <select aria-label={`Component ${index + 1} type`} className={fieldClass} value={component_type}
              onChange={(event) => update('component_type', event.target.value)}>
              <option value="allowance">Allowance</option><option value="deduction">Deduction</option>
            </select>
            <input aria-label={`Component ${index + 1} name`} className={fieldClass} value={name} required maxLength={100}
              onChange={(event) => update('name', event.target.value)} />
            <input aria-label={`Component ${index + 1} amount in INR`} className={fieldClass} type="number" min="0.01"
              step="0.01" value={amount} required onChange={(event) => update('amount', event.target.value)} />
            <button type="button" onClick={() => setComponents((rows) => rows.filter((_, position) => position !== index))}>Remove</button>
          </div>;
        })}
        <button type="button" className="text-sm text-indigo-700" onClick={() => setComponents((rows) =>
          [...rows, { component_type: 'allowance', name: '', amount: '' }])}>Add component</button>
        {errors.components && <p role="alert" className="text-sm text-rose-700">{errors.components}</p>}
      </fieldset>
      {errorText(errors, 'detail') && <p role="alert" className="text-sm text-rose-700">{errors.detail}</p>}
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" disabled={saving} onClick={() => setEditor(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save salary assignment'}</button></div>
    </form></Modal>
  </section>;
}
