import React from 'react';
import {
  FileSpreadsheet,
  UserPlus,
  CalendarCheck,
  CalendarOff,
  ArrowRight
} from 'lucide-react';

export default function QuickActions({ onRunPayroll, onAddEmployee, onAttendance, onLeaves }) {
  const actions = [
    {
      title: 'Payroll Records',
      desc: 'View stored payroll snapshots and workflow status',
      icon: FileSpreadsheet,
      tone: 'bronze',
      action: onRunPayroll,
      buttonText: 'Open Records',
    },
    {
      title: 'Employee Directory',
      desc: 'View employee profiles and add a profile',
      icon: UserPlus,
      tone: 'olive',
      action: onAddEmployee,
      buttonText: 'Open Directory',
    },
    {
      title: 'Attendance Records',
      desc: 'Review attendance records from the backend',
      icon: CalendarCheck,
      tone: 'terracotta',
      action: onAttendance,
      buttonText: 'Open Attendance',
    },
    {
      title: 'Leave Requests',
      desc: 'View requests and review them when authorized',
      icon: CalendarOff,
      tone: 'ink',
      action: onLeaves,
      buttonText: 'Open Requests',
    },
  ];

  return (
    <div className="paywise-action-panel p-5 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
      <div className="mb-4">
        <h2 className="text-base font-bold text-white tracking-tight">
          HR Quick Actions & Workflows
        </h2>
        <p className="text-xs text-slate-400">
          Shortcuts to live employee and payroll records
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {actions.map((act, idx) => {
          const Icon = act.icon;
          return (
            <div
              key={idx}
              className="paywise-action-card p-4 rounded-xl bg-slate-800/40 border border-slate-700/60 hover:border-slate-600 transition-all flex flex-col justify-between group"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div data-tone={act.tone}
                    className="paywise-action-icon p-2.5 rounded-lg text-white">
                    <Icon className="w-4 h-4 stroke-[2.2]" />
                  </div>
                </div>
                <h3 className="text-xs font-bold text-slate-200 group-hover:text-white">
                  {act.title}
                </h3>
                <p className="text-[11px] text-slate-400 leading-snug">
                  {act.desc}
                </p>
              </div>

              <button
                onClick={act.action}
                className="mt-4 w-full py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700 transition-colors"
              >
                <span>{act.buttonText}</span>
                <ArrowRight className="w-3.5 h-3.5 text-indigo-400 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
