import React, { useEffect, useMemo, useState } from 'react';
import { Check, Eye, Plus, RefreshCw, Search, TrendingUp } from 'lucide-react';
import Badge from '../common/Badge';
import Modal from '../common/Modal';
import { appraisalService, departmentService, designationService, employeeService } from '../../services/organizationApi';
import { calculateAppraisalSalary, validateAppraisal, validateAppraisalDecision } from '../../services/appraisalValidation';

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const blankForm = () => ({ employee: '', appraisal_period: '', current_salary: '', performance_rating: '', hike_percentage: '', appraisal_remarks: '', appraisal_date: today(), effective_date: today() });
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const money = (value) => value === null || value === undefined || value === '' ? 'â€”' : currency.format(Number(value));
const title = (value) => value ? value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'â€”';
const fieldClass = 'mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20';
const fieldError = (error, key) => {
  const item = error?.response?.data?.[key];
  return Array.isArray(item) ? item.join(' ') : typeof item === 'string' ? item : '';
};

function Input({ label, name, value, onChange, error, type = 'text', required, ...props }) {
  return <label className="block text-xs font-medium text-slate-300">{label}<input className={fieldClass} name={name} value={value ?? ''} onChange={onChange} type={type} required={required} aria-invalid={Boolean(error)} {...props} />{error && <span className="mt-1 block text-xs text-rose-400">{error}</span>}</label>;
}

function LabelValue({ label, value }) {
  return <div className="rounded-lg bg-slate-800 p-3"><span className="block text-[11px] text-slate-400">{label}</span><span className="mt-1 block break-words text-sm text-slate-100">{value || 'â€”'}</span></div>;
}

