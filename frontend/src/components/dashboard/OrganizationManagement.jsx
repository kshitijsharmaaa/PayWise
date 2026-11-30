import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Pencil, Plus, RotateCw } from 'lucide-react';
import { departmentService, designationService, employeeService } from '../../services/organizationApi';

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100';
const blankDepartment = { name: '', description: '' };
const blankDesignation = { title: '', description: '', department: '' };
const detail = (error) => {
  const data = error?.response?.data;
  if (!data) return 'The organization records could not be saved. Check the connection and retry.';
  return Object.values(data).flat().filter(Boolean).join(' ') || 'The organization records could not be saved.';
};

export default function OrganizationManagement() {
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [departmentForm, setDepartmentForm] = useState(blankDepartment);
  const [designationForm, setDesignationForm] = useState(blankDesignation);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [editingDesignation, setEditingDesignation] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [identity, departmentRows, designationRows] = await Promise.all([
        employeeService.me(), departmentService.list(), designationService.list(),
      ]);
      setCanManage(Boolean(identity.can_manage));
      setDepartments(Array.isArray(departmentRows) ? departmentRows : departmentRows.results || []);
      setDesignations(Array.isArray(designationRows) ? designationRows : designationRows.results || []);
      setError('');
    } catch (loadError) {
      setError(loadError.response?.status === 403
        ? 'Only HR staff and administrators can manage departments and designations.'
        : 'Departments and designations could not be loaded. Check the backend connection and retry.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const saveDepartment = async (event) => {
    event.preventDefault();
    if (!departmentForm.name.trim()) return setError('Department name is required.');
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = { ...departmentForm, name: departmentForm.name.trim() };
      if (editingDepartment) await departmentService.update(editingDepartment, payload);
      else await departmentService.create(payload);
      setDepartmentForm(blankDepartment); setEditingDepartment(null);
      setNotice(editingDepartment ? 'Department updated.' : 'Department added.'); await load();
    } catch (saveError) { setError(detail(saveError)); }
    finally { setSaving(false); }
  };

  const saveDesignation = async (event) => {
    event.preventDefault();
    if (!designationForm.title.trim()) return setError('Designation title is required.');
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = { ...designationForm, title: designationForm.title.trim(), department: designationForm.department ? Number(designationForm.department) : null };
      if (editingDesignation) await designationService.update(editingDesignation, payload);
      else await designationService.create(payload);
      setDesignationForm(blankDesignation); setEditingDesignation(null);
      setNotice(editingDesignation ? 'Designation updated.' : 'Designation added.'); await load();
    } catch (saveError) { setError(detail(saveError)); }
    finally { setSaving(false); }
  };

  if (!canManage && !loading) return <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><h2 className="text-xl font-semibold text-slate-900">Department &amp; Designation</h2><p className="mt-2 text-sm text-slate-500">This organization directory is managed by HR and administrators.</p></section>;

  return <section className="space-y-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Organization setup</p><h2 className="mt-1 text-2xl font-semibold text-slate-900">Department &amp; Designation</h2><p className="mt-1 text-sm text-slate-500">Manage the database-backed choices used by employee records.</p></div><button onClick={load} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><RotateCw size={15} />Refresh</button></header>
    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</p>}
    {loading ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading organization records…</div> : <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Building2 size={17} className="text-indigo-600" />Departments</h3>
        <form onSubmit={saveDepartment} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-600">Department name<input className={inputClass} required maxLength={100} value={departmentForm.name} onChange={(event) => setDepartmentForm({ ...departmentForm, name: event.target.value })} /></label>
          <label className="text-xs font-medium text-slate-600">Description<input className={inputClass} maxLength={1000} value={departmentForm.description} onChange={(event) => setDepartmentForm({ ...departmentForm, description: event.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-2"><button disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"><Plus size={15} />{saving ? 'Saving…' : editingDepartment ? 'Save changes' : 'Add department'}</button>{editingDepartment && <button type="button" onClick={() => { setEditingDepartment(null); setDepartmentForm(blankDepartment); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">Cancel edit</button>}</div>
        </form>
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-100">{departments.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 p-3"><div><p className="text-sm font-medium text-slate-800">{item.name}</p><p className="mt-0.5 text-xs text-slate-500">{item.description || 'No description'}</p></div><button aria-label={`Edit ${item.name}`} onClick={() => { setEditingDepartment(item.id); setDepartmentForm({ name: item.name, description: item.description || '' }); }} className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Pencil size={15} /></button></div>)}{!departments.length && <p className="p-4 text-sm text-slate-500">No departments yet.</p>}</div>
      </div>
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Building2 size={17} className="text-indigo-600" />Designations</h3>
        <form onSubmit={saveDesignation} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-600">Designation title<input className={inputClass} required maxLength={100} value={designationForm.title} onChange={(event) => setDesignationForm({ ...designationForm, title: event.target.value })} /></label>
          <label className="text-xs font-medium text-slate-600">Department<select className={inputClass} value={designationForm.department} onChange={(event) => setDesignationForm({ ...designationForm, department: event.target.value })}><option value="">All departments</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-xs font-medium text-slate-600 sm:col-span-2">Description<input className={inputClass} maxLength={1000} value={designationForm.description} onChange={(event) => setDesignationForm({ ...designationForm, description: event.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-2"><button disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"><Plus size={15} />{saving ? 'Saving…' : editingDesignation ? 'Save changes' : 'Add designation'}</button>{editingDesignation && <button type="button" onClick={() => { setEditingDesignation(null); setDesignationForm(blankDesignation); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">Cancel edit</button>}</div>
        </form>
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-100">{designations.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 p-3"><div><p className="text-sm font-medium text-slate-800">{item.title}</p><p className="mt-0.5 text-xs text-slate-500">{departments.find((department) => department.id === item.department)?.name || 'All departments'}{item.description ? ` · ${item.description}` : ''}</p></div><button aria-label={`Edit ${item.title}`} onClick={() => { setEditingDesignation(item.id); setDesignationForm({ title: item.title, description: item.description || '', department: item.department || '' }); }} className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"><Pencil size={15} /></button></div>)}{!designations.length && <p className="p-4 text-sm text-slate-500">No designations yet.</p>}</div>
      </div>
    </div>}
  </section>;
}
