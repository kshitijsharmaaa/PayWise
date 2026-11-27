import { useEffect, useState } from 'react';
import { departmentService } from '../../services/organizationApi';

export default function DepartmentManagement() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    departmentService.list().then(
      (rows) => {
        if (!active) return;
        setDepartments(rows);
        setLoading(false);
      },
      () => {
        if (!active) return;
        setError('Departments could not be loaded.');
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [attempt]);

  function retry() {
    setError('');
    setLoading(true);
    setAttempt((previous) => previous + 1);
  }

  return (
    <section className="space-y-4">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Organization</p>
        <h2 className="mt-1 text-2xl font-semibold text-slate-900">Departments</h2>
      </header>
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm">
        {loading && <p role="status" className="text-slate-500">Loading departments…</p>}
        {error && (
          <div>
            <p role="alert" className="text-rose-700">{error}</p>
            <button onClick={retry} className="mt-2 text-indigo-700 underline">Retry</button>
          </div>
        )}
        {!loading && !error && (departments.length ? (
          <ul className="divide-y divide-slate-100">
            {departments.map(({ id, name, description }) => (
              <li key={id} className="py-3 first:pt-0 last:pb-0">
                <h3 className="font-semibold text-slate-900">{name}</h3>
                {description && <p className="mt-1 text-slate-600">{description}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="text-slate-500">No departments are available.</p>)}
      </div>
    </section>
  );
}
