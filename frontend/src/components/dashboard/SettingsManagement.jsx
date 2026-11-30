import React, { useEffect, useState } from 'react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { leavePolicyService } from '../../services/leavePolicyService';
import { payrollService } from '../../services/payrollApi';
import { employeeService } from '../../services/organizationApi';

const weekdays = [['0','Monday'],['1','Tuesday'],['2','Wednesday'],['3','Thursday'],['4','Friday'],['5','Saturday'],['6','Sunday']];
const currentYear = String(new Date().getFullYear());

export default function SettingsManagement() {
  const [policies, setPolicies] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [rules, setRules] = useState([]);
  const [balances, setBalances] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [balance, setBalance] = useState({ employee: '', year: currentYear, leave_type: 'annual', allocated_days: '' });
  const [rule, setRule] = useState({ code: '', name: '', method: 'percentage', rate: '', salary_base: 'basic', minimum_salary: '', maximum_salary: '', cap_amount: '', eligible_employment_types: [], effective_from: '', effective_to: '', is_active: true });
  const [policy, setPolicy] = useState({ effective_from: '', working_weekdays: ['0','1','2','3','4'], unpaid_leave_divisor: 'working_days', deduct_attendance_absence: false });
  const [holiday, setHoliday] = useState({ date: '', name: '', is_optional: false });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [policyRows, holidayRows, ruleRows, balanceRows, employeeRows] = await Promise.all([leavePolicyService.listPolicies(), leavePolicyService.listHolidays(), payrollService.listDeductionRules(), leavePolicyService.listBalances(), employeeService.list()]);
      setPolicies(Array.isArray(policyRows) ? policyRows : policyRows.results || []);
      setHolidays(Array.isArray(holidayRows) ? holidayRows : holidayRows.results || []);
      setRules(Array.isArray(ruleRows) ? ruleRows : ruleRows.results || []);
      setBalances(Array.isArray(balanceRows) ? balanceRows : balanceRows.results || []);
      setEmployees(Array.isArray(employeeRows) ? employeeRows : employeeRows.results || []);
      setError('');
    } catch {
      setError('Leave calendar settings could not be loaded. Check the backend connection and staff access.');
    }
  };
  useEffect(() => { const timer = setTimeout(load, 0); return () => clearTimeout(timer); }, []);

  const submitPolicy = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await leavePolicyService.createPolicy({ ...policy, working_weekdays: policy.working_weekdays.map(Number) });
      setNotice('Effective-dated work calendar saved.'); await load();
    } catch (failure) { setError(failure.response?.data?.effective_from?.[0] || failure.response?.data?.detail || 'Work calendar could not be saved.'); }
    finally { setSaving(false); }
  };
  const submitHoliday = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await leavePolicyService.createHoliday(holiday); setHoliday({ date: '', name: '', is_optional: false });
      setNotice('Company holiday added.'); await load();
    } catch (failure) { setError(failure.response?.data?.date?.[0] || failure.response?.data?.detail || 'Holiday could not be saved.'); }
    finally { setSaving(false); }
  };
  const submitRule = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const payload = { ...rule, minimum_salary: rule.minimum_salary || null, maximum_salary: rule.maximum_salary || null, cap_amount: rule.cap_amount || null };
      await payrollService.createDeductionRule(payload); setNotice('Effective-dated payroll deduction rule saved.'); await load();
    } catch (failure) { setError(failure.response?.data?.detail || 'Payroll rule could not be saved.'); }
    finally { setSaving(false); }
  };
  const submitBalance = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try { await leavePolicyService.createBalance({ ...balance, year: Number(balance.year) }); setNotice('Leave balance allocated.'); await load(); }
    catch { setError('Leave balance could not be saved. A balance for this employee, year, and type may already exist.'); }
    finally { setSaving(false); }
  };

  const input = 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';
  return <section className="space-y-5">
    <header><p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Configuration</p><h2 className="mt-1 text-2xl font-semibold">Work calendar settings</h2><p className="mt-1 text-sm text-slate-500">Set working days, holidays, and the unpaid leave divisor used by payroll.</p></header>
    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    <form onSubmit={submitPolicy} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="font-semibold">Effective work calendar</h3>
      <label className="block text-xs font-medium text-slate-600">Effective from<input className={input} type="date" required value={policy.effective_from} onChange={(event) => setPolicy({ ...policy, effective_from: event.target.value })} /></label>
      <fieldset><legend className="mb-2 text-xs font-medium text-slate-600">Working weekdays</legend><div className="flex flex-wrap gap-3">{weekdays.map(([value, label]) => <label key={value} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={policy.working_weekdays.includes(value)} onChange={(event) => setPolicy({ ...policy, working_weekdays: event.target.checked ? [...policy.working_weekdays, value].sort() : policy.working_weekdays.filter((day) => day !== value) })} />{label}</label>)}</div></fieldset>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={policy.deduct_attendance_absence} onChange={(event) => setPolicy({ ...policy, deduct_attendance_absence: event.target.checked })} />Deduct recorded absent/half-day attendance</label><label className="block text-xs font-medium text-slate-600">Unpaid leave divisor<select className={input} value={policy.unpaid_leave_divisor} onChange={(event) => setPolicy({ ...policy, unpaid_leave_divisor: event.target.value })}><option value="working_days">Working days in payroll period</option><option value="calendar_days">Calendar days in payroll period</option></select></label>
      <button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Savingâ€¦' : 'Save calendar'}</button>
      {!!policies.length && <ul className="divide-y text-sm">{policies.map((item) => <li key={item.id} className="py-2">Effective {item.effective_from} Â· {item.working_weekdays.map((day) => weekdays[day][1].slice(0,3)).join(', ')} Â· {item.unpaid_leave_divisor.replace('_',' ')}</li>)}</ul>}
    </form>
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"><h3 className="font-semibold">Company holidays</h3><form onSubmit={submitHoliday} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto_auto] sm:items-end"><label className="text-xs font-medium text-slate-600">Date<input className={input} type="date" required value={holiday.date} onChange={(event) => setHoliday({ ...holiday, date: event.target.value })} /></label><label className="text-xs font-medium text-slate-600">Holiday name<input className={input} required value={holiday.name} onChange={(event) => setHoliday({ ...holiday, name: event.target.value })} /></label><label className="flex items-center gap-2 pb-2 text-xs"><input type="checkbox" checked={holiday.is_optional} onChange={(event) => setHoliday({ ...holiday, is_optional: event.target.checked })} />Optional</label><button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white"><Plus size={15} />Add</button></form><ul className="divide-y">{holidays.map((item) => <li key={item.id} className="flex items-center justify-between py-2 text-sm"><span className="flex items-center gap-2"><CalendarDays size={15} className="text-indigo-600" />{item.date} Â· {item.name}{item.is_optional && <small className="text-slate-500">Optional</small>}</span><button aria-label={`Delete ${item.name}`} onClick={async () => { await leavePolicyService.deleteHoliday(item.id); await load(); }} className="rounded p-2 text-rose-600 hover:bg-rose-50"><Trash2 size={15} /></button></li>)}</ul></section>
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"><h3 className="font-semibold">Statutory and configured deductions</h3><p className="text-xs text-slate-500">Only active rules effective on the payroll period start date are applied. Eligibility and caps are evaluated per employee.</p><form onSubmit={submitRule} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><label className="text-xs">Rule code<input className={input} required value={rule.code} onChange={(event) => setRule({ ...rule, code: event.target.value })} /></label><label className="text-xs">Rule name<input className={input} required value={rule.name} onChange={(event) => setRule({ ...rule, name: event.target.value })} /></label><label className="text-xs">Calculation<select className={input} value={rule.method} onChange={(event) => setRule({ ...rule, method: event.target.value })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label><label className="text-xs">Rate / amount<input className={input} type="number" min="0" step="0.0001" required value={rule.rate} onChange={(event) => setRule({ ...rule, rate: event.target.value })} /></label><label className="text-xs">Salary base<select className={input} value={rule.salary_base} onChange={(event) => setRule({ ...rule, salary_base: event.target.value })}><option value="basic">Basic salary</option><option value="gross">Gross earnings</option></select></label><label className="text-xs">Effective from<input className={input} type="date" required value={rule.effective_from} onChange={(event) => setRule({ ...rule, effective_from: event.target.value })} /></label><label className="text-xs">Minimum salary (optional)<input className={input} type="number" min="0" step="0.01" value={rule.minimum_salary} onChange={(event) => setRule({ ...rule, minimum_salary: event.target.value })} /></label><label className="text-xs">Maximum salary (optional)<input className={input} type="number" min="0" step="0.01" value={rule.maximum_salary} onChange={(event) => setRule({ ...rule, maximum_salary: event.target.value })} /></label><label className="text-xs">Maximum deduction (optional)<input className={input} type="number" min="0" step="0.01" value={rule.cap_amount} onChange={(event) => setRule({ ...rule, cap_amount: event.target.value })} /></label><label className="text-xs">Effective to (optional)<input className={input} type="date" value={rule.effective_to} onChange={(event) => setRule({ ...rule, effective_to: event.target.value })} /></label><fieldset className="text-xs"><legend>Eligible employment types (none means all)</legend><div className="mt-2 flex flex-wrap gap-3">{[["full_time","Full-time"],["part_time","Part-time"],["contract","Contract"],["temporary","Temporary"],["intern","Intern"]].map(([value,label]) => <label key={value} className="flex items-center gap-1"><input type="checkbox" checked={rule.eligible_employment_types.includes(value)} onChange={(event) => setRule({ ...rule, eligible_employment_types: event.target.checked ? [...rule.eligible_employment_types, value] : rule.eligible_employment_types.filter((item) => item !== value) })} />{label}</label>)}</div></fieldset><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Save deduction rule</button></form><ul className="divide-y text-sm">{rules.map((item) => <li key={item.id} className="py-2">{item.name} ({item.code}) Â· {item.method === 'percentage' ? `${item.rate}% of ${item.salary_base}` : `INR ${item.rate}`} Â· from {item.effective_from}{item.is_active ? '' : ' Â· inactive'}</li>)}</ul></section>
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"><h3 className="font-semibold">Leave balance allocations</h3><form onSubmit={submitBalance} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs">Employee<select className={input} required value={balance.employee} onChange={(event) => setBalance({ ...balance, employee: event.target.value })}><option value="">Select employee</option>{employees.map((person) => <option key={person.id} value={person.id}>{person.employee_id} · {person.first_name} {person.last_name}</option>)}</select></label><label className="text-xs">Year<input className={input} type="number" min="2000" max="2200" required value={balance.year} onChange={(event) => setBalance({ ...balance, year: event.target.value })} /></label><label className="text-xs">Leave type<select className={input} value={balance.leave_type} onChange={(event) => setBalance({ ...balance, leave_type: event.target.value })}><option value="annual">Annual</option><option value="sick">Sick</option><option value="personal">Personal</option></select></label><label className="text-xs">Allocated days<input className={input} type="number" min="0" step="0.5" required value={balance.allocated_days} onChange={(event) => setBalance({ ...balance, allocated_days: event.target.value })} /></label><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Allocate balance</button></form><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs text-slate-500"><th className="py-2">Employee</th><th>Year</th><th>Type</th><th>Allocated</th><th>Used</th><th>Remaining</th></tr></thead><tbody className="divide-y">{balances.map((item) => <tr key={item.id}><td className="py-2">{employees.find((person) => person.id === item.employee)?.employee_id || item.employee}</td><td>{item.year}</td><td className="capitalize">{item.leave_type}</td><td>{item.allocated_days}</td><td>{item.used_days}</td><td>{item.remaining_days}</td></tr>)}</tbody></table></div></section>  </section>;
}
