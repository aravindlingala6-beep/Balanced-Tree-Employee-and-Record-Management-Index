import React, { useEffect, useState } from 'react';
import { Layers, Play, Trash2, Plus, Sparkles, Clock } from 'lucide-react';
import { api } from '../api.js';

export default function BatchQueuePage({ departments, notify, onDataChanged }) {
  const [queue, setQueue] = useState({ pendingCount: 0, items: [] });
  const [opType, setOpType] = useState('INSERT');
  const [form, setForm] = useState({
    id: 9001,
    fullName: 'Batch Employee',
    department: 'Engineering',
    designation: 'Software Engineer',
    age: 29,
    salary: 92000,
    email: 'batch9001@corpindex.io',
    joiningDate: '2025-02-01',
  });
  const [lastResult, setLastResult] = useState(null);
  const [processing, setProcessing] = useState(false);

  const load = async () => {
    try {
      const res = await api.getBatch();
      setQueue(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleEnqueue = async (e) => {
    e.preventDefault();
    try {
      const op =
        opType === 'DELETE'
          ? { type: 'DELETE', targetId: Number(form.id) }
          : {
              type: opType,
              targetId: Number(form.id),
              employee: { ...form, id: Number(form.id), age: Number(form.age), salary: Number(form.salary) },
            };
      await api.enqueueBatch([op]);
      notify(`Enqueued ${opType} for Employee #${form.id}`);
      if (opType === 'INSERT') {
        const nextId = Number(form.id) + 1;
        setForm({ ...form, id: nextId, fullName: `Batch Employee ${nextId}`, email: `batch${nextId}@corpindex.io` });
      }
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const enqueueSampleMix = async () => {
    const base = Math.floor(20000 + Math.random() * 5000);
    const ops = [
      {
        type: 'INSERT',
        employee: { id: base, fullName: 'Aarav Batch', department: 'Engineering', designation: 'ML Engineer', age: 28, salary: 118000, email: `aarav${base}@corp.io`, joiningDate: '2025-01-10' },
      },
      {
        type: 'INSERT',
        employee: { id: base + 1, fullName: 'Maya Batch', department: 'Data Science', designation: 'Data Analyst', age: 26, salary: 96000, email: `maya${base + 1}@corp.io`, joiningDate: '2025-01-12' },
      },
      {
        type: 'UPDATE',
        employee: { id: base, fullName: 'Aarav Batch (Promoted)', department: 'Engineering', designation: 'Senior ML Engineer', age: 28, salary: 138000, email: `aarav${base}@corp.io`, joiningDate: '2025-01-10' },
      },
      {
        type: 'INSERT',
        employee: { id: base + 2, fullName: 'Rohan Batch', department: 'Security', designation: 'Security Analyst', age: 31, salary: 115000, email: `rohan${base + 2}@corp.io`, joiningDate: '2025-02-01' },
      },
      { type: 'DELETE', targetId: base + 1 },
    ];
    try {
      await api.enqueueBatch(ops);
      notify(`Enqueued 5 mixed FIFO batch operations (start ID ${base})`);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleProcess = async () => {
    setProcessing(true);
    try {
      const res = await api.processBatch();
      setLastResult(res);
      notify(`Processed ${res.processed} ops in ${res.elapsedMs}ms (${res.succeeded} OK, ${res.failed} failed)`);
      await load();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleClear = async () => {
    try {
      await api.clearBatch();
      notify('Cleared pending FIFO batch queue', 'info');
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">FIFO Batch Operations Queue</h2>
          <p className="text-xs text-slate-500">
            Manual linked-list Queue in C++17 — enqueue inserts, updates, and deletes, then flush sequentially across AVL, RB &amp; Hash Table
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={enqueueSampleMix}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-purple-600" />
            Enqueue Sample Batch (5)
          </button>
          <button
            onClick={handleClear}
            disabled={queue.pendingCount === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Queue
          </button>
          <button
            onClick={handleProcess}
            disabled={queue.pendingCount === 0 || processing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            {processing ? 'Processing...' : `Process Queue (${queue.pendingCount})`}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Enqueue Form */}
        <div className="card-surface p-5 lg:col-span-5">
          <h3 className="text-sm font-bold text-slate-900">Enqueue New Operation</h3>
          <form onSubmit={handleEnqueue} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Operation Type</label>
              <div className="grid grid-cols-3 gap-2">
                {['INSERT', 'UPDATE', 'DELETE'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setOpType(t)}
                    className={`rounded-lg py-2 text-xs font-bold transition ${
                      opType === t
                        ? t === 'DELETE'
                          ? 'bg-rose-600 text-white'
                          : t === 'UPDATE'
                          ? 'bg-amber-500 text-white'
                          : 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Employee ID</label>
                <input type="number" min="1" required value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs" />
              </div>
              {opType !== 'DELETE' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Full Name</label>
                  <input type="text" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
              )}
            </div>

            {opType !== 'DELETE' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Department</label>
                  <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                    {departments.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Designation</label>
                  <input type="text" required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Age (18–80)</label>
                  <input type="number" min="18" max="80" required value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Salary</label>
                  <input type="number" min="0" value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Email</label>
                  <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Joining Date</label>
                  <input type="date" required value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" /> Enqueue to FIFO Tail
            </button>
          </form>
        </div>

        {/* Pending FIFO Queue */}
        <div className="card-surface p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Layers className="h-4 w-4 text-blue-600" />
              Pending Queue ({queue.pendingCount})
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">FRONT → REAR (FIFO)</span>
          </div>

          {queue.items.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center text-slate-400">
              <p className="text-xs font-semibold">Queue is empty</p>
              <p className="mt-1 text-[11px]">Enqueue operations on the left or click "Enqueue Sample Batch".</p>
            </div>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {queue.items.map((item, idx) => (
                <div key={item.seqId} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] font-bold text-slate-400">#{idx + 1}</span>
                    <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      item.type === 'INSERT'
                        ? 'bg-blue-100 text-blue-700'
                        : item.type === 'UPDATE'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}>
                      {item.type}
                    </span>
                    <span className="font-mono font-bold text-slate-800">ID {item.targetId}</span>
                    {item.type !== 'DELETE' && (
                      <span className="text-slate-600">{item.employee?.fullName}</span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">{item.enqueuedAt}</span>
                </div>
              ))}
            </div>
          )}

          {lastResult && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-900">
                  Last Execution: {lastResult.succeeded}/{lastResult.processed} succeeded ({lastResult.failed} failed)
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700">
                  <Clock className="h-3.5 w-3.5" /> {lastResult.elapsedMs} ms
                </span>
              </div>
              <div className="mt-2 max-h-32 space-y-1 overflow-y-auto font-mono text-[11px] text-slate-700">
                {(lastResult.log || []).map((l, i) => <div key={i}>• {l}</div>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

