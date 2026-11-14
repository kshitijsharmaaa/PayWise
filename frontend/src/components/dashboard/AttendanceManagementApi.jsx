import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock3, Plus, UserCheck, UserX } from 'lucide-react';
import Badge from '../common/Badge';
import { attendanceErrorMessage, attendanceStatuses, attendanceViewState, canManageAttendance, createAttendanceService, formatAttendanceDate, formatAttendanceTime } from '../../services/attendanceService';
import api from '../../services/api';
import { departmentService, employeeService } from '../../services/organizationApi';

const attendanceService = createAttendanceService(api);
const statusLabels = { present: 'Present', absent: 'Absent', late: 'Late', half_day: 'Half-day' };
const statusVariant = { present: 'success', absent: 'danger', late: 'warning', half_day: 'info' };
const initialFilters = { start_date: '', end_date: '', status: '', department: '', search: '' };
const blankForm = { employee: '', attendance_date: '', check_in: '', check_out: '', status: 'present' };

function fieldErrors(error) {
  const data = error?.response?.data;
  return data && typeof data === 'object' ? Object.fromEntries(Object.entries(data).map(([key, messages]) => [key, Array.isArray(messages) ? messages.join(' ') : String(messages)])) : {};
}

function SummaryCard({ label, value, icon: Icon, tone }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p></div><span className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span></div><p className="mt-2 text-[11px] text-slate-400">Matching records</p></article>;
}

