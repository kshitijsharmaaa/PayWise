import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export default function StatCard({
  title,
  value,
  subvalue,
  trend,
  trendLabel,
  icon: Icon,
  colorScheme = 'indigo', // indigo, emerald, amber, rose, cyan
}) {
  const colorStyles = {
    indigo: {
      gradient: 'from-indigo-500/10 to-indigo-500/5',
      border: 'border-indigo-500/20 hover:border-indigo-500/40',
      iconBg: 'bg-indigo-500/15 text-indigo-400',
    },
    emerald: {
      gradient: 'from-emerald-500/10 to-emerald-500/5',
      border: 'border-emerald-500/20 hover:border-emerald-500/40',
      iconBg: 'bg-emerald-500/15 text-emerald-400',
    },
    amber: {
      gradient: 'from-amber-500/10 to-amber-500/5',
      border: 'border-amber-500/20 hover:border-amber-500/40',
      iconBg: 'bg-amber-500/15 text-amber-400',
    },
    rose: {
      gradient: 'from-rose-500/10 to-rose-500/5',
      border: 'border-rose-500/20 hover:border-rose-500/40',
      iconBg: 'bg-rose-500/15 text-rose-400',
    },
    cyan: {
      gradient: 'from-cyan-500/10 to-cyan-500/5',
      border: 'border-cyan-500/20 hover:border-cyan-500/40',
      iconBg: 'bg-cyan-500/15 text-cyan-400',
    },
  };

  const scheme = colorStyles[colorScheme] || colorStyles.indigo;

  return (
    <div
      data-tone={colorScheme}
      className={`paywise-stat-card relative p-5 rounded-2xl bg-gradient-to-b ${scheme.gradient} bg-slate-900/60 border ${scheme.border} backdrop-blur-sm transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 group`}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-400 tracking-wide uppercase">
            {title}
          </p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-2xl font-bold tracking-tight text-white font-mono">
              {value}
            </h3>
          </div>
          {subvalue && (
            <p className="text-[11px] text-slate-400 font-medium">
              {subvalue}
            </p>
          )}
        </div>

        <div data-tone={colorScheme}
          className={`paywise-stat-card__icon p-3 rounded-xl ${scheme.iconBg} ring-1 ring-white/10 group-hover:scale-105 transition-transform`}>
          {Icon && <Icon className="w-5 h-5 stroke-[2]" />}
        </div>
      </div>

      {trendLabel && (
        <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-medium">
            {trend === 'up' && (
              <span className="flex items-center text-emerald-400 font-semibold">
                <TrendingUp className="w-3.5 h-3.5 mr-0.5" />
                {trendLabel}
              </span>
            )}
            {trend === 'down' && (
              <span className="flex items-center text-rose-400 font-semibold">
                <TrendingDown className="w-3.5 h-3.5 mr-0.5" />
                {trendLabel}
              </span>
            )}
            {trend === 'neutral' && (
              <span className="flex items-center text-slate-400">
                <Minus className="w-3.5 h-3.5 mr-0.5" />
                {trendLabel}
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500">vs last month</span>
        </div>
      )}
    </div>
  );
}
