import React, { useMemo, useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import { formatInr, recordsForPeriod } from '../../services/payrollPresentation';
import { usePayrollWorkspace } from '../../services/usePayrollWorkspace';

const periodLabel = (value) => value ? `${new Date(`${value.start_date}T00:00:00`).toLocaleDateString('en-IN')} – ${new Date(`${value.end_date}T00:00:00`).toLocaleDateString('en-IN')}` : '—';

export default function PayslipsApi() {
  const workspace = usePayrollWorkspace();
  const [periodId, setPeriodId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const period = workspace.periods.find((item) => String(item.id) === String(periodId)) || workspace.periods[0];
  const periodRecords = useMemo(() => recordsForPeriod(workspace.recordRows, periodId || period?.id || ''), [workspace.recordRows, periodId, period?.id]);
  const employeesWithPayslips = useMemo(() => {
    const allowed = new Map();
    periodRecords.filter((record) => ['approved', 'paid'].includes(record.status)).forEach((record) => {
      if (record.employeeData) allowed.set(String(record.employee), record.employeeData);
    });
    return [...allowed.values()];
  }, [periodRecords]);
  const selectedEmployeeId = workspace.canManage ? employeeId : String(workspace.profile?.id || '');
  const record = periodRecords.find((item) => String(item.employee) === selectedEmployeeId && ['approved', 'paid'].includes(item.status));
  const selectedEmployee = employeesWithPayslips.find((item) => String(item.id) === selectedEmployeeId);

  if (workspace.loading) return <section className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading payslips…</section>;
  if (workspace.error) return <section className="rounded-xl border border-rose-200 bg-white p-6"><p role="alert" className="text-sm text-rose-700">{workspace.error}</p><button className="mt-3 rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white" onClick={workspace.refresh}>Retry</button></section>;

  return <section className="space-y-5">
    <header><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Payroll & compensation</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">Payslips</h2><p className="mt-1 text-sm text-slate-500">Approved payroll records available for the selected period.</p></header>
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4"><label className="min-w-56 flex-1 space-y-1 text-xs font-medium text-slate-500">Payroll period<select className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={periodId || period?.id || ''} onChange={(event) => { setPeriodId(event.target.value); setEmployeeId(''); }}><option value="">Select period</option>{workspace.periods.map((item) => <option key={item.id} value={item.id}>{periodLabel(item)}</option>)}</select></label>{workspace.canManage && <label className="min-w-56 flex-1 space-y-1 text-xs font-medium text-slate-500">Employee<select className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}><option value="">Select employee</option>{employeesWithPayslips.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name} · {employee.employee_id}</option>)}</select></label>}<button onClick={() => window.print()} disabled={!record} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Printer className="h-4 w-4" />Print / Save as PDF</button></div>
    {record && selectedEmployee ? <article className="print-payslip overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4 border-b p-6"><div><div className="flex items-center gap-2 font-semibold text-indigo-700"><FileText className="h-5 w-5" />PayWise</div><h3 className="mt-5 text-xl font-semibold text-slate-900">Payslip</h3><p className="mt-1 text-sm text-slate-500">{selectedEmployee.first_name} {selectedEmployee.last_name} · {selectedEmployee.employee_id}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Period</p><p className="mt-1 font-semibold">{periodLabel(period)}</p><p className="text-xs text-slate-500">Status: {record.status}</p></div></div><div className="grid gap-3 border-b p-6 sm:grid-cols-3"><div><p className="text-xs text-slate-500">Department</p><p className="mt-1 font-medium">{record.departmentName}</p></div><div><p className="text-xs text-slate-500">Designation</p><p className="mt-1 font-medium">{record.designationName}</p></div><div><p className="text-xs text-slate-500">Payment date</p><p className="mt-1 font-medium">{record.paid_at ? new Date(record.paid_at).toLocaleDateString('en-IN') : '—'}</p></div></div><div className="grid gap-8 p-6 sm:grid-cols-2"><div><h4 className="font-semibold">Earnings</h4><dl className="mt-3 space-y-3 border-y py-3 text-sm"><div className="flex justify-between"><dt>Basic salary</dt><dd>{formatInr(record.basic_salary)}</dd></div><div className="flex justify-between"><dt>Allowances</dt><dd>{formatInr(record.total_allowances)}</dd></div><div className="flex justify-between"><dt>Bonuses</dt><dd>{formatInr(record.total_bonuses)}</dd></div><div className="flex justify-between border-t pt-3 font-semibold"><dt>Gross salary</dt><dd>{formatInr(record.gross_salary)}</dd></div></dl></div><div><h4 className="font-semibold">Deductions</h4><dl className="mt-3 space-y-3 border-y py-3 text-sm"><div className="flex justify-between"><dt>Total deductions</dt><dd>{formatInr(record.total_deductions)}</dd></div><div className="flex justify-between border-t pt-3 text-base font-semibold"><dt>Net salary</dt><dd>{formatInr(record.net_salary)}</dd></div></dl></div></div></article> : <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">{periodRecords.some((item) => ['approved', 'paid'].includes(item.status)) ? 'Select an employee to view their payslip.' : 'No approved or paid payslips are available for this period.'}</div>}
  </section>;
}
