import React, { useEffect, useState, useRef } from 'react';
import {
  Plus,
  Search,
  Upload,
  Download,
  Edit3,
  Trash2,
  Database,
  Filter,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Zap,
} from 'lucide-react';
import { api } from '../api.js';
import Modal from '../components/Modal.jsx';

const EMPTY_FORM = {
  id: '',
  fullName: '',
  department: 'Engineering',
  designation: '',
  age: 28,
  salary: 85000,
  email: '',
  joiningDate: new Date().toISOString().slice(0, 10),
};

export default function EmployeesPage({ departments, notify, onDataChanged }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ totalEmployees: 0, totalFiltered: 0, page: 1, totalPages: 1, queryMs: 0, source: 'AVL Tree' });
  const [page, setPage] = useState(1);
  const [dept, setDept] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [minId, setMinId] = useState('');
  const [maxId, setMaxId] = useState('');
  const [source, setSource] = useState('avl');
  const [loading, setLoading] = useState(false);

  // Live comparative lookup by ID
  const [lookupId, setLookupId] = useState('');
  const [lookupResult, setLookupResult] = useState(null);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [genOpen, setGenOpen] = useState(false);
  const [genCount, setGenCount] = useState(1000);
  const [genOrder, setGenOrder] = useState('random');
  const [generating, setGenerating] = useState(false);

  const fileInputRef = useRef(null);

  const load = async (targetPage = page, overrides = null) => {
    setLoading(true);
    const activeDept = overrides?.dept !== undefined ? overrides.dept : dept;
    const activeSearch = overrides?.searchText !== undefined ? overrides.searchText : searchText;
    const activeMinId = overrides?.minId !== undefined ? overrides.minId : minId;
    const activeMaxId = overrides?.maxId !== undefined ? overrides.maxId : maxId;
    const activeSource = overrides?.source !== undefined ? overrides.source : source;
    try {
      const res = await api.listEmployees({
        page: targetPage,
        pageSize: 20,
        department: activeDept === 'ALL' ? '' : activeDept,
        q: activeSearch.trim(),
        minId: activeMinId.trim(),
        maxId: activeMaxId.trim(),
        source: activeSource,
      });
      setRows(res.items || []);
      setMeta(res);
      setPage(res.page || 1);
    } catch (err) {
      notify(err.message || 'Failed to load employees', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
  }, [dept, source]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        id: Number(form.id),
        fullName: form.fullName.trim(),
        department: form.department,
        designation: form.designation.trim(),
        age: Number(form.age),
        salary: Number(form.salary),
        email: form.email.trim(),
        joiningDate: form.joiningDate.trim(),
      };
      if (editing) {
        await api.updateEmployee(payload.id, payload);
        notify(`Updated Employee #${payload.id} across AVL, RB & Hash Table`);
      } else {
        const res = await api.addEmployee(payload);
        notify(`Added Employee #${payload.id} (AVL rot: ${res.avlRotations}, RB rot: ${res.rbRotations})`);
      }
      setFormOpen(false);
      setForm(EMPTY_FORM);
      await load(editing ? page : 1);
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteEmployee(id);
      notify(`Deleted Employee #${id} from all 3 indexes`);
      await load(page);
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleLookup = async (e) => {
    e.preventDefault();
    if (!lookupId) return;
    try {
      const res = await api.searchEmployee(Number(lookupId));
      setLookupResult(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleExport = async () => {
    try {
      const csv = await api.exportCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'employees_export.csv';
      a.click();
      URL.revokeObjectURL(url);
      notify(`Exported ${meta.totalEmployees.toLocaleString()} employees to CSV`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await api.importCsv(text, false);
      notify(`Imported ${res.imported} records (${res.duplicatesSkipped} duplicates skipped, ${res.parseErrors} parse errors)`);
      await load(1);
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.generateEmployees(Number(genCount), genOrder, 42);
      notify(`Loaded ${res.loaded.toLocaleString()} records in ${res.elapsedMs}ms (AVL h=${res.avlHeight}, RB h=${res.rbHeight})`);
      setGenOpen(false);
      await load(1);
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const openAdd = () => {
    setEditing(false);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (emp) => {
    setEditing(true);
    setForm({ ...emp, id: String(emp.id), age: emp.age, salary: emp.salary });
    setFormOpen(true);
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Employee Management</h2>
          <p className="text-xs text-slate-500">
            Ordered reporting via <span className="font-semibold text-blue-600">{meta.source}</span> inorder traversal ·{' '}
            <span className="font-mono font-semibold text-slate-700">{meta.totalEmployees.toLocaleString()}</span> total records ·
            Query time: <span className="font-mono font-semibold text-emerald-600">{meta.queryMs} ms</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleImportFile} />
          <button
            onClick={() => setGenOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Database className="h-3.5 w-3.5 text-purple-600" />
            Generate Dataset
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5 text-blue-600" />
            Import CSV
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Export CSV
          </button>
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            Add Employee
          </button>
        </div>
      </div>

      {/* Live 3-Way ID Lookup Bar */}
      <div className="card-surface p-4">
        <form onSubmit={handleLookup} className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Zap className="h-4 w-4 text-amber-500" />
            3-Way Live Lookup by ID:
          </div>
          <input
            type="number"
            min="1"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
            placeholder="Enter Employee ID (e.g. 1015)"
            className="w-56 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Compare Search
          </button>
          {lookupResult && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-mono font-semibold text-blue-700">
                AVL: {lookupResult.lookup.avl.microseconds}µs ({lookupResult.lookup.avl.comparisons} cmp)
              </span>
              <span className="rounded-lg bg-purple-50 px-2.5 py-1 font-mono font-semibold text-purple-700">
                RB: {lookupResult.lookup.rb.microseconds}µs ({lookupResult.lookup.rb.comparisons} cmp)
              </span>
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-mono font-semibold text-emerald-700">
                Hash: {lookupResult.lookup.hash.microseconds}µs ({lookupResult.lookup.hash.comparisons} cmp, bucket #{lookupResult.lookup.hash.bucketIndex})
              </span>
              <span className={`font-semibold ${lookupResult.found ? 'text-emerald-700' : 'text-rose-600'}`}>
                {lookupResult.found ? `Found: ${lookupResult.employee.fullName}` : 'Not Found'}
              </span>
            </div>
          )}
        </form>
      </div>

      {/* Filters & Range Query */}
      <div className="card-surface p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              placeholder="Filter name, ID, email..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5 md:col-span-3">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="number"
              placeholder="Min ID"
              value={minId}
              onChange={(e) => setMinId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono outline-none focus:border-blue-500"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="number"
              placeholder="Max ID"
              value={maxId}
              onChange={(e) => setMaxId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono outline-none focus:border-blue-500"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
            >
              <option value="avl">Query via AVL Tree</option>
              <option value="rb">Query via Red-Black Tree</option>
            </select>
          </div>
          <div className="flex gap-1.5 md:col-span-2">
            <button
              onClick={() => load(1)}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Filter className="h-3.5 w-3.5" />
              Apply
            </button>
            <button
              onClick={() => {
                setSearchText('');
                setMinId('');
                setMaxId('');
                setDept('ALL');
                load(1, { dept: 'ALL', searchText: '', minId: '', maxId: '' });
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Emp ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Designation</th>
                <th className="px-4 py-3">Age</th>
                <th className="px-4 py-3">Salary</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Joining Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">Loading sorted records from C++ tree...</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">No employees match the current filter.</td>
                </tr>
              ) : (
                rows.map((e) => (
                  <tr key={e.id} className="transition hover:bg-blue-50/30">
                    <td className="px-4 py-3 font-mono font-bold text-blue-700">#{e.id}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{e.fullName}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {e.department}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{e.designation}</td>
                    <td className="px-4 py-3 text-slate-600">{e.age}</td>
                    <td className="px-4 py-3 font-mono font-medium text-slate-800">
                      ${Number(e.salary).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{e.email}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{e.joiningDate}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEdit(e)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                          title="Edit employee"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(e.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete employee"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
          <span>
            Showing page <span className="font-semibold text-slate-900">{meta.page}</span> of{' '}
            <span className="font-semibold text-slate-900">{meta.totalPages}</span> ({meta.totalFiltered.toLocaleString()} matching)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => load(page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              disabled={page >= meta.totalPages}
              onClick={() => load(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Add/Edit Employee Modal */}
      <Modal
        open={formOpen}
        title={editing ? `Edit Employee #${form.id}` : 'Add New Employee'}
        subtitle="Validated in C++ and inserted into AVL Tree, Red-Black Tree, Hash Table & History Linked List"
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Employee ID *</label>
            <input
              type="number"
              min="1"
              required
              disabled={editing}
              value={form.id}
              onChange={(e) => setForm({ ...form, id: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono outline-none focus:border-blue-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Department *</label>
            <select
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
            >
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Designation *</label>
            <input
              type="text"
              required
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Age (18–80) *</label>
            <input
              type="number"
              min="18"
              max="80"
              required
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Salary (USD) *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={form.salary}
              onChange={(e) => setForm({ ...form, salary: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Email *</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Joining Date *</label>
            <input
              type="date"
              required
              value={form.joiningDate}
              onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Insert Employee'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Generate Modal */}
      <Modal
        open={genOpen}
        title="Generate Large Synthetic Dataset"
        subtitle="Replaces the active primary index using C++ DataGenerator (up to 300,000 employee records)"
        onClose={() => setGenOpen(false)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Record Count</label>
            <select
              value={genCount}
              onChange={(e) => setGenCount(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
            >
              {[50, 500, 1000, 10000, 50000, 100000, 200000, 300000].map((c) => (
                <option key={c} value={c}>{c.toLocaleString()} employees</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Insertion Order</label>
            <select
              value={genOrder}
              onChange={(e) => setGenOrder(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
            >
              <option value="random">Random (Shuffled, seed=42)</option>
              <option value="sequential">Sequential (Ascending 1001..N)</option>
              <option value="reverse">Reverse (Descending N..1001)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setGenOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
              Cancel
            </button>
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
            >
              {generating ? 'Building Trees...' : 'Generate & Index'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

