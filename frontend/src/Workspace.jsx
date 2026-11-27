import { useEffect, useState } from 'react';
import Sidebar from './components/layout/Sidebar';
import TopNavbar from './components/layout/TopNavbar';
import RecentPayrollTable from './components/dashboard/RecentPayrollTableApi';
import ReportsDashboard from './components/dashboard/ReportsDashboard';
import QuickActions from './components/dashboard/QuickActions';
import { sidebarNavigation } from './components/layout/sidebarModel';
import DepartmentManagement from './components/dashboard/DepartmentManagement';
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

import { Coins } from 'lucide-react';


export default function Workspace({ onLogout, onChangePassword }) {
  const [ledgerDate] = useState(() => new Date());
  const [requestedTab, setRequestedTab] = useState('dashboard');
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [identity, setIdentity] = useState(null);
  const [departmentName, setDepartmentName] = useState('');
  const [sidebarReport, setSidebarReport] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const allowedTabs = sidebarNavigation(identity?.can_manage === true)
    .flatMap(({ items }) => items.map(({ id }) => id));
  const currentTab = allowedTabs.includes(requestedTab) ? requestedTab : 'dashboard';
  const setCurrentTab = (tab) => {
    if (allowedTabs.includes(tab)) setRequestedTab(tab);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const currentIdentity = await employeeService.me();
        if (!active) return;
        setIdentity(currentIdentity);
        setProfileError('');
        setProfileLoading(false);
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
  }, [profileAttempt]);

  const retryProfile = () => {
    setProfileError('');
    setProfileLoading(true);
    setProfileAttempt((attempt) => attempt + 1);
  };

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
          onLogout={onLogout}
          onChangePassword={onChangePassword}
          onNavigate={setCurrentTab}
          onQuickAction={() => setCurrentTab('payroll')}
        />
        {/* Main View Router / Switcher */}
        <main className="paywise-page flex-1 p-4 lg:p-8 space-y-6">
          {!identity && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm">
              {profileLoading ? <p role="status">Loading your workspace…</p> : (
                <>
                  <p role="alert">{profileError}</p>
                  <button onClick={retryProfile} className="mt-2 text-indigo-700 underline">Retry</button>
                </>
              )}
            </section>
          )}
          {identity && currentTab === 'dashboard' && (
            <section className="paywise-hero relative flex items-center justify-between gap-6">
              <div className="paywise-hero-copy relative z-10">
                <p className="paywise-eyebrow">Workforce overview <span aria-hidden="true">/</span> Live reports</p>
                <h2 className="mt-2 text-3xl sm:text-[2.15rem] font-semibold tracking-tight text-slate-900">{identity.can_manage ? 'Workforce and payroll overview' : 'My workforce and payroll overview'}</h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">{identity.can_manage ? 'Current summaries from the records available to your account.' : 'Review your attendance, leave, salary history, and payslips.'}</p>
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
                  <div className="paywise-ledger-footer"><span>{ledgerDate.toLocaleString('en-IN', { month: 'short' }).toUpperCase()}</span><span>{ledgerDate.getFullYear()}</span><span className="paywise-ledger-stamp">MONTHLY</span></div>
                </div>
                <span className="paywise-hero-spark paywise-hero-spark--one"></span>
                <span className="paywise-hero-spark paywise-hero-spark--two"></span>
              </div>
            </section>
          )}
          {!identity ? null : currentTab === 'dashboard' ? (
            <>
              {!identity.can_manage && <nav aria-label="Employee shortcuts" className="flex flex-wrap gap-3">
                {[
                  ['employees', 'My Profile'],
                  ['attendance', 'My Attendance'],
                  ['leaves', 'My Leave'],
                  ['salary-history', 'My Salary History'],
                  ['payslips', 'My Payslips'],
                ].map(([id, label]) => (
                  <button key={id} onClick={() => setCurrentTab(id)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50">
                    {label}
                  </button>
                ))}
              </nav>}
              <ReportsDashboard identity={identity} />

              {/* HR Quick Actions Bar */}
              {identity?.can_manage && <QuickActions
                onRunPayroll={() => setCurrentTab('payroll')}
                onAddEmployee={() => setCurrentTab('employees')}
                onOpenPayslips={() => setCurrentTab('payslips')}
                onOpenAttendance={() => setCurrentTab('attendance')}
              />}

              {/* Recent Disbursals Table */}
              <RecentPayrollTable onViewPayroll={() => setCurrentTab('payroll')} />
            </>
          ) : currentTab === 'employees' ? (
            <EmployeeManagement />
          ) : currentTab === 'departments' ? (
            <DepartmentManagement />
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
            <div className="p-10 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 mx-auto flex items-center justify-center">
                <Coins className="w-7 h-7" />
              </div>
              <div className="max-w-md mx-auto space-y-2">
                <h2 className="text-xl font-bold text-white capitalize">
                  Account Settings
                </h2>
                <p className="text-xs text-slate-400">
                  Manage your PayWise password.
                </p>
                <div className="pt-2">
                  <button
                    onClick={onChangePassword}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    Change password
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

    </div>
  );
}
