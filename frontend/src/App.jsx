import React, { useState } from 'react';
import Login from './components/Login';
import { useEffect } from 'react';
import ResetPassword from './components/ResetPassword';
import Sidebar from './components/layout/Sidebar';
import TopNavbar from './components/layout/TopNavbar';
import RecentPayrollTable from './components/dashboard/RecentPayrollTableApi';
import ReportsDashboard from './components/dashboard/ReportsDashboard';
import QuickActions from './components/dashboard/QuickActions';
import Modal from './components/common/Modal';
import EmployeeManagement from './components/dashboard/EmployeeManagementApi';
import AppraisalManagement from './components/dashboard/AppraisalManagement';
import SalaryComponentManagement from './components/dashboard/SalaryComponentManagement';
import SalaryHistoryManagement from './components/dashboard/SalaryHistoryManagement';

import AttendanceManagement from './components/dashboard/AttendanceManagementApi';
import LeaveManagement from './components/dashboard/LeaveManagement';
import PayrollManagement from './components/dashboard/PayrollManagementApi';
import Payslips from './components/dashboard/PayslipsApi';
import ReportsAnalytics from './components/dashboard/ReportsAnalyticsApi';
import { departmentService, employeeService } from './services/organizationApi';
import { reportService } from './services/reportApi';

import {
  Download,
  CheckCircle,
  Coins
} from 'lucide-react';

export default function App() {
  if (['/reset-password', '/reset-password/'].includes(window.location.pathname)) {
    return <ResetPassword />;
  }

  return <PayWiseApp />;
}

