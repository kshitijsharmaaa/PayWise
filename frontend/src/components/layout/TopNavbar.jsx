import React from 'react';
import {
  Menu,
  Search,
  Bell,
  LogOut,
  KeyRound,
  Plus
} from 'lucide-react';

export default function TopNavbar({ onMenuClick, currentTab, onQuickAction, identity, profileLoading, profileError, onLogout, onChangePassword }) {
  const profile = identity?.profile;
  const user = identity?.user || {};
  const name = [profile?.first_name || user.first_name, profile?.last_name || user.last_name].filter(Boolean).join(' ').trim()
    || user.username || (profileLoading ? 'Loading profile…' : profileError ? 'Profile unavailable' : 'Signed-in account');
  const role = profileLoading ? 'Loading' : identity?.can_manage ? 'HR / Administrator' : profile ? 'Employee' : 'Account';
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
  const getTabTitle = (tab) => {
    const titles = {
      dashboard: 'Dashboard',
      employees: identity?.can_manage ? 'Employee Directory & Profiles' : 'My Profile',
      'salary-history': 'Salary History',
      appraisals: 'Appraisals & Hikes',
      departments: 'Department & Cost Centers',
      attendance: 'Attendance & Clock-in Records',
      leaves: 'Leave Balances & Approvals',
      salaries: 'Salary Grades & Compensation Slabs',
      payroll: 'Monthly Payroll Processing Run',
      payslips: 'Payslip Generation & Archive',
      reports: 'Reports & Analytics',
      settings: 'Portal Settings & Permissions',
    };
    return titles[tab] || 'Dashboard';
  };

  return (
    <header className="paywise-topbar sticky top-0 z-30 grid bg-slate-900/80 backdrop-blur-md border-b border-slate-800">
      {/* Left side: Hamburger + Page Title */}
      <div className="paywise-topbar__identity flex items-center gap-4 min-w-0">
        <button
          onClick={onMenuClick}
          className="p-2 text-slate-400 rounded-lg hover:text-white hover:bg-slate-800 lg:hidden focus:outline-none"
          aria-label="Toggle Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="paywise-topbar__copy min-w-0">
          <div className="paywise-topbar__title-row flex items-center gap-2 min-w-0">
            <h1 className="paywise-topbar__title text-base lg:text-lg font-semibold text-white tracking-tight min-w-0">
              {getTabTitle(currentTab)}
            </h1>
          </div>
          <p className="paywise-topbar__subtitle text-[11px] text-slate-400">PayWise - Payroll and employee operations</p>
        </div>
      </div>

      {/* Right side controls */}
      <div className="paywise-topbar__actions flex items-center gap-3 min-w-0">
        {/* Search Bar */}
        <div className="paywise-topbar__search relative hidden md:block w-48 lg:w-64 min-w-0">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search employees, ID, payslips..."
            className="paywise-topbar__search-input w-full min-w-0 pl-9 pr-3 py-1.5 text-xs bg-slate-800/80 border border-slate-700/80 rounded-lg text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500"
          />
        </div>

        {/* Notifications */}
        <button
          className="paywise-topbar__notification relative p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
          title="System Notifications"
          aria-label="System notifications"
        >
          <Bell className="w-4 h-4" />
        </button>

        {/* Primary CTA: Process Payroll */}
        {identity?.can_manage && <button
          onClick={onQuickAction}
          aria-label="Quick run payroll" title="Quick run payroll" className="paywise-topbar__action hidden sm:flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 transition-all active:scale-[0.98]"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Quick Run Payroll</span>
        </button>}

        {identity && <button onClick={onChangePassword} aria-label="Change password" title="Change password"
          className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
          <KeyRound className="h-4 w-4" />
        </button>}
        <button onClick={onLogout} aria-label="Sign out" title="Sign out"
          className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
          <LogOut className="h-4 w-4" />
        </button>

        {/* Profile Card */}
        <div className="paywise-topbar__profile flex items-center gap-2 pl-2 border-l border-slate-800 shrink-0">
          <div className="paywise-avatar w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold ring-2 ring-slate-800">
            {initials}
          </div>
          <div className="hidden lg:block text-left">
            <p className="max-w-32 truncate text-xs font-semibold text-slate-200 leading-tight">{name}</p>
            <p className="text-[10px] text-indigo-400 font-medium">{role}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
