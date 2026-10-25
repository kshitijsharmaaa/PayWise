import React from 'react';
import {
  PlayCircle,
  UserPlus,
  FileDown,
  Calculator,
  CalendarCheck,
  ShieldAlert,
  ArrowRight
} from 'lucide-react';

export default function QuickActions({ onRunPayroll, onAddEmployee }) {
  const actions = [
    {
      title: 'Run October Batch',
      desc: 'Calculate tax, attendance penalties & disburse salary',
      icon: PlayCircle,
      gradient: 'from-indigo-600 to-indigo-700',
      action: onRunPayroll,
      buttonText: 'Process Run',
    },
    {
      title: 'Onboard Employee',
      desc: 'Add employee profile, department & assign salary grade',
      icon: UserPlus,
      gradient: 'from-cyan-600 to-teal-700',
      action: onAddEmployee,
      buttonText: 'New Employee',
    },
    {
      title: 'Export Tax & Payslips',
      desc: 'Download all generated payslips and monthly audit spreadsheets',
      icon: FileDown,
      gradient: 'from-violet-600 to-purple-700',
      action: () => alert('Bulk payslip export will connect to backend API.'),
      buttonText: 'Download ZIP',
    },
    {
      title: 'Attendance Auto-Sync',
      desc: 'Sync biometric clock-ins and unpaid leave deductions',
      icon: CalendarCheck,
      gradient: 'from-emerald-600 to-green-700',
      action: () => alert('Biometric sync scheduled with Django backend.'),
      buttonText: 'Sync Leaves',
    },
  ];

  return (
    <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
      <div className="mb-4">
        <h2 className="text-base font-bold text-white tracking-tight">
          HR Quick Actions & Workflows
        </h2>
        <p className="text-xs text-slate-400">
          Frequently used payroll operations and batch processing tasks
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {actions.map((act, idx) => {
          const Icon = act.icon;
          return (
            <div
              key={idx}
              className="p-4 rounded-xl bg-slate-800/40 border border-slate-700/60 hover:border-slate-600 transition-all flex flex-col justify-between group"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className={`p-2.5 rounded-lg bg-gradient-to-tr ${act.gradient} text-white shadow-md`}>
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
