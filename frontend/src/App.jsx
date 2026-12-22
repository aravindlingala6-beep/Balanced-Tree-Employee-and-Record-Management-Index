import React, { useCallback, useEffect, useState } from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import { api } from './api.js';
import Sidebar, { NAV_ITEMS } from './components/Sidebar.jsx';
import ToastContainer from './components/Toast.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import EmployeesPage from './pages/EmployeesPage.jsx';
import AVLVisualizerPage from './pages/AVLVisualizerPage.jsx';
import RBVisualizerPage from './pages/RBVisualizerPage.jsx';
import HashTablePage from './pages/HashTablePage.jsx';
import BatchQueuePage from './pages/BatchQueuePage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import BenchmarkPage from './pages/BenchmarkPage.jsx';
import ValidationPage from './pages/ValidationPage.jsx';
import ProjectInfoPage from './pages/ProjectInfoPage.jsx';
import LoginPage from './pages/LoginPage.jsx';

const AUTH_STORAGE_KEY = 'treeindex-auth-user';

function loadStoredUser() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function formatTimeNow() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [latencyMs, setLatencyMs] = useState(null);
  const [lastHealthCheck, setLastHealthCheck] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [departments, setDepartments] = useState([
    'Engineering', 'Data Science', 'Product', 'Design', 'Finance',
    'Human Resources', 'Operations', 'Security', 'Marketing', 'Sales',
  ]);
  const [loadingDash, setLoadingDash] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [user, setUser] = useState(loadStoredUser);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('treeindex-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('treeindex-theme', darkMode ? 'dark' : 'light');
    } catch {}
  }, [darkMode]);

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleLogin = useCallback((nextUser, remember) => {
    setUser(nextUser);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      const storage = remember ? localStorage : sessionStorage;
      storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextUser));
    } catch {}
    notify(`Welcome back, ${nextUser.name}!`, 'success');
  }, [notify]);

  const handleLogout = useCallback(() => {
    setUser(null);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
    notify('Signed out successfully.', 'info');
  }, [notify]);

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    const start = performance.now();
    try {
      const [dash, depts] = await Promise.all([api.dashboard(), api.departments()]);
      setDashboard(dash);
      if (Array.isArray(depts) && depts.length) setDepartments(depts);
      setBackendOnline(true);
      setLatencyMs(Math.round(performance.now() - start));
      setLastHealthCheck(formatTimeNow());
    } catch {
      setBackendOnline(false);
      setLatencyMs(null);
    } finally {
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(() => {
      const start = performance.now();
      api.health()
        .then(() => {
          setLatencyMs(Math.round(performance.now() - start));
          setLastHealthCheck(formatTimeNow());
          setBackendOnline((prev) => {
            if (!prev) loadDashboard();
            return true;
          });
        })
        .catch(() => {
          setBackendOnline(false);
          setLatencyMs(null);
        });
    }, 10000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);

  if (!user) {
    return (
      <>
        <LoginPage onLogin={handleLogin} backendOnline={backendOnline} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#f4f6fb] dark:bg-[#0b1120]">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        backendOnline={backendOnline}
        latencyMs={latencyMs}
        lastHealthCheck={lastHealthCheck}
        validationStatus={dashboard?.validationStatus || ''}
        totalEmployees={dashboard?.totalEmployees || 0}
        pendingBatch={dashboard?.pendingBatchOps || 0}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        user={user}
        onLogout={handleLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {currentNav?.label || 'Dashboard'}
              </h1>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                Balanced-Tree Employee &amp; Record Management Index
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!backendOnline ? (
              <span className="rounded-full bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/25">
                C++ Server Disconnected (port 8080)
              </span>
            ) : (
              <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/25 sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Connected{latencyMs !== null ? ` · ${latencyMs} ms` : ''}
              </span>
            )}
            <span className="hidden rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300 md:inline-block">
              AVL h={dashboard?.avlHeight ?? '-'} · RB h={dashboard?.rbHeight ?? '-'}
            </span>
            <button
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6">
          <div className="mx-auto max-w-[1440px]">
            {activePage === 'dashboard' && (
              <DashboardPage
                data={dashboard}
                loading={loadingDash}
                backendOnline={backendOnline}
                latencyMs={latencyMs}
                lastHealthCheck={lastHealthCheck}
                darkMode={darkMode}
                notify={notify}
                onRefresh={loadDashboard}
                onNavigate={setActivePage}
              />
            )}
            {activePage === 'employees' && (
              <EmployeesPage
                departments={departments}
                notify={notify}
                onDataChanged={loadDashboard}
              />
            )}
            {activePage === 'avl' && <AVLVisualizerPage notify={notify} />}
            {activePage === 'rb' && <RBVisualizerPage notify={notify} />}
            {activePage === 'hashtable' && <HashTablePage notify={notify} />}
            {activePage === 'batch' && (
              <BatchQueuePage
                departments={departments}
                notify={notify}
                onDataChanged={loadDashboard}
              />
            )}
            {activePage === 'history' && <HistoryPage notify={notify} />}
            {activePage === 'benchmark' && <BenchmarkPage notify={notify} />}
            {activePage === 'validation' && (
              <ValidationPage notify={notify} onDataChanged={loadDashboard} />
            )}
            {activePage === 'info' && <ProjectInfoPage />}
          </div>
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

