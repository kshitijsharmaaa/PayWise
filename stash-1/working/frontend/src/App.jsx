import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Login from './components/Login';
import Sidebar from './components/layout/Sidebar';
import TopNavbar from './components/layout/TopNavbar';
import StatCard from './components/dashboard/StatCard';
import PayrollSummaryChart from './components/dashboard/PayrollSummaryChart';
import DepartmentBreakdownChart from './components/dashboard/DepartmentBreakdownChart';
import RecentPayrollTable from './components/dashboard/RecentPayrollTable';
import QuickActions from './components/dashboard/QuickActions';
import Modal from './components/common/Modal';
import EmployeeManagement from './components/dashboard/EmployeeManagement';
import AttendanceManagement from './components/dashboard/AttendanceManagement';
import LeaveManagement from './components/dashboard/LeaveManagement';
import OrganizationDirectory from './components/dashboard/OrganizationDirectory';
import SalaryComponents from './components/dashboard/SalaryComponents';
import PayrollRecords from './components/dashboard/PayrollRecords';
import Payslips from './components/dashboard/Payslips';
import EmployeeDashboard from './components/dashboard/EmployeeDashboard';
import payrollMockData from './data/payrollMockData';
import ReportsAnalytics from './components/dashboard/ReportsAnalytics';
import { payrollTrendMockData, attendanceTrendMockData } from './data/reportsMockData';
import ProtectedRoute from './auth/ProtectedRoute';
import { dashboardPathForRole } from './auth/dashboardRouting';
import ChangePasswordPage from './pages/ChangePasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import { useAuth } from './auth/useAuth';
import { departmentService, designationService, employeeService, leaveRequestService } from './services/organizationApi';
import { formatINR } from './utils/currency';

import {
  DollarSign,
  Users,
  Briefcase,
  AlertCircle,
} from 'lucide-react';

function readCollection(data, resourceName) {
  if (Array.isArray(data)) return { records: data, count: data.length };
  if (data && Array.isArray(data.results)) {
    return {
      records: data.results,
      count: Number.isInteger(data.count) ? data.count : data.results.length,
    };
  }
  throw new Error(`${resourceName} API returned an unexpected response.`);
}

function getApiError(error, resourceName) {
  if (error.response?.status === 401) return 'Your session has expired. Sign in again to load employee records.';
  if (error.response?.status === 403) return 'Your account is not allowed to list employee records. Sign in with an HR/staff account.';
  if (error.response) return `${resourceName} could not be loaded (HTTP ${error.response.status}).`;
  return `Could not reach the PayWise API while loading ${resourceName.toLowerCase()}.`;
}

function safeDestination(from) {
  const candidate = typeof from === 'string' ? from : from?.pathname;
  if (
    typeof candidate !== 'string'
    || !candidate.startsWith('/')
    || candidate.startsWith('//')
    || candidate.includes('\\')
  ) {
    return '/';
  }

  try {
    const destination = new URL(candidate, window.location.origin);
    if (destination.origin !== window.location.origin || destination.pathname === '/login') {
      return '/';
    }
    const search = typeof from === 'object' ? from.search || '' : destination.search;
    const hash = typeof from === 'object' ? from.hash || '' : destination.hash;
    return `${destination.pathname}${search}${hash}`;
  } catch {
    return '/';
  }
}

function LoginRoute() {
  const { isAuthenticated, mustChangePassword, dashboardRole, roleLoading, login } = useAuth();
  const location = useLocation();

  if (isAuthenticated) {
    if (mustChangePassword) return <Navigate to="/change-password" replace />;
    if (roleLoading) return <div role="status" className="flex min-h-screen items-center justify-center bg-[#faf8f3] text-sm text-[#777166]">Loading your PayWise workspace…</div>;
    const destination = safeDestination(location.state?.from);
    if (dashboardRole === 'unassigned') return <Navigate to="/access-required" replace />;
    if (destination === '/' || destination === '/employee') {
      return <Navigate to={dashboardPathForRole(dashboardRole)} replace />;
    }
    return <Navigate to={destination} replace />;
  }

  return <Login onLogin={(username, password) => login({ username, password })} />;
}

