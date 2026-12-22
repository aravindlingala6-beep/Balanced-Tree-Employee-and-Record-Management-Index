import React, { useState } from 'react';
import { Binary, Eye, EyeOff, Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';

const DEMO_EMAIL = 'admin@treeindex.local';
const DEMO_PASSWORD = 'admin123';

export default function LoginPage({ onLogin, backendOnline = false }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    setTimeout(() => {
      if (trimmedEmail === DEMO_EMAIL && password === DEMO_PASSWORD) {
        onLogin(
          {
            email: trimmedEmail,
            name: 'Administrator',
            role: 'Admin',
            loggedInAt: new Date().toISOString(),
          },
          remember
        );
      } else {
        setError('Invalid email or password. Use the demo credentials below to sign in.');
      }
      setSubmitting(false);
    }, 250);
  };

  const fillDemo = () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setError('');
  };

  return (
    <div className="flex min-h-screen bg-[#f4f6fb] dark:bg-[#0b1120]">
      {/* Left Branding Panel (hidden on small screens) */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-[#0f172a] p-10 text-white lg:flex">
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 shadow-lg">
            <Binary className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight">TreeIndex</div>
            <div className="text-xs text-slate-400">Employee Index</div>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight">
            Balanced-Tree Employee &amp; Record Management Index
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Sign in to manage employee records, visualize AVL and Red-Black tree balancing in real time,
            inspect the hash table, process batch operations, and run large-scale benchmarks.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-slate-300">
            {[
              'AVL Tree Visualizer',
              'Red-Black Visualizer',
              'Hash Table Inspector',
              'Batch Queue & History',
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 rounded-xl bg-slate-800/70 px-3 py-2.5 ring-1 ring-slate-700/80"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-slate-800 pt-5 text-xs text-slate-400">
          <span>AVL · Red-Black · Hash Table · Queue · Linked List</span>
          <span className="flex items-center gap-1.5 font-semibold">
            <span
              className={`h-2 w-2 rounded-full ${
                backendOnline ? 'bg-emerald-400' : 'bg-rose-500'
              }`}
            />
            <span className={backendOnline ? 'text-emerald-400' : 'text-rose-400'}>
              {backendOnline ? 'Backend Connected' : 'Backend Offline'}
            </span>
          </span>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="flex flex-1 flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex items-center justify-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 shadow-md">
              <Binary className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900 dark:text-white">TreeIndex</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Employee Index</div>
            </div>
          </div>

          <div className="card-surface p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Sign in to your account
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Enter your credentials to access the TreeIndex dashboard.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@treeindex.local"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={fillDemo}
                  className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Fill demo credentials
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            {/* Demo Credentials Hint */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="font-semibold text-slate-700 dark:text-slate-300">Demo Credentials</div>
              <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                <div>Email: <span className="font-semibold text-slate-800 dark:text-slate-200">{DEMO_EMAIL}</span></div>
                <div>Password: <span className="font-semibold text-slate-800 dark:text-slate-200">{DEMO_PASSWORD}</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