export default function AttendanceManagementApi() {
  const [filters, setFilters] = useState(initialFilters);
  const [records, setRecords] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [directoryError, setDirectoryError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [form, setForm] = useState(blankForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const viewState = attendanceViewState({ loading, error, records });

  const loadRecords = useCallback(async () => {
    try {
      setRecords(await attendanceService.list(Object.fromEntries(Object.entries(filters).filter(([, value]) => value))));
    } catch (requestError) {
      setError(attendanceErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await attendanceService.list(Object.fromEntries(Object.entries(filters).filter(([, value]) => value)));
        if (active) setRecords(result);
        if (active) setError('');
      } catch (requestError) {
        if (active) setError(attendanceErrorMessage(requestError));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [filters]);

  useEffect(() => {
    let active = true;
    Promise.all([employeeService.me(), departmentService.list()]).then(async ([identity, departmentRows]) => {
      if (!active) return;
      setCanManage(canManageAttendance(identity));
      setDepartments(departmentRows);
      if (canManageAttendance(identity)) setEmployees(await employeeService.list());
    }).catch((requestError) => {
      if (active) setDirectoryError(attendanceErrorMessage(requestError));
    });
    return () => { active = false; };
  }, []);

  const changeFilter = (name, value) => {
    setLoading(true);
    setError('');
    setFilters((current) => ({ ...current, [name]: value }));
  };
  const retryLoad = () => { setLoading(true); setError(''); loadRecords(); };
  const beginCreate = () => { setEditingRecord(null); setForm(blankForm); setFormErrors({}); setFormOpen(true); };
  const beginEdit = (record) => {
    setEditingRecord(record);
    setForm({ employee: String(record.employee), attendance_date: record.attendance_date, check_in: record.check_in || '', check_out: record.check_out || '', status: record.status });
    setFormErrors({}); setFormOpen(true);
  };

  async function saveRecord(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!editingRecord && !form.employee) nextErrors.employee = 'Select an employee.';
    if (!form.attendance_date) nextErrors.attendance_date = 'Attendance date is required.';
    if (!attendanceStatuses.includes(form.status)) nextErrors.status = 'Select a valid status.';
    if (form.check_in && form.check_out && form.check_out <= form.check_in) nextErrors.check_out = 'Check-out must be later than check-in.';
    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const payload = { attendance_date: form.attendance_date, check_in: form.check_in || null, check_out: form.check_out || null, status: form.status };
    if (!editingRecord) payload.employee = Number(form.employee);
    setSaving(true);
    try {
      if (editingRecord) await attendanceService.update(editingRecord.id, payload);
      else await attendanceService.create(payload);
      setFormOpen(false); setEditingRecord(null); setForm(blankForm); setLoading(true); await loadRecords();
    } catch (requestError) {
      setFormErrors(fieldErrors(requestError));
      if (!requestError.response) setFormErrors({ form: attendanceErrorMessage(requestError) });
    } finally { setSaving(false); }
  }

  return <section className="space-y-6">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Time & attendance</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Attendance</h2><p className="mt-1 text-sm text-slate-500">Attendance records from the PayWise service.</p></div>{canManage && <button type="button" onClick={beginCreate} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"><Plus className="h-4 w-4" />Add attendance</button>}</header>

    {directoryError && canManage && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="alert">Employee and department options could not be loaded: {directoryError}</p>}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"><SummaryCard label="Present" value={records.filter((row) => row.status === 'present').length} icon={UserCheck} tone="bg-emerald-50 text-emerald-700" /><SummaryCard label="Absent" value={records.filter((row) => row.status === 'absent').length} icon={UserX} tone="bg-rose-50 text-rose-700" /><SummaryCard label="Late" value={records.filter((row) => row.status === 'late').length} icon={Clock3} tone="bg-amber-50 text-amber-700" /><SummaryCard label="Half-day" value={records.filter((row) => row.status === 'half_day').length} icon={CalendarDays} tone="bg-sky-50 text-sky-700" /></div>

    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-5">
        <label className="space-y-1 text-xs font-medium text-slate-600">Search employee<input type="search" value={filters.search} onChange={(event) => changeFilter('search', event.target.value)} placeholder="Name or employee ID" className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></label>
        <label className="space-y-1 text-xs font-medium text-slate-600">From<input type="date" value={filters.start_date} onChange={(event) => changeFilter('start_date', event.target.value)} className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></label>
        <label className="space-y-1 text-xs font-medium text-slate-600">To<input type="date" value={filters.end_date} onChange={(event) => changeFilter('end_date', event.target.value)} className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></label>
        <label className="space-y-1 text-xs font-medium text-slate-600">Status<select value={filters.status} onChange={(event) => changeFilter('status', event.target.value)} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><option value="">All statuses</option>{attendanceStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
        <label className="space-y-1 text-xs font-medium text-slate-600">Department<select value={filters.department} onChange={(event) => changeFilter('department', event.target.value)} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><option value="">All departments</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
      </div>

      {error && <div className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><p role="alert">{error}</p><button type="button" onClick={retryLoad} className="mt-2 font-semibold underline">Retry</button></div>}
      {viewState === 'loading' ? <div className="p-10 text-center text-sm text-slate-500" role="status">Loading attendance records…</div> : viewState === 'empty' ? <div className="p-12 text-center"><p className="text-sm font-semibold text-slate-700">No attendance records found</p><p className="mt-1 text-xs text-slate-500">Try changing the date range or filters.</p></div> : viewState === 'ready' && <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Employee ID</th><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Check-in</th><th className="px-4 py-3">Check-out</th><th className="px-4 py-3">Status</th>{canManage && <th className="px-4 py-3">Action</th>}</tr></thead><tbody className="divide-y divide-slate-100">{records.map((record) => <tr key={record.id} className="hover:bg-slate-50/70"><td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatAttendanceDate(record.attendance_date)}</td><td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">{record.employee_id}</td><td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">{record.employee_name}</td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{record.department}</td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatAttendanceTime(record.check_in)}</td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatAttendanceTime(record.check_out)}</td><td className="px-4 py-3"><Badge variant={statusVariant[record.status] || 'neutral'}>{statusLabels[record.status] || record.status}</Badge></td>{canManage && <td className="px-4 py-3"><button type="button" onClick={() => beginEdit(record)} className="font-semibold text-indigo-700 hover:underline">Edit</button></td>}</tr>)}</tbody></table></div>}
    </div>

    {formOpen && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4" role="presentation"><form onSubmit={saveRecord} className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-5 shadow-xl" aria-label="Attendance record form"><div><h3 className="text-lg font-semibold text-slate-900">{editingRecord ? 'Edit attendance' : 'Add attendance'}</h3><p className="mt-1 text-sm text-slate-500">Changes are validated by the attendance service.</p></div>{formErrors.form && <p role="alert" className="text-sm text-rose-700">{formErrors.form}</p>}
      {!editingRecord && <label className="block space-y-1 text-sm font-medium text-slate-700">Employee<select required value={form.employee} onChange={(event) => setForm({ ...form, employee: event.target.value })} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2"><option value="">Select employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name} · {employee.employee_id}</option>)}</select>{formErrors.employee && <span className="text-xs text-rose-600">{formErrors.employee}</span>}</label>}
      <label className="block space-y-1 text-sm font-medium text-slate-700">Attendance date<input required type="date" value={form.attendance_date} onChange={(event) => setForm({ ...form, attendance_date: event.target.value })} className="block w-full rounded-lg border border-slate-200 px-3 py-2" />{formErrors.attendance_date && <span className="text-xs text-rose-600">{formErrors.attendance_date}</span>}</label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm font-medium text-slate-700">Check-in<input type="time" value={form.check_in} onChange={(event) => setForm({ ...form, check_in: event.target.value })} className="block w-full rounded-lg border border-slate-200 px-3 py-2" />{formErrors.check_in && <span className="block text-xs text-rose-600">{formErrors.check_in}</span>}</label><label className="space-y-1 text-sm font-medium text-slate-700">Check-out<input type="time" value={form.check_out} onChange={(event) => setForm({ ...form, check_out: event.target.value })} className="block w-full rounded-lg border border-slate-200 px-3 py-2" />{formErrors.check_out && <span className="block text-xs text-rose-600">{formErrors.check_out}</span>}</label></div>
      <label className="block space-y-1 text-sm font-medium text-slate-700">Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2">{attendanceStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select>{formErrors.status && <span className="text-xs text-rose-600">{formErrors.status}</span>}</label>
      <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : editingRecord ? 'Save changes' : 'Create record'}</button></div></form></div>}
  </section>;
}
