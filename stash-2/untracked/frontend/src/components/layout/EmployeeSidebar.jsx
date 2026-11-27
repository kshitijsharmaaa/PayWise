import {
  CalendarCheck,
  CalendarDays,
  CircleUserRound,
  Coins,
  LayoutDashboard,
  LogOut,
  ReceiptText,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';

const navigation = [
  { id: 'my-dashboard', label: 'My Dashboard', icon: LayoutDashboard },
  { id: 'my-attendance', label: 'My Attendance', icon: CalendarCheck },
  { id: 'my-leave', label: 'My Leave', icon: CalendarDays },
  { id: 'my-salary', label: 'My Salary', icon: Coins },
  { id: 'my-payslips', label: 'My Payslips', icon: ReceiptText },
  { id: 'my-profile', label: 'My Profile', icon: CircleUserRound },
];

export default function EmployeeSidebar({
  currentTab,
  setCurrentTab,
  isMobileOpen,
  setIsMobileOpen,
  onChangePassword,
  onLogout,
}) {
  return (
    <>
      {isMobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}
      <aside className={`paywise-sidebar fixed top-0 bottom-0 left-0 z-50 flex w-60 flex-col border-r border-slate-800 bg-slate-900/95 backdrop-blur-xl transition-transform duration-300 ease-in-out lg:translate-x-0 ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-16 items-center gap-3 border-b border-slate-800/80 px-5">
          <div className="paywise-brand-mark flex h-10 w-10 items-center justify-center rounded-xl bg-[#b58b63] text-white">
            <Coins className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="font-bold text-lg tracking-tight text-white">PayWise</span>
            <p className="text-[11px] font-medium text-slate-400">Employee workspace</p>
          </div>
        </div>

        <div className="px-4 pb-2 pt-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-800/50 p-2.5">
            <span className="flex items-center gap-2.5 text-xs font-semibold text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Employee View
            </span>
            <span className="inline-flex items-center rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[10px] text-indigo-300">
              <ShieldCheck className="mr-1 h-3 w-3" /> Personal
            </span>
          </div>
        </div>

        <nav aria-label="Employee navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              data-active={currentTab === id}
              onClick={() => { setCurrentTab(id); setIsMobileOpen(false); }}
              className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-all ${currentTab === id ? 'bg-gradient-to-r from-indigo-600/90 to-indigo-700/80 font-semibold text-white shadow-md' : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'}`}
            >
              <Icon className={`h-4 w-4 ${currentTab === id ? 'text-white' : 'text-slate-400 group-hover:text-indigo-400'}`} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="space-y-1 border-t border-slate-800 p-3">
          <button type="button" onClick={() => { setIsMobileOpen(false); onChangePassword(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-100">
            <KeyRound className="h-4 w-4" /> Change Password
          </button>
          <button type="button" onClick={onLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-100">
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </aside>
    </>
  );
}
