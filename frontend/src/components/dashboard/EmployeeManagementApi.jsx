import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Plus, RotateCw, Search, Users } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { departmentService, designationService, employeeService } from '../../services/organizationApi';
import { validateEmployee } from '../../services/employeeValidation';

const blank = { initial_password: '', confirm_initial_password: '', first_name: '', last_name: '', email: '', phone: '', date_of_birth: '', gender: '', address: '', marital_status: '', family_relationship: '', family_member_name: '', family_contact_number: '', department: '', designation: '', hire_date: '', employment_status: 'active' };
const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20';
const labelClass = 'block text-xs font-medium text-slate-300';
const statusName = (value) => value ? value[0].toUpperCase() + value.slice(1) : 'Active';
const errorText = (error, field) => {
  const value = error?.response?.data?.[field];
  return Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : '';
};

function Field({ label, name, value, onChange, error, type = 'text', required = false, children, ...props }) {
  return <label className={labelClass}>{label}{children || <input className={inputClass} name={name} value={value ?? ''} onChange={onChange} type={type} required={required} aria-invalid={Boolean(error)} {...props} />}{error && <span className="mt-1 block text-xs text-rose-400">{error}</span>}</label>;
}

function profileName(item) { return `${item.first_name || ''} ${item.last_name || ''}`.trim() || item.email || item.employee_id; }

const ignoreEmployeeChange = () => {};

