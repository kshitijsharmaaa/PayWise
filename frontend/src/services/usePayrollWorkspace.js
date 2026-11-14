import { useCallback, useEffect, useMemo, useState } from 'react';
import { departmentService, designationService, employeeService } from './organizationApi';
import { payrollService } from './payrollApi';
import { payrollEmployeeIdFromToken, visiblePayrollRecords } from './payrollPresentation';

const rows = (value) => Array.isArray(value) ? value : Array.isArray(value?.results) ? value.results : [];

export function usePayrollWorkspace() {
  const [profile, setProfile] = useState(null);
  const [canManage, setCanManage] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [records, setRecords] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const me = await employeeService.me();
      const manager = Boolean(me.can_manage);
      const [periodResult, recordResult, employeeResult, departmentResult, designationResult, adjustmentResult] = await Promise.all([
        payrollService.listPeriods(),
        payrollService.listRecords(),
        manager ? employeeService.list() : Promise.resolve(me.profile ? [me.profile] : []),
        departmentService.list(),
        designationService.list(),
        manager ? payrollService.listAdjustments() : Promise.resolve([]),
      ]);
      setProfile(me.profile || null);
      setCanManage(manager);
      setCurrentUserId(payrollEmployeeIdFromToken(localStorage.getItem('paywise_access_token')));
      setEmployees(rows(employeeResult));
      setPeriods(rows(periodResult));
      setRecords(visiblePayrollRecords(rows(recordResult), me.profile, manager));
      setDepartments(rows(departmentResult));
      setDesignations(rows(designationResult));
      setAdjustments(rows(adjustmentResult));
      setError('');
    } catch (requestError) {
      setError(requestError.response?.status === 403
        ? 'Your account is not permitted to access these payroll records.'
        : 'Payroll data could not be loaded. Check the backend connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const employeesById = useMemo(() => new Map(employees.map((employee) => [String(employee.id), employee])), [employees]);
  const periodsById = useMemo(() => new Map(periods.map((period) => [String(period.id), period])), [periods]);
  const departmentsById = useMemo(() => new Map(departments.map((department) => [String(department.id), department.name])), [departments]);
  const designationsById = useMemo(() => new Map(designations.map((designation) => [String(designation.id), designation.title])), [designations]);
  const recordRows = useMemo(() => records.map((record) => {
    const employee = employeesById.get(String(record.employee));
    return {
      ...record,
      employeeData: employee || null,
      employeeName: employee ? `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.email || employee.employee_id : 'Employee',
      employeeCode: employee?.employee_id || '—',
      departmentName: departmentsById.get(String(employee?.department)) || '—',
      designationName: designationsById.get(String(employee?.designation)) || '—',
      periodData: periodsById.get(String(record.period)) || null,
    };
  }), [records, employeesById, periodsById, departmentsById, designationsById]);

  return {
    profile, canManage, currentUserId, employees, periods, records, recordRows, adjustments,
    loading, error, refresh: load,
  };
}
