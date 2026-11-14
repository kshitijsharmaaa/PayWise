import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { formatInr } from '../../services/payrollPresentation';
import { usePayrollWorkspace } from '../../services/usePayrollWorkspace';

const badgeTone = { draft: 'bg-slate-100 text-slate-700', processed: 'bg-blue-100 text-blue-700', approved: 'bg-emerald-100 text-emerald-700', paid: 'bg-violet-100 text-violet-700' };
const periodLabel = (period) => period ? `${period.start_date} – ${period.end_date}` : '—';

export default function RecentPayrollTableApi({ onViewPayroll }) {
  const workspace = usePayrollWorkspace();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => workspace.recordRows.filter((record) => {
    const term = query.trim().toLowerCase();
    return !term || `${record.employeeName} ${record.employeeCode}`.toLowerCase().includes(term);
  }).sort((a, b) => String(b.periodData?.start_date || '').localeCompare(String(a.periodData?.start_date || ''))).slice(0, 8), [workspace.recordRows, query]);
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">Recent payroll records</h2><p className="text-xs text-slate-500">Records visible to your account from the payroll API</p></div><label className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400"/><input aria-label="Search recent payroll" className="rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-xs" placeholder="Search employee or ID" value={query} onChange={(event) => setQuery(event.target.value)}/></label></div>
    {workspace.loading ? <p className="p-8 text-center text-sm text-slate-500">Loading payroll records…</p> : workspace.error ? <div className="p-6 text-center text-sm text-rose-700"><p role="alert">{workspace.error}</p><button className="mt-2 text-indigo-600 underline" onClick={workspace.refresh}>Retry</button></div> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-3">Employee</th><th className="px-3 py-3">Period</th><th className="px-3 py-3">Gross</th><th className="px-3 py-3">Net</th><th className="px-3 py-3">Status</th><th className="px-3 py-3"/></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((record) => <tr key={record.id}><td className="px-3 py-3"><span className="block font-medium">{record.employeeName}</span><span className="text-xs text-slate-500">{record.employeeCode}</span></td><td className="px-3 py-3">{periodLabel(record.periodData)}</td><td className="px-3 py-3">{formatInr(record.gross_salary)}</td><td className="px-3 py-3 font-semibold">{formatInr(record.net_salary)}</td><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs ${badgeTone[record.status] || badgeTone.draft}`}>{record.status}</span></td><td className="px-3 py-3 text-right"><button onClick={() => onViewPayroll?.()} className="text-indigo-600 hover:underline">View</button></td></tr>)}{!rows.length && <tr><td colSpan="6" className="p-8 text-center text-sm text-slate-500">{workspace.records.length ? 'No records match your search.' : 'No payroll records are available.'}</td></tr>}</tbody></table></div>}</section>;
}
