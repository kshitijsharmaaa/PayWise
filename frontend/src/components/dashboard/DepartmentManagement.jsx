import { useCallback, useEffect, useState } from 'react';
import { departmentService, designationService } from '../../services/organizationApi';
import OrganizationDirectory from './OrganizationDirectory';

export default function DepartmentManagement() {
  const [directory, setDirectory] = useState({ departments: [], designations: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [departments, designations] = await Promise.all([departmentService.list(), designationService.list()]);
      setDirectory({ departments, designations });
    } catch {
      setError('The organization directory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const task = setTimeout(load, 0);
    return () => clearTimeout(task);
  }, [load]);

  return <>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    <OrganizationDirectory {...directory} loading={loading} onReload={load} />
  </>;
}
