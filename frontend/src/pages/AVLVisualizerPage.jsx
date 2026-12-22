import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  FastForward,
  Shuffle,
  RefreshCw,
  ListPlus,
  CheckCircle2,
  XCircle,
  Database,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import TreeCanvas from '../components/TreeCanvas.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const DEPARTMENTS = [
  'Engineering', 'Data Science', 'Product', 'Design', 'Finance',
  'Human Resources', 'Operations', 'Security', 'Marketing', 'Sales',
];

function computeAvlSnapshotMetrics(root) {
  let count = 0;
  let maxAbsBf = 0;
  let imbalancedCount = 0;
  function dfs(n) {
    if (!n) return 0;
    count += 1;
    const lh = dfs(n.left);
    const rh = dfs(n.right);
    const bf = n.bf !== undefined ? n.bf : lh - rh;
    if (Math.abs(bf) > maxAbsBf) maxAbsBf = Math.abs(bf);
    if (Math.abs(bf) > 1) imbalancedCount += 1;
    return 1 + Math.max(lh, rh);
  }
  const height = dfs(root);
  return { count, height, maxAbsBf, imbalancedCount };
}

function findNodeInTree(root, id, uid) {
  if (!root) return null;
  if (uid !== undefined && uid !== null && root.uid === uid) return root;
  if (uid === undefined || uid === null) {
    if (root.id === id) return root;
  }
  return findNodeInTree(root.left, id, uid) || findNodeInTree(root.right, id, uid);
}

function collectIds(root, set = new Set()) {
  if (!root) return set;
  set.add(root.id);
  collectIds(root.left, set);
  collectIds(root.right, set);
  return set;
}

