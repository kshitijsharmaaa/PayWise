import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, CalendarDays, UserCheck, UserX, Clock3, RotateCw, LoaderCircle } from 'lucide-react';
import Badge from '../common/Badge';
import { attendanceService } from '../../services/organizationApi';

const statuses = ['Present', 'Absent', 'Late', 'Half-day'];
const statusVariant = { Present: 'success', Absent: 'danger', Late: 'warning', 'Half-day': 'info' };

function currentLocalDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function readRows(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  throw new Error('Attendance API returned an unexpected response.');
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getError(error) {
  if (error.response?.status === 403) return 'This account cannot view the requested attendance records.';
  if (error.response?.status === 401) return 'Your session expired. Sign in again to view attendance.';
  if (error.response) return `Attendance records could not be loaded (HTTP ${error.response.status}).`;
  return 'Could not reach the attendance API. Retry when the backend is available.';
}

export default function AttendanceManagement({ employees }) {
  const [date, setDate] = useState(currentLocalDate);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRecords(readRows(await attendanceService.list()));
    } catch (requestError) {
      setRecords([]);
      setError(requestError.message?.includes('unexpected response') ? requestError.message : getError(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  const employeeById = useMemo(() => new Map(employees.map((employee) => [employee.recordPk, employee])), [employees]);
  const dailyRecords = useMemo(() => records.filter((record) => record.attendance_date === date).map((record) => {
    const employee = employeeById.get(record.employee);
    return {
      ...record,
      employeeId: employee?.employee_id || employee?.id || `Employee #${record.employee}`,
      name: employee?.name || `Employee #${record.employee}`,
      department: employee?.department || '—',
      statusLabel: record.status === 'half_day' ? 'Half-day' : record.status.charAt(0).toUpperCase() + record.status.slice(1),
    };
  }), [records, date, employeeById]);
  const filteredRecords = useMemo(() => {
    const search = query.trim().toLowerCase();
    return dailyRecords.filter((record) => {
      const matchesQuery = !search || [record.employeeId, record.name, record.department].some((field) => String(field).toLowerCase().includes(search));
      return matchesQuery && (statusFilter === 'All statuses' || record.statusLabel === statusFilter);
    });
  }, [dailyRecords, query, statusFilter]);

  const summaryCards = [
    { status: 'Present', icon: UserCheck, tone: 'bg-emerald-50 text-emerald-700' },
    { status: 'Absent', icon: UserX, tone: 'bg-rose-50 text-rose-700' },
    { status: 'Late', icon: Clock3, tone: 'bg-amber-50 text-amber-700' },
    { status: 'Half-day', icon: CalendarDays, tone: 'bg-sky-50 text-sky-700' },
  ];

  return (
    <section className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Time &amp; attendance</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Attendance</h2>
        <p className="mt-1 text-sm text-slate-500">Daily attendance overview and check-in records.</p>
      </div>
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">Live records from the authenticated attendance API. Employees can view their own records; staff can view and manage attendance.</div>
      {error && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-rose-800">{error}</p><button type="button" onClick={loadRecords} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-800"><RotateCw className="h-3.5 w-3.5" />Retry</button></div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map(({ status: label, icon: Icon, tone }) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{loading ? '…' : dailyRecords.filter((record) => record.statusLabel === label).length}</p></div><span className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span></div><p className="mt-2 text-[11px] text-slate-400">For {formatDate(date)}</p></div>)}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div><h3 className="text-sm font-semibold text-slate-900">Daily attendance <span className="ml-1 font-medium text-slate-400">{loading ? '…' : filteredRecords.length}</span></h3><p className="mt-1 text-xs text-slate-500">Search by employee or narrow results by status.</p></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_180px_160px] lg:w-auto">
            <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search name, ID, department..." aria-label="Search attendance" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="relative"><CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Attendance date" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <select aria-label="Filter attendance status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option>All statuses</option>{statuses.map((item) => <option key={item}>{item}</option>)}</select>
          </div>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Employee ID</th><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Department</th><th className="px-5 py-3">Check-in</th><th className="px-5 py-3">Check-out</th><th className="px-5 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">
          {loading ? <tr><td colSpan="6" className="px-5 py-14 text-center"><span className="inline-flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading attendance records…</span></td></tr> : filteredRecords.map((record) => <tr key={record.id} className="transition-colors hover:bg-slate-50/70"><td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-500">{record.employeeId}</td><td className="whitespace-nowrap px-5 py-3.5 font-medium text-slate-800">{record.name}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{record.department}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{record.check_in || '—'}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{record.check_out || '—'}</td><td className="whitespace-nowrap px-5 py-3.5"><Badge variant={statusVariant[record.statusLabel] || 'neutral'}>{record.statusLabel}</Badge></td></tr>)}
          {!loading && filteredRecords.length === 0 && <tr><td colSpan="6" className="px-5 py-14 text-center"><p className="text-sm font-medium text-slate-700">No attendance records found</p><p className="mt-1 text-xs text-slate-500">Select another date or adjust the filters.</p></td></tr>}
        </tbody></table></div>
        <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">Showing API records for {formatDate(date)}. Attendance is not edited from this screen.</div>
      </div>
    </section>
  );
}
