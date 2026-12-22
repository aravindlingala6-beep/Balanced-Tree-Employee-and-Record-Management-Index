import React from 'react';

const ACCENTS = {
  blue: 'bg-blue-50 text-blue-600 ring-blue-100 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-500/20',
  purple: 'bg-purple-50 text-purple-600 ring-purple-100 dark:bg-purple-500/10 dark:text-purple-400 dark:ring-purple-500/20',
  indigo: 'bg-indigo-50 text-indigo-600 ring-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400 dark:ring-indigo-500/20',
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20',
  amber: 'bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20',
  rose: 'bg-rose-50 text-rose-600 ring-rose-100 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/20',
};

export default function StatCard({ title, value, subtitle, icon: Icon, accent = 'blue', badge }) {
  return (
    <div className="card-surface card-surface-hover flex h-full flex-col justify-between p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 truncate text-[28px] font-bold leading-none tracking-tight text-slate-900 dark:text-slate-100">
            {value}
          </p>
          {subtitle && (
            <p className="mt-2 text-xs leading-snug text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${ACCENTS[accent] || ACCENTS.blue}`}>
            <Icon className="h-[18px] w-[18px]" />
          </div>
        )}
      </div>
      {badge && <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">{badge}</div>}
    </div>
  );
}

