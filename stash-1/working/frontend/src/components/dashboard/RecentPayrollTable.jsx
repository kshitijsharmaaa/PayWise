import React, { useState } from 'react';
import { Eye, Download, Search, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import Badge from '../common/Badge';
import { formatINR } from '../../utils/currency';

const mockEmployees = [
  {
    id: 'PW-1001',
    name: 'Aarav Sharma',
    avatar: 'AS',
    role: 'Lead Backend Engineer',
    department: 'Engineering',
    base: 7500,
    allowance: 1200,
    deductions: 950,
    net: 7750,
    status: 'Paid',
    statusVariant: 'success',
    paidDate: '24 Oct 2026',
  },
  {
    id: 'PW-1002',
    name: 'Sneha Patel',
    avatar: 'SP',
    role: 'Senior Product Designer',
    department: 'Product & Design',
    base: 6800,
    allowance: 850,
    deductions: 800,
    net: 6850,
    status: 'Paid',
    statusVariant: 'success',
    paidDate: '24 Oct 2026',
  },
  {
    id: 'PW-1003',
    name: 'Rohan Verma',
    avatar: 'RV',
    role: 'DevOps & Cloud Architect',
    department: 'Engineering',
    base: 8200,
    allowance: 1400,
    deductions: 1100,
    net: 8500,
    status: 'Processing',
    statusVariant: 'info',
    paidDate: 'Pending Bank Sync',
  },
  {
    id: 'PW-1004',
    name: 'Ananya Iyer',
    avatar: 'AI',
    role: 'HR Specialist',
    department: 'HR & People',
    base: 5200,
    allowance: 600,
    deductions: 650,
    net: 5150,
    status: 'Paid',
    statusVariant: 'success',
    paidDate: '24 Oct 2026',
  },
  {
    id: 'PW-1005',
    name: 'Vikram Joshi',
    avatar: 'VJ',
    role: 'Enterprise Account Executive',
    department: 'Sales & Growth',
    base: 6000,
    allowance: 2100,
    deductions: 890,
    net: 7210,
    status: 'Pending',
    statusVariant: 'warning',
    paidDate: 'Awaiting Approval',
  },
];

export default function RecentPayrollTable({ onSelectEmployee }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const filtered = mockEmployees.filter((emp) => {
    const matchesFilter =
      filter === 'all' || emp.status.toLowerCase() === filter.toLowerCase();
    const matchesQuery =
      emp.name.toLowerCase().includes(query.toLowerCase()) ||
      emp.id.toLowerCase().includes(query.toLowerCase()) ||
      emp.department.toLowerCase().includes(query.toLowerCase());
    return matchesFilter && matchesQuery;
  });

  return (
    <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-base font-bold text-white tracking-tight">
            Sample Salary Disbursals (October 2026)
          </h2>
          <p className="text-xs text-slate-400">
            Illustrative demo data, not verified payroll or bank disbursement records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status filters */}
          <div className="flex p-0.5 rounded-lg bg-slate-800/80 border border-slate-700/80 text-xs">
            {['all', 'paid', 'processing', 'pending'].map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-3 py-1 rounded-md font-medium capitalize transition-all ${
                  filter === s
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Quick table search */}
          <div className="relative">
            <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter names or IDs..."
              className="pl-8 pr-3 py-1 text-xs bg-slate-800 border border-slate-700 rounded-lg text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Table responsive container */}
      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-800/50 text-slate-400 font-semibold uppercase tracking-wider text-[11px] border-b border-slate-800">
            <tr>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Department & Role</th>
              <th className="py-3 px-4">Base Pay</th>
              <th className="py-3 px-4">Allowances</th>
              <th className="py-3 px-4">Deductions</th>
              <th className="py-3 px-4">Net Salary</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filtered.map((emp) => (
              <tr
                key={emp.id}
                className="hover:bg-slate-800/30 transition-colors group"
              >
                {/* Employee info */}
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-bold flex items-center justify-center text-xs">
                      {emp.avatar}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-200 group-hover:text-white">
                        {emp.name}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">{emp.id}</p>
                    </div>
                  </div>
                </td>

                {/* Dept & role */}
                <td className="py-3 px-4">
                  <p className="font-medium text-slate-300">{emp.department}</p>
                  <p className="text-[11px] text-slate-400">{emp.role}</p>
                </td>

                {/* Base pay */}
                <td className="py-3 px-4 font-mono text-slate-300 font-medium">
                  {formatINR(emp.base)}
                </td>

                {/* Allowances */}
                <td className="py-3 px-4 font-mono text-cyan-400 font-medium">
                  +{formatINR(emp.allowance)}
                </td>

                {/* Deductions */}
                <td className="py-3 px-4 font-mono text-rose-400 font-medium">
                  − {formatINR(emp.deductions)}
                </td>

                {/* Net Salary */}
                <td className="py-3 px-4 font-mono font-bold text-white text-sm">
                  {formatINR(emp.net)}
                </td>

                {/* Status */}
                <td className="py-3 px-4">
                  <Badge variant={emp.statusVariant} size="xs">
                    {emp.status === 'Paid' && <CheckCircle2 className="w-3 h-3 mr-1 inline" />}
                    {emp.status === 'Processing' && <Clock className="w-3 h-3 mr-1 inline animate-spin" />}
                    {emp.status === 'Pending' && <AlertCircle className="w-3 h-3 mr-1 inline" />}
                    {emp.status}
                  </Badge>
                  <span className="block text-[10px] text-slate-400 mt-0.5">
                    {emp.paidDate}
                  </span>
                </td>

                {/* Actions */}
                <td className="py-3 px-4 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      onClick={() => onSelectEmployee && onSelectEmployee(emp)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      title="View Payslip Preview"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      disabled
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      title="PDF export is not connected for sample records"
                      aria-label="PDF export unavailable for sample records"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
