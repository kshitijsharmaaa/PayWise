import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Plus, RotateCw, Search, Users } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { departmentService, designationService, employeeService } from '../../services/organizationApi';
import { validateEmployee } from '../../services/employeeValidation';

const EMPTY_FORM = {
  first_name: '', middle_name: '', last_name: '', email: '', phone: '', date_of_birth: '', gender: '',
  address: '', current_address: '', same_as_permanent_address: false, marital_status: '',
  family_relationship: '', family_member_name: '', family_contact_number: '',
  emergency_contact_number: '', emergency_contact_relationship: '', department: '', designation: '',
  hire_date: '', basic_salary: '', employment_type: 'full_time', employment_status: 'active', reporting_manager: '',
};
const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20';
const labelClass = 'block text-xs font-medium text-slate-300';
const NOOP = () => {};
const statusName = (value) => value ? value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : '—';
const profileName = (item) => [item.first_name, item.middle_name, item.last_name].filter(Boolean).join(' ') || item.email || item.employee_id;
const toForm = (item = {}) => Object.fromEntries(Object.keys(EMPTY_FORM).map((key) => [key, item[key] ?? EMPTY_FORM[key]]));
const errorText = (error, field) => {
  const value = error?.response?.data?.[field];
  return Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : '';
};

function Field({ label, name, value, onChange, error, type = 'text', required = false, children, ...props }) {
  return <label className={labelClass}>{label}{children || <input className={inputClass} name={name} value={value ?? ''} onChange={onChange} type={type} required={required} aria-invalid={Boolean(error)} {...props} />}{error && <span className="mt-1 block text-xs text-rose-400">{error}</span>}</label>;
}

function Section({ title, children }) {
  return <section className="space-y-4"><h3 className="border-b border-slate-700 pb-2 text-sm font-semibold text-white">{title}</h3>{children}</section>;
}

