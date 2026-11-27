import React, { useMemo, useState } from 'react';
import { Building2, BriefcaseBusiness, Search, Plus, LoaderCircle } from 'lucide-react';
import Modal from '../common/Modal';
import { departmentService, designationService } from '../../services/organizationApi';

function messageFrom(error, resource) {
  if (error.response?.status === 401) return 'Your session expired. Sign in again and retry.';
  if (error.response?.status === 403) return 'Only staff or administrator accounts can create organization records.';
  const payload = error.response?.data;
  if (payload && typeof payload === 'object') {
    const message = Object.entries(payload).flatMap(([field, value]) => (Array.isArray(value) ? value : [value]).map((item) => `${field}: ${item}`)).find(Boolean);
    if (message) return message;
  }
  return error.response ? `${resource} could not be saved (HTTP ${error.response.status}).` : 'Could not reach the PayWise API.';
}

export default function OrganizationDirectory({ departments, designations, loading, onReload }) {
  const [query, setQuery] = useState('');
  const [formKind, setFormKind] = useState(null);
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const search = query.trim().toLowerCase();
  const filteredDepartments = useMemo(() => departments.filter((item) => `${item.name} ${item.description || ''}`.toLowerCase().includes(search)), [departments, search]);
  const filteredDesignations = useMemo(() => designations.filter((item) => `${item.title} ${item.description || ''}`.toLowerCase().includes(search)), [designations, search]);

  const openForm = (kind) => {
    setFormKind(kind);
    setName('');
    setDescription('');
    setDepartment('');
    setError('');
    setNotice('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!formKind || saving) return;
    setSaving(true);
    setError('');
    try {
      const service = formKind === 'department' ? departmentService : designationService;
      const payload = formKind === 'department'
        ? { name: name.trim(), description: description.trim(), parent: department || null }
        : { title: name.trim(), description: description.trim(), department: department || null };
      await service.create(payload);
      await onReload();
      setNotice(`${formKind === 'department' ? 'Department' : 'Designation'} created successfully.`);
      setFormKind(null);
    } catch (requestError) {
      setError(messageFrom(requestError, formKind === 'department' ? 'Department' : 'Designation'));
    } finally {
      setSaving(false);
    }
  };

  const heading = formKind === 'department' ? 'Add department' : 'Add designation';
  const noun = formKind === 'department' ? 'Department' : 'Designation';
  const fieldName = formKind === 'department' ? 'name' : 'title';

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-500">Organization</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Departments &amp; designations</h2><p className="mt-1 text-sm text-slate-500">Manage the organization lookup records used by employee profiles.</p></div><button type="button" onClick={onReload} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">Refresh directory</button></div>
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
      <div className="relative max-w-md"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search departments or designations..." aria-label="Search organization directory" className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><header className="flex items-center justify-between border-b border-slate-100 p-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-violet-50 p-2 text-violet-700"><Building2 className="h-5 w-5" /></span><div><h3 className="text-sm font-semibold text-slate-900">Departments</h3><p className="text-xs text-slate-500">{departments.length} records</p></div></div><button type="button" onClick={() => openForm('department')} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"><Plus className="h-3.5 w-3.5" />Add department</button></header><div className="divide-y divide-slate-100">{loading ? <p className="p-6 text-sm text-slate-500">Loading departments…</p> : filteredDepartments.map((item) => <div key={item.id} className="p-4"><h4 className="text-sm font-medium text-slate-800">{item.name}</h4>{item.parent && <p className="text-xs text-slate-500">Subdepartment of {departments.find((row) => row.id === item.parent)?.name}</p>}<p className="mt-1 text-xs text-slate-500">{item.description || 'No description'}</p></div>)}{!loading && filteredDepartments.length === 0 && <p className="p-6 text-sm text-slate-500">No matching departments.</p>}</div></article>
        <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><header className="flex items-center justify-between border-b border-slate-100 p-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-sky-50 p-2 text-sky-700"><BriefcaseBusiness className="h-5 w-5" /></span><div><h3 className="text-sm font-semibold text-slate-900">Designations</h3><p className="text-xs text-slate-500">{designations.length} records</p></div></div><button type="button" onClick={() => openForm('designation')} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"><Plus className="h-3.5 w-3.5" />Add designation</button></header><div className="divide-y divide-slate-100">{loading ? <p className="p-6 text-sm text-slate-500">Loading designations…</p> : filteredDesignations.map((item) => <div key={item.id} className="p-4"><p className="text-sm font-medium text-slate-800">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.description || 'No description'}</p></div>)}{!loading && filteredDesignations.length === 0 && <p className="p-6 text-sm text-slate-500">No matching designations.</p>}</div></article>
      </div>
      <Modal isOpen={Boolean(formKind)} onClose={() => !saving && setFormKind(null)} title={heading}>
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-slate-500">This record is saved through the authenticated API. Staff/admin permissions are enforced by the backend.</p>
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          <label className="block space-y-1.5 text-xs font-medium text-slate-600">{noun} name<input required minLength={2} maxLength={100} name={fieldName} value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
          <label className="block space-y-1.5 text-xs font-medium text-slate-600">Description (optional)<textarea rows="3" value={description} onChange={(event) => setDescription(event.target.value)} className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100" /></label>
          <label className="block space-y-1.5 text-xs font-medium text-slate-600">
            {formKind === 'designation' ? 'Department' : 'Parent department'}
            <select className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
              value={department} onChange={(event) => setDepartment(event.target.value)}>
              <option value="">{formKind === 'designation' ? 'All departments' : 'No parent department'}</option>
              {departments.filter((row) => formKind === 'designation' || !row.parent).map((row) =>
                <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" disabled={saving} onClick={() => setFormKind(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button><button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">{saving && <LoaderCircle className="h-4 w-4 animate-spin" />}{saving ? 'Saving…' : `Add ${formKind}`}</button></div>
        </form>
      </Modal>
    </section>
  );
}
