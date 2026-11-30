import React, { useState } from 'react';
import Login from './components/Login';
import { useEffect } from 'react';
import ResetPassword from './components/ResetPassword';
import Sidebar from './components/layout/Sidebar';
import TopNavbar from './components/layout/TopNavbar';
import RecentPayrollTable from './components/dashboard/RecentPayrollTableApi';
import ReportsDashboard from './components/dashboard/ReportsDashboard';
import QuickActions from './components/dashboard/QuickActions';
import EmployeeManagement from './components/dashboard/EmployeeManagementApi';
import OrganizationManagement from './components/dashboard/OrganizationManagement';
import AppraisalManagement from './components/dashboard/AppraisalManagement';
import SalaryComponentManagement from './components/dashboard/SalaryComponentManagement';
import SalaryHistoryManagement from './components/dashboard/SalaryHistoryManagement';

import AttendanceManagement from './components/dashboard/AttendanceManagementApi';
import LeaveManagement from './components/dashboard/LeaveManagement';
import PayrollManagement from './components/dashboard/PayrollManagementApi';
import Payslips from './components/dashboard/PayslipsApi';
import ReportsAnalytics from './components/dashboard/ReportsAnalyticsApi';
import SettingsManagement from './components/dashboard/SettingsManagement';
import { departmentService, employeeService } from './services/organizationApi';
import { reportService } from './services/reportApi';
import { authService } from './services/authService';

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

  const handleLogout = async () => {
    try { await authService.logout(); } catch { /* Local credentials are cleared even when the server is unreachable. */ }
    setIsAuthenticated(false);
  };
  const handleSessionExpired = () => {
    localStorage.removeItem('paywise_access_token');
    localStorage.removeItem('paywise_refresh_token');
    setIsAuthenticated(false);
  };

  useEffect(() => {
    window.addEventListener('paywise:session-expired', handleSessionExpired);
    return () => window.removeEventListener('paywise:session-expired', handleSessionExpired);
  }, []);


  const [currentTab, setCurrentTab] = useState('dashboard');
  const [identity, setIdentity] = useState(null);
  const [departmentName, setDepartmentName] = useState('');
  const [sidebarReport, setSidebarReport] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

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
          onLogout={handleLogout}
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
          ) : currentTab === 'departments' ? (
            <OrganizationManagement />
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
          ) : currentTab === 'settings' ? (
            <SettingsManagement />
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <h2 className="text-xl font-semibold text-slate-900">Page unavailable</h2>
              <p className="mt-2 text-sm text-slate-500">Choose a section from the navigation to continue.</p>
            </section>
          )}
        </main>
      </div>

    </div>
  );
}



