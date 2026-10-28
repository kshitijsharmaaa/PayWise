import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Users, Eye, X, UserRound, Building2, CalendarDays, BriefcaseBusiness, LoaderCircle, RotateCw } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { employeeService, departmentService, designationService } from '../../services/organizationApi';

const emptyForm = { name: '', department: '', designation: '', joiningDate: '', status: 'Active' };
const statusVariant = { Active: 'success', 'On leave': 'warning', Inactive: 'neutral' };

function formatDate(value) {
  if (!value) return 'â€”';
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export default function EmployeeManagement({ employees, setEmployees }) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('All departments');
  const [status, setStatus] = useState('All statuses');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [lookups, setLookups] = useState({ departments: [], designations: [], loading: true, errors: [] });
  const [employeeLoad, setEmployeeLoad] = useState({ loading: true, error: '' });

  const loadEmployees = useCallback(async () => {
    setEmployeeLoad({ loading: true, error: '' });

    try {
      const data = await employeeService.list();
      if (!Array.isArray(data)) {
        throw new Error('Unexpected employee API response.');
      }

      const departmentResult = await departmentService.list().catch(() => []);
      const designationResult = await designationService.list().catch(() => []);
      const departmentNames = new Map(departmentResult.map((item) => [item.id, item.name]));
      const designationNames = new Map(designationResult.map((item) => [item.id, item.title]));

      setEmployees(data.map((item) => ({
        id: item.employee_id,
        name: item.full_name || item.name || `Employee ${item.employee_id}`,
        department: departmentNames.get(item.department) || String(item.department ?? 'Unassigned'),
        designation: designationNames.get(item.designation) || String(item.designation ?? 'Unassigned'),
        joiningDate: item.hire_date || '',
        status: item.employment_status
          ? item.employment_status.charAt(0).toUpperCase() + item.employment_status.slice(1)
          : 'Active',
        backendId: item.id,
        userId: item.user,
      })));

      setEmployeeLoad({ loading: false, error: '' });
    } catch (error) {
      setEmployeeLoad({
        loading: false,
        error: error.response?.status === 401 || error.response?.status === 403
          ? 'You do not have permission to view employee records. Check your account permissions.'
          : 'Could not load employees from Django. Check the backend connection and try again.',
      });
    }
  }, [setEmployees]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const departments = useMemo(() => [...new Set(employees.map((employee) => employee.department))].sort(), [employees]);
  const readLookupList = (data, field, label) => {
    if (!Array.isArray(data) || data.some((item) => !item || item.id == null || typeof item[field] !== 'string')) {
      throw new Error(`Unexpected ${label} response shape`);
    }
    return data;
  };

  const loadLookups = useCallback(async () => {
    setLookups((current) => ({ ...current, loading: true, errors: [] }));
    const [departmentResult, designationResult] = await Promise.allSettled([
      departmentService.list(),
      designationService.list(),
    ]);
    const errors = [];
    let departmentRecords = [];
    let designationRecords = [];

    if (departmentResult.status === 'fulfilled') {
      try {
        departmentRecords = readLookupList(departmentResult.value, 'name', 'department');
      } catch {
        errors.push('Departments returned an unexpected response.');
      }
    } else {
      errors.push('Departments could not be loaded. Check the connection and access, then retry.');
    }

    if (designationResult.status === 'fulfilled') {
      try {
        designationRecords = readLookupList(designationResult.value, 'title', 'designation');
      } catch {
        errors.push('Designations returned an unexpected response.');
      }
    } else {
      errors.push('Designations could not be loaded. Check the connection and access, then retry.');
    }

    setLookups({ departments: departmentRecords, designations: designationRecords, loading: false, errors });
  }, []);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  const departmentOptions = lookups.departments.length
    ? [...new Set(lookups.departments.map((item) => item.name))]
    : departments;
  const designationOptions = [...new Set([
    ...lookups.designations.map((item) => item.title),
    ...employees.map((employee) => employee.designation),
  ])];
  const filteredEmployees = useMemo(() => {
    const search = query.trim().toLowerCase();
    return employees.filter((employee) => {
      const matchesSearch = !search || [employee.id, employee.name, employee.department, employee.designation].some((field) => field.toLowerCase().includes(search));
      const matchesDepartment = department === 'All departments' || employee.department === department;
      const matchesStatus = status === 'All statuses' || employee.status === status;
      return matchesSearch && matchesDepartment && matchesStatus;
    });
  }, [employees, query, department, status]);

  const openAddForm = () => {
    setForm(emptyForm);
    setIsAddOpen(true);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const designation = form.designation.trim();
    if (name.length < 2 || designation.length < 2 || !form.department || !form.joiningDate) return;
    const nextNumber = employees.reduce((max, employee) => Math.max(max, Number(employee.id.split('-')[1]) || 1000), 1000) + 1;
    setEmployees((current) => [{ ...form, id: `PW-${nextNumber}`, name, designation }, ...current]);
    setIsAddOpen(false);
    setForm(emptyForm);
  };

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Organization</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Employee management</h2>
          <p className="mt-1 text-sm text-slate-500">View and manage your employee directory in one place.</p>
        </div>
        <button type="button" onClick={openAddForm} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500">
          <Plus className="h-4 w-4" /> Add employee
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <div className="flex items-center justify-between">
            <div><p className="text-xs font-medium text-slate-500">Total employees</p><p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{employees.length}</p></div>
            <span className="rounded-lg bg-indigo-50 p-2.5 text-indigo-500"><Users className="h-5 w-5" /></span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-2">
          <p className="text-xs font-medium text-slate-500">Directory status</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <Badge variant="success">{employees.filter((employee) => employee.status === 'Active').length} Active</Badge>
            <Badge variant="warning">{employees.filter((employee) => employee.status === 'On leave').length} On leave</Badge>
            <Badge variant="neutral">{employees.filter((employee) => employee.status === 'Inactive').length} Inactive</Badge>
            <span className="text-xs text-slate-500">Sample records for standalone preview</span>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm" aria-live="polite">
        {lookups.loading ? (
          <p className="flex items-center gap-2 text-xs text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin text-violet-600" />Loading department and designation lookup optionsâ€¦</p>
        ) : lookups.errors.length > 0 ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">{lookups.errors.map((error) => <p key={error} className="text-xs text-rose-700">{error}</p>)}<p className="text-[11px] text-slate-500">The directory remains sample data; the form keeps its local sample options where a lookup did not load.</p></div>
            <button type="button" onClick={loadLookups} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"><RotateCw className="h-3.5 w-3.5" />Retry lookups</button>
          </div>
        ) : lookups.departments.length === 0 || lookups.designations.length === 0 ? (
          <p className="text-xs text-slate-500">Lookup lists are empty. The employee directory remains sample data, and local sample options remain available in the form.</p>
        ) : (
          <p className="text-xs text-slate-500">Department and designation lookup options loaded from the API ({lookups.departments.length} departments, {lookups.designations.length} designations). Employee rows remain sample data.</p>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">All employees <span className="ml-1 font-medium text-slate-400">{filteredEmployees.length}</span></h3>
            <p className="mt-1 text-xs text-slate-500">Search and filter employee records.</p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_180px_150px] lg:w-auto">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search name, ID, role..." aria-label="Search employees" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none transition focus:border-violet-300 focus:ring-2 focus:ring-violet-100" />
            </label>
            <select aria-label="Filter by department" value={department} onChange={(event) => setDepartment(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100">
              <option>All departments</option>{departments.map((item) => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100">
              <option>All statuses</option><option>Active</option><option>On leave</option><option>Inactive</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Department</th><th className="px-5 py-3">Designation</th><th className="px-5 py-3">Joining date</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmployees.map((employee) => (
                <tr key={employee.id} className="transition-colors hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-5 py-3.5"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-50 text-xs font-semibold text-violet-700">{initials(employee.name)}</span><span><span className="block font-semibold text-slate-800">{employee.name}</span><span className="mt-0.5 block font-mono text-[11px] text-slate-400">{employee.id}</span></span></div></td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{employee.department}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{employee.designation}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{formatDate(employee.joiningDate)}</td>
                  <td className="whitespace-nowrap px-5 py-3.5"><Badge variant={statusVariant[employee.status] || 'neutral'}>{employee.status}</Badge></td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right"><button type="button" onClick={() => setSelectedEmployee(employee)} aria-label={`View ${employee.name}`} title="View employee" className="rounded-lg p-2 text-slate-400 transition hover:bg-violet-50 hover:text-violet-700"><Eye className="h-4 w-4" /></button></td>
                </tr>
              ))}
              {filteredEmployees.length === 0 && <tr><td colSpan="6" className="px-5 py-14 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Search className="h-5 w-5" /></div><p className="mt-3 text-sm font-medium text-slate-700">No employees found</p><p className="mt-1 text-xs text-slate-500">Try another search or adjust your filters.</p></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Add employee" maxWidth="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          <p className="text-sm text-slate-500">Add a record to the local sample directory. This does not send data to a backend.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Full name<input required minLength={2} name="name" value={form.name} onChange={updateField} placeholder="e.g. Priya Kapoor" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Department<select required name="department" value={form.department} onChange={updateField} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option value="" disabled>Select a department</option>{departmentOptions.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Designation<input required minLength={2} name="designation" value={form.designation} onChange={updateField} list="employee-designation-options" placeholder="e.g. Product Analyst" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /><datalist id="employee-designation-options">{designationOptions.map((item) => <option key={item} value={item} />)}</datalist></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600">Joining date<input required type="date" name="joiningDate" value={form.joiningDate} onChange={updateField} max={new Date().toISOString().slice(0, 10)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600 sm:col-span-2">Status<select name="status" value={form.status} onChange={updateField} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option>Active</option><option>On leave</option><option>Inactive</option></select></label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setIsAddOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">Cancel</button><button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500">Add employee</button></div>
        </form>
      </Modal>

      <Modal isOpen={!!selectedEmployee} onClose={() => setSelectedEmployee(null)} title="Employee profile">
        {selectedEmployee && <div className="space-y-4"><div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-50 font-semibold text-violet-700">{initials(selectedEmployee.name)}</span><div><h3 className="font-semibold text-slate-900">{selectedEmployee.name}</h3><p className="text-xs text-slate-500">{selectedEmployee.id}</p></div></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{[[Building2, 'Department', selectedEmployee.department], [BriefcaseBusiness, 'Designation', selectedEmployee.designation], [CalendarDays, 'Joining date', formatDate(selectedEmployee.joiningDate)], [UserRound, 'Status', selectedEmployee.status]].map(([Icon, label, value]) => <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 p-3"><p className="flex items-center gap-2 text-[11px] font-medium text-slate-500"><Icon className="h-3.5 w-3.5" />{label}</p><p className="mt-1.5 text-sm font-medium text-slate-800">{value}</p></div>)}</div><div className="flex justify-end"><button type="button" onClick={() => setSelectedEmployee(null)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Close</button></div></div>}
      </Modal>
    </section>
  );
}


