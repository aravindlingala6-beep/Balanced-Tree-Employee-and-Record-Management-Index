import React, { useEffect, useState } from 'react';
import { History, Search, Trash2, ArrowRight } from 'lucide-react';
import { api } from '../api.js';

export default function HistoryPage({ notify }) {
  const [data, setData] = useState({ totalEntries: 0, entries: [] });
  const [filterId, setFilterId] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async (empId = 0) => {
    setLoading(true);
    try {
      const res = await api.getHistory(empId, 300);
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(0);
  }, []);

  const handleFilter = (e) => {
    e.preventDefault();
    load(filterId ? Number(filterId) : 0);
  };

  const handleClear = async () => {
    try {
      await api.clearHistory();
      notify('Cleared change history linked list', 'info');
      load(0);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const opBadge = (op = '') => {
    if (op.includes('INSERT')) return 'bg-blue-100 text-blue-700';
    if (op.includes('UPDATE')) return 'bg-amber-100 text-amber-800';
    if (op.includes('DELETE')) return 'bg-rose-100 text-rose-700';
    return 'bg-purple-100 text-purple-700';
  };

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Employee Change History (Singly Linked List)</h2>
          <p className="text-xs text-slate-500">
            Tracks insertions, updates, deletions, batch runs &amp; CSV imports in a custom C++17 singly linked list (head-inserted, newest first)
          </p>
        </div>
        <button
          onClick={handleClear}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear History
        </button>
      </div>

      {/* Filter Bar */}
      <div className="card-surface p-4">
        <form onSubmit={handleFilter} className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="number"
              min="1"
              value={filterId}
              onChange={(e) => setFilterId(e.target.value)}
              placeholder="Filter by Employee ID..."
              className="w-52 rounded-lg border border-slate-200 py-2 pl-8 pr-3 font-mono text-xs outline-none focus:border-blue-500"
            />
          </div>
          <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            Filter
          </button>
          <button
            type="button"
            onClick={() => { setFilterId(''); load(0); }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Show All
          </button>
          <span className="ml-auto font-mono text-xs text-slate-500">
            Total Linked List Nodes: <strong className="text-slate-900">{data.totalEntries}</strong>
          </span>
        </form>
      </div>

      {/* Entries */}
      <div className="card-surface p-5">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Traversing linked list...</div>
        ) : data.entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-slate-400">
            <History className="h-8 w-8 opacity-40" />
            <p className="mt-2 text-xs font-semibold text-slate-500">No history entries yet</p>
            <p className="mt-0.5 text-[11px]">Add, update, delete employees or process a batch queue to see linked-list audit nodes.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.entries.map((entry, idx) => (
              <div key={entry.entryId} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                      Node #{entry.entryId}
                    </span>
                    <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${opBadge(entry.operation)}`}>
                      {entry.operation}
                    </span>
                    {entry.employeeId > 0 && (
                      <span className="font-mono text-xs font-bold text-blue-700">Employee #{entry.employeeId}</span>
                    )}
                    {idx < data.entries.length - 1 && (
                      <span className="hidden items-center gap-1 text-[10px] text-slate-400 sm:inline-flex">
                        <ArrowRight className="h-3 w-3" /> next: #{data.entries[idx + 1].entryId}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">{entry.timestamp}</span>
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2 text-[11px] md:grid-cols-2">
                  <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/60">
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Previous Value</div>
                    <div className="mt-0.5 break-words font-mono text-slate-600">{entry.previousValue}</div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/60">
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Updated Value</div>
                    <div className="mt-0.5 break-words font-mono text-slate-900">{entry.updatedValue}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