export default function AVLVisualizerPage({ notify }) {
  const [state, setState] = useState(null);
  const [idInput, setIdInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [deptInput, setDeptInput] = useState('Engineering');
  const [seqInput, setSeqInput] = useState('');
  const [steps, setSteps] = useState([]);
  const [stepIdx, setStepIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [selectedRef, setSelectedRef] = useState(null); // { id, uid }
  const [busy, setBusy] = useState(false);
  const [lastDelta, setLastDelta] = useState(null);
  const [seqRunning, setSeqRunning] = useState(false);
  const seqCancelRef = useRef(false);

  const load = useCallback(async (showToast = false) => {
    try {
      const res = await api.getVizTree('avl');
      setState(res);
      setSteps([]);
      setStepIdx(-1);
      setPlaying(false);
      setLastDelta(null);
      if (showToast) notify('Synced live AVL tree from C++ backend', 'info');
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [notify]);

  useEffect(() => {
    load(false);
    return () => {
      seqCancelRef.current = true;
    };
  }, [load]);

  const stepDelayMs = Math.round(980 / speed);
  const animDurationMs = Math.round(Math.min(720, stepDelayMs * 0.68));

  useEffect(() => {
    if (!playing || steps.length === 0) return;
    if (stepIdx >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStepIdx((i) => Math.min(i + 1, steps.length - 1)), stepDelayMs);
    return () => clearTimeout(t);
  }, [playing, stepIdx, steps, stepDelayMs]);

  // Keyboard shortcuts for smooth trace stepping
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && steps.length > 0) {
        e.preventDefault();
        if (stepIdx >= steps.length - 1) setStepIdx(0);
        setPlaying((p) => !p);
      } else if (e.code === 'ArrowRight' && steps.length > 0) {
        e.preventDefault();
        setPlaying(false);
        setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.code === 'ArrowLeft' && steps.length > 0) {
        e.preventDefault();
        setPlaying(false);
        setStepIdx((i) => Math.max(0, i - 1));
      } else if (e.code === 'Escape') {
        setSelectedRef(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [steps.length, stepIdx]);

  const runOperation = async (type, idOverride = null) => {
    const id = idOverride !== null ? Number(idOverride) : Number(idInput);
    if (!Number.isInteger(id) || id <= 0) {
      notify('Enter a positive integer Employee ID first.', 'error');
      return null;
    }
    if (busy) return null;
    setBusy(true);
    try {
      const prevRot = state?.rotations ?? 0;
      let res;
      if (type === 'insert') {
        res = await api.vizInsert('avl', { id, fullName: nameInput.trim(), department: deptInput });
      } else if (type === 'search') {
        res = await api.vizSearch('avl', id);
      } else {
        res = await api.vizDelete('avl', id);
      }

      if (type !== 'search') {
        setState((prev) => ({ ...prev, ...res }));
        setLastDelta({
          rotations: Math.max(0, (res.rotations ?? prevRot) - prevRot),
          op: type,
          id,
        });
      }
      if (res.steps && res.steps.length) {
        setSteps(res.steps);
        setStepIdx(0);
        setPlaying(true);
      }

      if (type === 'insert') {
        if (!res.ok) notify(`ID #${id} already exists — insertion rejected.`, 'error');
        else {
          const rotDiff = Math.max(0, (res.rotations ?? prevRot) - prevRot);
          notify(rotDiff > 0 ? `Inserted #${id} (${rotDiff} rotation${rotDiff > 1 ? 's' : ''})` : `Inserted #${id} (balanced)`);
          setNameInput('');
        }
      } else if (type === 'search') {
        if (res.found) notify(`Found #${id} (${res.employee?.fullName || 'Employee'})`);
        else notify(`ID #${id} not found in AVL tree.`, 'error');
      } else {
        if (!res.ok) notify(`ID #${id} not found — nothing deleted.`, 'error');
        else {
          if (selectedRef?.id === id) setSelectedRef(null);
          const rotDiff = Math.max(0, (res.rotations ?? prevRot) - prevRot);
          notify(rotDiff > 0 ? `Deleted #${id} (${rotDiff} rotation${rotDiff > 1 ? 's' : ''})` : `Deleted #${id}`);
        }
      }
      return res;
    } catch (err) {
      notify(err.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleRandomInsert = async () => {
    const existing = collectIds(state?.tree);
    let candidate = Math.floor(Math.random() * 99) + 1;
    let guard = 0;
    while (existing.has(candidate) && guard < 150) {
      candidate = Math.floor(Math.random() * 199) + 1;
      guard++;
    }
    setIdInput(String(candidate));
    await runOperation('insert', candidate);
  };

  const handleSequenceInsert = async () => {
    const ids = seqInput
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) {
      notify('Enter positive IDs separated by commas, e.g. 10, 20, 30, 40, 50', 'error');
      return;
    }
    seqCancelRef.current = false;
    setSeqRunning(true);
    for (const id of ids) {
      if (seqCancelRef.current) break;
      setIdInput(String(id));
      const res = await api.vizInsert('avl', { id, fullName: '', department: deptInput }).catch((err) => {
        notify(err.message, 'error');
        return null;
      });
      if (!res) break;
      setState((prev) => ({ ...prev, ...res }));
      if (res.steps && res.steps.length) {
        setSteps(res.steps);
        // Play through each step smoothly before issuing next key
        for (let i = 0; i < res.steps.length; i++) {
          if (seqCancelRef.current) break;
          setPlaying(false);
          setStepIdx(i);
          await new Promise((r) => setTimeout(r, Math.max(260, Math.round(580 / speed))));
        }
      }
    }
    setSeqRunning(false);
    if (!seqCancelRef.current) notify(`Finished inserting sequence (${ids.length} key${ids.length > 1 ? 's' : ''}).`);
  };

  const applyPreset = async (preset, hint, nextId = '') => {
    seqCancelRef.current = true;
    setSeqRunning(false);
    setBusy(true);
    try {
      const res = await api.vizPreset('avl', preset);
      setState(res);
      setSteps([]);
      setStepIdx(-1);
      setPlaying(false);
      setSelectedRef(null);
      setLastDelta(null);
      if (nextId) setIdInput(nextId);
      notify(hint, 'info');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const currentStep = stepIdx >= 0 && stepIdx < steps.length ? steps[stepIdx] : null;
  const activeTree = currentStep ? currentStep.tree : state?.tree;
  const isAnimatingStep = Boolean(currentStep && stepIdx < steps.length - 1);

  const liveMetrics = useMemo(() => computeAvlSnapshotMetrics(activeTree), [activeTree]);
  const selectedNode = useMemo(() => {
    if (!selectedRef || !activeTree) return null;
    return findNodeInTree(activeTree, selectedRef.id, selectedRef.uid) || findNodeInTree(activeTree, selectedRef.id, null);
  }, [activeTree, selectedRef]);

  const badgeColor = (action = '') => {
    if (action.includes('ROTATE')) return 'bg-purple-100 text-purple-800 border-purple-200';
    if (action === 'IMBALANCE') return 'bg-rose-100 text-rose-800 border-rose-200';
    if (action === 'BALANCE') return 'bg-cyan-100 text-cyan-800 border-cyan-200';
    if (action === 'FOUND' || action === 'COMPLETE' || action === 'INSERT') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (action === 'DELETE' || action === 'NOT_FOUND' || action === 'DUPLICATE') return 'bg-rose-100 text-rose-800 border-rose-200';
    return 'bg-blue-100 text-blue-800 border-blue-200';
  };

  const chipColor = (action = '', active = false) => {
    if (active) return 'bg-slate-900 text-white ring-2 ring-blue-400';
    if (action.includes('ROTATE')) return 'bg-purple-100 text-purple-700 hover:bg-purple-200';
    if (action === 'IMBALANCE') return 'bg-rose-100 text-rose-700 hover:bg-rose-200';
    if (action === 'BALANCE') return 'bg-cyan-100 text-cyan-700 hover:bg-cyan-200';
    if (action === 'INSERT' || action === 'COMPLETE' || action === 'FOUND') return 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200';
    return 'bg-slate-100 text-slate-600 hover:bg-slate-200';
  };

  const invariants = state?.invariants;

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">AVL Tree Interactive Visualizer</h2>
          <p className="text-xs text-slate-500">
            100% live snapshots from C++17 <span className="font-mono font-semibold">AVLTree</span> — animate imbalance detection (<span className="font-mono">|BF|=2</span>), LL/RR/LR/RL rotations &amp; height updates
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => load(true)}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            title="Refresh from backend"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync
          </button>
          <StatusBadge
            status={
              isAnimatingStep
                ? liveMetrics.imbalancedCount > 0 ? 'FAIL' : 'PASS'
                : !state
                ? 'PENDING'
                : state.valid
                ? 'PASS'
                : 'FAIL'
            }
            label={
              isAnimatingStep
                ? liveMetrics.imbalancedCount > 0
                  ? `Step Imbalance (|BF|=${liveMetrics.maxAbsBf})`
                  : 'Step Balanced'
                : !state
                ? 'Awaiting C++ Backend'
                : state.valid
                ? 'AVL Invariant PASS'
                : 'AVL Invariant FAIL'
            }
          />
        </div>
      </div>

      {/* Controls & Counters */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="card-surface p-4 xl:col-span-7">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Employee ID</label>
              <input
                type="number"
                min="1"
                value={idInput}
                onChange={(e) => setIdInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runOperation('insert')}
                placeholder="e.g. 55"
                className="w-24 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Name (optional)</label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runOperation('insert')}
                placeholder="e.g. Maya Patel"
                className="w-32 rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Dept</label>
              <select
                value={deptInput}
                onChange={(e) => setDeptInput(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 outline-none focus:border-blue-500"
              >
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <button
              disabled={busy || seqRunning}
              onClick={() => runOperation('insert')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Insert
            </button>
            <button
              disabled={busy || seqRunning}
              onClick={() => runOperation('search')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" /> Search
            </button>
            <button
              disabled={busy || seqRunning}
              onClick={() => runOperation('delete')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
            <button
              disabled={busy || seqRunning}
              onClick={handleRandomInsert}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              title="Insert a random unique ID"
            >
              <Shuffle className="h-3.5 w-3.5" /> Random
            </button>
          </div>

          {/* Sequence Insert Bar */}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-1 items-center gap-1.5 min-w-[200px]">
              <ListPlus className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={seqInput}
                onChange={(e) => setSeqInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !seqRunning && handleSequenceInsert()}
                placeholder="Sequence insert: e.g. 10, 20, 30, 40, 50"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] outline-none focus:border-blue-500"
              />
            </div>
            {seqRunning ? (
              <button
                onClick={() => { seqCancelRef.current = true; }}
                className="rounded-lg bg-rose-100 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-200"
              >
                Stop
              </button>
            ) : (
              <button
                disabled={busy}
                onClick={handleSequenceInsert}
                className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Animate Sequence
              </button>
            )}
          </div>

          {/* Presets */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            <span className="mr-1 text-[11px] font-semibold text-slate-500">Presets:</span>
            <button disabled={busy} onClick={() => applyPreset('ll', 'Loaded [30, 20]. Click Insert to add #10 & animate LL Right Rotation!', '10')} className="rounded-lg bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-100">LL (+10)</button>
            <button disabled={busy} onClick={() => applyPreset('rr', 'Loaded [10, 20]. Click Insert to add #30 & animate RR Left Rotation!', '30')} className="rounded-lg bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-100">RR (+30)</button>
            <button disabled={busy} onClick={() => applyPreset('lr', 'Loaded [30, 10]. Click Insert to add #20 & animate 2-step LR Rotation!', '20')} className="rounded-lg bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-100">LR (+20)</button>
            <button disabled={busy} onClick={() => applyPreset('rl', 'Loaded [10, 30]. Click Insert to add #20 & animate 2-step RL Rotation!', '20')} className="rounded-lg bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-100">RL (+20)</button>
            <button disabled={busy} onClick={() => applyPreset('delete_rebalance', 'Loaded 7-node AVL tree. Click Delete to remove #60 & animate LL rebalancing at root #50!', '60')} className="rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100">Delete Demo (-60)</button>
            <button disabled={busy} onClick={() => applyPreset('main', `Loaded real employee records from backend index (up to 31 of ${state?.totalMainEmployees ?? '—'}).`)} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"><Database className="h-3 w-3" />Employees</button>
            <button disabled={busy} onClick={() => applyPreset('default', 'Reset to 10-employee sample tree')} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"><RotateCcw className="mr-1 inline h-3 w-3" />Sample</button>
            <button disabled={busy} onClick={() => applyPreset('empty', 'Cleared AVL visualizer tree')} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200">Clear</button>
          </div>
        </div>

        <div className="card-surface flex flex-col justify-between p-4 xl:col-span-5">
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {[
              { label: 'Nodes', val: isAnimatingStep ? liveMetrics.count : (state?.size ?? 0), c: 'text-slate-900' },
              { label: 'Height', val: isAnimatingStep ? liveMetrics.height : (state?.height ?? 0), c: 'text-blue-700' },
              { label: 'LL Rot', val: state?.ll ?? 0, c: 'text-purple-700' },
              { label: 'RR Rot', val: state?.rr ?? 0, c: 'text-purple-700' },
              { label: 'LR Rot', val: state?.lr ?? 0, c: 'text-indigo-700' },
              { label: 'RL Rot', val: state?.rl ?? 0, c: 'text-indigo-700' },
            ].map((m) => (
              <div key={m.label} className="rounded-xl bg-slate-50 p-2.5 text-center">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{m.label}</div>
                <div className={`mt-1 font-mono text-lg font-bold ${m.c}`}>{m.val}</div>
              </div>
            ))}
          </div>

          {/* Real backend invariant checks */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px]">
            <div className="flex flex-wrap items-center gap-2.5">
              {[
                { label: 'BST Order', ok: !state ? null : (invariants?.bstOrderOk ?? state.valid) },
                { label: 'Heights', ok: !state ? null : (invariants?.heightOk ?? state.valid) },
                { label: 'Balance |BF|≤1', ok: !state ? null : (isAnimatingStep ? liveMetrics.imbalancedCount === 0 : (invariants?.balanceFactorOk ?? state.valid)) },
              ].map((inv) => (
                <span key={inv.label} className={`inline-flex items-center gap-1 font-semibold ${inv.ok === null ? 'text-slate-400' : inv.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {inv.ok === null ? <RefreshCw className="h-3.5 w-3.5" /> : inv.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                  {inv.label}
                </span>
              ))}
            </div>
            {lastDelta && lastDelta.rotations > 0 && (
              <span className="rounded-full bg-purple-100 px-2 py-0.5 font-mono text-[10px] font-bold text-purple-700">
                Last {lastDelta.op} #{lastDelta.id}: +{lastDelta.rotations} rot
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Animated Tree Canvas */}
      <TreeCanvas
        tree={activeTree}
        mode="avl"
        highlightId={currentStep?.highlightId ?? -1}
        secondaryId={currentStep?.secondaryId ?? -1}
        pivotId={currentStep?.pivotId ?? -1}
        rotationDir={currentStep?.rotationDir || ''}
        selectedKey={selectedRef?.uid ? `u-${selectedRef.uid}` : null}
        selectedId={selectedRef?.id ?? -1}
        activeAction={currentStep?.action || ''}
        durationMs={animDurationMs}
        onSelectNode={(n) => {
          setSelectedRef({ id: n.id, uid: n.uid });
          setIdInput(String(n.id));
        }}
      />

      {/* Playback Timeline & Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card-surface p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Animation Trace {steps.length > 0 && `(${stepIdx + 1}/${steps.length})`}
              </h3>
              <span className="hidden text-[10px] text-slate-400 sm:inline">Space: Play/Pause · ←/→: Step</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600"
                title="Playback speed"
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={1.5}>1.5×</option>
                <option value={2}>2×</option>
              </select>
              <button disabled={stepIdx <= 0} onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40" title="Previous step"><SkipBack className="h-3.5 w-3.5" /></button>
              <button disabled={!steps.length} onClick={() => { if (stepIdx >= steps.length - 1) setStepIdx(0); setPlaying((p) => !p); }} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40" title="Play / Pause / Replay">
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button disabled={stepIdx >= steps.length - 1} onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(steps.length - 1, i + 1)); }} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40" title="Next step"><SkipForward className="h-3.5 w-3.5" /></button>
              <button disabled={!steps.length} onClick={() => { setPlaying(false); setStepIdx(steps.length - 1); }} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40" title="Jump to final state"><FastForward className="h-3.5 w-3.5" /></button>
            </div>
          </div>

          {/* Progress Bar */}
          {steps.length > 0 && (
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-500 transition-all duration-300"
                style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }}
              />
            </div>
          )}

          {/* Clickable step chips */}
          {steps.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {steps.map((s, i) => (
                <button
                  key={i}
                  onClick={() => { setPlaying(false); setStepIdx(i); }}
                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold transition ${chipColor(s.action, i === stepIdx)}`}
                >
                  {i + 1}. {s.action}
                </button>
              ))}
            </div>
          )}

          {currentStep ? (
            <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeColor(currentStep.action)}`}>
                  {currentStep.action} · {currentStep.title}
                </span>
                {currentStep.rotationDir && (
                  <span className="rounded-full bg-purple-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                    {currentStep.rotationDir === 'RIGHT' ? '↻ Clockwise' : '↺ Counter-Clockwise'}
                    {currentStep.pivotId > 0 ? ` @ #${currentStep.pivotId}` : ''}
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-slate-700">{currentStep.description}</p>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-400">
              Load a rotation preset (LL, RR, LR, RL), run a sequence insert, or delete any node to animate imbalance detection, curved rotations, and height/BF updates step by step.
            </p>
          )}
        </div>

        {/* Selected Node Details */}
        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Selected Node</h3>
            {selectedNode && (
              <button onClick={() => setSelectedRef(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" title="Deselect">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {selectedNode ? (
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Employee ID</span><span className="font-mono font-bold text-blue-700">#{selectedNode.id}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Name</span><span className="font-semibold text-slate-800">{selectedNode.name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Department</span><span className="text-slate-700">{selectedNode.department}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Stored Height</span><span className="font-mono font-bold">{selectedNode.height}</span></div>
              <div className="flex justify-between">
                <span className="text-slate-500">Balance Factor</span>
                <span className={`font-mono font-bold ${Math.abs(selectedNode.bf) > 1 ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {selectedNode.bf > 0 ? `+${selectedNode.bf}` : selectedNode.bf}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Children</span>
                <span className="font-mono text-slate-600">
                  L:{selectedNode.left ? `#${selectedNode.left.id}` : '∅'} · R:{selectedNode.right ? `#${selectedNode.right.id}` : '∅'}
                </span>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  disabled={busy}
                  onClick={() => runOperation('search', selectedNode.id)}
                  className="flex-1 rounded-lg bg-indigo-50 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  Trace Search
                </button>
                <button
                  disabled={busy}
                  onClick={() => runOperation('delete', selectedNode.id)}
                  className="flex-1 rounded-lg bg-rose-50 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                >
                  Delete Node
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-400">Click any node on the canvas or in the Inorder strip to inspect its live height, balance factor, and children.</p>
          )}
        </div>
      </div>

      {/* Rotation Guide */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { code: 'LL Rotation', desc: 'BF = +2 and left child BF ≥ 0. Single Right Rotation (↻ CW) restores balance.' },
          { code: 'RR Rotation', desc: 'BF = -2 and right child BF ≤ 0. Single Left Rotation (↺ CCW) restores balance.' },
          { code: 'LR Rotation', desc: 'BF = +2 and left child BF < 0. Left-rotate child, then Right-rotate parent.' },
          { code: 'RL Rotation', desc: 'BF = -2 and right child BF > 0. Right-rotate child, then Left-rotate parent.' },
        ].map((g) => (
          <div key={g.code} className="card-surface p-3.5">
            <div className="text-xs font-bold text-indigo-700">{g.code}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{g.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
