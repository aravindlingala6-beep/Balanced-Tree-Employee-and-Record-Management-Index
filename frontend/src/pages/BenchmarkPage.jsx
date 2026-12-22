import React, { useEffect, useState } from 'react';
import {
  Play,
  Trophy,
  BarChart3,
  Clock,
  AlertCircle,
  Download,
  FileJson,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../api.js';

const ALL_SIZES = [1000, 10000, 50000, 100000, 200000, 300000];

const METRIC_LABELS = {
  insertMs: 'Insertion Time (ms)',
  searchMs: 'Search Time (ms)',
  updateMs: 'Update Time (ms)',
  deleteMs: 'Deletion Time (ms)',
  rangeMs: 'Range Query Time (ms)',
  batchMs: 'Batch Queue Time (ms)',
};

function fmtMs(val) {
  if (val === null || val === undefined) return '—';
  return Number(val).toFixed(3);
}

function fmtSize(n) {
  return n >= 1000 ? `${n / 1000}K` : String(n);
}

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function benchmarkToCsv(bench) {
  const header = [
    'datasetSize', 'iterations', 'order', 'queryCount', 'updateCount', 'deleteCount', 'rangeMatches',
    'avlInsertMs', 'rbInsertMs', 'hashInsertMs',
    'avlSearchMs', 'rbSearchMs', 'hashSearchMs',
    'avlUpdateMs', 'rbUpdateMs', 'hashUpdateMs',
    'avlDeleteMs', 'rbDeleteMs', 'hashDeleteMs',
    'avlRangeMs', 'rbRangeMs',
    'avlBatchMs', 'rbBatchMs', 'hashBatchMs',
    'idealLog2', 'avlHeight', 'rbHeight',
    'avlInsertRot', 'avlDeleteRot', 'avlTotalRot',
    'rbInsertRot', 'rbDeleteRot', 'rbTotalRot', 'rbRecolorings',
    'avlComparisons', 'rbComparisons', 'hashComparisons',
    'hashCollisions', 'hashLoadFactor',
  ];
  const lines = [header.join(',')];
  for (const r of bench.rows) {
    lines.push([
      r.datasetSize, r.iterations, r.order, r.queryCount, r.updateCount, r.deleteCount, r.rangeMatches,
      r.insertMs.avl, r.insertMs.rb, r.insertMs.hash,
      r.searchMs.avl, r.searchMs.rb, r.searchMs.hash,
      r.updateMs.avl, r.updateMs.rb, r.updateMs.hash,
      r.deleteMs.avl, r.deleteMs.rb, r.deleteMs.hash,
      r.rangeMs.avl, r.rangeMs.rb,
      r.batchMs.avl, r.batchMs.rb, r.batchMs.hash,
      r.height.idealLog2, r.height.avl, r.height.rb,
      r.rotations.avlInsert, r.rotations.avlDelete, r.rotations.avlTotal,
      r.rotations.rbInsert, r.rotations.rbDelete, r.rotations.rbTotal, r.rotations.rbRecolorings,
      r.comparisons.avl, r.comparisons.rb, r.comparisons.hash,
      r.hashStats.collisions, r.hashStats.loadFactor,
    ].join(','));
  }
  return lines.join('\n');
}

function winCls(winner, name, baseCls) {
  return winner === name ? `${baseCls} font-extrabold` : 'text-slate-600';
}

export default function BenchmarkPage({ notify }) {
  const [bench, setBench] = useState(null);
  const [selectedSizes, setSelectedSizes] = useState(ALL_SIZES);
  const [iterations, setIterations] = useState(2);
  const [order, setOrder] = useState('random');
  const [metric, setMetric] = useState('insertMs');
  const [focusSize, setFocusSize] = useState(null);
  const [logScaleComp, setLogScaleComp] = useState(true);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    api.latestBenchmark().then((res) => {
      if (res && res.rows?.length) {
        setBench(res);
        setFocusSize(res.rows[res.rows.length - 1].datasetSize);
      }
    }).catch(() => {});
  }, []);

  const toggleSize = (sz) => {
    setSelectedSizes((prev) =>
      prev.includes(sz) ? prev.filter((x) => x !== sz) : [...prev, sz].sort((a, b) => a - b)
    );
  };

  const handleRun = async () => {
    if (!selectedSizes.length) {
      notify('Select at least one dataset size.', 'error');
      return;
    }
    setRunning(true);
    try {
      const res = await api.runBenchmark(selectedSizes, iterations, 42, order);
      setBench(res);
      if (res.rows?.length) setFocusSize(res.rows[res.rows.length - 1].datasetSize);
      notify(`Benchmark completed across ${res.rows.length} sizes in ${(res.totalElapsedMs / 1000).toFixed(2)}s`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const rows = bench?.rows || [];
  const largest = rows.length ? rows[rows.length - 1] : null;
  const activeRow = rows.find((r) => r.datasetSize === focusSize) || largest;

  const lineData = rows.map((r) => ({
    size: fmtSize(r.datasetSize),
    AVL: r[metric]?.avl ?? 0,
    'Red-Black': r[metric]?.rb ?? 0,
    ...(metric !== 'rangeMs' ? { 'Hash Table': r[metric]?.hash ?? 0 } : {}),
  }));

  const breakdownData = activeRow
    ? [
        { workload: 'Insert', AVL: activeRow.insertMs.avl, 'Red-Black': activeRow.insertMs.rb, 'Hash Table': activeRow.insertMs.hash },
        { workload: 'Search', AVL: activeRow.searchMs.avl, 'Red-Black': activeRow.searchMs.rb, 'Hash Table': activeRow.searchMs.hash },
        { workload: 'Update', AVL: activeRow.updateMs.avl, 'Red-Black': activeRow.updateMs.rb, 'Hash Table': activeRow.updateMs.hash },
        { workload: 'Delete', AVL: activeRow.deleteMs.avl, 'Red-Black': activeRow.deleteMs.rb, 'Hash Table': activeRow.deleteMs.hash },
        { workload: 'Range', AVL: activeRow.rangeMs.avl, 'Red-Black': activeRow.rangeMs.rb, 'Hash Table': 0 },
        { workload: 'Batch', AVL: activeRow.batchMs.avl, 'Red-Black': activeRow.batchMs.rb, 'Hash Table': activeRow.batchMs.hash },
      ]
    : [];

  const heightData = rows.map((r) => ({
    size: fmtSize(r.datasetSize),
    AVL: r.height.avl,
    'Red-Black': r.height.rb,
    'Ideal log₂(n)': r.height.idealLog2,
  }));

  const rotationData = rows.map((r) => ({
    size: fmtSize(r.datasetSize),
    'AVL Total': r.rotations.avlTotal,
    'RB Total': r.rotations.rbTotal,
  }));

  const compData = rows.map((r) => ({
    size: fmtSize(r.datasetSize),
    AVL: r.comparisons.avl,
    'Red-Black': r.comparisons.rb,
    'Hash Table': r.comparisons.hash,
  }));

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Performance Benchmark Comparison</h2>
          <p className="text-xs text-slate-500">
            Real C++17 <span className="font-mono font-semibold">std::chrono::steady_clock</span> benchmarks — identical datasets, seeds &amp; workloads across AVL, Red-Black &amp; Hash Table
          </p>
        </div>
        {bench && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => downloadBlob(benchmarkToCsv(bench), `benchmark_${bench.order}.csv`, 'text/csv;charset=utf-8')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              onClick={() => downloadBlob(JSON.stringify(bench, null, 2), `benchmark_${bench.order}.json`, 'application/json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileJson className="h-3.5 w-3.5" /> JSON
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 font-mono text-[11px] text-white">
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              {bench.timestamp} · {bench.order} · {bench.iterations} iter · seed={bench.seed} · {(bench.totalElapsedMs / 1000).toFixed(2)}s
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">Dataset Sizes (Employees)</div>
            <div className="flex flex-wrap gap-2">
              {ALL_SIZES.map((sz) => {
                const active = selectedSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    onClick={() => toggleSize(sz)}
                    className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {sz.toLocaleString()}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Iterations</label>
              <select
                value={iterations}
                onChange={(e) => setIterations(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value={1}>1 (Fast)</option>
                <option value={2}>2 (Balanced)</option>
                <option value={3}>3 (Thorough)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Input Order</label>
              <select
                value={order}
                onChange={(e) => setOrder(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="random">Random (Shuffled)</option>
                <option value="sequential">Sequential (Ascending)</option>
                <option value="reverse">Reverse (Descending)</option>
              </select>
            </div>
            <button
              onClick={handleRun}
              disabled={running}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-5 py-2.5 text-xs font-bold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {running ? 'Executing C++ Benchmarks...' : 'Run Live Benchmark'}
            </button>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="card-surface flex flex-col items-center justify-center py-16 text-center">
          <BarChart3 className="h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-700">No Benchmark Data Yet</p>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Click <strong>Run Live Benchmark</strong> to execute real C++17 benchmarks for AVL Tree, Red-Black Tree, and Hash Table up to 300,000 employee records.
          </p>
        </div>
      ) : (
        <>
          {/* Winner Summary Cards for largest dataset */}
          {largest && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
              {[
                { label: 'Fastest Insert', w: largest.insertMs.winner },
                { label: 'Fastest Search', w: largest.searchMs.winner },
                { label: 'Fastest Update', w: largest.updateMs.winner },
                { label: 'Fastest Delete', w: largest.deleteMs.winner },
                { label: 'Fastest Range', w: largest.rangeMs.winner },
                { label: 'Fastest Batch', w: largest.batchMs.winner },
              ].map((x) => (
                <div key={x.label} className="card-surface p-3.5">
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    <Trophy className="h-3 w-3 text-amber-500" /> {x.label}
                  </div>
                  <div className="mt-1 text-xs font-extrabold text-slate-900">{x.w}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">@{largest.datasetSize.toLocaleString()} records</div>
                </div>
              ))}
            </div>
          )}

          {/* Metric Line Chart + Focused Size Workload Breakdown */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="card-surface p-5 xl:col-span-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{METRIC_LABELS[metric]}</h3>
                  <p className="text-xs text-slate-500">Average time across iterations (lower is faster)</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(METRIC_LABELS).map(([k, lbl]) => (
                    <button
                      key={k}
                      onClick={() => setMetric(k)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        metric === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {lbl.replace(' Time (ms)', '')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={lineData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="size" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="ms" />
                    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="AVL" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="Red-Black" stroke="#7c3aed" strokeWidth={2.5} dot={{ r: 4 }} />
                    {metric !== 'rangeMs' && (
                      <Line type="monotone" dataKey="Hash Table" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Single-Size Workload Breakdown */}
            <div className="card-surface p-5 xl:col-span-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Workload Breakdown @{activeRow?.datasetSize.toLocaleString()}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {activeRow?.queryCount.toLocaleString()} queries · {activeRow?.updateCount.toLocaleString()} updates · {activeRow?.deleteCount.toLocaleString()} deletes · {activeRow?.rangeMatches.toLocaleString()} range hits
                  </p>
                </div>
              </div>
              <div className="mb-3 flex flex-wrap gap-1">
                {rows.map((r) => (
                  <button
                    key={r.datasetSize}
                    onClick={() => setFocusSize(r.datasetSize)}
                    className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                      activeRow?.datasetSize === r.datasetSize
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {fmtSize(r.datasetSize)}
                  </button>
                ))}
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={breakdownData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="workload" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} unit="ms" />
                    <Tooltip contentStyle={{ borderRadius: 10, fontSize: 11 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="AVL" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Red-Black" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Hash Table" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Secondary Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="card-surface p-5">
              <h3 className="text-sm font-bold text-slate-900">Tree Height vs Ideal</h3>
              <p className="mb-3 text-[11px] text-slate-500">AVL ≤ 1.44 log₂(n) vs RB ≤ 2 log₂(n)</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={heightData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="size" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={{ borderRadius: 10, fontSize: 11 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="AVL" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Red-Black" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Ideal log₂(n)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-5">
              <h3 className="text-sm font-bold text-slate-900">Total Rotations</h3>
              <p className="mb-3 text-[11px] text-slate-500">Insert + delete structural rotations</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rotationData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="size" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={{ borderRadius: 10, fontSize: 11 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="AVL Total" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="RB Total" fill="#9333ea" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Key Comparisons</h3>
                  <p className="text-[11px] text-slate-500">Insert + search comparison counts</p>
                </div>
                <button
                  onClick={() => setLogScaleComp((v) => !v)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    logScaleComp ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {logScaleComp ? 'Log' : 'Linear'}
                </button>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={compData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="size" tick={{ fontSize: 10 }} />
                    <YAxis
                      scale={logScaleComp ? 'log' : 'auto'}
                      domain={logScaleComp ? ['auto', 'auto'] : [0, 'auto']}
                      allowDataOverflow={false}
                      tick={{ fontSize: 10 }}
                    />
                    <Tooltip contentStyle={{ borderRadius: 10, fontSize: 11 }} formatter={(v) => Number(v).toLocaleString()} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="AVL" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Red-Black" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Hash Table" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Full Timing Table */}
          <div className="card-surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
              <h3 className="text-sm font-bold text-slate-900">Execution Times Table (milliseconds — winners bolded)</h3>
              <span className="text-[11px] text-slate-500">Order: <strong>{bench.order}</strong> · Seed: <strong>{bench.seed}</strong></span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Records</th>
                    <th className="px-2.5 py-2.5">AVL Ins</th>
                    <th className="px-2.5 py-2.5">RB Ins</th>
                    <th className="px-2.5 py-2.5">HT Ins</th>
                    <th className="px-2.5 py-2.5">AVL Srch</th>
                    <th className="px-2.5 py-2.5">RB Srch</th>
                    <th className="px-2.5 py-2.5">HT Srch</th>
                    <th className="px-2.5 py-2.5">AVL Upd</th>
                    <th className="px-2.5 py-2.5">RB Upd</th>
                    <th className="px-2.5 py-2.5">HT Upd</th>
                    <th className="px-2.5 py-2.5">AVL Del</th>
                    <th className="px-2.5 py-2.5">RB Del</th>
                    <th className="px-2.5 py-2.5">HT Del</th>
                    <th className="px-2.5 py-2.5">AVL Rng</th>
                    <th className="px-2.5 py-2.5">RB Rng</th>
                    <th className="px-2.5 py-2.5">AVL Bat</th>
                    <th className="px-2.5 py-2.5">RB Bat</th>
                    <th className="px-2.5 py-2.5">HT Bat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <tr key={r.datasetSize} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-bold text-slate-900">{r.datasetSize.toLocaleString()}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.insertMs.winner, 'AVL Tree', 'text-blue-700')}`}>{fmtMs(r.insertMs.avl)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.insertMs.winner, 'Red-Black Tree', 'text-purple-700')}`}>{fmtMs(r.insertMs.rb)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.insertMs.winner, 'Hash Table', 'text-emerald-700')}`}>{fmtMs(r.insertMs.hash)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.searchMs.winner, 'AVL Tree', 'text-blue-700')}`}>{fmtMs(r.searchMs.avl)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.searchMs.winner, 'Red-Black Tree', 'text-purple-700')}`}>{fmtMs(r.searchMs.rb)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.searchMs.winner, 'Hash Table', 'text-emerald-700')}`}>{fmtMs(r.searchMs.hash)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.updateMs.winner, 'AVL Tree', 'text-blue-700')}`}>{fmtMs(r.updateMs.avl)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.updateMs.winner, 'Red-Black Tree', 'text-purple-700')}`}>{fmtMs(r.updateMs.rb)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.updateMs.winner, 'Hash Table', 'text-emerald-700')}`}>{fmtMs(r.updateMs.hash)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.deleteMs.winner, 'AVL Tree', 'text-blue-700')}`}>{fmtMs(r.deleteMs.avl)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.deleteMs.winner, 'Red-Black Tree', 'text-purple-700')}`}>{fmtMs(r.deleteMs.rb)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.deleteMs.winner, 'Hash Table', 'text-emerald-700')}`}>{fmtMs(r.deleteMs.hash)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.rangeMs.winner, 'AVL Tree', 'text-blue-700')}`}>{fmtMs(r.rangeMs.avl)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.rangeMs.winner, 'Red-Black Tree', 'text-purple-700')}`}>{fmtMs(r.rangeMs.rb)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.batchMs.winner, 'AVL Tree', 'text-blue-700')}`}>{fmtMs(r.batchMs.avl)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.batchMs.winner, 'Red-Black Tree', 'text-purple-700')}`}>{fmtMs(r.batchMs.rb)}</td>
                      <td className={`px-2.5 py-2.5 ${winCls(r.batchMs.winner, 'Hash Table', 'text-emerald-700')}`}>{fmtMs(r.batchMs.hash)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Structural, Rotation, Recoloring & Hash Metrics Table */}
          <div className="card-surface overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3">
              <h3 className="text-sm font-bold text-slate-900">Structural, Rotation, Recoloring &amp; Hash Table Metrics</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Records</th>
                    <th className="px-2.5 py-2.5">Iters</th>
                    <th className="px-2.5 py-2.5">Ideal log₂</th>
                    <th className="px-2.5 py-2.5">AVL H</th>
                    <th className="px-2.5 py-2.5">RB H</th>
                    <th className="px-2.5 py-2.5">AVL Rot (Ins/Del)</th>
                    <th className="px-2.5 py-2.5">RB Rot (Ins/Del)</th>
                    <th className="px-2.5 py-2.5">RB Recolors</th>
                    <th className="px-2.5 py-2.5">AVL Cmp</th>
                    <th className="px-2.5 py-2.5">RB Cmp</th>
                    <th className="px-2.5 py-2.5">HT Cmp</th>
                    <th className="px-2.5 py-2.5">HT Collisions</th>
                    <th className="px-2.5 py-2.5">HT LF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <tr key={r.datasetSize} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-bold text-slate-900">{r.datasetSize.toLocaleString()}</td>
                      <td className="px-2.5 py-2.5 text-slate-500">{r.iterations}</td>
                      <td className="px-2.5 py-2.5 text-slate-500">{r.height.idealLog2}</td>
                      <td className="px-2.5 py-2.5 font-semibold text-blue-700">{r.height.avl}</td>
                      <td className="px-2.5 py-2.5 font-semibold text-purple-700">{r.height.rb}</td>
                      <td className="px-2.5 py-2.5 text-slate-700">{Math.round(r.rotations.avlInsert).toLocaleString()} / {Math.round(r.rotations.avlDelete).toLocaleString()}</td>
                      <td className="px-2.5 py-2.5 text-slate-700">{Math.round(r.rotations.rbInsert).toLocaleString()} / {Math.round(r.rotations.rbDelete).toLocaleString()}</td>
                      <td className="px-2.5 py-2.5 text-amber-700">{Math.round(r.rotations.rbRecolorings).toLocaleString()}</td>
                      <td className="px-2.5 py-2.5 text-blue-700">{Math.round(r.comparisons.avl).toLocaleString()}</td>
                      <td className="px-2.5 py-2.5 text-purple-700">{Math.round(r.comparisons.rb).toLocaleString()}</td>
                      <td className="px-2.5 py-2.5 text-emerald-700">{Math.round(r.comparisons.hash).toLocaleString()}</td>
                      <td className="px-2.5 py-2.5 text-slate-700">{Math.round(r.hashStats.collisions).toLocaleString()}</td>
                      <td className="px-2.5 py-2.5 text-slate-700">{r.hashStats.loadFactor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Academic Analysis */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="card-surface p-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700">Why AVL Achieves Shorter Height</h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                AVL enforces a strict balance factor <span className="font-mono">|BF| ≤ 1</span> at every node, bounding height to{' '}
                <span className="font-mono">~1.44 log₂(n+2)</span>. Under sorted input at 300K, AVL maintains near-optimal height compared to Red-Black&apos;s right-leaning spine.
              </p>
            </div>
            <div className="card-surface p-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-purple-700">Why Red-Black Rotates Less</h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Red-Black Trees allow height up to <span className="font-mono">2 log₂(n+1)</span>, trading slight extra height for at most{' '}
                <strong>2 rotations on insert</strong> and <strong>3 on delete</strong> (plus cheap recoloring), excelling under write-heavy random workloads.
              </p>
            </div>
            <div className="card-surface p-5">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700">
                <AlertCircle className="h-3.5 w-3.5" /> Hash Table Ordering Limitation
              </h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Hash Tables dominate exact-ID lookups in <span className="font-mono">O(1)</span> average time, but they cannot perform ordered inorder reporting or efficient range queries without scanning all buckets (<span className="font-mono">O(n)</span>).
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

