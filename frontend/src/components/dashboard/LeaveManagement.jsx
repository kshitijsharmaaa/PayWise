import React, { useMemo, useState } from 'react';
import { Search, CalendarDays, Clock3, CheckCircle2, XCircle, Eye, ClipboardList } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';

const requestStatuses = ['Pending', 'Approved', 'Rejected'];
const statusVariant = { Pending: 'warning', Approved: 'success', Rejected: 'danger' };
const summaryCards = [
  { status: 'Pending', icon: Clock3, tone: 'bg-amber-50 text-amber-700' },
  { status: 'Approved', icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
  { status: 'Rejected', icon: XCircle, tone: 'bg-rose-50 text-rose-700' },
];

function formatDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function LeaveManagement({ requests, setRequests }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [typeFilter, setTypeFilter] = useState('All leave types');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const leaveTypes = useMemo(() => [...new Set(requests.map((request) => request.leaveType))].sort(), [requests]);
  const filteredRequests = useMemo(() => {
    const search = query.trim().toLowerCase();
    return requests.filter((request) => {
      const matchesSearch = !search || [request.id, request.employeeId, request.employeeName, request.department].some((field) => field.toLowerCase().includes(search));
      return matchesSearch && (statusFilter === 'All statuses' || request.status === statusFilter) && (typeFilter === 'All leave types' || request.leaveType === typeFilter);
    });
  }, [requests, query, statusFilter, typeFilter]);

  const decideRequest = (decision) => {
    if (!selectedRequest || selectedRequest.status !== 'Pending') return;
    const confirmed = window.confirm(`${decision} ${selectedRequest.employeeName}'s ${selectedRequest.leaveType.toLowerCase()} request? This demo action only updates local page state.`);
    if (!confirmed) return;
    setRequests((current) => current.map((request) => request.id === selectedRequest.id ? { ...request, status: decision } : request));
    setSelectedRequest(null);
  };

  return (
    <section className="space-y-6">
      <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Time & attendance</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Leave management</h2><p className="mt-1 text-sm text-slate-500">Review leave requests and track decisions across your team.</p></div>
      <div className="rounded-lg border border-violet-100 bg-violet-50/70 px-4 py-3 text-xs text-violet-800">Demo mode · Approvals and rejections update local page state only. Nothing is sent to or saved in a database.</div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{summaryCards.map(({ status, icon: Icon, tone }) => <div key={status} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs font-medium text-slate-500">{status} requests</p><p className="mt-1 text-2xl font-semibold text-slate-900">{requests.filter((request) => request.status === status).length}</p></div><span className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span></div><p className="mt-2 text-[11px] text-slate-400">Current sample request list</p></div>)}</div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between"><div><h3 className="text-sm font-semibold text-slate-900">Leave requests <span className="ml-1 font-medium text-slate-400">{filteredRequests.length}</span></h3><p className="mt-1 text-xs text-slate-500">Select a request to review its details.</p></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_160px_170px] lg:w-auto"><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search employee or ID..." aria-label="Search leave requests" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
            <select aria-label="Filter request status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option>All statuses</option>{requestStatuses.map((status) => <option key={status}>{status}</option>)}</select>
            <select aria-label="Filter leave type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"><option>All leave types</option>{leaveTypes.map((type) => <option key={type}>{type}</option>)}</select>
          </div>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[1040px] text-left text-sm"><thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Leave type</th><th className="px-5 py-3">Start date</th><th className="px-5 py-3">End date</th><th className="px-5 py-3">Days</th><th className="px-5 py-3">Request date</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Details</th></tr></thead><tbody className="divide-y divide-slate-100">
          {filteredRequests.map((request) => <tr key={request.id} className="transition-colors hover:bg-slate-50/70"><td className="whitespace-nowrap px-5 py-3.5"><span className="block font-medium text-slate-800">{request.employeeName}</span><span className="mt-0.5 block text-[11px] text-slate-400">{request.employeeId} · {request.department}</span></td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{request.leaveType}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{formatDate(request.startDate)}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{formatDate(request.endDate)}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{request.days} {request.days === 1 ? 'day' : 'days'}</td><td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{formatDate(request.requestDate)}</td><td className="whitespace-nowrap px-5 py-3.5"><Badge variant={statusVariant[request.status] || 'neutral'}>{request.status}</Badge></td><td className="whitespace-nowrap px-5 py-3.5 text-right"><button type="button" onClick={() => setSelectedRequest(request)} aria-label={`View request ${request.id}`} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-violet-700 transition hover:bg-violet-50"><Eye className="h-4 w-4" />View</button></td></tr>)}
          {filteredRequests.length === 0 && <tr><td colSpan="8" className="px-5 py-14 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><ClipboardList className="h-5 w-5" /></div><p className="mt-3 text-sm font-medium text-slate-700">No leave requests found</p><p className="mt-1 text-xs text-slate-500">Adjust your search or filters and try again.</p></td></tr>}
        </tbody></table></div>
      </div>

      <Modal isOpen={!!selectedRequest} onClose={() => setSelectedRequest(null)} title="Leave request details">
        {selectedRequest && <div className="space-y-5"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-slate-900">{selectedRequest.employeeName}</p><p className="mt-1 text-xs text-slate-500">{selectedRequest.employeeId} · {selectedRequest.department}</p></div><Badge variant={statusVariant[selectedRequest.status] || 'neutral'}>{selectedRequest.status}</Badge></div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[['Leave type', selectedRequest.leaveType], ['Start date', formatDate(selectedRequest.startDate)], ['End date', formatDate(selectedRequest.endDate)], ['Duration', `${selectedRequest.days} ${selectedRequest.days === 1 ? 'day' : 'days'}`], ['Requested on', formatDate(selectedRequest.requestDate)], ['Request ID', selectedRequest.id]].map(([label, value]) => <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 p-3"><p className="text-[11px] font-medium text-slate-500">{label}</p><p className="mt-1.5 text-sm font-medium text-slate-800">{value}</p></div>)}</div>
          <div className="rounded-lg border border-slate-100 p-3"><p className="flex items-center gap-2 text-[11px] font-medium text-slate-500"><CalendarDays className="h-3.5 w-3.5" />Employee note</p><p className="mt-2 text-sm leading-relaxed text-slate-700">{selectedRequest.note}</p></div>
          <div className="flex flex-col-reverse justify-between gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center"><p className="text-[11px] text-slate-400">Demo decision · only updates local page state</p><div className="flex justify-end gap-2">{selectedRequest.status === 'Pending' ? <><button type="button" onClick={() => decideRequest('Rejected')} className="rounded-lg border border-rose-200 px-3.5 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50">Reject</button><button type="button" onClick={() => decideRequest('Approved')} className="rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500">Approve</button></> : <button type="button" onClick={() => setSelectedRequest(null)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Close</button>}</div></div>
        </div>}
      </Modal>
    </section>
  );
}