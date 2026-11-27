import React from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { formatINR, formatINRCompact } from '../../utils/currency';

const departmentData = [
  { name: 'Engineering', value: 54000, color: '#8d7154' },
  { name: 'Product & Design', value: 24500, color: '#a4a18d' },
  { name: 'Sales & Growth', value: 31000, color: '#777c67' },
  { name: 'HR & People', value: 12500, color: '#bf9d6d' },
  { name: 'Operations & Legal', value: 16450, color: '#9a5545' },
];

export default function DepartmentBreakdownChart() {
  const total = departmentData.reduce((acc, curr) => acc + curr.value, 0);

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0];
      const percent = ((data.value / total) * 100).toFixed(1);
      return (
        <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xl backdrop-blur-md text-xs">
          <p className="font-bold text-slate-900 mb-1">{data.name}</p>
          <p className="font-mono text-indigo-700 font-semibold">
            {formatINR(data.value)} ({percent}%)
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="paywise-chart-panel paywise-department-panel p-5 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm flex flex-col justify-between">
      <div>
        <h2 className="text-sm lg:text-base font-bold text-white tracking-tight">
          Department Allocation
        </h2>
        <p className="text-xs text-slate-400">
          Sample monthly salary cost distribution across cost centers
        </p>
      </div>

      <div className="h-48 sm:h-52 w-full my-2 relative flex items-center justify-center">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              isAnimationActive
              animationDuration={650}
              animationEasing="ease-out"
              data={departmentData}
              innerRadius={55}
              outerRadius={75}
              paddingAngle={4}
              dataKey="value"
            >
              {departmentData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        {/* Center label */}
        <div className="absolute text-center pointer-events-none">
          <span className="text-[10px] text-slate-400 font-medium block">Total Spend</span>
          <span className="text-sm font-bold font-mono text-white">
            {formatINRCompact(total)}
          </span>
        </div>
      </div>

      {/* Legend list */}
      <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-xs">
        {departmentData.map((dep, idx) => {
          const share = ((dep.value / total) * 100).toFixed(0);
          return (
            <div key={idx} className="flex items-center justify-between text-slate-300">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: dep.color }} />
                <span>{dep.name}</span>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <span className="text-slate-400 text-[11px]">{share}%</span>
                <span className="font-semibold text-white">{formatINRCompact(dep.value)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
