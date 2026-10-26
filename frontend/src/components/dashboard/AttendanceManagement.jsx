import React, { useMemo, useState } from 'react';
import { Search, CalendarDays, UserCheck, UserX, Clock3, Palmtree } from 'lucide-react';
import Badge from '../common/Badge';

const attendanceStatuses = ['Present', 'Absent', 'Late', 'On leave'];
const statusVariant = { Present: 'success', Absent: 'danger', Late: 'warning', 'On leave': 'info' };
const summaryCards = [
  { status: 'Present', icon: UserCheck, tone: 'bg-emerald-50 text-emerald-700' },
  { status: 'Absent', icon: UserX, tone: 'bg-rose-50 text-rose-700' },
  { status: 'Late', icon: Clock3, tone: 'bg-amber-50 text-amber-700' },
  { status: 'On leave', icon: Palmtree, tone: 'bg-sky-50 text-sky-700' },
];

function formatDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function AttendanceManagement({ records }) {
  const [date, setDate] = useState('2026-10-26');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const dailyRecords = useMemo(() => records.filter((record) => record.date === date), [records, date]);
  const filteredRecords = useMemo(() => {
    const search = query.trim().toLowerCase();
    return dailyRecords.filter((record) => {
      const matchesQuery = !search || [record.id, record.name, record.department].some((field) => field.toLowerCase().includes(search));
      return matchesQuery && (statusFilter === 'All statuses' || record.status === statusFilter);
    });
  }, [dailyRecords, query, statusFilter]);

  return (
    <section className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Time & attendance</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Attendance</h2>
        <p className="mt-1 text-sm text-slate-500">Daily attendance overview and check-in records.</p>
      </div>
      <div className="rounded-lg border border-violet-100 bg-violet-50/70 px-4 py-3 text-xs text-violet-800">Demo data · Attendance records shown here are sample data and are not saved to a database.</div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map(({ status: label, icon: Icon, tone }) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{dailyRecords.filter((record) => record.status === label).length}</p></div><span className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span></div><p className="mt-2 text-[11px] text-slate-400">For {date ? formatDate(date) : 'selected date'}</p></div>)}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div><h3 className="text-sm font-semibold text-slate-900">Daily attendance <span className="ml-1 font-medium text-slate-400">{filteredRecords.length}</span></h3><p className="mt-1 text-xs text-slate-500">Search by employee or narrow results by status.</p></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_180px_160px] lg:w-auto">
            <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search name, ID, department..." aria-label="Search attendance" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <label className="relative"><CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Attendance date" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <select aria-label="Filter attendance status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option>All statuses</option>{attendanceStatuses.map((status) => <option key={status}>{status}</option>)}</select>
          </div>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Employee ID</th><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Department</th><th className="px-5 py-3">Check-in</th><th className="px-5 py-3">Check-out</th><th className="px-5 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">
          {filteredRecords.map((record) => <tr key={`${record.date}-${record.id}`} className="transition-colors hover:bg-slate-50/70"><td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-500">{record.id}</td><td className="whitespace-nowrap px-5 py-3.5 font-medium text-slate-800">{record.name}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{record.department}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{record.checkIn}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{record.checkOut}</td><td className="whitespace-nowrap px-5 py-3.5"><Badge variant={statusVariant[record.status] || 'neutral'}>{record.status}</Badge></td></tr>)}
          {filteredRecords.length === 0 && <tr><td colSpan="6" className="px-5 py-14 text-center"><p className="text-sm font-medium text-slate-700">No attendance records found</p><p className="mt-1 text-xs text-slate-500">Choose a date with sample records or adjust the filters.</p></td></tr>}
        </tbody></table></div>
        <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">Showing local sample attendance for {formatDate(date)}. Changes are not persisted.</div>
      </div>
    </section>
  );
}