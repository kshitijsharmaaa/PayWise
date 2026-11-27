import {
  PlayCircle,
  UserPlus,
  FileDown,
  CalendarCheck,
  ArrowRight
} from 'lucide-react';

export default function QuickActions({ onRunPayroll, onAddEmployee, onOpenPayslips, onOpenAttendance }) {
  const actions = [
    {
      title: 'Run Payroll',
      desc: 'Create and process payroll records for a selected period',
      icon: PlayCircle,
      tone: 'bronze',
      action: onRunPayroll,
      buttonText: 'Process Run',
    },
    {
      title: 'Onboard Employee',
      desc: 'Add employee profile, department & assign salary grade',
      icon: UserPlus,
      tone: 'olive',
      action: onAddEmployee,
      buttonText: 'Open Employees',
    },
    {
      title: 'Print Payslips',
      desc: 'Open an approved or paid payslip and save it as a PDF',
      icon: FileDown,
      tone: 'terracotta',
      action: onOpenPayslips,
      buttonText: 'Open Payslips',
    },
    {
      title: 'Review Attendance',
      desc: 'View and update attendance records',
      icon: CalendarCheck,
      tone: 'ink',
      action: onOpenAttendance,
      buttonText: 'Open Attendance',
    },
  ];

  return (
    <div className="paywise-action-panel p-5 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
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
