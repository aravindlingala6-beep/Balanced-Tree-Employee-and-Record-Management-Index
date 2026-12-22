import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  Gauge,
  Layers,
  ShieldCheck,
} from 'lucide-react';

export default function ProjectInfoPage() {
  const objectives = [
    'Implement self-balancing AVL Tree and Red-Black Tree manually in C++17 without relying on std::map or std::set.',
    'Support efficient exact lookups, updates, deletions, ordered traversals, and ID range queries on employee records.',
    'Provide empirical side-by-side benchmarking against a custom separate-chaining Hash Table up to 300,000 records.',
    'Maintain structural integrity through automated invariant checks and a sorted reference comparison.',
  ];

  const requirements = [
    'Add, search, update, and delete employee records keyed by unique positive Employee ID.',
    'Perform ordered inorder traversal and inclusive ID range queries [L, R].',
    'Process bulk insert, update, and delete requests in strict FIFO order via a linked queue.',
    'Track employee operation history (newest first) with filtering by Employee ID.',
    'Import/export employee datasets via CSV and inspect live Hash Table collisions and load factor.',
    'Visualize step-by-step AVL rotations and Red-Black recoloring/fix-up operations from C++ snapshots.',
  ];

  const dataStructures = [
    {
      name: 'AVL Tree',
      file: 'AVLTree.hpp',
      accent: 'text-blue-700 bg-blue-50 border-blue-100',
      summary:
        'Height-balanced BST maintaining |balance factor| ≤ 1 via LL, RR, LR, and RL rotations, with step-by-step operation tracing.',
    },
    {
      name: 'Red-Black Tree',
      file: 'RedBlackTree.hpp',
      accent: 'text-purple-700 bg-purple-50 border-purple-100',
      summary:
        'CLRS-style balanced BST using a BLACK NIL sentinel node, parent pointers, recoloring, and left/right rotation fix-ups.',
    },
    {
      name: 'Hash Table',
      file: 'HashTable.hpp',
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-100',
      summary:
        'Separate-chaining hash table providing average O(1) exact-key lookups while tracking collisions, load factor, and chain lengths.',
    },
    {
      name: 'FIFO Queue',
      file: 'BatchQueue.hpp',
      accent: 'text-amber-700 bg-amber-50 border-amber-100',
      summary:
        'Custom linked-list queue that enqueues and processes batch insert, update, and delete operations in first-in, first-out order.',
    },
    {
      name: 'Singly Linked List',
      file: 'HistoryList.hpp',
      accent: 'text-slate-700 bg-slate-100 border-slate-200',
      summary:
        'Custom singly linked list storing change history records newest-first with optional filtering by Employee ID.',
    },
  ];

  const complexities = [
    { op: 'Insert', avl: 'O(log n)', rb: 'O(log n)', ht: 'O(1) avg / O(n) worst' },
    { op: 'Search (exact ID)', avl: 'O(log n)', rb: 'O(log n)', ht: 'O(1) avg / O(n) worst' },
    { op: 'Update (by ID)', avl: 'O(log n)', rb: 'O(log n)', ht: 'O(1) avg / O(n) worst' },
    { op: 'Delete', avl: 'O(log n)', rb: 'O(log n)', ht: 'O(1) avg / O(n) worst' },
    { op: 'Ordered Traversal', avl: 'O(n)', rb: 'O(n)', ht: 'Not supported (requires sorting)' },
    { op: 'Range Queries [L, R]', avl: 'O(log n + k)', rb: 'O(log n + k)', ht: 'O(n) full scan' },
    { op: 'Height Bound', avl: '≤ 1.44 log₂(n + 2)', rb: '≤ 2 log₂(n + 1)', ht: 'N/A' },
    { op: 'Space Complexity', avl: 'O(n)', rb: 'O(n)', ht: 'O(n + m)' },
  ];

  const benchmarkMetrics = [
    { label: 'Execution Time', desc: 'High-resolution timing measured in C++ with std::chrono.' },
    { label: 'Tree Height', desc: 'Actual AVL and Red-Black heights compared against ideal log₂(n).' },
    { label: 'Rotations', desc: 'Insert/delete rotation counts plus Red-Black recoloring counts.' },
    { label: 'Comparisons', desc: 'Key comparisons recorded during insert, search, update, and delete.' },
    { label: 'Dataset Scale', desc: 'Configurable runs up to 300,000 records (e.g. 1K to 300K).' },
  ];

  const validationChecks = [
    {
      title: 'AVL Invariants',
      desc: 'Verifies strict BST ordering, stored node heights, and balance factors ∈ {-1, 0, +1}.',
    },
    {
      title: 'Red-Black Invariants',
      desc: 'Checks BST ordering, BLACK root, BLACK NIL sentinel integrity, parent links, no double-RED violations, and equal black height.',
    },
    {
      title: 'Sorted Reference Comparison',
      desc: 'Compares AVL inorder output, Red-Black inorder output, Hash Table lookups, and range query slices against a sorted reference vector.',
    },
    {
      title: 'Insert & Delete Validation',
      desc: 'Automated C++ tests cover empty/single-node trees, duplicate rejection, LL/RR/LR/RL rotations, leaf/one-child/two-child/root deletions, and a 300,000-record stress test with 30,000 deletions.',
    },
  ];

  const guarantees = [
    'No std::map or std::set substitutes for the balanced trees.',
    'All metrics, validations, and visualizations come from the live C++17 backend.',
    'Deterministic seeds for reproducible datasets and benchmarks.',
    'CSV persistence with import/export support.',
  ];

  return (
    <div className="animate-fade-in space-y-5">
      {/* 1. Project Overview */}
      <div className="card-surface bg-gradient-to-br from-white to-slate-50 p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 text-white shadow-md">
            <BookOpen className="h-6 w-6" />
          </div>
          <div className="space-y-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                Project 18 · Advanced Data Structures (ADS)
              </span>
              <h2 className="mt-0.5 text-xl font-extrabold text-slate-900">
                Balanced-Tree Employee and Record Management Index
              </h2>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Problem Statement
              </h3>
              <p className="mt-1 max-w-4xl text-xs leading-relaxed text-slate-600">
                Build a balanced-tree employee and record management indexing engine in C++17 that stores employee records
                keyed by unique Employee ID, supports fast exact lookups, updates, deletions, ordered traversals, and
                range queries, and empirically compares AVL Tree, Red-Black Tree, and Hash Table performance across
                large datasets up to 300,000 records.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Objectives</h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600">
              {objectives.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Functional Requirements
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600">
              {requirements.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 2. Mandatory Data Structures */}
      <div className="card-surface p-5">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Cpu className="h-4 w-4 text-blue-600" /> Mandatory Data Structures (C++17)
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {dataStructures.map((ds) => (
            <div key={ds.name} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-bold text-slate-900">{ds.name}</span>
                <span className={`w-fit rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${ds.accent}`}>
                  {ds.file}
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-600">{ds.summary}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Time Complexity Comparison */}
      <div className="card-surface overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">Time Complexity Comparison</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Operation / Property</th>
                <th className="px-5 py-3 text-blue-700">AVL Tree</th>
                <th className="px-5 py-3 text-purple-700">Red-Black Tree</th>
                <th className="px-5 py-3 text-emerald-700">Hash Table</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
              {complexities.map((c) => (
                <tr key={c.op} className="hover:bg-slate-50/70">
                  <td className="px-5 py-2.5 font-sans font-semibold text-slate-800">{c.op}</td>
                  <td className="px-5 py-2.5 text-blue-700">{c.avl}</td>
                  <td className="px-5 py-2.5 text-purple-700">{c.rb}</td>
                  <td className="px-5 py-2.5 text-emerald-700">{c.ht}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Performance & Benchmarking + 5. Validation & Testing */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card-surface p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Gauge className="h-4 w-4 text-blue-600" /> Performance &amp; Benchmarking
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Executed natively by <span className="font-mono font-semibold text-slate-700">BenchmarkEngine.hpp</span> across
            random or sequential datasets up to 300,000 records.
          </p>
          <div className="mt-3 space-y-2">
            {benchmarkMetrics.map((m) => (
              <div key={m.label} className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="font-semibold text-slate-800">{m.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-600">{m.desc}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Validation &amp; Testing
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Verified by <span className="font-mono font-semibold text-slate-700">Validator.hpp</span> and the automated
            test suite in <span className="font-mono font-semibold text-slate-700">src/tests.cpp</span>.
          </p>
          <div className="mt-3 space-y-2">
            {validationChecks.map((v) => (
              <div key={v.title} className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="font-semibold text-slate-800">{v.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-600">{v.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6. Simplified Frontend Stack & 7. Academic Guarantees */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="card-surface p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Layers className="h-4 w-4 text-purple-600" /> Frontend &amp; Backend Stack
          </div>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-purple-500" />
              <span>React frontend communicating with the C++17 REST server over JSON (<span className="font-mono text-[11px]">/api/*</span>).</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-purple-500" />
              <span>Built-in HTTP server (<span className="font-mono text-[11px]">HttpServer.hpp</span>) running on port 8080.</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-purple-500" />
              <span>Interactive UI pages for employee management, tree visualization, benchmarks, and validation.</span>
            </li>
          </ul>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Database className="h-4 w-4 text-emerald-600" /> Academic Guarantees
          </div>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
            {guarantees.map((g) => (
              <li key={g} className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>{g}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

