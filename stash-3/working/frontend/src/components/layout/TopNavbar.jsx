import React from 'react';
import {
  Menu,
  Search,
  Bell,
  Calendar,
  Plus,
  LogOut,
} from 'lucide-react';
import Badge from '../common/Badge';

export default function TopNavbar({ onMenuClick, currentTab, onQuickAction, onLogout }) {
  const getTabTitle = (tab) => {
    const titles = {
      dashboard: 'Executive Dashboard & Payroll Overview',
      employees: 'Employee Directory & Profiles',
      departments: 'Department & Cost Centers',
      attendance: 'Attendance & Clock-in Records',
      leaves: 'Leave Balances & Approvals',
      salaries: 'Salary Grades & Compensation Slabs',
      payroll: 'Monthly Payroll Processing Run',
      payslips: 'Payslip Generation & Archive',
      reports: 'Financial Audits & Analytics Reports',
      settings: 'Portal Settings & Permissions',
    };
    return titles[tab] || 'Dashboard';
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-4 lg:px-8 bg-slate-900/80 backdrop-blur-md border-b border-slate-800">
      {/* Left side: Hamburger + Page Title */}
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="p-2 text-slate-400 rounded-lg hover:text-white hover:bg-slate-800 lg:hidden focus:outline-none"
          aria-label="Toggle Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base lg:text-lg font-bold text-white tracking-tight">
              {getTabTitle(currentTab)}
            </h1>
            <span className="hidden sm:inline-flex">
              <Badge variant="primary" size="xs">
                Oct 2026
              </Badge>
            </span>
          </div>
          <p className="text-[11px] text-slate-400 hidden sm:block">
            PayWise Management Portal • Multi-tier salary & compensation tracking
          </p>
        </div>
      </div>

      {/* Right side controls */}
      <div className="flex items-center gap-3">
        {/* Search Bar */}
        <div className="relative hidden md:block w-48 lg:w-64">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search employee, ID, payslip..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-800/80 border border-slate-700/80 rounded-lg text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500"
          />
        </div>

        {/* Pay Period Dropdown Selector */}
        <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800/70 border border-slate-700/80 text-xs font-medium text-slate-300">
          <Calendar className="w-3.5 h-3.5 text-indigo-400" />
          <span>Pay Period: <strong>01 Oct – 31 Oct 2026</strong></span>
        </div>

        {/* Notifications */}
        <button
          className="relative p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          title="System Notifications"
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-500 ring-2 ring-slate-900" />
        </button>

        {/* Primary CTA: Process Payroll */}
        <button
          onClick={onQuickAction}
          className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 transition-all active:scale-[0.98]"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Quick Run Payroll</span>
        </button>

        {/* Profile Card */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold ring-2 ring-slate-800">
            HR
          </div>
          <div className="hidden lg:block text-left">
            <p className="text-xs font-semibold text-slate-200 leading-tight">Palak S.</p>
            <p className="text-[10px] text-indigo-400 font-medium">HR Administrator</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          title="Log out"
          aria-label="Log out of PayWise"
          className="flex items-center gap-2 rounded-lg border border-slate-700/80 px-2.5 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Log out</span>
        </button>
      </div>
    </header>
  );
}
