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
  TrendingUp,
  History,
} from 'lucide-react';
import Badge from '../common/Badge';
import { buildSidebarModel } from './sidebarModel';

const icons = {
  dashboard: LayoutDashboard,
  employees: Users,
  departments: Building2,
  attendance: CalendarCheck,
  leaves: CalendarOff,
  salaries: Coins,
  'salary-history': History,
  appraisals: TrendingUp,
  payroll: FileSpreadsheet,
  payslips: ReceiptText,
  reports: BarChart3,
  settings: Settings,
};

export default function Sidebar({ currentTab, setCurrentTab, isMobileOpen, setIsMobileOpen, identity, departmentName, report, profileLoading, profileError }) {
  const model = buildSidebarModel({ identity, departmentName, report, loading: profileLoading, error: profileError });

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

        {/* Signed-in user information */}
        <div className="px-4 pt-4 pb-2">
          <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-800">
            <p className="truncate text-xs font-semibold text-slate-100" title={model.name}>{model.name}</p>
            <p className="mt-1 text-[11px] font-medium text-indigo-300">{model.role}</p>
            {model.employeeId && <p className="mt-2 truncate text-[10px] text-slate-400">ID · {model.employeeId}</p>}
            {model.department && <p className="mt-1 truncate text-[10px] text-slate-400">{model.department}</p>}
          </div>
        </div>

        {/* Navigation list */}
        <div className="flex-1 px-3 py-3 overflow-y-auto space-y-5">
          {model.groups.map((group) => (
            <div key={group.group}>
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                {group.group}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = icons[item.id];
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

                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

      </aside>
    </>
  );
}
