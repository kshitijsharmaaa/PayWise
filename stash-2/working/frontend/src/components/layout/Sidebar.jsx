import React from 'react';
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarCheck,
  CalendarOff,
  Coins,
  FileSpreadsheet,
  ReceiptText,
  BarChart3,
  Settings,
  ShieldCheck,
  ChevronRight,
  Sparkles,
  ServerOff,
  Server,
  LoaderCircle
} from 'lucide-react';
import Badge from '../common/Badge';

export default function Sidebar({ currentTab, setCurrentTab, isMobileOpen, setIsMobileOpen, employeeCount, apiStatus }) {
  const ApiStatusIcon = apiStatus === 'online' ? Server : apiStatus === 'checking' ? LoaderCircle : ServerOff;
  const apiStatusLabel = apiStatus === 'online' ? 'Connected' : apiStatus === 'checking' ? 'Checking API' : 'Offline';
  const navGroups = [
    {
      group: 'Overview',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: 'Live' },
      ],
    },
    {
      group: 'Organization',
      items: [
        { id: 'employees', label: 'Employees', icon: Users, count: employeeCount },
        { id: 'departments', label: 'Departments', icon: Building2 },
      ],
    },
    {
      group: 'Time & Attendance',
      items: [
        { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
        { id: 'leaves', label: 'Leave Requests', icon: CalendarOff },
      ],
    },
    {
      group: 'Payroll & Compensation',
      items: [
        { id: 'salaries', label: 'Salary Structures', icon: Coins },
        { id: 'payroll', label: 'Payroll Processing', icon: FileSpreadsheet, badge: 'Oct 2026', badgeVariant: 'primary' },
        { id: 'payslips', label: 'Employee Payslips', icon: ReceiptText },
      ],
    },
    {
      group: 'Intelligence & Config',
      items: [
        { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
        { id: 'settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`paywise-sidebar fixed top-0 bottom-0 left-0 z-50 w-60 flex flex-col bg-slate-900/95 border-r border-slate-800 backdrop-blur-xl transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand header */}
        <div className="flex items-center justify-between h-16 px-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="paywise-brand-mark flex items-center justify-center w-10 h-10 rounded-xl bg-[#b58b63] text-white">
              <Coins className="w-5 h-5 text-white stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight text-white">PayWise</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  v0.1
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium">Payroll & Salary Tracking</p>
            </div>
          </div>
        </div>

        {/* Role indicator pill */}
        <div className="px-4 pt-4 pb-2">
          <div className="p-2.5 rounded-xl bg-slate-800/50 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
              <span className="text-xs font-semibold text-slate-300">Admin / HR View</span>
            </div>
            <Badge variant="primary" size="xs">
              <ShieldCheck className="w-3 h-3 mr-1 inline" /> Full Access
            </Badge>
          </div>
        </div>

        {/* Navigation list */}
        <div className="flex-1 px-3 py-3 overflow-y-auto space-y-5">
          {navGroups.map((group, idx) => (
            <div key={idx}>
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                {group.group}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setCurrentTab(item.id);
                        setIsMobileOpen(false);
                      }}
                      data-active={isActive}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-all group ${
                        isActive
                          ? 'bg-gradient-to-r from-indigo-600/90 to-indigo-700/80 text-white shadow-md shadow-indigo-600/20 font-semibold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon
                          className={`w-4 h-4 transition-colors ${
                            isActive ? 'text-white' : 'text-slate-400 group-hover:text-indigo-400'
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>

                      {item.badge && (
                        <Badge
                          variant={isActive ? 'neutral' : item.badgeVariant || 'info'}
                          size="xs"
                          className={isActive ? 'bg-white/20 text-white border-transparent' : ''}
                        >
                          {item.badge}
                        </Badge>
                      )}

                      {item.count != null && (
                        <span className="text-[11px] text-slate-500 font-mono">
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Workspace Status Info */}
        <div className="p-3 border-t border-slate-800 bg-slate-900/60">
          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-300">Backend Status</span>
              <span className={`flex items-center gap-1 text-[10px] ${apiStatus === 'online' ? 'text-emerald-400' : apiStatus === 'checking' ? 'text-amber-300' : 'text-rose-400'}`}>
                <ApiStatusIcon className={`w-3 h-3 ${apiStatus === 'checking' ? 'animate-spin' : ''}`} /> {apiStatusLabel}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 leading-relaxed">
              Kshitij (Backend) & Palak (Frontend)
            </p>
            <div className="pt-1 flex items-center justify-between text-[10px] text-slate-500 border-t border-slate-800/60">
              <span>Frontend: Ready</span>
              <span>API: {apiStatusLabel}</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
