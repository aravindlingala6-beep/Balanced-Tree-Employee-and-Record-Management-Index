import React from 'react';
import {
  LayoutDashboard,
  Users,
  GitFork,
  Network,
  Hash,
  Layers,
  History,
  BarChart3,
  ShieldCheck,
  Info,
  Binary,
  X,
  LogOut,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'employees', label: 'Employee Management', icon: Users },
  { id: 'avl', label: 'AVL Tree Visualizer', icon: GitFork },
  { id: 'rb', label: 'Red-Black Visualizer', icon: Network },
  { id: 'hashtable', label: 'Hash Table', icon: Hash },
  { id: 'batch', label: 'Batch Operations', icon: Layers },
  { id: 'history', label: 'Change History', icon: History },
  { id: 'benchmark', label: 'Benchmark Comparison', icon: BarChart3 },
  { id: 'validation', label: 'Validation & Testing', icon: ShieldCheck },
  { id: 'info', label: 'About', icon: Info },
];

export default function Sidebar({
  activePage,
  onNavigate,
  backendOnline,
  latencyMs = null,
  lastHealthCheck = '',
  validationStatus = '',
  totalEmployees,
  pendingBatch,
  mobileOpen,
  onClose,
  user = null,
  onLogout,
}) {
  const inner = (
    <div className="flex h-full w-64 flex-col border-r border-slate-800/80 bg-[#0f172a] text-slate-300">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 shadow-sm">
            <Binary className="h-4.5 w-4.5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">TreeIndex</div>
            <div className="text-[11px] font-medium text-slate-400">Employee Index</div>
          </div>
        </div>
        {mobileOpen && (
          <button
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        <div className="mb-2.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Navigation
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                onClose?.();
              }}
              className={`group relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-colors duration-150 ${
                active
                  ? 'bg-blue-600/20 text-white ring-1 ring-blue-500/35'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-blue-400 to-purple-400" />
              )}
              <span className="flex min-w-0 items-center gap-3">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-blue-400' : 'text-slate-400 group-hover:text-slate-200'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'batch' && pendingBatch > 0 && (
                <span className="ml-2 shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  {pendingBatch}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Live C++ Engine status */}
      <div className="border-t border-slate-800/80 p-3.5">
        <div className="rounded-xl bg-slate-900/90 p-3 ring-1 ring-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              C++ Backend
            </span>
            <span className="flex items-center gap-1.5 text-[11px] font-semibold">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline
                    ? 'bg-emerald-400'
                    : 'bg-rose-500'
                }`}
              />
              <span className={backendOnline ? 'text-emerald-400' : 'text-rose-400'}>
                {backendOnline ? 'Connected' : 'Disconnected'}
              </span>
            </span>
          </div>

          <div className="mt-2.5 space-y-1.5 border-t border-slate-800 pt-2 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Response</span>
              <span className="font-mono font-semibold text-slate-200">
                {backendOnline && latencyMs !== null ? `${latencyMs} ms` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Last check</span>
              <span className="font-mono text-slate-300">
                {lastHealthCheck || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Validation</span>
              <span
                className={`font-semibold ${
                  !backendOnline || !validationStatus
                    ? 'text-slate-500'
                    : validationStatus === 'PASS'
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {backendOnline && validationStatus ? validationStatus : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Records</span>
              <span className="font-mono font-semibold text-white">
                {Number(totalEmployees || 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {onLogout && (
          <button
            onClick={onLogout}
            className="mt-2.5 flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800/80 hover:text-white"
            title={user?.email ? `Sign out (${user.email})` : 'Sign out'}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <LogOut className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{user?.name || 'Sign Out'}</span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Sign out
            </span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="hidden shrink-0 lg:block">{inner}</aside>
      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />
          <div className="relative z-10 h-full">{inner}</div>
        </div>
      )}
    </>
  );
}

