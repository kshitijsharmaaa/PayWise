import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';
import { Filter } from 'lucide-react';
import { formatINR, formatINRCompact } from '../../utils/currency';

const mockMonthlyPayrollData = [
  { month: 'May 26', netPay: 82000, deductions: 14200, allowances: 16500 },
  { month: 'Jun 26', netPay: 85500, deductions: 15100, allowances: 17200 },
  { month: 'Jul 26', netPay: 89000, deductions: 15800, allowances: 18400 },
  { month: 'Aug 26', netPay: 93400, deductions: 16300, allowances: 19100 },
  { month: 'Sep 26', netPay: 96800, deductions: 17000, allowances: 19900 },
  { month: 'Oct 26', netPay: 102450, deductions: 18200, allowances: 21500 },
];

export default function PayrollSummaryChart() {
  const [viewType, setViewType] = useState('stacked');

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xl backdrop-blur-md text-xs">
            <p className="font-bold text-slate-900 mb-2">{label} Breakdown</p>
          {payload.map((entry, index) => (
            <div key={`item-${index}`} className="flex items-center justify-between gap-4 py-0.5">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span
                  className="w-2.5 h-2.5 rounded-sm"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}:
              </span>
              <span className="font-mono font-semibold text-slate-900">
                {formatINR(entry.value)}
              </span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="paywise-chart-panel p-5 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-sm lg:text-base font-bold text-white tracking-tight">
            Payroll Expenditure Trend
          </h2>
          <p className="text-xs text-slate-400">
            Sample 6-month breakdown of net salary, allowances & deductions
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewType(viewType === 'stacked' ? 'grouped' : 'stacked')}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Mode: {viewType === 'stacked' ? 'Stacked' : 'Grouped'}</span>
          </button>
        </div>
      </div>

      <div className="h-64 sm:h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={mockMonthlyPayrollData}
            margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e9e6ed" opacity={0.5} vertical={false} />
            <XAxis
              dataKey="month"
              stroke="#898592"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#e5ded1' }}
            />
            <YAxis
              stroke="#898592"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#e5ded1' }}
            tickFormatter={formatINRCompact}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend
              wrapperStyle={{ paddingTop: '12px', fontSize: '11px', color: '#777166' }}
              iconType="circle"
            />
            <Bar isAnimationActive animationDuration={650} animationEasing="ease-out"
              dataKey="netPay"
              name="Net Disbursed Pay"
              fill="#8d7154"
              stackId={viewType === 'stacked' ? 'a' : undefined}
              radius={viewType === 'stacked' ? [0, 0, 0, 0] : [4, 4, 0, 0]}
            />
            <Bar isAnimationActive animationDuration={650} animationEasing="ease-out"
              dataKey="allowances"
              name="Allowances & Bonus"
              fill="#a4a18d"
              stackId={viewType === 'stacked' ? 'a' : undefined}
              radius={viewType === 'stacked' ? [0, 0, 0, 0] : [4, 4, 0, 0]}
            />
            <Bar isAnimationActive animationDuration={650} animationEasing="ease-out"
              dataKey="deductions"
              name="Taxes & Deductions"
              fill="#bf9d6d"
              stackId={viewType === 'stacked' ? 'a' : undefined}
              radius={viewType === 'stacked' ? [4, 4, 0, 0] : [4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
