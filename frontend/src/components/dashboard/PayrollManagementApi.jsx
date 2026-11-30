import React, { useMemo, useState } from 'react';
import { payrollService } from '../../services/payrollApi';
import { canApprovePayroll, formatInr, recordsForPeriod } from '../../services/payrollPresentation';
import { usePayrollWorkspace } from '../../services/usePayrollWorkspace';

const statuses = ['draft', 'processed', 'approved', 'paid'];
const readable = (value) => value ? `${value[0].toUpperCase()}${value.slice(1)}` : 'Unknown';
const dateLabel = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN') : 'â€”';
const periodLabel = (period) => period ? `${dateLabel(period.start_date)} â€“ ${dateLabel(period.end_date)}` : 'â€”';
const inputClass = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700';

export default function PayrollManagementApi() {
  const workspace = usePayrollWorkspace();
  const [periodId, setPeriodId] = useState('');
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [selected, setSelected] = useState(null);
  const [adjustment, setAdjustment] = useState({ adjustment_type: 'bonus', amount: '', reason: '' });
  const [editingAdjustment, setEditingAdjustment] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [periodForm, setPeriodForm] = useState({ name: '', start_date: '', end_date: '', payment_date: '' });
  const activePeriod = workspace.periods.find((period) => String(period.id) === String(periodId)) || workspace.periods[0];
  const activePeriodId = periodId || activePeriod?.id || '';
  const rows = useMemo(() => recordsForPeriod(workspace.recordRows, activePeriodId, status).filter((record) => {
    const term = query.trim().toLowerCase();
    return !term || `${record.employeeName} ${record.employeeCode}`.toLowerCase().includes(term);
  }), [workspace.recordRows, activePeriodId, status, query]);
  const selectedAdjustments = workspace.adjustments.filter((item) => String(item.payroll_record) === String(selected?.id));

  const showError = (requestError) => {
    const data = requestError.response?.data;
    if (typeof data === 'string') return data;
    if (data && typeof data === 'object') return Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`).join(' ');
    return 'The request could not be completed. Check the connection and try again.';
  };
  const runAction = async (label, action) => {
    setBusy(true); setError(''); setNotice('');
    try { await action(); await workspace.refresh(); setNotice(label); }
    catch (requestError) { setError(showError(requestError)); }
    finally { setBusy(false); }
  };
  const createRecord = async (event) => {
    event.preventDefault();
    if (!employeeId || !activePeriodId) { setError('Choose an employee and payroll period.'); return; }
    if (workspace.recordRows.some((item) => String(item.employee) === String(employeeId) && String(item.period) === String(activePeriodId))) { setError('A record already exists for this employee and period.'); return; }
    await runAction('Draft payroll record created.', async () => { await payrollService.createRecord({ employee: employeeId, period: activePeriodId }); setEmployeeId(''); });
  };
  const createPeriod = async (event) => {
    event.preventDefault();
    if (!periodForm.start_date || !periodForm.end_date || periodForm.end_date < periodForm.start_date) { setError('Enter valid start and end dates for the payroll period.'); return; }
    await runAction('Payroll period created.', async () => { const created = await payrollService.createPeriod({ start_date: periodForm.start_date, end_date: periodForm.end_date }); setPeriodId(created.id); setPeriodForm({ name: '', start_date: '', end_date: '' }); });
  };
  const saveAdjustment = async (event) => {
    event.preventDefault();
    if (!selected || selected.status !== 'draft') return;
    const amount = Number(adjustment.amount);
    if (!Number.isFinite(amount) || amount <= 0 || !adjustment.reason.trim()) { setError('Enter a positive adjustment amount and a reason.'); return; }
    const payload = { payroll_record: selected.id, adjustment_type: adjustment.adjustment_type, amount: adjustment.amount, reason: adjustment.reason.trim() };
    await runAction(editingAdjustment ? 'Adjustment updated.' : 'Adjustment added.', async () => {
      if (editingAdjustment) await payrollService.updateAdjustment(editingAdjustment, payload);
      else await payrollService.createAdjustment(payload);
      setAdjustment({ adjustment_type: 'bonus', amount: '', reason: '' }); setEditingAdjustment(null);
    });
  };

  if (workspace.loading) return <section className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading payroll dataâ€¦</section>;
  if (workspace.error) return <section className="rounded-xl border border-rose-200 bg-white p-6"><p role="alert" className="text-sm text-rose-700">{workspace.error}</p><button className="mt-3 rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white" onClick={workspace.refresh}>Retry</button></section>;

  return <section className="space-y-5">
    <header><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Payroll & compensation</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">Payroll management</h2><p className="mt-1 text-sm text-slate-500">Payroll figures and status come from the payroll API.</p></header>
    {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}{notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <label className="min-w-56 flex-1 space-y-1 text-xs font-medium text-slate-500">Payroll period<select className={inputClass} value={activePeriodId} onChange={(event) => setPeriodId(event.target.value)}><option value="">Select period</option>{workspace.periods.map((period) => <option key={period.id} value={period.id}>{periodLabel(period)}</option>)}</select></label>
      <label className="min-w-44 flex-1 space-y-1 text-xs font-medium text-slate-500">Search employee<input className={inputClass} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or employee ID" /></label>
      <label className="space-y-1 text-xs font-medium text-slate-500">Status<select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option>{statuses.map((item) => <option key={item} value={item}>{readable(item)}</option>)}</select></label>
    </div>
    {workspace.canManage && <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={createRecord} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4"><h3 className="w-full text-sm font-semibold text-slate-800">Create draft payroll record</h3><label className="min-w-56 flex-1 space-y-1 text-xs text-slate-500">Employee<select className={inputClass} value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} required><option value="">Select employee</option>{workspace.employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name} Â· {employee.employee_id}</option>)}</select></label><button disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Create draft</button><p className="w-full text-xs text-slate-500">The backend requires an effective salary history for the selected period.</p></form>
      <form onSubmit={createPeriod} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2"><h3 className="text-sm font-semibold text-slate-800 sm:col-span-2">Create payroll period</h3><input className={inputClass} aria-label="Start date" type="date" value={periodForm.start_date} onChange={(event) => setPeriodForm({ ...periodForm, start_date: event.target.value })} required /><input className={inputClass} aria-label="End date" type="date" value={periodForm.end_date} onChange={(event) => setPeriodForm({ ...periodForm, end_date: event.target.value })} required /><button disabled={busy} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Add period</button></form>
    </div>}
    {activePeriod && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Records', rows.length], ['Draft', rows.filter((row) => row.status === 'draft').length], ['Approved', rows.filter((row) => row.status === 'approved').length], ['Paid', rows.filter((row) => row.status === 'paid').length]].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-semibold text-slate-900">{value}</p></div>)}</div>}
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Employee', 'Department', 'Basic', 'Gross', 'Deductions', 'Net', 'Status', ''].map((heading) => <th key={heading} className="px-4 py-3">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((record) => <tr key={record.id}><td className="px-4 py-3"><span className="block font-medium">{record.employeeName}</span><span className="text-xs text-slate-500">{record.employeeCode}</span></td><td className="px-4 py-3">{record.departmentName}</td><td className="px-4 py-3 text-right">{formatInr(record.basic_salary)}</td><td className="px-4 py-3 text-right">{formatInr(record.gross_salary)}</td><td className="px-4 py-3 text-right">{formatInr(record.total_deductions)}</td><td className="px-4 py-3 text-right font-semibold">{formatInr(record.net_salary)}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">{readable(record.status)}</span></td><td className="px-4 py-3 text-right"><button className="text-indigo-600 hover:underline" onClick={() => { setSelected(record); setError(''); }}>Details</button></td></tr>)}{!rows.length && <tr><td colSpan="8" className="p-10 text-center text-sm text-slate-500">{activePeriod ? 'No records match this period and filter.' : 'No payroll periods are available.'}</td></tr>}</tbody></table></div>
    <p className="text-xs text-slate-500">Marking a record paid stores the payroll status. It does not initiate a bank transfer.</p>
    {selected && <div role="dialog" aria-modal="true" aria-label="Payroll record details" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onClick={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><div className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"><div className="flex justify-between"><div><h3 className="text-lg font-semibold">Payroll record Â· {selected.employeeCode}</h3><p className="text-sm text-slate-500">{selected.employeeName} Â· {selected.departmentName} Â· {selected.designationName}</p></div><button onClick={() => setSelected(null)} aria-label="Close details">âœ•</button></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[['Basic salary', selected.basic_salary], ['Allowances', selected.total_allowances], ['Bonuses', selected.total_bonuses], ['Gross salary', selected.gross_salary], ['Unpaid leave', selected.unpaid_leave_deduction], ['Attendance deduction', selected.attendance_deduction], ['Configured statutory rules', selected.statutory_deductions], ['Other deductions', Number(selected.total_deductions || 0) - Number(selected.unpaid_leave_deduction || 0) - Number(selected.attendance_deduction || 0) - Number(selected.statutory_deductions || 0)], ['Total deductions', selected.total_deductions], ['Net salary', selected.net_salary]].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 font-semibold">{formatInr(value)}</p></div>)}</div><div className="flex flex-wrap gap-2">{workspace.canManage && selected.status === 'draft' && <button disabled={busy} onClick={() => runAction('Payroll record processed.', () => payrollService.process(selected.id))} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white">Process</button>}{canApprovePayroll(selected, workspace.canManage, workspace.currentUserId) && <button disabled={busy} onClick={() => runAction('Payroll record approved.', () => payrollService.approve(selected.id))} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white">Approve</button>}{workspace.canManage && selected.status === 'approved' && <button disabled={busy} onClick={() => runAction('Payroll record marked paid.', () => payrollService.markPaid(selected.id))} className="rounded-lg bg-slate-800 px-3 py-2 text-sm text-white">Mark paid</button>}</div>
      {workspace.canManage && selected.status === 'draft' && <form onSubmit={saveAdjustment} className="grid gap-2 border-t pt-4 sm:grid-cols-4"><h4 className="font-semibold sm:col-span-4">Payroll adjustment</h4><select aria-label="Adjustment type" className={inputClass} value={adjustment.adjustment_type} onChange={(event) => setAdjustment({ ...adjustment, adjustment_type: event.target.value })}><option value="bonus">Bonus</option><option value="deduction">Deduction</option></select><input aria-label="Adjustment amount" type="number" min="0.01" step="0.01" className={inputClass} placeholder="Amount (INR)" value={adjustment.amount} onChange={(event) => setAdjustment({ ...adjustment, amount: event.target.value })} required /><input aria-label="Adjustment reason" className={`${inputClass} sm:col-span-2`} placeholder="Reason" value={adjustment.reason} onChange={(event) => setAdjustment({ ...adjustment, reason: event.target.value })} required /><button disabled={busy} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white">{editingAdjustment ? 'Save adjustment' : 'Add adjustment'}</button></form>}
      {workspace.canManage && <div className="space-y-2"><h4 className="font-semibold">Adjustments</h4>{selectedAdjustments.length ? selectedAdjustments.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm"><span>{readable(item.adjustment_type)} Â· {formatInr(item.amount)} Â· {item.reason}</span>{selected.status === 'draft' && <span className="flex gap-2"><button className="text-indigo-600" onClick={() => { setEditingAdjustment(item.id); setAdjustment({ adjustment_type: item.adjustment_type, amount: item.amount, reason: item.reason }); }}>Edit</button><button className="text-rose-600" onClick={() => runAction('Adjustment removed.', () => payrollService.deleteAdjustment(item.id))}>Remove</button></span>}</div>) : <p className="text-sm text-slate-500">No adjustments.</p>}</div>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}</div></div>}
  </section>;
}