export default function EmployeeManagement({ onEmployeesChange = NOOP }) {
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lookupError, setLookupError] = useState('');
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [me, departmentRows, designationRows] = await Promise.all([
        employeeService.me(), departmentService.list(), designationService.list(),
      ]);
      const departmentList = Array.isArray(departmentRows) ? departmentRows : departmentRows.results || [];
      const designationList = Array.isArray(designationRows) ? designationRows : designationRows.results || [];
      const rows = me.can_manage ? await employeeService.list() : (me.profile ? [me.profile] : []);
      setCanManage(Boolean(me.can_manage));
      setDepartments(departmentList);
      setDesignations(designationList);
      setEmployees(rows);
      setLookupError(!departmentList.length || !designationList.length ? 'Add departments and designations before creating employee records.' : '');
      setPageError('');
      onEmployeesChange(rows.map((item) => ({
        id: item.employee_id, name: profileName(item),
        department: departmentList.find((department) => department.id === item.department)?.name || '',
        designation: designationList.find((designation) => designation.id === item.designation)?.title || '',
        joiningDate: item.hire_date, status: statusName(item.employment_status), backendId: item.id,
      })));
    } catch (error) {
      setPageError(error.response?.status === 403
        ? 'Your account cannot access employee records.'
        : 'Employee data could not be loaded. Check the backend connection and try again.');
    } finally { setLoading(false); }
  }, [onEmployeesChange]);

  useEffect(() => {
    const task = setTimeout(load, 0);
    return () => clearTimeout(task);
  }, [load]);

  const departmentNames = useMemo(() => new Map(departments.map((item) => [item.id, item.name])), [departments]);
  const designationNames = useMemo(() => new Map(designations.map((item) => [item.id, item.title])), [designations]);
  const availableDesignations = designations.filter((item) => !item.department || String(item.department) === String(form.department));
  const visibleEmployees = employees.filter((item) => [
    item.employee_id, profileName(item), item.email, departmentNames.get(item.department), designationNames.get(item.designation),
  ].some((value) => String(value || '').toLowerCase().includes(query.trim().toLowerCase())));

  const openForm = (item = null) => {
    setSelected(null); setFieldErrors({}); setPageError(''); setNotice('');
    setForm(toForm(item || {})); setEditor(item || {});
  };

  const change = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => {
      const next = { ...current, [name]: type === 'checkbox' ? checked : value };
      if (name === 'same_as_permanent_address' && checked) next.current_address = current.address;
      if (name === 'address' && current.same_as_permanent_address) next.current_address = value;
      if (name === 'department' && current.designation) {
        const designation = designations.find((item) => String(item.id) === String(current.designation));
        if (designation?.department && String(designation.department) !== String(value)) next.designation = '';
      }
      return next;
    });
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  };

  const resetForm = () => {
    setForm(toForm(editor?.id ? editor : {})); setFieldErrors({}); setPageError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    const errors = validateEmployee(form, designations);
    if (Object.keys(errors).length) { setFieldErrors(errors); return; }
    setSaving(true); setFieldErrors({}); setPageError(''); setNotice('');
    const payload = {
      ...form,
      current_address: form.same_as_permanent_address ? form.address : form.current_address,
      department: Number(form.department), designation: Number(form.designation),
      reporting_manager: form.reporting_manager ? Number(form.reporting_manager) : null,
    };
    if (editor?.id) delete payload.basic_salary;
    try {
      const saved = editor?.id
        ? await employeeService.partialUpdate(editor.id, payload)
        : await employeeService.create(payload);
      setEditor(null); setNotice(editor?.id ? 'Employee changes saved.' : `Employee ${saved.employee_id} was created.`);
      await load();
    } catch (error) {
      const keys = Object.keys(EMPTY_FORM);
      const errorsByField = keys.reduce((result, key) => {
        const message = errorText(error, key);
        if (message) result[key] = message;
        return result;
      }, {});
      setFieldErrors(errorsByField);
      const detail = error.response?.data?.detail;
      setPageError(detail || (Object.keys(errorsByField).length
        ? 'Please correct the highlighted fields.'
        : 'Employee could not be saved. Review the information and try again.'));
    } finally { setSaving(false); }
  };

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading employee records…</div>;
  if (pageError && !employees.length) return <div className="rounded-xl border border-rose-200 bg-white p-6"><p className="text-sm text-rose-700">{pageError}</p><button onClick={load} className="mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><RotateCw size={15} />Retry</button></div>;

  return <section className="space-y-6">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Organization</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">Employee Records</h2><p className="mt-1 text-sm text-slate-500">{canManage ? 'Manage employee profiles and employment details.' : 'Your employee profile.'}</p></div>{canManage && <button disabled={!departments.length || !designations.length} onClick={() => openForm()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16} />Add employee</button>}</header>
    {pageError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{pageError}</div>}
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}
    {lookupError && canManage && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{lookupError}<button onClick={load} className="inline-flex items-center gap-2 font-semibold"><RotateCw size={14} />Refresh</button></div>}
    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4"><div><p className="text-xs text-slate-500">{canManage ? 'Employees' : 'Profile'}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{employees.length}</p></div><span className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600"><Users size={20} /></span></div>
    {canManage && <label className="relative block"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input aria-label="Search employees" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, email, ID, department…" className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm" /></label>}
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Employee', 'Department', 'Designation', 'Joining date', 'Status', 'Actions'].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{visibleEmployees.map((item) => <tr key={item.id}><td className="px-4 py-3"><b className="block text-slate-800">{profileName(item)}</b><span className="text-xs text-slate-500">{item.employee_id} · {item.email}</span></td><td className="px-4 py-3">{departmentNames.get(item.department) || '—'}</td><td className="px-4 py-3">{designationNames.get(item.designation) || '—'}</td><td className="px-4 py-3">{item.hire_date || '—'}</td><td className="px-4 py-3"><Badge variant={item.employment_status === 'active' ? 'success' : 'neutral'}>{statusName(item.employment_status)}</Badge></td><td className="px-4 py-3"><div className="flex gap-1"><button aria-label={`View ${profileName(item)}`} onClick={() => setSelected(item)} className="rounded p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Eye size={16} /></button>{canManage && <button aria-label={`Edit ${profileName(item)}`} onClick={() => openForm(item)} className="rounded p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Pencil size={16} /></button>}</div></td></tr>)}{!visibleEmployees.length && <tr><td colSpan="6" className="px-4 py-12 text-center text-sm text-slate-500">{canManage ? 'No employees found.' : 'No employee profile is linked to this account.'}</td></tr>}</tbody></table></div>

    <Modal isOpen={Boolean(editor)} onClose={() => !saving && setEditor(null)} title={editor?.id ? 'Edit employee' : 'Add employee'} maxWidth="max-w-4xl">
      <form onSubmit={submit} className="max-h-[75vh] space-y-6 overflow-y-auto pr-1">
        {editor?.id && <p className="rounded-lg bg-slate-800 px-3 py-2 text-xs text-slate-300">Employee ID <span className="ml-2 font-mono font-semibold text-white">{editor.employee_id}</span> · generated by PayWise</p>}
        <fieldset disabled={saving || !departments.length || !designations.length} className="space-y-6">
          <Section title="Employee Personal Information">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="First name *" name="first_name" value={form.first_name} onChange={change} error={fieldErrors.first_name} required />
              <Field label="Middle name" name="middle_name" value={form.middle_name} onChange={change} />
              <Field label="Last name *" name="last_name" value={form.last_name} onChange={change} error={fieldErrors.last_name} required />
              <Field label="Email address *" name="email" value={form.email} onChange={change} error={fieldErrors.email} type="email" required />
              <Field label="Mobile number *" name="phone" value={form.phone} onChange={change} error={fieldErrors.phone} type="tel" required />
              <Field label="Date of birth *" name="date_of_birth" value={form.date_of_birth} onChange={change} error={fieldErrors.date_of_birth} type="date" required />
              <Field label="Gender" name="gender" value={form.gender} onChange={change}><select className={inputClass} name="gender" value={form.gender} onChange={change}><option value="">Select gender</option>{[['female','Female'],['male','Male'],['non_binary','Non-binary'],['prefer_not_to_say','Prefer not to say']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Permanent address *" name="address" value={form.address} onChange={change} error={fieldErrors.address} required />
              <div className="sm:col-span-2"><label className="inline-flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" name="same_as_permanent_address" checked={Boolean(form.same_as_permanent_address)} onChange={change} className="rounded border-slate-600 bg-slate-800 text-indigo-500" />Current address is the same as permanent address</label></div>
              {!form.same_as_permanent_address && <div className="sm:col-span-2"><Field label="Current address *" name="current_address" value={form.current_address} onChange={change} error={fieldErrors.current_address} required /></div>}
              <Field label="Marital status" name="marital_status" value={form.marital_status} onChange={change}><select className={inputClass} name="marital_status" value={form.marital_status} onChange={change}><option value="">Select status</option>{['single','married','divorced','widowed','separated','prefer_not_to_say'].map((value) => <option key={value} value={value}>{statusName(value)}</option>)}</select></Field>
            </div>
          </Section>
          <Section title="Family & Emergency Contacts">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Family member / guardian name" name="family_member_name" value={form.family_member_name} onChange={change} error={fieldErrors.family_member_name} />
              <Field label="Family relationship" name="family_relationship" value={form.family_relationship} onChange={change} error={fieldErrors.family_relationship}><select className={inputClass} name="family_relationship" value={form.family_relationship} onChange={change}><option value="">Select relationship</option>{['father','mother','spouse','brother','sister','son','daughter','legal_guardian','guardian','other'].map((value) => <option key={value} value={value}>{statusName(value)}</option>)}</select></Field>
              <Field label="Family member contact" name="family_contact_number" value={form.family_contact_number} onChange={change} error={fieldErrors.family_contact_number} type="tel" />
              <Field label="Emergency contact number" name="emergency_contact_number" value={form.emergency_contact_number} onChange={change} error={fieldErrors.emergency_contact_number} type="tel" />
              <Field label="Emergency contact relationship" name="emergency_contact_relationship" value={form.emergency_contact_relationship} onChange={change} error={fieldErrors.emergency_contact_relationship}><select className={inputClass} name="emergency_contact_relationship" value={form.emergency_contact_relationship} onChange={change}><option value="">Select relationship</option>{['father','mother','spouse','brother','sister','son','daughter','legal_guardian','guardian','other'].map((value) => <option key={value} value={value}>{statusName(value)}</option>)}</select></Field>
            </div>
          </Section>
          <Section title="Employment Details">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={labelClass}>Department *<select className={inputClass} name="department" value={form.department} onChange={change} required><option value="">Select department</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{fieldErrors.department && <span className="mt-1 block text-xs text-rose-400">{fieldErrors.department}</span>}</label>
              <label className={labelClass}>Designation *<select className={inputClass} name="designation" value={form.designation} onChange={change} required><option value="">Select designation</option>{availableDesignations.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>{fieldErrors.designation && <span className="mt-1 block text-xs text-rose-400">{fieldErrors.designation}</span>}</label>
              <Field label="Joining date *" name="hire_date" value={form.hire_date} onChange={change} error={fieldErrors.hire_date} type="date" required />
              <Field label="Employment type" name="employment_type" value={form.employment_type} onChange={change}><select className={inputClass} name="employment_type" value={form.employment_type} onChange={change}>{[['full_time','Full-time'],['part_time','Part-time'],['contract','Contract'],['temporary','Temporary'],['intern','Intern']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Employment status" name="employment_status" value={form.employment_status} onChange={change}><select className={inputClass} name="employment_status" value={form.employment_status} onChange={change}>{['active','inactive','terminated'].map((value) => <option key={value} value={value}>{statusName(value)}</option>)}</select></Field>
              <Field label="Reporting manager" name="reporting_manager" value={form.reporting_manager} onChange={change}><select className={inputClass} name="reporting_manager" value={form.reporting_manager || ''} onChange={change}><option value="">No reporting manager</option>{employees.filter((employee) => employee.id !== editor?.id).map((employee) => <option key={employee.id} value={employee.id}>{profileName(employee)} · {employee.employee_id}</option>)}</select></Field>
            </div>
          </Section>
          {!editor?.id && <Section title="Salary Structure"><div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Field label="Basic salary (₹) *" name="basic_salary" value={form.basic_salary} onChange={change} error={fieldErrors.basic_salary} type="number" min="0.01" step="0.01" required /></div><p className="text-xs text-slate-400">The initial basic salary is recorded in effective-dated salary history from the joining date.</p></Section>}
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-700 pt-4"><button type="button" disabled={saving} onClick={resetForm} className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200">Reset</button><button type="button" disabled={saving} onClick={() => setEditor(null)} className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200">Cancel</button><button disabled={saving || !departments.length || !designations.length} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : editor?.id ? 'Save changes' : 'Create employee'}</button></div>
      </form>
    </Modal>
    <Modal isOpen={Boolean(selected)} onClose={() => setSelected(null)} title="Employee profile" maxWidth="max-w-3xl">{selected && <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">{[['Employee ID',selected.employee_id],['Name',profileName(selected)],['Email',selected.email],['Phone',selected.phone],['Date of birth',selected.date_of_birth],['Gender',statusName(selected.gender)],['Permanent address',selected.address],['Current address',selected.current_address],['Family relationship',statusName(selected.family_relationship)],['Family member',selected.family_member_name],['Emergency contact',selected.emergency_contact_number],['Emergency relationship',statusName(selected.emergency_contact_relationship)],['Department',departmentNames.get(selected.department)],['Designation',designationNames.get(selected.designation)],['Employment type',statusName(selected.employment_type)],['Joining date',selected.hire_date],['Status',statusName(selected.employment_status)]].map(([label,value]) => <div key={label} className="rounded-lg bg-slate-800 p-3"><span className="block text-xs text-slate-400">{label}</span><span className="mt-1 block break-words text-slate-100">{value || '—'}</span></div>)}</div>}</Modal>
  </section>;
}
