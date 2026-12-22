import React, { useEffect, useState } from 'react';
import { RefreshCw, Hash, Layers, AlertTriangle, Search } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { api } from '../api.js';
import StatCard from '../components/StatCard.jsx';

export default function HashTablePage({ notify }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lookupId, setLookupId] = useState('');
  const [lookupRes, setLookupRes] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.hashTable();
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleLookup = async (e) => {
    e.preventDefault();
    if (!lookupId) return;
    try {
      const res = await api.searchEmployee(Number(lookupId));
      setLookupRes(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Custom Hash Table Inspector</h2>
          <p className="text-xs text-slate-500">
            Manual separate-chaining hash table in C++17 with splitmix integer hashing &amp; automatic rehashing at load factor 0.75
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Buckets
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Buckets" value={(data?.bucketCount || 0).toLocaleString()} subtitle={`${(data?.nonEmptyBuckets || 0).toLocaleString()} non-empty buckets`} icon={Hash} accent="blue" />
        <StatCard title="Load Factor" value={Number(data?.loadFactor || 0).toFixed(4)} subtitle="Auto-rehash threshold: 0.750" icon={Layers} accent="emerald" />
        <StatCard title="Collisions" value={(data?.collisions || 0).toLocaleString()} subtitle={`Max chain: ${data?.maxChainLength || 0} · Avg: ${data?.avgChainLength || 0}`} icon={AlertTriangle} accent="amber" />
        <StatCard title="Key Comparisons" value={(data?.comparisons || 0).toLocaleString()} subtitle={`Across ${(data?.elementCount || 0).toLocaleString()} elements`} icon={Search} accent="purple" />
      </div>

      {/* Lookup comparison */}
      <div className="card-surface p-4">
        <form onSubmit={handleLookup} className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-700">Hash vs Balanced Trees Lookup:</span>
          <input
            type="number"
            min="1"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
            placeholder="Employee ID"
            className="w-40 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs outline-none focus:border-blue-500"
          />
          <button type="submit" className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
            Hash Lookup
          </button>
          {lookupRes && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                Hash Bucket #{lookupRes.lookup.hash.bucketIndex} · {lookupRes.lookup.hash.comparisons} cmp · {lookupRes.lookup.hash.microseconds}µs
              </span>
              <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700">
                AVL: {lookupRes.lookup.avl.comparisons} cmp · {lookupRes.lookup.avl.microseconds}µs
              </span>
              <span className="rounded-lg bg-purple-50 px-2.5 py-1 font-semibold text-purple-700">
                RB: {lookupRes.lookup.rb.comparisons} cmp · {lookupRes.lookup.rb.microseconds}µs
              </span>
            </div>
          )}
        </form>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Chain length histogram */}
        <div className="card-surface p-5">
          <h3 className="text-sm font-bold text-slate-900">Chain Length Distribution</h3>
          <p className="mb-4 text-xs text-slate-500">Number of buckets grouped by linked-list chain length (good hashing concentrates in 0–2)</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.chainHistogram || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="chainLength" tick={{ fontSize: 11, fill: '#64748b' }} label={{ value: 'Chain length', position: 'insideBottom', offset: -2, fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                <Bar dataKey="buckets" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Ordering Limitation Explanation */}
        <div className="card-surface flex flex-col justify-between p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Why Hash Tables Can't Replace Balanced Trees</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Our custom Hash Table achieves <span className="font-mono font-semibold text-emerald-700">O(1)</span> average exact-key lookup,
              making it unbeatable for single-ID employee searches. However, hashing intentionally scrambles key order across buckets:
            </p>
            <ul className="mt-3 space-y-2 text-xs text-slate-700">
              <li className="rounded-lg bg-slate-50 p-2.5">
                <strong className="text-slate-900">No Ordered Traversal:</strong> Producing a sorted employee report requires scanning all buckets and sorting in O(n log n).
              </li>
              <li className="rounded-lg bg-slate-50 p-2.5">
                <strong className="text-slate-900">No Efficient Range Queries:</strong> Finding IDs in [1000, 5000] requires checking every single bucket in O(n + m), vs O(log n + k) in AVL and Red-Black Trees.
              </li>
              <li className="rounded-lg bg-slate-50 p-2.5">
                <strong className="text-slate-900">Hybrid Architecture:</strong> This project keeps all three indexes synchronized to get O(1) point lookups AND O(log n + k) ordered/range operations.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Live non-empty bucket chains */}
      <div className="card-surface p-5">
        <h3 className="text-sm font-bold text-slate-900">Sample Occupied Bucket Chains</h3>
        <p className="mb-3 text-xs text-slate-500">First {data?.sampleBuckets?.length || 0} non-empty linked-list chains inside the C++ Hash Table</p>
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {(data?.sampleBuckets || []).map((b) => (
            <div key={b.index} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs">
              <span className="min-w-[78px] rounded-md bg-slate-900 px-2 py-1 text-center font-mono text-[11px] font-bold text-white">
                B[{b.index}]
              </span>
              {b.items.map((item, idx) => (
                <React.Fragment key={item.id}>
                  <span className="rounded-lg bg-white px-2.5 py-1 ring-1 ring-slate-200 font-mono text-[11px]">
                    <span className="font-bold text-blue-700">#{item.id}</span>{' '}
                    <span className="font-sans text-slate-600">{item.fullName}</span>
                  </span>
                  {idx < b.items.length - 1 && <span className="text-slate-400">→</span>}
                </React.Fragment>
              ))}
              <span className="font-mono text-[10px] text-slate-400">→ nullptr</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