export default function AppraisalManagement() {
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [appraisals, setAppraisals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(blankForm);
  const [errors, setErrors] = useState({});
  const [salarySource, setSalarySource] = useState('');
  const [query, setQuery] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [decisionFilter, setDecisionFilter] = useState('');
  const [detail, setDetail] = useState(null);
  const [decisionTarget, setDecisionTarget] = useState(null);
  const [decisionForm, setDecisionForm] = useState({ decision: 'approved', hold_reason: '', decision_remarks: '' });
  const [decisionError, setDecisionError] = useState('');

  const load = async () => {
    setLoading(true); setPageError('');
    try {
      const [people, depts, roles, records] = await Promise.all([
        employeeService.list(), departmentService.list(), designationService.list(), appraisalService.list(),
      ]);
      setEmployees(people); setDepartments(depts); setDesignations(roles); setAppraisals(records);
    } catch (error) {
      setPageError(error.response?.status === 403 ? 'Appraisal records are available to HR, administrators, and reporting managers with direct reports.' : 'Appraisal data could not be loaded. Check the backend connection and try again.');
    } finally { setLoading(false); }
  };

  useEffect(() => { const timer = setTimeout(load, 0); return () => clearTimeout(timer); }, []);
  useEffect(() => {
    if (!form.employee || !form.appraisal_date) return undefined;
    let active = true;
    appraisalService.currentSalary(form.employee, form.appraisal_date).then((result) => {
      if (!active) return;
      if (result.current_salary !== null) {
        setForm((current) => ({ ...current, current_salary: String(result.current_salary) }));
        setSalarySource('Current salary loaded from effective salary history or finalized payroll.');
      } else {
        setSalarySource('No salary history exists for this date. Enter the verified current salary.');
      }
    }).catch(() => {
      if (active) setSalarySource('Current salary could not be loaded. Verify it with payroll records before saving.');
    });
    return () => { active = false; };
  }, [form.employee, form.appraisal_date]);

  const employee = employees.find((item) => String(item.id) === String(form.employee));
  const employeeName = (item) => `${item?.first_name || ''} ${item?.last_name || ''}`.trim();
  const departmentName = (item) => departments.find((row) => row.id === item?.department)?.name || 'â€”';
  const designationName = (item) => designations.find((row) => row.id === item?.designation)?.title || 'â€”';
  const calculation = useMemo(() => calculateAppraisalSalary(form.current_salary, form.hike_percentage), [form.current_salary, form.hike_percentage]);
  const filtered = useMemo(() => appraisals.filter((item) => {
    const needle = query.trim().toLowerCase();
    const matchesSearch = !needle || [item.employee_name, item.employee_id, item.department, item.designation].some((value) => String(value || '').toLowerCase().includes(needle));
    return matchesSearch && (!periodFilter || item.appraisal_period.toLowerCase().includes(periodFilter.toLowerCase())) && (!decisionFilter || item.decision === decisionFilter);
  }), [appraisals, query, periodFilter, decisionFilter]);

  const openCreate = () => { setForm(blankForm()); setErrors({}); setPageError(''); setSalarySource(''); setFormOpen(true); };
  const change = (event) => { const { name, value } = event.target; setForm((current) => ({ ...current, [name]: value, ...(['employee', 'appraisal_date'].includes(name) ? { current_salary: '' } : {}) })); if (['employee', 'appraisal_date'].includes(name)) setSalarySource('Checking salary historyâ€¦'); setErrors((current) => ({ ...current, [name]: '' })); };
  const submit = async (event) => {
    event.preventDefault();
    const invalid = validateAppraisal(form, employees);
    if (Object.keys(invalid).length) { setErrors(invalid); return; }
    setSaving(true); setErrors({}); setPageError('');
    try {
      await appraisalService.create({ ...form, employee: Number(form.employee) });
      setFormOpen(false); await load();
    } catch (error) {
      const fields = ['employee', 'appraisal_period', 'current_salary', 'performance_rating', 'hike_percentage', 'appraisal_date', 'effective_date', 'appraisal_remarks'].reduce((result, key) => {
        const message = fieldError(error, key); if (message) result[key] = message; return result;
      }, {});
      setErrors(fields);
      setPageError(error.response?.data?.detail || (Object.keys(fields).length ? 'Correct the highlighted fields and try again.' : 'Appraisal could not be saved. Review the information and retry.'));
    } finally { setSaving(false); }
  };
  const openDecision = (record, decision) => {
    setDecisionTarget(record);
    setDecisionError('');
    setDecisionForm({ decision, approved_hike_percentage: record.expected_hike_percentage ?? record.hike_percentage ?? '', hold_reason_code: '', hold_reason: '', decision_remarks: '' });
  };
  const submitDecision = async (event) => {
    event.preventDefault();
    const decisionErrors = validateAppraisalDecision(decisionForm);
    if (Object.keys(decisionErrors).length) { setDecisionError(Object.values(decisionErrors)[0]); return; }
    setPageError(''); setSaving(true);
    try {
      const updated = await appraisalService.decide(decisionTarget.id, decisionForm);
      setDecisionTarget(null); setDetail(updated); await load();
    } catch (error) {
      setDecisionError(fieldError(error, 'hold_reason_code') || fieldError(error, 'approved_hike_percentage') || fieldError(error, 'decision_remarks') || fieldError(error, 'decision') || fieldError(error, 'effective_date') || fieldError(error, 'detail') || 'Decision could not be recorded.');
    } finally { setSaving(false); }
  };

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading appraisal recordsâ€¦</div>;
  if (pageError && !appraisals.length && !employees.length) return <div role="alert" className="rounded-xl border border-rose-200 bg-white p-6"><p className="text-sm text-rose-700">{pageError}</p><button onClick={load} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700"><RefreshCw size={15} />Retry</button></div>;

  return <section className="space-y-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Compensation</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">Appraisals & salary hikes</h2><p className="mt-1 text-sm text-slate-500">Review performance, calculate proposed changes, and record decisions.</p></div><button onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={16} />New appraisal</button></header>
    {pageError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{pageError}</div>}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><LabelValue label="Appraisals" value={appraisals.length} /><LabelValue label="Pending decisions" value={appraisals.filter((item) => item.decision === 'pending').length} /><div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><TrendingUp className="text-indigo-600" /><div><p className="text-xs text-slate-500">Approved hikes use an effective date</p><p className="mt-1 text-xs text-slate-700">Historical payroll snapshots are preserved.</p></div></div></div>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_180px_170px]"><label className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input aria-label="Search appraisals" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee or ID" className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm" /></label><input aria-label="Filter appraisal period" value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)} placeholder="Filter period" className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm" /><select aria-label="Filter decision" value={decisionFilter} onChange={(event) => setDecisionFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">All decisions</option>{['pending','under_review','approved','rejected','on_hold'].map((value) => <option key={value} value={value}>{title(value)}</option>)}</select></div>
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[1000px] text-left text-sm"><thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500"><tr>{['Employee','Period','Current salary','Expected hike','Expected revised','Approved hike','Approved revised','Decision','Effective date','Actions'].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((item) => <tr key={item.id}><td className="px-4 py-3"><span className="block font-semibold text-slate-800">{item.employee_name}</span><span className="font-mono text-[11px] text-slate-400">{item.employee_id} Â· {item.department} / {item.designation}</span></td><td className="px-4 py-3">{item.appraisal_period}</td><td className="px-4 py-3">{money(item.current_salary)}</td><td className="px-4 py-3">{item.expected_hike_percentage ?? item.hike_percentage}% ({money(item.hike_amount)})</td><td className="px-4 py-3">{money(item.expected_revised_salary ?? item.revised_salary)}</td><td className="px-4 py-3">{item.approved_hike_percentage == null ? "—" : `${item.approved_hike_percentage}%`}</td><td className="px-4 py-3 font-semibold">{money(item.approved_revised_salary)}</td><td className="px-4 py-3"><Badge variant={item.decision === 'approved' ? 'success' : item.decision === 'rejected' ? 'danger' : item.decision === 'on_hold' ? 'warning' : 'neutral'}>{title(item.decision)}</Badge></td><td className="px-4 py-3">{item.effective_date}</td><td className="px-4 py-3"><div className="flex items-center gap-1"><button title="View details" aria-label={`View ${item.employee_name} appraisal`} onClick={() => setDetail(item)} className="rounded p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Eye size={16} /></button>{['pending','under_review','on_hold'].includes(item.decision) && <><button title="Approve" aria-label={`Approve ${item.employee_name} appraisal`} onClick={() => openDecision(item, 'approved')} className="rounded p-2 text-emerald-700 hover:bg-emerald-50"><Check size={16} /></button><button title="Hold or reject" onClick={() => openDecision(item, 'on_hold')} className="rounded p-2 text-amber-700 hover:bg-amber-50">Decide</button></>}</div></td></tr>)}{!filtered.length && <tr><td colSpan="10" className="px-4 py-12 text-center text-sm text-slate-500">No appraisals match these filters.</td></tr>}</tbody></table></div>

    <Modal isOpen={formOpen} onClose={() => !saving && setFormOpen(false)} title="Create appraisal" maxWidth="max-w-4xl"><form onSubmit={submit} className="max-h-[76vh] space-y-5 overflow-y-auto pr-1"><div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><label className="block text-xs font-medium text-slate-300">Employee<select className={fieldClass} name="employee" value={form.employee} onChange={change} required><option value="">Select employee</option>{employees.map((item) => <option key={item.id} value={item.id}>{item.employee_id} Â· {employeeName(item)}</option>)}</select>{errors.employee && <span className="mt-1 block text-xs text-rose-400">{errors.employee}</span>}</label><div className="grid grid-cols-2 gap-2"><LabelValue label="Employee ID" value={employee?.employee_id} /><LabelValue label="Name" value={employeeName(employee)} /></div><LabelValue label="Department" value={departmentName(employee)} /><LabelValue label="Designation" value={designationName(employee)} /><Input label="Appraisal period" name="appraisal_period" value={form.appraisal_period} onChange={change} error={errors.appraisal_period} placeholder="e.g. FY 2026â€“27" required /><Input label="Performance rating (0 to 5)" name="performance_rating" value={form.performance_rating} onChange={change} error={errors.performance_rating} type="number" min="0" max="5" step="0.01" required /><div><Input label="Current salary (INR)" name="current_salary" value={form.current_salary} onChange={change} error={errors.current_salary} type="number" min="0" step="0.01" required readOnly={Boolean(salarySource.startsWith('Current salary loaded'))} />{salarySource && form.employee && <span className="mt-1 block text-xs text-slate-400">{salarySource}</span>}</div><Input label="Expected hike (%)" name="hike_percentage" value={form.hike_percentage} onChange={change} error={errors.hike_percentage} type="number" min="0" max="100" step="0.01" required /><Input label="Appraisal date" name="appraisal_date" value={form.appraisal_date} onChange={change} error={errors.appraisal_date} type="date" required /><Input label="Salary effective date" name="effective_date" value={form.effective_date} onChange={change} error={errors.effective_date} type="date" min={form.appraisal_date} required /><label className="block text-xs font-medium text-slate-300 sm:col-span-2">Appraisal remarks<textarea className={fieldClass} name="appraisal_remarks" value={form.appraisal_remarks} onChange={change} rows="3" /></label></div><div className="grid grid-cols-1 gap-3 rounded-xl border border-indigo-500/20 bg-indigo-950/40 p-4 sm:grid-cols-3"><LabelValue label="Hike amount" value={calculation.error ? calculation.error : money(calculation.hikeAmount)} /><LabelValue label="Revised salary" value={calculation.error ? 'â€”' : money(calculation.revisedSalary)} /><p className="self-center text-xs leading-relaxed text-indigo-200">Calculated as current salary Ã— hike percentage, rounded to paise.</p></div>{pageError && <p role="alert" className="text-sm text-rose-400">{pageError}</p>}<div className="flex justify-end gap-2 border-t border-slate-700 pt-4"><button type="button" disabled={saving} onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Savingâ€¦' : 'Save pending appraisal'}</button></div></form></Modal>

    <Modal isOpen={Boolean(decisionTarget)} onClose={() => !saving && setDecisionTarget(null)} title="Record appraisal decision"><form onSubmit={submitDecision} className="space-y-4"><label className="block text-xs font-medium text-slate-300">Decision<select className={fieldClass} value={decisionForm.decision} onChange={(event) => setDecisionForm((current) => ({ ...current, decision: event.target.value }))}>{['under_review','approved','rejected','on_hold'].map((value) => <option key={value} value={value}>{title(value)}</option>)}</select></label>{decisionForm.decision === 'approved' && <><Input label="Approved hike (%)" name="approved_hike_percentage" value={decisionForm.approved_hike_percentage} onChange={(event) => { setDecisionError(''); setDecisionForm((current) => ({ ...current, approved_hike_percentage: event.target.value })); }} type="number" min="0" max="100" step="0.01" required /><p className="text-xs text-slate-400">Expected proposal: {decisionTarget?.expected_hike_percentage ?? decisionTarget?.hike_percentage}% ({money(decisionTarget?.expected_revised_salary ?? decisionTarget?.revised_salary)} revised). Approved salary: {money(calculateAppraisalSalary(decisionTarget?.current_salary, decisionForm.approved_hike_percentage).revisedSalary)}.</p></>}{decisionForm.decision === 'on_hold' && <><label className="block text-xs font-medium text-slate-300">Hold reason<select className={fieldClass} required value={decisionForm.hold_reason_code} onChange={(event) => { setDecisionError(''); setDecisionForm((current) => ({ ...current, hold_reason_code: event.target.value })); }}><option value="">Select a reason</option>{[['performance_improvement','Performance improvement required'],['pending_management_approval','Pending management approval'],['incomplete_review','Incomplete performance review'],['budget_constraints','Budget constraints'],['attendance_concerns','Attendance concerns'],['policy_compliance_review','Policy compliance review'],['other','Other']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="block text-xs font-medium text-slate-300">Explanation (optional)<textarea className={fieldClass} value={decisionForm.hold_reason} onChange={(event) => setDecisionForm((current) => ({ ...current, hold_reason: event.target.value }))} rows="3" /></label></>}{['approved','rejected'].includes(decisionForm.decision) && <label className="block text-xs font-medium text-slate-300">Decision remarks<textarea className={fieldClass} required aria-invalid={Boolean(decisionError)} value={decisionForm.decision_remarks} onChange={(event) => { setDecisionError(''); setDecisionForm((current) => ({ ...current, decision_remarks: event.target.value })); }} rows="3" /></label>}{decisionError && <p role="alert" className="text-xs text-rose-400">{decisionError}</p>}<p className="text-xs text-slate-400">Approval schedules the approved salary from {decisionTarget?.effective_date}; payroll history before that date is preserved.</p><div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setDecisionTarget(null)} className="rounded-lg border border-slate-600 px-4 py-2 text-sm">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold">{saving ? 'Saving…' : 'Record decision'}</button></div></form></Modal>
    <Modal isOpen={Boolean(detail)} onClose={() => setDetail(null)} title="Appraisal details" maxWidth="max-w-4xl">{detail && <div className="space-y-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[['Employee',`${detail.employee_name} Â· ${detail.employee_id}`],['Department / designation',`${detail.department} / ${detail.designation}`],['Appraisal period',detail.appraisal_period],['Current salary',money(detail.current_salary)],['Performance rating',`${detail.performance_rating} / 5`],['Hike',`${detail.hike_percentage}% Â· ${money(detail.hike_amount)}`],['Revised salary',money(detail.revised_salary)],['Decision',title(detail.decision)],['Appraisal / effective date',`${detail.appraisal_date} / ${detail.effective_date}`],['Hold reason code',title(detail.hold_reason_code)],['Hold explanation',detail.hold_reason],['Decision remarks',detail.decision_remarks],['Appraisal remarks',detail.appraisal_remarks]].map(([label,value]) => <LabelValue key={label} label={label} value={value} />)}</div><h4 className="border-t border-slate-700 pt-3 text-sm font-semibold">Decision audit trail</h4><ol className="space-y-2">{detail.decision_history?.map((event) => <li key={event.id} className="rounded-lg bg-slate-800 p-3 text-xs"><p className="font-semibold text-slate-100">{title(event.previous_decision || 'created')} â†’ {title(event.decision)} Â· {event.actor_name}</p><p className="mt-1 text-slate-400">{new Date(event.created_at).toLocaleString()}</p>{event.hold_reason && <p className="mt-1 text-amber-300">Hold: {event.hold_reason}</p>}{event.remarks && <p className="mt-1 text-slate-300">{event.remarks}</p>}</li>)}</ol><div className="flex justify-end"><button onClick={() => setDetail(null)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm">Close</button></div></div>}</Modal>
  </section>;
}
