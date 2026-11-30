import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock3, Eye, Plus, RotateCw, Search, XCircle } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { departmentService, designationService, employeeService } from '../../services/organizationApi';
import { leaveService } from '../../services/leaveService';
import { leavePolicyService } from '../../services/leavePolicyService';
import { calculateLeaveDays, validateLeaveApplication } from '../../services/leaveValidation';

const types = [['annual', 'Annual Leave'], ['sick', 'Sick Leave'], ['personal', 'Personal Leave'], ['unpaid', 'Unpaid Leave'], ['other', 'Other']];
const statuses = { pending: ['Pending', 'warning'], approved: ['Approved', 'success'], rejected: ['Rejected', 'danger'] };
const fieldClass = 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100';
const messageFor = (error, field) => {
  const value = error?.response?.data?.[field];
  return Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : '';
};
const personName = (employee) => `${employee?.first_name || ''} ${employee?.last_name || ''}`.trim() || employee?.email || '';
const dateLabel = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'â€”';

export default function LeaveManagement() {
  const [rows, setRows] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);
  const [balances, setBalances] = useState([]);
  const [profile, setProfile] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selected, setSelected] = useState(null);
  const [editor, setEditor] = useState(false);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [form, setForm] = useState({ leave_type: '', start_date: '', end_date: '', day_part: 'full', reason: '' });
  const [errors, setErrors] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [me, departmentRows, designationRows] = await Promise.all([
        employeeService.me(), departmentService.list(), designationService.list(),
      ]);
      const staff = Boolean(me.can_review_leave ?? me.can_manage);
      setCanManage(staff);
      setProfile(me.profile || null);
      setDepartments(Array.isArray(departmentRows) ? departmentRows : []);
      setDesignations(Array.isArray(designationRows) ? designationRows : []);
      const [result, allRows, balanceRows] = await Promise.all([leaveService.list({
        ...(query.trim() ? { search: query.trim() } : {}),
        ...(typeFilter ? { leave_type: typeFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(fromDate ? { start_date: fromDate } : {}),
        ...(toDate ? { end_date: toDate } : {}),
      }), leaveService.list(), leavePolicyService.listBalances()]);
      setRows(Array.isArray(result) ? result : result.results || []);
      setSummaryRows(Array.isArray(allRows) ? allRows : allRows.results || []);
      setBalances(Array.isArray(balanceRows) ? balanceRows : balanceRows.results || []);
      setPageError('');
    } catch (error) {
      setPageError(error.response?.status === 403 ? 'Your account cannot access leave requests.' : 'Leave requests could not be loaded. Check the backend connection and retry.');
    } finally { setLoading(false); }
  }, [query, typeFilter, statusFilter, fromDate, toDate]);

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [load]);

  const counts = useMemo(() => ({
    total: summaryRows.length,
    pending: summaryRows.filter((row) => row.status === 'pending').length,
    approved: summaryRows.filter((row) => row.status === 'approved').length,
    rejected: summaryRows.filter((row) => row.status === 'rejected').length,
  }), [summaryRows]);
  const dayCount = form.day_part === 'full' ? calculateLeaveDays(form.start_date, form.end_date) : (form.start_date && form.start_date === form.end_date ? 0.5 : 0);

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = validateLeaveApplication(form);
    if (Object.keys(nextErrors).length) { setErrors(nextErrors); return; }
    setSaving(true); setErrors({}); setPageError('');
    try {
      await leaveService.create(form);
      setEditor(false); setForm({ leave_type: '', start_date: '', end_date: '', day_part: 'full', reason: '' });
      setNotice('Your leave request was submitted.'); await load();
    } catch (error) {
      const fields = ['leave_type', 'start_date', 'end_date', 'reason'].reduce((result, field) => {
        const message = messageFor(error, field); if (message) result[field] = message; return result;
      }, {});
      setErrors(fields);
      setPageError(error.response?.data?.detail || (Object.keys(fields).length ? 'Please correct the highlighted fields.' : 'Leave request could not be submitted. Please try again.'));
    } finally { setSaving(false); }
  };

  const decide = async (decision) => {
    if (!selected || selected.status !== 'pending') return;
    if (decision === 'rejected' && !reviewRemarks.trim()) {
      setPageError('A rejection reason is required.');
      return;
    }
    setSaving(true); setPageError('');
    try {
      const updated = decision === 'approved'
        ? await leaveService.approve(selected.id, reviewRemarks)
        : await leaveService.reject(selected.id, reviewRemarks);
      setSelected(updated); setReviewRemarks(''); setNotice(`Leave request ${decision}.`); await load();
    } catch (error) {
      setPageError(error.response?.data?.detail || 'The leave request could not be reviewed. It may already have a final decision.');
    } finally { setSaving(false); }
  };

  const cards = [
    ['Total requests', counts.total, CalendarDays, 'bg-indigo-50 text-indigo-700'],
    ['Pending', counts.pending, Clock3, 'bg-amber-50 text-amber-700'],
    ['Approved', counts.approved, CheckCircle2, 'bg-emerald-50 text-emerald-700'],
    ['Rejected', counts.rejected, XCircle, 'bg-rose-50 text-rose-700'],
  ];

  return <section className="space-y-6">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Time & attendance</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">Leave management</h2><p className="mt-1 text-sm text-slate-500">{canManage ? 'Review and manage team leave requests.' : 'Apply for leave and view your request history.'}</p></div><button disabled={!profile} title={!profile ? 'An employee profile must be linked to apply for leave.' : undefined} onClick={() => { setErrors({}); setPageError(''); setEditor(true); }} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16} />Apply for leave</button></header>
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}<button onClick={() => setNotice('')} className="ml-3 font-semibold">Dismiss</button></div>}
    {pageError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{pageError}</div>}
    {balances.length > 0 && <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{balances.map((item) => <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium capitalize text-slate-500">{item.leave_type} balance · {item.year}</p><p className="mt-1 text-lg font-semibold text-slate-900">{item.remaining_days} days remaining</p><p className="mt-1 text-xs text-slate-500">{item.used_days} used of {item.allocated_days}</p></div>)}</div>}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, Icon, tone]) => <article key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p></div><span className={`rounded-lg p-2.5 ${tone}`}><Icon size={20} /></span></div></article>)}</div>
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="space-y-3 border-b border-slate-200 p-4"><div><h3 className="text-sm font-semibold text-slate-900">Leave requests</h3><p className="mt-1 text-xs text-slate-500">{canManage ? 'Requests across employees' : 'Your personal request history'}</p></div><div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5"><label className="relative block xl:col-span-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className={`${fieldClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee or ID" aria-label="Search leave requests" /></label><select className={fieldClass} aria-label="Filter leave type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="">All leave types</option>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><select className={fieldClass} aria-label="Filter status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">All statuses</option>{Object.entries(statuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}</select><label className="text-xs text-slate-500">From<input className={fieldClass} type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} aria-label="Filter from date" /></label><label className="text-xs text-slate-500">To<input className={fieldClass} type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} aria-label="Filter to date" /></label></div></div>
      {loading ? <div className="p-12 text-center text-sm text-slate-500">Loading leave requestsâ€¦</div> : pageError && !rows.length ? <div className="p-10 text-center"><button onClick={load} className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700"><RotateCw size={16} />Retry</button></div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>{['Employee', 'Leave type', 'Dates', 'Days', 'Reason', 'Status', ''].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3"><b className="block">{row.employee_name}</b><span className="text-xs text-slate-500">{row.employee_id} Â· {row.department} Â· {row.designation}</span></td><td className="px-4 py-3">{types.find(([value]) => value === row.leave_type)?.[1] || row.leave_type}</td><td className="whitespace-nowrap px-4 py-3">{dateLabel(row.start_date)} â€“ {dateLabel(row.end_date)}</td><td className="px-4 py-3">{row.total_days}</td><td className="max-w-56 truncate px-4 py-3" title={row.reason}>{row.reason}</td><td className="px-4 py-3"><Badge variant={statuses[row.status]?.[1] || 'neutral'}>{statuses[row.status]?.[0] || row.status}</Badge></td><td className="px-4 py-3 text-right"><button onClick={() => { setSelected(row); setReviewRemarks(''); }} aria-label={`View request ${row.id}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50"><Eye size={15} />Details</button></td></tr>)}{!rows.length && <tr><td colSpan="7" className="px-5 py-14 text-center text-sm text-slate-500">No leave requests match these filters.</td></tr>}</tbody></table></div>}
    </div>

    <Modal isOpen={editor} onClose={() => !saving && setEditor(false)} title="Apply for leave" maxWidth="max-w-2xl"><form onSubmit={submit} className="space-y-4">
      {profile && <div className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2"><div><span className="block text-xs text-slate-500">Employee</span><b>{personName(profile)}</b></div><div><span className="block text-xs text-slate-500">Employee ID</span><b>{profile.employee_id}</b></div><div><span className="block text-xs text-slate-500">Department</span><b>{departments.find((item) => item.id === profile.department)?.name || 'â€”'}</b></div><div><span className="block text-xs text-slate-500">Designation</span><b>{designations.find((item) => item.id === profile.designation)?.title || 'â€”'}</b></div></div>}
      <label className="block text-xs font-medium text-slate-600">Leave type<select className={fieldClass} value={form.leave_type} onChange={(event) => setForm({ ...form, leave_type: event.target.value })}><option value="">Select leave type</option>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>{errors.leave_type && <span className="mt-1 block text-rose-600">{errors.leave_type}</span>}</label>
      <label className="block text-xs font-medium text-slate-600">Duration<select className={fieldClass} value={form.day_part} onChange={(event) => setForm({ ...form, day_part: event.target.value })}><option value="full">Full day</option><option value="am">First half</option><option value="pm">Second half</option></select></label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block text-xs font-medium text-slate-600">Start date<input className={fieldClass} type="date" value={form.start_date} onChange={(event) => setForm({ ...form, start_date: event.target.value })} />{errors.start_date && <span className="mt-1 block text-rose-600">{errors.start_date}</span>}</label><label className="block text-xs font-medium text-slate-600">End date<input className={fieldClass} type="date" min={form.start_date || undefined} value={form.end_date} onChange={(event) => setForm({ ...form, end_date: event.target.value })} />{errors.end_date && <span className="mt-1 block text-rose-600">{errors.end_date}</span>}</label></div>
      <div className="rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-800">Total leave days: <b>{dayCount}</b></div><label className="block text-xs font-medium text-slate-600">Reason for leave<textarea className={`${fieldClass} min-h-24`} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} maxLength={2000} />{errors.reason && <span className="mt-1 block text-rose-600">{errors.reason}</span>}</label>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" disabled={saving} onClick={() => setEditor(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Submittingâ€¦' : 'Submit request'}</button></div>
    </form></Modal>

    <Modal isOpen={Boolean(selected)} onClose={() => setSelected(null)} title="Leave request details" maxWidth="max-w-2xl">{selected && <div className="space-y-4"><div className="flex items-start justify-between"><div><h3 className="font-semibold text-slate-900">{selected.employee_name}</h3><p className="mt-1 text-xs text-slate-500">{selected.employee_id} Â· {selected.department} Â· {selected.designation}</p></div><Badge variant={statuses[selected.status]?.[1] || 'neutral'}>{statuses[selected.status]?.[0]}</Badge></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[['Leave type', types.find(([value]) => value === selected.leave_type)?.[1]], ['Start date', dateLabel(selected.start_date)], ['End date', dateLabel(selected.end_date)], ['Duration', `${selected.total_days} days`], ['Submitted', dateLabel(selected.submitted_at?.slice(0, 10))], ['Reviewed by', selected.reviewer_name || 'â€”']].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><span className="block text-xs text-slate-500">{label}</span><span className="mt-1 block text-sm font-medium text-slate-800">{value}</span></div>)}</div><div className="rounded-lg border border-slate-100 p-3"><p className="text-xs font-medium text-slate-500">Reason</p><p className="mt-1 text-sm text-slate-700">{selected.reason}</p></div>{selected.review_remarks && <div className="rounded-lg border border-slate-100 p-3"><p className="text-xs font-medium text-slate-500">Reviewer remarks</p><p className="mt-1 text-sm text-slate-700">{selected.review_remarks}</p></div>}{canManage && selected.status === 'pending' && <div className="space-y-3 border-t border-slate-100 pt-4"><label className="block text-xs font-medium text-slate-600">Decision remarks (required when rejecting)<textarea className={`${fieldClass} min-h-20`} required={false} value={reviewRemarks} onChange={(event) => setReviewRemarks(event.target.value)} maxLength={2000} /></label><div className="flex justify-end gap-2"><button disabled={saving} onClick={() => decide('rejected')} className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-rose-700">Reject</button><button disabled={saving} onClick={() => decide('approved')} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Approve</button></div></div>}</div>}</Modal>
  </section>;
}
