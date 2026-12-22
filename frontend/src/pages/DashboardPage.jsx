import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  GitFork,
  Network,
  Activity,
  ShieldCheck,
  Zap,
  ArrowRight,
  RefreshCw,
  PlusCircle,
  Search,
  Server,
  Clock,
  CheckCircle2,
  XCircle,
  History,
  Hash,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from 'recharts';
import { api } from '../api.js';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const TARGET_SIZES = [1000, 10000, 50000, 100000, 200000, 300000];

const CHART_MODES = [
  { key: 'insertMs', label: 'Insert Time (ms)', short: 'Insert', unit: 'ms' },
  { key: 'searchMs', label: 'Search Time (ms)', short: 'Search', unit: 'ms' },
  { key: 'deleteMs', label: 'Delete Time (ms)', short: 'Delete', unit: 'ms' },
  { key: 'comparisons', label: 'Key Comparisons', short: 'Comparisons', unit: '' },
];

function opBadgeClass(op = '') {
  if (op.includes('INSERT')) {
    return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/25';
  }
  if (op.includes('DELETE')) {
    return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:ring-rose-500/25';
  }
  if (op.includes('UPDATE')) {
    return 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/25';
  }
  return 'bg-blue-50 text-blue-700 ring-1 ring-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-500/25';
}

