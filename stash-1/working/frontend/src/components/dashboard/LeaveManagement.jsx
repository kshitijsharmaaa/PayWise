import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, CalendarDays, Clock3, CheckCircle2, XCircle, Eye, ClipboardList, RotateCw, LoaderCircle } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { leaveRequestService } from '../../services/organizationApi';

const statusLabels = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
const statusVariant = { Pending: 'warning', Approved: 'success', Rejected: 'danger' };
const summaryCards = [
  { status: 'Pending', icon: Clock3, tone: 'bg-amber-50 text-amber-700' },
  { status: 'Approved', icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
  { status: 'Rejected', icon: XCircle, tone: 'bg-rose-50 text-rose-700' },
];

function readRows(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  throw new Error('Leave API returned an unexpected response.');
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function errorMessage(error, action = 'load leave requests') {
  if (error.response?.status === 401) return 'Your session expired. Sign in again to continue.';
  if (error.response?.status === 403) return 'Your account is not allowed to perform this leave action.';
  if (error.response?.data && typeof error.response.data === 'object') {
    const message = Object.values(error.response.data).flat().find((value) => typeof value === 'string');
    if (message) return message;
  }
  if (error.response) return `Could not ${action} (HTTP ${error.response.status}).`;
  return 'Could not reach the leave API. Check the backend connection and retry.';
}

export default function LeaveManagement({ employees }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [typeFilter, setTypeFilter] = useState('All leave types');
  const [selectedRequest, setSelectedRequest] = useState(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRecords(readRows(await leaveRequestService.list()));
    } catch (requestError) {
      setRecords([]);
      setError(requestError.message?.includes('unexpected response') ? requestError.message : errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  const employeeById = useMemo(() => new Map(employees.map((employee) => [employee.recordPk, employee])), [employees]);
  const requests = useMemo(() => records.map((record) => {
    const employee = employeeById.get(record.employee);
    const submitted = record.submitted_at?.slice(0, 10);
    return {
      ...record,
      employeeName: employee?.name || `Employee #${record.employee}`,
      employeeId: employee?.employee_id || employee?.id || `#${record.employee}`,
      department: employee?.department || '—',
      leaveType: record.leave_type?.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) || '—',
      startDate: record.start_date,
      endDate: record.end_date,
      requestDate: submitted,
      days: record.start_date && record.end_date
        ? Math.floor((new Date(`${record.end_date}T00:00:00`) - new Date(`${record.start_date}T00:00:00`)) / 86400000) + 1
        : 0,
      statusLabel: statusLabels[record.status] || record.status,
      note: record.reason,
    };
  }), [records, employeeById]);
  const leaveTypes = useMemo(() => [...new Set(requests.map((request) => request.leaveType))].sort(), [requests]);
  const filteredRequests = useMemo(() => {
    const search = query.trim().toLowerCase();
    return requests.filter((request) => {
      const matchesSearch = !search || [request.id, request.employeeId, request.employeeName, request.department].some((field) => String(field).toLowerCase().includes(search));
      return matchesSearch && (statusFilter === 'All statuses' || request.statusLabel === statusFilter) && (typeFilter === 'All leave types' || request.leaveType === typeFilter);
    });
  }, [requests, query, statusFilter, typeFilter]);

  const decideRequest = async (decision) => {
    if (!selectedRequest || selectedRequest.status !== 'pending' || busyId !== null) return;
    setActionError('');
    setBusyId(selectedRequest.id);
    try {
      const action = decision === 'approved' ? leaveRequestService.approve : leaveRequestService.reject;
      const updated = await action(selectedRequest.id);
      setRecords((current) => current.map((record) => record.id === updated.id ? updated : record));
      setSelectedRequest(updated);
    } catch (requestError) {
      setActionError(errorMessage(requestError, 'review this request'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-6">
      <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Time &amp; attendance</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Leave management</h2><p className="mt-1 text-sm text-slate-500">Leave requests and decisions from the authenticated PayWise API.</p></div>
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">Live API records. Employees see their own requests; authorized staff can review pending requests.</div>
      {error && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-rose-800">{error}</p><button type="button" onClick={loadRecords} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-800"><RotateCw className="h-3.5 w-3.5" />Retry</button></div>}
      {actionError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{actionError}</div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{summaryCards.map(({ status, icon: Icon, tone }) => <div key={status} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs font-medium text-slate-500">{status} requests</p><p className="mt-1 text-2xl font-semibold text-slate-900">{loading ? '…' : requests.filter((request) => request.statusLabel === status).length}</p></div><span className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span></div><p className="mt-2 text-[11px] text-slate-400">{loading ? 'Loading records' : 'From the leave API'}</p></div>)}</div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between"><div><h3 className="text-sm font-semibold text-slate-900">Leave requests <span className="ml-1 font-medium text-slate-400">{loading ? '…' : filteredRequests.length}</span></h3><p className="mt-1 text-xs text-slate-500">Select a request to view details and, if authorized, review it.</p></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_160px_170px] lg:w-auto"><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search employee or ID..." aria-label="Search leave requests" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <select aria-label="Filter request status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option>All statuses</option>{Object.values(statusLabels).map((status) => <option key={status}>{status}</option>)}</select>
            <select aria-label="Filter leave type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option>All leave types</option>{leaveTypes.map((type) => <option key={type}>{type}</option>)}</select>
          </div>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[1040px] text-left text-sm"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Leave type</th><th className="px-5 py-3">Start date</th><th className="px-5 py-3">End date</th><th className="px-5 py-3">Days</th><th className="px-5 py-3">Request date</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Details</th></tr></thead><tbody className="divide-y divide-slate-100">
          {loading ? <tr><td colSpan="8" className="px-5 py-14 text-center"><span className="inline-flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading leave requests…</span></td></tr> : filteredRequests.map((request) => <tr key={request.id} className="transition-colors hover:bg-slate-50/70"><td className="whitespace-nowrap px-5 py-3.5"><span className="block font-medium text-slate-800">{request.employeeName}</span><span className="mt-0.5 block text-[11px] text-slate-400">{request.employeeId} · {request.department}</span></td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{request.leaveType}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{formatDate(request.startDate)}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{formatDate(request.endDate)}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{request.days} {request.days === 1 ? 'day' : 'days'}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{formatDate(request.requestDate)}</td><td className="whitespace-nowrap px-5 py-3.5"><Badge variant={statusVariant[request.statusLabel] || 'neutral'}>{request.statusLabel}</Badge></td><td className="whitespace-nowrap px-5 py-3.5 text-right"><button type="button" onClick={() => { setActionError(''); setSelectedRequest(request); }} aria-label={`View request ${request.id}`} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-violet-700 transition hover:bg-violet-50"><Eye className="h-4 w-4" />View</button></td></tr>)}
          {!loading && filteredRequests.length === 0 && <tr><td colSpan="8" className="px-5 py-14 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><ClipboardList className="h-5 w-5" /></div><p className="mt-3 text-sm font-medium text-slate-700">No leave requests found</p><p className="mt-1 text-xs text-slate-500">Adjust your search or filters and try again.</p></td></tr>}
        </tbody></table></div>
      </div>

      <Modal isOpen={!!selectedRequest} onClose={() => { if (busyId === null) setSelectedRequest(null); }} title="Leave request details">
        {selectedRequest && <div className="space-y-5"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-slate-900">{employeeById.get(selectedRequest.employee)?.name || `Employee #${selectedRequest.employee}`}</p><p className="mt-1 text-xs text-slate-500">Request #{selectedRequest.id}</p></div><Badge variant={statusVariant[statusLabels[selectedRequest.status] || selectedRequest.status] || 'neutral'}>{statusLabels[selectedRequest.status] || selectedRequest.status}</Badge></div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[['Leave type', selectedRequest.leave_type?.replaceAll('_', ' ')], ['Start date', formatDate(selectedRequest.start_date)], ['End date', formatDate(selectedRequest.end_date)], ['Duration', `${requests.find((request) => request.id === selectedRequest.id)?.days || 0} days`], ['Requested on', formatDate(selectedRequest.submitted_at?.slice(0, 10))], ['Reviewer', selectedRequest.reviewer || '—']].map(([label, value]) => <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 p-3"><p className="text-[11px] font-medium text-slate-500">{label}</p><p className="mt-1.5 text-sm font-medium capitalize text-slate-800">{value || '—'}</p></div>)}</div>
          <div className="rounded-lg border border-slate-100 p-3"><p className="flex items-center gap-2 text-[11px] font-medium text-slate-500"><CalendarDays className="h-3.5 w-3.5" />Employee note</p><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{selectedRequest.reason}</p></div>
          {selectedRequest.status === 'pending' && <div className="flex flex-col-reverse justify-between gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center"><p className="text-[11px] text-slate-400">The API authorizes decisions and blocks self-review.</p><div className="flex justify-end gap-2"><button type="button" disabled={busyId !== null} onClick={() => decideRequest('rejected')} className="rounded-lg border border-rose-200 px-3.5 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-50">{busyId === selectedRequest.id ? 'Saving…' : 'Reject'}</button><button type="button" disabled={busyId !== null} onClick={() => decideRequest('approved')} className="rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50">{busyId === selectedRequest.id ? 'Saving…' : 'Approve'}</button></div></div>}
          {selectedRequest.status !== 'pending' && <div className="flex justify-end border-t border-slate-100 pt-4"><button type="button" onClick={() => setSelectedRequest(null)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Close</button></div>}
        </div>}
      </Modal>
    </section>
  );
}