function DashboardRedirect() {
  const { isAuthenticated, mustChangePassword, dashboardRole, roleLoading } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  if (mustChangePassword) return <Navigate to="/change-password" replace />;
  if (roleLoading) return <div role="status" className="flex min-h-screen items-center justify-center bg-[#faf8f3] text-sm text-[#777166]">Loading your PayWise workspace…</div>;
  return <Navigate to={dashboardPathForRole(dashboardRole)} replace />;
}

function AccessRequiredPage() {
  const { logout } = useAuth();
  return <main className="flex min-h-screen items-center justify-center bg-[#faf8f3] p-6">
    <section className="w-full max-w-lg rounded-2xl border border-[#e5ded1] bg-white p-8 text-center shadow-sm">
      <h1 className="text-2xl font-semibold text-[#302d29]">Workspace access unavailable</h1>
      <p className="mt-3 text-sm leading-6 text-[#777166]">This account is not linked to an employee profile or an HR/staff role. Ask a PayWise administrator to review the account.</p>
      <button type="button" onClick={logout} className="mt-6 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">Log out</button>
    </section>
  </main>;
}

function DashboardLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [employeeRecords, setEmployeeRecords] = useState([]);
  const [employeeTotal, setEmployeeTotal] = useState(null);
  const [employeeLoading, setEmployeeLoading] = useState(true);
  const [employeeError, setEmployeeError] = useState('');
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(null);
  const [apiStatus, setApiStatus] = useState('checking');
  const [payrollPeriod, setPayrollPeriod] = useState('2026-10');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const loadEmployeeDirectory = useCallback(async () => {
    setEmployeeLoading(true);
    setEmployeeError('');
    const [employeeResult, departmentResult, designationResult, leaveResult] = await Promise.allSettled([
      employeeService.list(),
      departmentService.list(),
      designationService.list(),
      leaveRequestService.list(),
    ]);

    const gotHttpResponse = [employeeResult, departmentResult, designationResult, leaveResult].some((result) => (
      result.status === 'fulfilled' || Boolean(result.reason?.response)
    ));
    setApiStatus(gotHttpResponse ? 'online' : 'offline');

    if (employeeResult.status === 'fulfilled') {
      try {
        const { records, count } = readCollection(employeeResult.value, 'Employee');
        setEmployeeRecords(records);
        setEmployeeTotal(count);
      } catch (error) {
        setEmployeeRecords([]);
        setEmployeeTotal(null);
        setEmployeeError(error.message);
      }
    } else {
      setEmployeeRecords([]);
      setEmployeeTotal(null);
      setEmployeeError(getApiError(employeeResult.reason, 'Employee records'));
    }

    const readLookup = (result, resourceName, setRecords) => {
      if (result.status !== 'fulfilled') {
        setRecords([]);
        return;
      }
      try {
        setRecords(readCollection(result.value, resourceName).records);
      } catch {
        setRecords([]);
      }
    };
    readLookup(departmentResult, 'Department', setDepartments);
    readLookup(designationResult, 'Designation', setDesignations);
    if (leaveResult.status === 'fulfilled') {
      try {
        const { records } = readCollection(leaveResult.value, 'Leave request');
        setPendingLeaveCount(records.filter((request) => request.status === 'pending').length);
      } catch {
        setPendingLeaveCount(null);
      }
    } else {
      setPendingLeaveCount(null);
    }
    setEmployeeLoading(false);
  }, []);

  useEffect(() => {
    loadEmployeeDirectory();
  }, [loadEmployeeDirectory]);

  const employees = useMemo(() => {
    const departmentNames = new Map(departments.map((department) => [department.id, department.name]));
    const designationNames = new Map(designations.map((designation) => [designation.id, designation.title]));
    return employeeRecords.map((record) => {
      const fullName = [record.first_name, record.last_name].filter(Boolean).join(' ').trim();
      const status = record.employment_status === 'active'
        ? 'Active'
        : record.employment_status === 'terminated' ? 'Terminated' : 'Inactive';
      const departmentName = departmentNames.get(record.department) || `Department ${record.department}`;
      const designationName = designationNames.get(record.designation) || `Designation ${record.designation}`;
      return {
        ...record,
        id: record.employee_id,
        recordPk: record.id,
        name: fullName || record.username || 'Employee',
        departmentId: record.department,
        designationId: record.designation,
        department: departmentName,
        designation: designationName,
        departmentName,
        designationName,
        role: designationName,
        joiningDate: record.hire_date,
        status,
      };
    });
  }, [employeeRecords, departments, designations]);
  const activeEmployeeCount = employees.filter((employee) => employee.employment_status === 'active').length;

  return (
    <div className="paywise-workspace relative isolate min-h-screen text-slate-900 flex">
      {/* Sidebar Navigation */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        isMobileOpen={isMobileMenuOpen}
        setIsMobileOpen={setIsMobileMenuOpen}
        employeeCount={employeeTotal}
        apiStatus={apiStatus}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-60 min-w-0">
        {/* Top Navbar */}
        <TopNavbar
          onMenuClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          currentTab={currentTab}
          onQuickAction={() => setCurrentTab('payroll')}
          onLogout={logout}
          onChangePassword={() => navigate('/change-password')}
        />
        {/* Main View Router / Switcher */}
        <main className="paywise-page flex-1 p-4 lg:p-8 space-y-6">
          {currentTab === 'dashboard' && (
            <section className="paywise-hero relative flex items-center justify-between gap-6">
              <div className="paywise-hero-copy relative z-10">
                <p className="paywise-eyebrow">Payroll overview <span aria-hidden="true">/</span> October 2026</p>
                <h2 className="mt-2 text-3xl sm:text-[2.15rem] font-semibold tracking-tight text-slate-900">Welcome to PayWise</h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">Here is a snapshot of your team and payroll for October.</p>
                <div className="paywise-hero-meta mt-5 flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="paywise-period-pill"><span className="paywise-period-dot" aria-hidden="true"></span>Monthly payroll cycle</span>
                  <span className="paywise-demo-pill">Standalone workspace - Sample data</span>
                </div>
              </div>
              <div className="paywise-hero-art" aria-hidden="true">
                <div className="paywise-hero-ring paywise-hero-ring--outer"></div>
                <div className="paywise-hero-ring paywise-hero-ring--inner"></div>
                <div className="paywise-ledger-card">
                  <div className="paywise-ledger-heading"><span className="paywise-ledger-seal">PW</span><span>PAYWISE <small>PEOPLE & PAYROLL</small></span></div>
                  <div className="paywise-ledger-rule paywise-ledger-rule--wide"></div>
                  <div className="paywise-ledger-rule"></div>
                  <div className="paywise-ledger-footer"><span>OCT</span><span>2026</span><span className="paywise-ledger-stamp">MONTHLY</span></div>
                </div>
                <span className="paywise-hero-spark paywise-hero-spark--one"></span>
                <span className="paywise-hero-spark paywise-hero-spark--two"></span>
              </div>
            </section>
          )}
          {currentTab === 'dashboard' ? (
            <>
              {/* Executive Metrics Overview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard
                  title="Sample payroll (Oct 2026)"
                  value={formatINR(102450)}
                  subvalue="Illustrative figure, not a live total"
                  icon={DollarSign}
                  colorScheme="indigo"
                />
                <StatCard
                  title="Total Employees"
                  value={employeeTotal == null ? '—' : employeeTotal}
                  subvalue={`${activeEmployeeCount} active in the employee directory`}
                  icon={Users}
                  colorScheme="cyan"
                />
                <StatCard
                  title="Sample attendance"
                  value="96.8%"
                  subvalue="Illustrative rate, not API data"
                  trend="neutral"
                  trendLabel="Stable"
                  icon={Briefcase}
                  colorScheme="emerald"
                />
                <StatCard
                  title="Pending leave requests"
                  value={pendingLeaveCount == null ? '—' : pendingLeaveCount}
                  subvalue="Count from the authenticated leave API"
                  icon={AlertCircle}
                  colorScheme="amber"
                />
              </div>

              {/* Analytical Charts: Expenditures & Departments */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <PayrollSummaryChart />
                </div>
                <div className="lg:col-span-1">
                  <DepartmentBreakdownChart />
                </div>
              </div>

              {/* HR Quick Actions Bar */}
              <QuickActions
                onRunPayroll={() => setCurrentTab('payroll')}
                onAddEmployee={() => setCurrentTab('employees')}
                onAttendance={() => setCurrentTab('attendance')}
                onLeaves={() => setCurrentTab('leaves')}
              />

              {/* Recent Disbursals Table */}
              <RecentPayrollTable
                onSelectEmployee={(emp) => setSelectedEmployee(emp)}
              />
            </>
          ) : currentTab === 'employees' ? (
            <EmployeeManagement
              employees={employees}
              employeeTotal={employeeTotal}
              loading={employeeLoading}
              error={employeeError}
              departments={departments}
              designations={designations}
              onReload={loadEmployeeDirectory}
            />
          ) : currentTab === 'attendance' ? (
            <AttendanceManagement employees={employees} />
          ) : currentTab === 'leaves' ? (
            <LeaveManagement employees={employees} />
          ) : currentTab === 'departments' ? (
            <OrganizationDirectory departments={departments} designations={designations} loading={employeeLoading} onReload={loadEmployeeDirectory} />
          ) : currentTab === 'salaries' ? (
            <SalaryComponents employees={employees} />
          ) : currentTab === 'payroll' ? (
            <PayrollRecords employees={employees} />
          ) : currentTab === 'payslips' ? (
            <Payslips employees={employees} salaryRecords={payrollMockData} period={payrollPeriod} setPeriod={setPayrollPeriod} />
          ) : currentTab === 'reports' ? (
            <ReportsAnalytics employees={employees} salaryRecords={payrollMockData} payrollTrendData={payrollTrendMockData} attendanceTrendData={attendanceTrendMockData} />
          ) : (
            /* Keep sections without a reliable backend workflow clearly unimplemented. */
            <div className="p-10 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-4">
              <div className="max-w-md mx-auto space-y-2">
                <h2 className="text-xl font-bold text-white capitalize">
                  {currentTab} is not connected
                </h2>
                <p className="text-xs text-slate-400">
                  This section has no connected workflow in this build. The displayed payroll and report summaries elsewhere are presentation samples, not live payroll results.
                </p>
                <div className="pt-2">
                  <button
                    onClick={() => setCurrentTab('dashboard')}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modal: Employee Payslip Preview */}
      <Modal
        isOpen={!!selectedEmployee}
        onClose={() => setSelectedEmployee(null)}
        title={selectedEmployee ? `Employee Payslip Ã¢â‚¬â€ ${selectedEmployee.name}` : ''}
      >
        {selectedEmployee && (
          <div className="space-y-4 text-xs">
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Illustrative sample amounts in INR. This is not an official payslip or verified payroll record.</p>
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-slate-700/60">
              <div>
                <p className="text-slate-400 text-[11px]">Employee ID</p>
                <p className="font-bold font-mono text-white">{selectedEmployee.id}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px]">Designation</p>
                <p className="font-semibold text-white">{selectedEmployee.role}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px]">Department</p>
                <p className="font-semibold text-indigo-400">{selectedEmployee.department}</p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-slate-200">Earnings & Allowances</h4>
              <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-800 space-y-1.5 font-mono">
                <div className="flex justify-between text-slate-300">
                  <span>Basic Salary</span>
                  <span>{formatINR(selectedEmployee.base)}</span>
                </div>
                <div className="flex justify-between text-cyan-400">
                  <span>House Rent & Travel Allowance</span>
                  <span>+{formatINR(selectedEmployee.allowance)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-slate-200">Demo deductions</h4>
              <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-800 space-y-1.5 font-mono">
                <div className="flex justify-between text-rose-400">
                  <span>Illustrative deduction</span>
                  <span>− {formatINR(selectedEmployee.deductions)}</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/40 flex items-center justify-between font-mono">
              <span className="font-bold text-indigo-200 text-sm">Net Pay Payable</span>
              <span className="font-bold text-white text-lg">{formatINR(selectedEmployee.net)}</span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setSelectedEmployee(null)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route path="/access-required" element={<AccessRequiredPage />} />
      </Route>
      <Route element={<ProtectedRoute requiredRole="hr" />}>
        <Route path="/" element={<DashboardLayout />} />
      </Route>
      <Route element={<ProtectedRoute requiredRole="employee" />}>
        <Route path="/employee" element={<EmployeeDashboard />} />
      </Route>
      <Route path="*" element={<DashboardRedirect />} />
    </Routes>
  );
}