export default function DashboardPage({
  data,
  onRefresh,
  onNavigate,
  loading,
  backendOnline = false,
  latencyMs = null,
  lastHealthCheck = '',
  darkMode = false,
  notify,
}) {
  const [historyData, setHistoryData] = useState({ totalEntries: 0, entries: [] });
  const [validationReport, setValidationReport] = useState(null);
  const [validating, setValidating] = useState(false);
  const [chartMode, setChartMode] = useState('insertMs');
  const [selectedSize, setSelectedSize] = useState(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await api.getHistory(0, 200);
      setHistoryData({
        totalEntries: res?.totalEntries || 0,
        entries: Array.isArray(res?.entries) ? res.entries : [],
      });
    } catch {
      // Keep previous state cleanly when backend is unreachable
    }
  }, []);

  useEffect(() => {
    if (backendOnline) {
      loadHistory();
    }
  }, [backendOnline, loadHistory, data?.totalOperations, data?.historyCount]);

  const handleValidateNow = async () => {
    setValidating(true);
    try {
      const rep = await api.runValidation();
      setValidationReport(rep);
      notify?.(
        `Validation ${rep.status}: ${rep.expectedCount.toLocaleString()} records checked.`,
        rep.overallPass ? 'success' : 'error'
      );
      onRefresh?.();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setValidating(false);
    }
  };

  const handleRefreshAll = () => {
    onRefresh?.();
    loadHistory();
  };

  const bench = data?.latestBenchmark;
  const rows = useMemo(() => {
    const allRows = bench?.rows || [];
    const filtered = allRows.filter((r) => TARGET_SIZES.includes(Number(r.datasetSize)));
    return filtered.length > 0 ? filtered : allRows;
  }, [bench?.rows]);

  const compareRow = useMemo(() => {
    if (!rows.length) return null;
    if (selectedSize !== null) {
      const match = rows.find((r) => Number(r.datasetSize) === Number(selectedSize));
      if (match) return match;
    }
    return rows[rows.length - 1];
  }, [rows, selectedSize]);

  const largestRow = rows.length ? rows[rows.length - 1] : null;
  const recentEntries = historyData.entries.slice(0, 8);
  const activeMode = CHART_MODES.find((m) => m.key === chartMode) || CHART_MODES[0];

  const opCounts = useMemo(() => {
    let inserts = 0;
    let updates = 0;
    let deletes = 0;
    for (const e of historyData.entries) {
      const op = String(e.operation || '').toUpperCase();
      if (op.includes('INSERT')) inserts += 1;
      else if (op.includes('UPDATE')) updates += 1;
      else if (op.includes('DELETE')) deletes += 1;
    }
    return { inserts, updates, deletes };
  }, [historyData.entries]);

  const mainChartData = useMemo(() => {
    return rows.map((r) => {
      const label = r.datasetSize >= 1000 ? `${r.datasetSize / 1000}K` : String(r.datasetSize);
      return {
        size: label,
        AVL: r[chartMode]?.avl ?? 0,
        'Red-Black': r[chartMode]?.rb ?? 0,
        'Hash Table': r[chartMode]?.hash ?? 0,
      };
    });
  }, [rows, chartMode]);

  const heightCompareData = useMemo(() => {
    if (!rows.length) {
      return [{ size: 'Current', AVL: data?.avlHeight || 0, 'Red-Black': data?.rbHeight || 0 }];
    }
    return rows.map((r) => ({
      size: r.datasetSize >= 1000 ? `${r.datasetSize / 1000}K` : String(r.datasetSize),
      AVL: r.height?.avl ?? 0,
      'Red-Black': r.height?.rb ?? 0,
      'Ideal log₂(n)': r.height?.idealLog2 ?? 0,
    }));
  }, [rows, data?.avlHeight, data?.rbHeight]);

  const rotationData = useMemo(() => {
    if (!rows.length) {
      return [
        {
          size: 'Live Index',
          'AVL Rotations': data?.avlStats?.rotations || 0,
          'RB Rotations': data?.rbStats?.rotations || 0,
        },
      ];
    }
    return rows.map((r) => ({
      size: r.datasetSize >= 1000 ? `${r.datasetSize / 1000}K` : String(r.datasetSize),
      'AVL Rotations': r.rotations?.avlTotal ?? 0,
      'RB Rotations': r.rotations?.rbTotal ?? 0,
    }));
  }, [rows, data?.avlStats?.rotations, data?.rbStats?.rotations]);

  const avlValid = validationReport ? validationReport.avl?.valid : data?.validationStatus === 'PASS';
  const rbValid = validationReport ? validationReport.rb?.valid : data?.validationStatus === 'PASS';
  const hashLf = Number(data?.hashStats?.loadFactor || 0);
  const hashBuckets = data?.hashStats?.bucketCount || 0;
  const hashCollisions = data?.hashStats?.collisions || 0;

  // Theme-aware chart styling
  const gridColor = darkMode ? '#1e293b' : '#e2e8f0';
  const axisColor = darkMode ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    borderRadius: 10,
    border: `1px solid ${darkMode ? '#334155' : '#e2e8f0'}`,
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    color: darkMode ? '#e2e8f0' : '#0f172a',
    fontSize: 12,
  };

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header & Hero Section */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f172a] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Balanced-Tree Employee &amp; Record Management Index
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-300 sm:text-sm">
              Real-time analytics for AVL Tree, Red-Black Tree, and Hash Table indexing up to 300,000 records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleRefreshAll}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Stats
            </button>
            <button
              onClick={() => onNavigate('benchmark')}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              Run Benchmark
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          onClick={() => onNavigate('employees')}
          className="card-surface flex items-center gap-3 p-3.5 text-left transition hover:border-blue-300 dark:hover:border-blue-500/40"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
            <PlusCircle className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">Add Employee</div>
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">Insert across indexes</div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('employees')}
          className="card-surface flex items-center gap-3 p-3.5 text-left transition hover:border-indigo-300 dark:hover:border-indigo-500/40"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
            <Search className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">Search Employee</div>
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">AVL, RB &amp; Hash lookup</div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('benchmark')}
          className="card-surface flex items-center gap-3 p-3.5 text-left transition hover:border-purple-300 dark:hover:border-purple-500/40"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400">
            <Zap className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">Run Benchmark</div>
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">Up to 300,000 records</div>
          </div>
        </button>
        <button
          onClick={handleValidateNow}
          disabled={validating || !backendOnline}
          className="card-surface flex items-center gap-3 p-3.5 text-left transition hover:border-emerald-300 disabled:opacity-60 dark:hover:border-emerald-500/40"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
              {validating ? 'Validating...' : 'Validate Trees'}
            </div>
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">Run C++ invariant audit</div>
          </div>
        </button>
      </div>

      {/* 6 Primary Statistic Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Total Employees"
          value={(data?.totalEmployees ?? 0).toLocaleString()}
          subtitle={`${data?.departments?.length ?? 0} departments indexed`}
          icon={Users}
          accent="blue"
          badge={
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Synced across AVL, RB &amp; Hash</span>
              <button onClick={() => onNavigate('employees')} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
                Manage →
              </button>
            </div>
          }
        />
        <StatCard
          title="AVL Tree Height"
          value={data?.avlHeight ?? 0}
          subtitle={`${(data?.avlStats?.rotations ?? 0).toLocaleString()} rotations (LL:${data?.avlStats?.ll ?? 0} RR:${data?.avlStats?.rr ?? 0} LR:${data?.avlStats?.lr ?? 0} RL:${data?.avlStats?.rl ?? 0})`}
          icon={GitFork}
          accent="indigo"
          badge={
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Balance factor |BF| ≤ 1</span>
              <button onClick={() => onNavigate('avl')} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                Visualize →
              </button>
            </div>
          }
        />
        <StatCard
          title="Red-Black Tree Height"
          value={data?.rbHeight ?? 0}
          subtitle={`${(data?.rbStats?.rotations ?? 0).toLocaleString()} rotations · ${(data?.rbStats?.recolorings ?? 0).toLocaleString()} recolorings`}
          icon={Network}
          accent="purple"
          badge={
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>5 CLRS invariants enforced</span>
              <button onClick={() => onNavigate('rb')} className="font-semibold text-purple-600 hover:underline dark:text-purple-400">
                Visualize →
              </button>
            </div>
          }
        />
        <StatCard
          title="Total Operations"
          value={(data?.totalOperations ?? 0).toLocaleString()}
          subtitle={`${data?.pendingBatchOps ?? 0} pending batch · ${historyData.totalEntries} history logs`}
          icon={Activity}
          accent="amber"
          badge={
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Hash LF: {hashLf.toFixed(3)}</span>
              <button onClick={() => onNavigate('batch')} className="font-semibold text-amber-600 hover:underline dark:text-amber-400">
                Batch Queue →
              </button>
            </div>
          }
        />
        <StatCard
          title="Successful Validations"
          value={(data?.successfulValidations ?? 0).toLocaleString()}
          subtitle="AVL, RB & sorted reference checks"
          icon={ShieldCheck}
          accent="emerald"
          badge={
            <div className="flex items-center justify-between text-[11px]">
              <StatusBadge status={!data ? 'PENDING' : data.validationStatus || 'PASS'} />
              <button onClick={() => onNavigate('validation')} className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">
                Validate →
              </button>
            </div>
          }
        />
        <StatCard
          title="Latest Benchmark"
          value={largestRow ? `${Number(largestRow.datasetSize).toLocaleString()}` : 'Not run'}
          subtitle={
            largestRow
              ? `AVL ${largestRow.insertMs.avl}ms · RB ${largestRow.insertMs.rb}ms · Hash ${largestRow.insertMs.hash}ms`
              : 'Run C++ benchmark suite to populate'
          }
          icon={Zap}
          accent="rose"
          badge={
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate">{bench?.timestamp || 'No cached run'}</span>
              <button onClick={() => onNavigate('benchmark')} className="shrink-0 font-semibold text-rose-600 hover:underline dark:text-rose-400">
                Compare →
              </button>
            </div>
          }
        />
      </div>

      {/* Employee Statistics Strip (exact live backend counts) */}
      <div className="card-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Employee Statistics</h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Live counts from backend index &amp; HistoryList ({historyData.totalEntries} logged mutations)
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-900">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Employees
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-slate-100">
              {(data?.totalEmployees ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-900">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Employees
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400">
              {(data?.totalEmployees ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-900">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Departments
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-indigo-700 dark:text-indigo-400">
              {(data?.departments?.length ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-900">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Insertions
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-blue-700 dark:text-blue-400">
              {opCounts.inserts.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-900">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Deletions
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-rose-700 dark:text-rose-400">
              {opCounts.deletes.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-900">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Updates
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-700 dark:text-amber-400">
              {opCounts.updates.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* System Health Strip */}
      <div className="card-surface p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">System Health</h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            Last health check: {lastHealthCheck || '—'}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">C++ Backend</div>
            <div className={`mt-1 flex items-center gap-1.5 font-bold ${backendOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {backendOnline ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              {backendOnline ? 'Connected' : 'Disconnected'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">API Response Time</div>
            <div className="mt-1 flex items-center gap-1.5 font-mono font-bold text-slate-900 dark:text-slate-100">
              <Clock className="h-3.5 w-3.5 text-blue-500" />
              {backendOnline && latencyMs !== null ? `${latencyMs} ms` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Backend Health</div>
            <div className={`mt-1 font-bold ${backendOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {backendOnline ? 'Healthy (200)' : 'Unreachable'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">AVL Validation</div>
            <div className="mt-1">
              <StatusBadge status={!data ? 'PENDING' : avlValid ? 'PASS' : 'FAIL'} />
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Red-Black Validation</div>
            <div className="mt-1">
              <StatusBadge status={!data ? 'PENDING' : rbValid ? 'PASS' : 'FAIL'} />
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Hash Table</div>
            <div className="mt-1 flex items-center gap-1 font-mono text-[11px] font-bold text-slate-900 dark:text-slate-100">
              <Hash className="h-3.5 w-3.5 text-purple-500" />
              LF {hashLf.toFixed(3)} · {hashBuckets} bkt
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">{hashCollisions} collisions</div>
          </div>
        </div>
      </div>

      {/* AVL vs Red-Black Tree Comparison Table */}
      <div className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              AVL Tree vs Red-Black Tree Comparison
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {compareRow
                ? `Benchmark dataset: ${Number(compareRow.datasetSize).toLocaleString()} records (${bench?.order || 'random'})`
                : 'Live index counters (run a benchmark for timing data)'}
            </p>
          </div>
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {rows.map((r) => {
                const active = Number(compareRow?.datasetSize) === Number(r.datasetSize);
                return (
                  <button
                    key={r.datasetSize}
                    onClick={() => setSelectedSize(r.datasetSize)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {r.datasetSize >= 1000 ? `${r.datasetSize / 1000}K` : r.datasetSize}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Metric</th>
                <th className="px-5 py-3 text-blue-700 dark:text-blue-400">AVL Tree</th>
                <th className="px-5 py-3 text-purple-700 dark:text-purple-400">Red-Black Tree</th>
                <th className="px-5 py-3 text-slate-500 dark:text-slate-400">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[11px] dark:divide-slate-800">
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                <td className="px-5 py-2.5 font-sans font-semibold text-slate-800 dark:text-slate-200">Tree Height</td>
                <td className="px-5 py-2.5 text-blue-700 dark:text-blue-400">{compareRow ? compareRow.height.avl : (data?.avlHeight ?? 0)}</td>
                <td className="px-5 py-2.5 text-purple-700 dark:text-purple-400">{compareRow ? compareRow.height.rb : (data?.rbHeight ?? 0)}</td>
                <td className="px-5 py-2.5 font-sans text-slate-500 dark:text-slate-400">
                  {compareRow ? `Ideal log₂(n): ${compareRow.height.idealLog2}` : 'Live index'}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                <td className="px-5 py-2.5 font-sans font-semibold text-slate-800 dark:text-slate-200">Rotations</td>
                <td className="px-5 py-2.5 text-blue-700 dark:text-blue-400">
                  {compareRow ? Number(compareRow.rotations.avlTotal).toLocaleString() : (data?.avlStats?.rotations ?? 0).toLocaleString()}
                </td>
                <td className="px-5 py-2.5 text-purple-700 dark:text-purple-400">
                  {compareRow
                    ? `${Number(compareRow.rotations.rbTotal).toLocaleString()} (${Number(compareRow.rotations.rbRecolorings).toLocaleString()} recolor)`
                    : `${(data?.rbStats?.rotations ?? 0).toLocaleString()} (${(data?.rbStats?.recolorings ?? 0).toLocaleString()} recolor)`}
                </td>
                <td className="px-5 py-2.5 font-sans text-slate-500 dark:text-slate-400">{compareRow ? 'Insert + delete' : 'Live index'}</td>
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                <td className="px-5 py-2.5 font-sans font-semibold text-slate-800 dark:text-slate-200">Key Comparisons</td>
                <td className="px-5 py-2.5 text-blue-700 dark:text-blue-400">
                  {compareRow ? Number(compareRow.comparisons.avl).toLocaleString() : (data?.avlStats?.comparisons ?? 0).toLocaleString()}
                </td>
                <td className="px-5 py-2.5 text-purple-700 dark:text-purple-400">
                  {compareRow ? Number(compareRow.comparisons.rb).toLocaleString() : (data?.rbStats?.comparisons ?? 0).toLocaleString()}
                </td>
                <td className="px-5 py-2.5 font-sans text-slate-500 dark:text-slate-400">{compareRow ? 'Benchmark total' : 'Live index'}</td>
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                <td className="px-5 py-2.5 font-sans font-semibold text-slate-800 dark:text-slate-200">Insertion Time</td>
                <td className="px-5 py-2.5 text-blue-700 dark:text-blue-400">{compareRow ? `${compareRow.insertMs.avl} ms` : '—'}</td>
                <td className="px-5 py-2.5 text-purple-700 dark:text-purple-400">{compareRow ? `${compareRow.insertMs.rb} ms` : '—'}</td>
                <td className="px-5 py-2.5 font-sans text-slate-500 dark:text-slate-400">C++ std::chrono</td>
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                <td className="px-5 py-2.5 font-sans font-semibold text-slate-800 dark:text-slate-200">Search Time</td>
                <td className="px-5 py-2.5 text-blue-700 dark:text-blue-400">{compareRow ? `${compareRow.searchMs.avl} ms` : '—'}</td>
                <td className="px-5 py-2.5 text-purple-700 dark:text-purple-400">{compareRow ? `${compareRow.searchMs.rb} ms` : '—'}</td>
                <td className="px-5 py-2.5 font-sans text-slate-500 dark:text-slate-400">
                  {compareRow ? `${Number(compareRow.queryCount).toLocaleString()} queries` : 'C++ std::chrono'}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                <td className="px-5 py-2.5 font-sans font-semibold text-slate-800 dark:text-slate-200">Deletion Time</td>
                <td className="px-5 py-2.5 text-blue-700 dark:text-blue-400">{compareRow ? `${compareRow.deleteMs.avl} ms` : '—'}</td>
                <td className="px-5 py-2.5 text-purple-700 dark:text-purple-400">{compareRow ? `${compareRow.deleteMs.rb} ms` : '—'}</td>
                <td className="px-5 py-2.5 font-sans text-slate-500 dark:text-slate-400">
                  {compareRow ? `${Number(compareRow.deleteCount).toLocaleString()} deletes` : 'C++ std::chrono'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Performance Analytics Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="card-surface p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {activeMode.label} — AVL vs RB vs Hash
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Actual benchmark results (up to 300K records)
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {CHART_MODES.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setChartMode(m.key)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    chartMode === m.key
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {m.short}
                </button>
              ))}
            </div>
          </div>
          {mainChartData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={mainChartData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="size" tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                  <YAxis tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} unit={activeMode.unit} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12, color: axisColor }} />
                  <Line type="monotone" dataKey="AVL" stroke="#2563eb" strokeWidth={2.25} dot={{ r: 3.5 }} />
                  <Line type="monotone" dataKey="Red-Black" stroke="#7c3aed" strokeWidth={2.25} dot={{ r: 3.5 }} />
                  <Line type="monotone" dataKey="Hash Table" stroke="#10b981" strokeWidth={2.25} dot={{ r: 3.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center dark:border-slate-700 dark:bg-slate-900/50">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No benchmark run cached yet</p>
              <button
                onClick={() => onNavigate('benchmark')}
                className="mt-2.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500"
              >
                Open Benchmark Comparison
              </button>
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Tree Height Comparison</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              AVL height vs Red-Black height vs ideal log₂(n)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={heightCompareData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="size" tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <YAxis tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12, color: axisColor }} />
                <Bar dataKey="AVL" fill="#2563eb" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Red-Black" fill="#7c3aed" radius={[5, 5, 0, 0]} />
                {rows.length > 0 && <Bar dataKey="Ideal log₂(n)" fill={darkMode ? '#64748b' : '#94a3b8'} radius={[5, 5, 0, 0]} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Rebalancing Rotations</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              AVL vs Red-Black structural rotations
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rotationData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="size" tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <YAxis tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12, color: axisColor }} />
                <Bar dataKey="AVL Rotations" fill="#3b82f6" radius={[5, 5, 0, 0]} />
                <Bar dataKey="RB Rotations" fill="#9333ea" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Employees by Department</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live distribution across indexed employee records
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.departments || []} layout="vertical" margin={{ top: 4, right: 16, left: 24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis type="number" tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <YAxis type="category" dataKey="department" width={96} tick={{ fontSize: 11, fill: axisColor }} stroke={gridColor} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" fill="#4f46e5" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Recent Activity</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Latest records from the C++ singly linked HistoryList
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('history')}
            className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            View All History →
          </button>
        </div>
        {recentEntries.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-2.5">Employee ID</th>
                  <th className="px-5 py-2.5">Operation</th>
                  <th className="px-5 py-2.5">Timestamp</th>
                  <th className="px-5 py-2.5">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentEntries.map((entry) => (
                  <tr key={entry.entryId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-2.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                      #{entry.employeeId}
                    </td>
                    <td className="px-5 py-2.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${opBadgeClass(entry.operation)}`}>
                        {entry.operation}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.timestamp}
                    </td>
                    <td className="max-w-md truncate px-5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300" title={entry.updatedValue}>
                      {entry.updatedValue && entry.updatedValue !== 'None'
                        ? entry.updatedValue
                        : entry.previousValue || 'Completed'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-8 text-center text-xs text-slate-400 dark:text-slate-500">
            No employee operations recorded yet. Add, update, or delete an employee to populate live activity.
          </div>
        )}
      </div>
    </div>
  );
}

