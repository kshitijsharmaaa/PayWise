import React, { useMemo, useState } from 'react';
import { Plus, Search, Users, Eye, Building2, CalendarDays, BriefcaseBusiness, LoaderCircle, RotateCw, Mail, Phone, UserRound } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { employeeService } from '../../services/organizationApi';

const emptyForm = {
  full_name: '',
  email: '',
  initial_password: '',
  confirm_initial_password: '',
  department: '',
  designation: '',
  phone: '',
  hire_date: '',
  date_of_birth: '',
  address: '',
  employment_status: 'active',
};
const statusVariant = { Active: 'success', Inactive: 'neutral', Terminated: 'danger' };
const todayDate = new Date().toISOString().slice(0, 10);

function formatDate(value) {
  if (!value) return '—';
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function initials(name) {
  return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function formatApiError(error) {
  if (error.response?.status === 403) return 'Your account cannot add employees. Staff/HR permission is required.';
  if (error.response?.status === 401) return 'Your session could not be authorized. Sign in again and retry.';
  const data = error.response?.data;
  if (data && typeof data === 'object') {
    const messages = Object.entries(data).flatMap(([field, value]) => {
      const details = Array.isArray(value) ? value : [value];
      return details.map((detail) => `${field}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
    });
    if (messages.length) return messages.join(' ');
  }
  if (error.response) return `Employee could not be saved (HTTP ${error.response.status}).`;
  return 'Could not reach the PayWise API. Check the backend connection and try again.';
}

export default function EmployeeManagement({
  employees,
  employeeTotal,
  loading,
  error,
  departments,
  designations,
  onReload,
}) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('all');
  const [status, setStatus] = useState('All statuses');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const departmentOptions = useMemo(() => {
    const seen = new Set();
    return departments.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [departments]);
  const designationOptions = useMemo(() => {
    const seen = new Set();
    return designations.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [designations]);

  const filteredEmployees = useMemo(() => {
    const search = query.trim().toLowerCase();
    return employees.filter((employee) => {
      const fields = [employee.id, employee.name, employee.username, employee.email, employee.departmentName, employee.designationName];
      const matchesSearch = !search || fields.some((field) => String(field || '').toLowerCase().includes(search));
      const matchesDepartment = department === 'all' || String(employee.departmentId) === department;
      const matchesStatus = status === 'All statuses' || employee.status === status;
      return matchesSearch && matchesDepartment && matchesStatus;
    });
  }, [employees, query, department, status]);

  const openAddForm = () => {
    setForm(emptyForm);
    setFormError('');
    setSuccessMessage('');
    setIsAddOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    if (form.initial_password !== form.confirm_initial_password) {
      setFormError('Initial password and confirmation do not match.');
      return;
    }
    const payload = {
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      initial_password: form.initial_password,
      confirm_initial_password: form.confirm_initial_password,
      department: Number(form.department),
      designation: Number(form.designation),
      phone: form.phone.trim(),
      hire_date: form.hire_date,
      date_of_birth: form.date_of_birth,
      address: form.address.trim(),
      employment_status: form.employment_status,
    };

    setIsSaving(true);
    try {
      const created = await employeeService.create(payload);
      setIsAddOpen(false);
      setForm(emptyForm);
      await onReload();
      setSuccessMessage(`Employee ${created.employee_id} was created successfully.`);
    } catch (requestError) {
      setFormError(formatApiError(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Organization</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Employee management</h2>
          <p className="mt-1 text-sm text-slate-500">View and manage employee records from the PayWise database.</p>
        </div>
        <button type="button" onClick={openAddForm} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500">
          <Plus className="h-4 w-4" /> Add employee
        </button>
      </div>

      {error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-rose-800">{error}</p>
          <button type="button" onClick={onReload} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-800 transition hover:bg-rose-100">
            <RotateCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}
      {successMessage && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{successMessage}</div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <div className="flex items-center justify-between">
            <div><p className="text-xs font-medium text-slate-500">Total employees</p><p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{loading ? '…' : employeeTotal ?? employees.length}</p></div>
            <span className="rounded-lg bg-indigo-50 p-2.5 text-indigo-500"><Users className="h-5 w-5" /></span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-2">
          <p className="text-xs font-medium text-slate-500">Directory status</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <Badge variant="success">{employees.filter((employee) => employee.status === 'Active').length} Active</Badge>
            <Badge variant="neutral">{employees.filter((employee) => employee.status === 'Inactive').length} Inactive</Badge>
            <Badge variant="danger">{employees.filter((employee) => employee.status === 'Terminated').length} Terminated</Badge>
            <span className="text-xs text-slate-500">Counts are based on the employee API response.</span>
          </div>
        </div>
      </div>

      {(!departments.length || !designations.length) && !loading && !error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Department or designation choices are unavailable. Check that the authenticated account can read both lookup endpoints before adding an employee.
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Employee directory <span className="ml-1 font-medium text-slate-400">{loading ? '…' : employeeTotal ?? filteredEmployees.length}</span></h3>
            <p className="mt-1 text-xs text-slate-500">Search and filter database records. Select a row action to view the profile.</p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_180px_150px] lg:w-auto">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search name, ID, email..." aria-label="Search employees" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none transition focus:border-violet-300 focus:ring-2 focus:ring-violet-100" />
            </label>
            <select aria-label="Filter by department" value={department} onChange={(event) => setDepartment(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100">
              <option value="all">All departments</option>{departmentOptions.map((item) => <option key={item.id} value={String(item.id)}>{item.name}</option>)}
            </select>
            <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100">
              <option>All statuses</option><option>Active</option><option>Inactive</option><option>Terminated</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Department</th><th className="px-5 py-3">Designation</th><th className="px-5 py-3">Joining date</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="6" className="px-5 py-14 text-center"><span className="inline-flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading employee records…</span></td></tr>
              ) : filteredEmployees.map((employee) => (
                <tr key={employee.id} className="transition-colors hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-5 py-3.5"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-50 text-xs font-semibold text-violet-700">{initials(employee.name)}</span><span><span className="block font-semibold text-slate-800">{employee.name}</span><span className="mt-0.5 block font-mono text-[11px] text-slate-400">{employee.id}</span></span></div></td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{employee.departmentName}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{employee.designationName}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{formatDate(employee.joiningDate)}</td>
                  <td className="whitespace-nowrap px-5 py-3.5"><Badge variant={statusVariant[employee.status] || 'neutral'}>{employee.status}</Badge></td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right"><button type="button" onClick={() => setSelectedEmployee(employee)} aria-label={`View ${employee.name}`} title="View employee" className="rounded-lg p-2 text-slate-400 transition hover:bg-violet-50 hover:text-violet-700"><Eye className="h-4 w-4" /></button></td>
                </tr>
              ))}
              {!loading && filteredEmployees.length === 0 && <tr><td colSpan="6" className="px-5 py-14 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Search className="h-5 w-5" /></div><p className="mt-3 text-sm font-medium text-slate-700">{employees.length ? 'No employees found' : 'No employee records available'}</p><p className="mt-1 text-xs text-slate-500">{employees.length ? 'Try another search or adjust your filters.' : 'Records from the authenticated API will appear here.'}</p></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isAddOpen} onClose={() => { if (!isSaving) { setIsAddOpen(false); setForm(emptyForm); } }} title="Add employee" maxWidth="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          <p className="text-sm text-slate-500">Create the employee profile and sign-in account together. The employee will be asked to choose a new password at first sign-in.</p>
          {formError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{formError}</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Full name<input required maxLength={150} name="full_name" value={form.full_name} onChange={updateField} autoComplete="name" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Email<input required type="email" maxLength={254} name="email" value={form.email} onChange={updateField} autoComplete="email" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Initial password<input required type="password" name="initial_password" value={form.initial_password} onChange={updateField} autoComplete="new-password" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Confirm initial password<input required type="password" name="confirm_initial_password" value={form.confirm_initial_password} onChange={updateField} autoComplete="new-password" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Employee ID<input value="Assigned automatically on save" readOnly aria-readonly="true" className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-500" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Department<select required name="department" value={form.department} onChange={updateField} disabled={!departmentOptions.length} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100 disabled:bg-slate-100"><option value="" disabled>Select a department</option>{departmentOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Designation<select required name="designation" value={form.designation} onChange={updateField} disabled={!designationOptions.length} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100 disabled:bg-slate-100"><option value="" disabled>Select a designation</option>{designationOptions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Phone (optional)<input maxLength={20} pattern="\+?[0-9\s().-]{7,20}" title="Use 7–20 digits, spaces, parentheses, dots, or hyphens." name="phone" value={form.phone} onChange={updateField} placeholder="+91 98765 43210" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Joining date<input required type="date" name="hire_date" value={form.hire_date} onChange={updateField} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Date of birth<input required type="date" name="date_of_birth" value={form.date_of_birth} onChange={updateField} max={todayDate} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Employment status<select name="employment_status" value={form.employment_status} onChange={updateField} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option value="active">Active</option><option value="inactive">Inactive</option><option value="terminated">Terminated</option></select></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600 sm:col-span-2">Address (optional)<textarea rows="2" name="address" value={form.address} onChange={updateField} className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setIsAddOpen(false)} disabled={isSaving} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Cancel</button><button type="submit" disabled={isSaving || !departmentOptions.length || !designationOptions.length} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60">{isSaving && <LoaderCircle className="h-4 w-4 animate-spin" />}{isSaving ? 'Saving…' : 'Add employee'}</button></div>
        </form>
      </Modal>

      <Modal isOpen={!!selectedEmployee} onClose={() => setSelectedEmployee(null)} title="Employee profile">
        {selectedEmployee && <div className="space-y-4"><div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-50 font-semibold text-violet-700">{initials(selectedEmployee.name)}</span><div><h3 className="font-semibold text-slate-900">{selectedEmployee.name}</h3><p className="text-xs text-slate-500">{selectedEmployee.id}</p></div></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{[[Building2, 'Department', selectedEmployee.departmentName], [BriefcaseBusiness, 'Designation', selectedEmployee.designationName], [CalendarDays, 'Joining date', formatDate(selectedEmployee.hire_date)], [UserRound, 'Date of birth', formatDate(selectedEmployee.date_of_birth)], [Mail, 'Email', selectedEmployee.email || 'Not provided'], [Phone, 'Phone', selectedEmployee.phone || 'Not provided']].map(([Icon, label, value]) => <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 p-3"><p className="flex items-center gap-2 text-[11px] font-medium text-slate-500"><Icon className="h-3.5 w-3.5" />{label}</p><p className="mt-1.5 break-words text-sm font-medium text-slate-800">{value}</p></div>)}</div>{selectedEmployee.address && <div className="rounded-lg border border-slate-100 bg-slate-50 p-3"><p className="text-[11px] font-medium text-slate-500">Address</p><p className="mt-1.5 text-sm text-slate-800">{selectedEmployee.address}</p></div>}<div className="flex items-center justify-between"><Badge variant={statusVariant[selectedEmployee.status] || 'neutral'}>{selectedEmployee.status}</Badge><button type="button" onClick={() => setSelectedEmployee(null)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Close</button></div></div>}
      </Modal>
    </section>
  );
}