function PayWiseApp() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => Boolean(localStorage.getItem('paywise_access_token'))
  );

  const handleLogout = () => {
    localStorage.removeItem('paywise_access_token');
    localStorage.removeItem('paywise_refresh_token');
    setIsAuthenticated(false);
  };


  const [currentTab, setCurrentTab] = useState('dashboard');
  const [identity, setIdentity] = useState(null);
  const [departmentName, setDepartmentName] = useState('');
  const [sidebarReport, setSidebarReport] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [isRunPayrollOpen, setIsRunPayrollOpen] = useState(false);
  const [isPayrollSuccess, setIsPayrollSuccess] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let active = true;
    (async () => {
      try {
        const currentIdentity = await employeeService.me();
        if (!active) return;
        setIdentity(currentIdentity);
        setProfileError('');
        if (currentIdentity.profile?.department) {
          try {
            const department = await departmentService.retrieve(currentIdentity.profile.department);
            if (active) setDepartmentName(department.name);
          } catch {
            if (active) setDepartmentName('');
          }
        }
        if (currentIdentity.can_manage) {
          try {
            const report = await reportService.overview({ leave_status: 'pending' });
            if (active) setSidebarReport(report);
          } catch {
            if (active) setSidebarReport(null);
          }
        } else if (active) {
          setSidebarReport(null);
        }
      } catch {
        if (active) setProfileError('The signed-in profile could not be loaded.');
      } finally {
        if (active) setProfileLoading(false);
      }
    })();
    return () => { active = false; };
  }, [isAuthenticated]);

  // Trigger quick run payroll simulation
  const handleProcessPayroll = () => {
    setIsPayrollSuccess(true);
    setTimeout(() => {
      setIsRunPayrollOpen(false);
      setIsPayrollSuccess(false);
    }, 2000);
  };

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  return (
    <div className="paywise-workspace relative isolate min-h-screen text-slate-900 flex">
      {/* Sidebar Navigation */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        isMobileOpen={isMobileMenuOpen}
        setIsMobileOpen={setIsMobileMenuOpen}
        identity={identity}
        departmentName={departmentName}
        report={sidebarReport}
        profileLoading={profileLoading}
        profileError={profileError}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-60 min-w-0">
        {/* Top Navbar */}
        <TopNavbar
          onMenuClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          currentTab={currentTab}
          identity={identity}
          profileLoading={profileLoading}
          profileError={profileError}
          onQuickAction={() => setCurrentTab('payroll')}
        />
        {/* Main View Router / Switcher */}
        <main className="paywise-page flex-1 p-4 lg:p-8 space-y-6">
          {currentTab === 'dashboard' && (
            <section className="paywise-hero relative flex items-center justify-between gap-6">
              <div className="paywise-hero-copy relative z-10">
                <p className="paywise-eyebrow">Workforce overview <span aria-hidden="true">/</span> Live reports</p>
                <h2 className="mt-2 text-3xl sm:text-[2.15rem] font-semibold tracking-tight text-slate-900">Workforce and payroll overview</h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">Current summaries from the records available to your account.</p>
                <div className="paywise-hero-meta mt-5 flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="paywise-period-pill"><span className="paywise-period-dot" aria-hidden="true"></span>Monthly payroll cycle</span>
                  <span className="paywise-demo-pill">Live backend data</span>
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
              <ReportsDashboard />

              {/* HR Quick Actions Bar */}
              {identity?.can_manage && <QuickActions
                onRunPayroll={() => setCurrentTab('payroll')}
                onAddEmployee={() => setCurrentTab('employees')}
              />}

              {/* Recent Disbursals Table */}
              <RecentPayrollTable onViewPayroll={() => setCurrentTab('payroll')} />
            </>
          ) : currentTab === 'employees' ? (
            <EmployeeManagement />
          ) : currentTab === 'appraisals' ? (
            <AppraisalManagement />
          ) : currentTab === 'salaries' ? (
            <SalaryComponentManagement />
          ) : currentTab === 'salary-history' ? (
            <SalaryHistoryManagement identity={identity} />
          ) : currentTab === 'attendance' ? (
            <AttendanceManagement />
          ) : currentTab === 'leaves' ? (
            <LeaveManagement />
          ) : currentTab === 'payroll' ? (
            <PayrollManagement />
          ) : currentTab === 'payslips' ? (
            <Payslips />
          ) : currentTab === 'reports' ? (
            <ReportsAnalytics />
          ) : (
            /* Sub-Page Placeholders for planned features */
            <div className="p-10 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 mx-auto flex items-center justify-center">
                <Coins className="w-7 h-7" />
              </div>
              <div className="max-w-md mx-auto space-y-2">
                <h2 className="text-xl font-bold text-white capitalize">
                  {currentTab} Module Planned
                </h2>
                <p className="text-xs text-slate-400">
                  This section will be wired to the Django REST Framework endpoints once models and migrations are applied by Kshitij.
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
        title={selectedEmployee ? `Employee Payslip ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â ${selectedEmployee.name}` : ''}
      >
        {selectedEmployee && (
          <div className="space-y-4 text-xs">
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
                  <span>{selectedEmployee.base}</span>
                </div>
                <div className="flex justify-between text-cyan-400">
                  <span>House Rent & Travel Allowance</span>
                  <span>+{selectedEmployee.allowance}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-slate-200">Statutory Deductions</h4>
              <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-800 space-y-1.5 font-mono">
                <div className="flex justify-between text-rose-400">
                  <span>Income Tax & Provident Fund</span>
                  <span>-{selectedEmployee.deductions}</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/40 flex items-center justify-between font-mono">
              <span className="font-bold text-indigo-200 text-sm">Net Pay Payable</span>
              <span className="font-bold text-white text-lg">{selectedEmployee.net}</span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setSelectedEmployee(null)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Close
              </button>
              <button
                onClick={() => {
                  alert(`Downloading Payslip PDF for ${selectedEmployee.name}`);
                  setSelectedEmployee(null);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PDF</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Run Monthly Payroll Batch */}
      <Modal
        isOpen={isRunPayrollOpen}
        onClose={() => setIsRunPayrollOpen(false)}
        title="Execute Monthly Payroll Run (October 2026)"
      >
        <div className="space-y-4 text-xs">
          {isPayrollSuccess ? (
            <div className="py-6 text-center space-y-3">
              <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto animate-bounce" />
              <p className="font-bold text-white text-sm">Payroll Batch Calculated!</p>
              <p className="text-slate-400 text-xs">
                Disbursement schedule recorded for 128 employees.
              </p>
            </div>
          ) : (
            <>
              <p className="text-slate-300">
                You are preparing to run payroll for <strong>October 2026</strong>. This will compute total base salaries, attendance deductions, and statutory taxes.
              </p>

              <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/60 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Employees Included:</span>
                  <span className="font-bold text-white">128</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Estimated Total Gross:</span>
                  <span className="font-mono font-bold text-white">$123,950</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Estimated Tax Deductions:</span>
                  <span className="font-mono font-bold text-rose-400">-$18,200</span>
                </div>
                <div className="border-t border-slate-700 pt-1 flex justify-between font-bold text-indigo-300">
                  <span>Net Disbursal:</span>
                  <span className="font-mono text-white text-sm">$102,450</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setIsRunPayrollOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={handleProcessPayroll}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/30"
                >
                  Confirm & Calculate Batch
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}