export default function EmployeeManagement({ onEmployeesChange = ignoreEmployeeChange }) {
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lookupError, setLookupError] = useState('');
  const [pageError, setPageError] = useState('');
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(blank);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [me, depts, roles] = await Promise.all([employeeService.me(), departmentService.list(), designationService.list()]);
      setPageError('');
      setCanManage(Boolean(me.can_manage));
      setDepartments(Array.isArray(depts) ? depts : []);
      setDesignations(Array.isArray(roles) ? roles : []);
      setLookupError(!depts?.length || !roles?.length ? 'Add departments and designations before creating employee records.' : '');
      const rows = me.can_manage ? await employeeService.list() : (me.profile ? [me.profile] : []);
      setEmployees(rows);
      onEmployeesChange(rows.map((item) => ({ id: item.employee_id, name: profileName(item), department: depts.find((d) => d.id === item.department)?.name || '', designation: roles.find((d) => d.id === item.designation)?.title || '', joiningDate: item.hire_date, status: statusName(item.employment_status), backendId: item.id })));
    } catch (error) {
      setPageError(error.response?.status === 403 ? 'Your account cannot access employee records.' : 'Employee data could not be loaded. Check the backend connection and try again.');
    } finally { setLoading(false); }
  }, [onEmployeesChange]);

  useEffect(() => {
    const task = setTimeout(load, 0);
    return () => clearTimeout(task);
  }, [load]);
  const deptName = useMemo(() => new Map(departments.map((item) => [item.id, item.name])), [departments]);
  const designationName = useMemo(() => new Map(designations.map((item) => [item.id, item.title])), [designations]);
  const availableDesignations = designations.filter((item) => !item.department || String(item.department) === String(form.department));
  const filtered = employees.filter((item) => [item.employee_id, profileName(item), item.email, deptName.get(item.department), designationName.get(item.designation)].some((value) => String(value || '').toLowerCase().includes(query.trim().toLowerCase())));
  const openForm = (item = null) => {
    setSelected(null); setFieldErrors({}); setPageError('');
    setForm(item ? Object.fromEntries(Object.keys(blank).map((key) => [key, item[key] ?? ''])) : blank);
    setEditor(item || {});
  };
  const change = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value, ...(name === 'department' && current.designation && !designations.find((item) => String(item.id) === String(current.designation) && (!item.department || String(item.department) === String(value))) ? { designation: '' } : {}) }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  };
  const submit = async (event) => {
    event.preventDefault();
    const clientErrors = validateEmployee(form, designations);
    if (Object.keys(clientErrors).length) { setFieldErrors(clientErrors); return; }
    setSaving(true); setFieldErrors({}); setPageError('');
    const payload = { ...form, department: Number(form.department), designation: Number(form.designation) };
    if (editor?.id) {
      delete payload.initial_password;
      delete payload.confirm_initial_password;
    }
    try {
      if (editor?.id) await employeeService.partialUpdate(editor.id, payload);
      else await employeeService.create(payload);
      setEditor(null); await load();
    } catch (error) {
      const fields = Object.keys(blank).reduce((result, key) => { const message = errorText(error, key); if (message) result[key] = message; return result; }, {});
      setFieldErrors(fields);
      const detail = error.response?.data?.detail;
      setPageError(detail || (!Object.keys(fields).length ? 'Employee could not be saved. Review the information and try again.' : 'Please correct the highlighted fields.'));
    } finally { setSaving(false); }
  };

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading employee records…</div>;
  if (pageError && !employees.length && !editor && !departments.length) return <div className="rounded-xl border border-rose-200 bg-white p-6"><p className="text-sm text-rose-700">{pageError}</p><button onClick={load} className="mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><RotateCw size={15} />Retry</button></div>;

  return <section className="space-y-6">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Organization</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">Employee management</h2><p className="mt-1 text-sm text-slate-500">{canManage ? 'Manage employee profiles and employment details.' : 'Your employee profile.'}</p></div>{canManage && <button disabled={!departments.length || !designations.length} onClick={() => openForm()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16} />Add employee</button>}</header>
    {pageError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{pageError}</div>}
    {lookupError && canManage && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{lookupError}<button onClick={load} className="inline-flex items-center gap-2 font-semibold"><RotateCw size={14} />Refresh</button></div>}
    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4"><div><p className="text-xs text-slate-500">{canManage ? 'Employees' : 'Profile'}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{employees.length}</p></div><span className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600"><Users size={20} /></span></div>
    {canManage && <label className="relative block"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input aria-label="Search employees" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, email, ID, department…" className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm" /></label>}
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Employee', 'Department', 'Designation', 'Joining date', 'Status', 'Actions'].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((item) => <tr key={item.id}><td className="px-4 py-3"><b className="block text-slate-800">{profileName(item)}</b><span className="text-xs text-slate-500">{item.employee_id} · {item.email}</span></td><td className="px-4 py-3">{deptName.get(item.department) || '—'}</td><td className="px-4 py-3">{designationName.get(item.designation) || '—'}</td><td className="px-4 py-3">{item.hire_date || '—'}</td><td className="px-4 py-3"><Badge variant={item.employment_status === 'active' ? 'success' : 'neutral'}>{statusName(item.employment_status)}</Badge></td><td className="px-4 py-3"><div className="flex gap-1"><button aria-label={`View ${profileName(item)}`} onClick={() => setSelected(item)} className="rounded p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Eye size={16} /></button>{canManage && <button aria-label={`Edit ${profileName(item)}`} onClick={() => openForm(item)} className="rounded p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Pencil size={16} /></button>}</div></td></tr>)}{!filtered.length && <tr><td colSpan="6" className="px-4 py-12 text-center text-sm text-slate-500">{canManage ? 'No employees found.' : 'No employee profile is linked to this account.'}</td></tr>}</tbody></table></div>
    <Modal isOpen={Boolean(editor)} onClose={() => !saving && setEditor(null)} title={editor?.id ? 'Edit employee' : 'Add employee'} maxWidth="max-w-4xl"><form onSubmit={submit} className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">{editor?.id && <p className="text-xs text-slate-400">Employee ID: <span className="font-mono text-slate-200">{editor.employee_id}</span> · generated by PayWise</p>}<fieldset disabled={saving || !departments.length || !designations.length} className="space-y-4"><h4 className="text-sm font-semibold text-white">Personal information</h4><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{[['First name','first_name'],['Last name','last_name'],['Email','email'],['Phone number','phone']].map(([label,name]) => <Field key={name} label={label} name={name} value={form[name]} onChange={change} error={fieldErrors[name]} type={name === 'email' ? 'email' : 'text'} required />)}{!editor?.id && [
      ['Initial password', 'initial_password'],
      ['Confirm initial password', 'confirm_initial_password'],
    ].map(([label, name]) => (
      <Field key={name} label={label} name={name} type="password" autoComplete="new-password" value={form[name]} onChange={change} error={fieldErrors[name]} required />
    ))}<Field label="Date of birth" name="date_of_birth" value={form.date_of_birth} onChange={change} error={fieldErrors.date_of_birth} type="date" required /><Field label="Gender" name="gender" value={form.gender} onChange={change}><select className={inputClass} name="gender" value={form.gender} onChange={change}><option value="">Select gender</option>{[['female','Female'],['male','Male'],['non_binary','Non-binary'],['prefer_not_to_say','Prefer not to say']].map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></Field><Field label="Address" name="address" value={form.address} onChange={change} error={fieldErrors.address} required /><Field label="Marital status" name="marital_status" value={form.marital_status} onChange={change}><select className={inputClass} name="marital_status" value={form.marital_status} onChange={change}><option value="">Select status</option>{['single','married','divorced','widowed','separated','prefer_not_to_say'].map((v) => <option key={v} value={v}>{statusName(v)}</option>)}</select></Field><Field label="Family relationship" name="family_relationship" value={form.family_relationship} onChange={change} error={fieldErrors.family_relationship}><select className={inputClass} name="family_relationship" value={form.family_relationship} onChange={change}><option value="">None</option>{['spouse','guardian','father','mother','other'].map((v) => <option key={v} value={v}>{statusName(v)}</option>)}</select></Field><Field label="Family member name" name="family_member_name" value={form.family_member_name} onChange={change} error={fieldErrors.family_member_name} /><Field label="Family member contact" name="family_contact_number" value={form.family_contact_number} onChange={change} error={fieldErrors.family_contact_number} /></div><h4 className="pt-2 text-sm font-semibold text-white">Employment information</h4><div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Field label="Department" name="department" value={form.department} onChange={change} error={fieldErrors.department} required><select className={inputClass} name="department" value={form.department} onChange={change} required><option value="">Select department</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Designation" name="designation" value={form.designation} onChange={change} error={fieldErrors.designation} required><select className={inputClass} name="designation" value={form.designation} onChange={change} required><option value="">Select designation</option>{availableDesignations.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></Field><Field label="Joining date" name="hire_date" value={form.hire_date} onChange={change} error={fieldErrors.hire_date} type="date" required /><Field label="Employment status" name="employment_status" value={form.employment_status} onChange={change}><select className={inputClass} name="employment_status" value={form.employment_status} onChange={change}>{['active','inactive','terminated'].map((v) => <option key={v} value={v}>{statusName(v)}</option>)}</select></Field></div></fieldset><div className="flex justify-end gap-2 border-t border-slate-700 pt-4"><button type="button" disabled={saving} onClick={() => setEditor(null)} className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200">Cancel</button><button disabled={saving || !departments.length || !designations.length} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : editor?.id ? 'Save changes' : 'Create employee'}</button></div></form></Modal>
    <Modal isOpen={Boolean(selected)} onClose={() => setSelected(null)} title="Employee profile" maxWidth="max-w-3xl">{selected && <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">{[['Employee ID',selected.employee_id],['Name',profileName(selected)],['Email',selected.email],['Phone',selected.phone],['Date of birth',selected.date_of_birth],['Gender',statusName(selected.gender)],['Address',selected.address],['Marital status',statusName(selected.marital_status)],['Family relationship',statusName(selected.family_relationship)],['Family member',selected.family_member_name],['Family contact',selected.family_contact_number],['Department',deptName.get(selected.department)],['Designation',designationName.get(selected.designation)],['Joining date',selected.hire_date],['Status',statusName(selected.employment_status)]].map(([key,value]) => <div key={key} className="rounded-lg bg-slate-800 p-3"><span className="block text-xs text-slate-400">{key}</span><span className="mt-1 block break-words text-slate-100">{value || '—'}</span></div>)}</div>}</Modal>
  </section>;
}
