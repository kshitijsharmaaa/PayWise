import { useCallback, useEffect, useMemo, useState } from 'react';
import { departmentService, employeeService } from './organizationApi';
import { reportService } from './reportApi';
import { reportErrorMessage } from './reportService';
import { payrollService } from './payrollApi';

const listRows = (result) => Array.isArray(result) ? result : Array.isArray(result?.results) ? result.results : [];

export function useReportsWorkspace(filters = {}) {
  const [profile, setProfile] = useState(null);
  const [canManage, setCanManage] = useState(false);
  const [report, setReport] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const filterKey = JSON.stringify(filters);
  const requestFilters = useMemo(() => JSON.parse(filterKey), [filterKey]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const identity = await employeeService.me();
        const manager = Boolean(identity.can_manage);
        const [reportData, departmentRows, employeeRows, periodRows] = await Promise.all([
          reportService.overview(requestFilters),
          manager ? departmentService.list() : Promise.resolve([]),
          manager ? employeeService.list() : Promise.resolve([]),
          payrollService.listPeriods(),
        ]);
        if (!active) return;
        setProfile(identity.profile || null);
        setCanManage(manager);
        setReport(reportData);
        setDepartments(listRows(departmentRows));
        setEmployees(listRows(employeeRows));
        setPeriods(listRows(periodRows));
        setError('');
      } catch (requestError) {
        if (active) setError(reportErrorMessage(requestError));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [requestFilters, reloadKey]);

  const retry = useCallback(() => {
    setLoading(true);
    setError('');
    setReloadKey((value) => value + 1);
  }, []);

  return { profile, canManage, report, departments, employees, periods, loading, error, retry };
}
