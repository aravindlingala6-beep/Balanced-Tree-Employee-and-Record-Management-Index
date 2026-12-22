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
  Eye,
  EyeOff,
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
  'Security', 'Engineering', 'Data Science', 'Product', 'Design',
  'Finance', 'Human Resources', 'Operations', 'Marketing', 'Sales',
];

function computeRbSnapshotMetrics(root) {
  let count = 0;
  let redCount = 0;
  let blackCount = 0;
  let doubleRedCount = 0;
  let minBh = Infinity;
  let maxBh = 0;

  function dfs(n, bhSoFar) {
    if (!n || n.isNil) {
      const bh = bhSoFar + 1;
      if (bh < minBh) minBh = bh;
      if (bh > maxBh) maxBh = bh;
      return 0;
    }
    count += 1;
    if (n.color === 'RED') {
      redCount += 1;
      if ((n.left && !n.left.isNil && n.left.color === 'RED') || (n.right && !n.right.isNil && n.right.color === 'RED')) {
        doubleRedCount += 1;
      }
    } else {
      blackCount += 1;
    }
    const nextBh = bhSoFar + (n.color === 'BLACK' ? 1 : 0);
    const lh = dfs(n.left, nextBh);
    const rh = dfs(n.right, nextBh);
    return 1 + Math.max(lh, rh);
  }

  const height = dfs(root, 0);
  if (count === 0) {
    minBh = 1;
    maxBh = 1;
  }
  const rootBlack = !root || root.isNil || root.color === 'BLACK';
  return {
    count,
    height,
    redCount,
    blackCount,
    doubleRedCount,
    blackHeightEqual: minBh === maxBh,
    blackHeight: maxBh,
    rootBlack,
  };
}

function findNodeInTree(root, id, uid) {
  if (!root || root.isNil) return null;
  if (uid !== undefined && uid !== null && root.uid === uid) return root;
  if (uid === undefined || uid === null) {
    if (root.id === id) return root;
  }
  return findNodeInTree(root.left, id, uid) || findNodeInTree(root.right, id, uid);
}

function collectIds(root, set = new Set()) {
  if (!root || root.isNil) return set;
  set.add(root.id);
  collectIds(root.left, set);
  collectIds(root.right, set);
  return set;
}

export default function RBVisualizerPage({ notify }) {
  const [state, setState] = useState(null);
  const [idInput, setIdInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [deptInput, setDeptInput] = useState('Security');
  const [seqInput, setSeqInput] = useState('');
  const [steps, setSteps] = useState([]);
  const [stepIdx, setStepIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showNil, setShowNil] = useState(true);
  const [selectedRef, setSelectedRef] = useState(null); // { id, uid }
  const [busy, setBusy] = useState(false);
  const [lastDelta, setLastDelta] = useState(null);
  const [seqRunning, setSeqRunning] = useState(false);
  const seqCancelRef = useRef(false);

  const load = useCallback(async (showToast = false) => {
    try {
      const res = await api.getVizTree('rb');
      setState(res);
      setSteps([]);
      setStepIdx(-1);
      setPlaying(false);
      setLastDelta(null);
      if (showToast) notify('Synced live Red-Black tree from C++ backend', 'info');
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

  const stepDelayMs = Math.round(1020 / speed);
  const animDurationMs = Math.round(Math.min(760, stepDelayMs * 0.68));

  useEffect(() => {
    if (!playing || steps.length === 0) return;
    if (stepIdx >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStepIdx((i) => Math.min(i + 1, steps.length - 1)), stepDelayMs);
    return () => clearTimeout(t);
  }, [playing, stepIdx, steps, stepDelayMs]);

  // Keyboard shortcuts for stepping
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
      const prevRec = state?.recolorings ?? 0;
      let res;
      if (type === 'insert') {
        res = await api.vizInsert('rb', { id, fullName: nameInput.trim(), department: deptInput });
      } else if (type === 'search') {
        res = await api.vizSearch('rb', id);
      } else {
        res = await api.vizDelete('rb', id);
      }

      if (type !== 'search') {
        setState((prev) => ({ ...prev, ...res }));
        setLastDelta({
          rotations: Math.max(0, (res.rotations ?? prevRot) - prevRot),
          recolorings: Math.max(0, (res.recolorings ?? prevRec) - prevRec),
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
          const rDiff = Math.max(0, (res.rotations ?? prevRot) - prevRot);
          const cDiff = Math.max(0, (res.recolorings ?? prevRec) - prevRec);
          notify(`Inserted #${id} (${rDiff} rot, ${cDiff} recolor)`);
          setNameInput('');
        }
      } else if (type === 'search') {
        if (res.found) notify(`Found #${id} (${res.employee?.fullName || 'Employee'})`);
        else notify(`ID #${id} not found in Red-Black tree.`, 'error');
      } else {
        if (!res.ok) notify(`ID #${id} not found — nothing deleted.`, 'error');
        else {
          if (selectedRef?.id === id) setSelectedRef(null);
          const rDiff = Math.max(0, (res.rotations ?? prevRot) - prevRot);
          const cDiff = Math.max(0, (res.recolorings ?? prevRec) - prevRec);
          notify(`Deleted #${id} (${rDiff} rot, ${cDiff} recolor)`);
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
      notify('Enter positive IDs separated by commas, e.g. 10, 20, 30, 15, 25', 'error');
      return;
    }
    seqCancelRef.current = false;
    setSeqRunning(true);
    for (const id of ids) {
      if (seqCancelRef.current) break;
      setIdInput(String(id));
      const res = await api.vizInsert('rb', { id, fullName: '', department: deptInput }).catch((err) => {
        notify(err.message, 'error');
        return null;
      });
      if (!res) break;
      setState((prev) => ({ ...prev, ...res }));
      if (res.steps && res.steps.length) {
        setSteps(res.steps);
        for (let i = 0; i < res.steps.length; i++) {
          if (seqCancelRef.current) break;
          setPlaying(false);
          setStepIdx(i);
          await new Promise((r) => setTimeout(r, Math.max(280, Math.round(620 / speed))));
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
      const res = await api.vizPreset('rb', preset);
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

  const liveMetrics = useMemo(() => computeRbSnapshotMetrics(activeTree), [activeTree]);
  const selectedNode = useMemo(() => {
    if (!selectedRef || !activeTree) return null;
    return findNodeInTree(activeTree, selectedRef.id, selectedRef.uid) || findNodeInTree(activeTree, selectedRef.id, null);
  }, [activeTree, selectedRef]);

  const badgeColor = (action = '') => {
    if (action.includes('ROTATE')) return 'bg-purple-100 text-purple-800 border-purple-200';
    if (action === 'IMBALANCE') return 'bg-rose-100 text-rose-800 border-rose-200';
    if (action === 'RECOLOR') return 'bg-amber-100 text-amber-800 border-amber-200';
    if (action === 'FOUND' || action === 'COMPLETE' || action === 'INSERT') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    return 'bg-red-50 text-red-700 border-red-200';
  };

  const chipColor = (action = '', active = false) => {
    if (active) return 'bg-slate-900 text-white ring-2 ring-red-400';
    if (action.includes('ROTATE')) return 'bg-purple-100 text-purple-700 hover:bg-purple-200';
    if (action === 'RECOLOR') return 'bg-amber-100 text-amber-800 hover:bg-amber-200';
    if (action === 'IMBALANCE') return 'bg-rose-100 text-rose-700 hover:bg-rose-200';
    if (action === 'COMPLETE' || action === 'FOUND' || action === 'INSERT') return 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200';
    return 'bg-slate-100 text-slate-600 hover:bg-slate-200';
  };

  const stepValid = liveMetrics.rootBlack && liveMetrics.doubleRedCount === 0 && liveMetrics.blackHeightEqual;
  const invariants = state?.invariants;

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Red-Black Tree Interactive Visualizer</h2>
          <p className="text-xs text-slate-500">
            100% live snapshots from C++17 <span className="font-mono font-semibold">RedBlackTree</span> — watch double-RED/double-BLACK fix-ups, RGB recoloring transitions &amp; CLRS rotations
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowNil((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {showNil ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showNil ? 'Hide NIL' : 'Show NIL'}
          </button>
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
                ? stepValid ? 'PASS' : 'FAIL'
                : !state
                ? 'PENDING'
                : state.valid
                ? 'PASS'
                : 'FAIL'
            }
            label={
              isAnimatingStep
                ? stepValid
                  ? 'Step RB Valid'
                  : 'Fixing RB Violation'
                : !state
                ? 'Awaiting C++ Backend'
                : state.valid
                ? '5 RB Properties PASS'
                : 'FAIL'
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
                className="w-24 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Name (optional)</label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runOperation('insert')}
                placeholder="e.g. Dev Rao"
                className="w-32 rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Dept</label>
              <select
                value={deptInput}
                onChange={(e) => setDeptInput(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 outline-none focus:border-red-500"
              >
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <button
              disabled={busy || seqRunning}
              onClick={() => runOperation('insert')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Insert
            </button>
            <button
              disabled={busy || seqRunning}
              onClick={() => runOperation('search')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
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
                placeholder="Sequence insert: e.g. 20, 10, 30, 5, 15, 25"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] outline-none focus:border-red-500"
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
            <button disabled={busy} onClick={() => applyPreset('rb_case1', 'Loaded [20, 10, 30]. Click Insert #5 to watch Red-Uncle Case 1 recolor cascade!', '5')} className="rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100">Red Uncle (+5)</button>
            <button disabled={busy} onClick={() => applyPreset('lr', 'Loaded [30, 10]. Click Insert #20 to watch Case 2 + Case 3 recolor & rotate!', '20')} className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100">Triangle (+20)</button>
            <button disabled={busy} onClick={() => applyPreset('ll', 'Loaded [30, 20]. Click Insert #10 to watch Case 3a Recolor & 3b Rotate!', '10')} className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100">Line (+10)</button>
            <button disabled={busy} onClick={() => applyPreset('delete_rebalance', 'Loaded 8-node RB tree. Click Delete to remove #40 & animate double-black recolor + rotate!', '40')} className="rounded-lg bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-100">Delete Demo (-40)</button>
            <button disabled={busy} onClick={() => applyPreset('main', `Loaded real employee records from backend index (up to 31 of ${state?.totalMainEmployees ?? '—'}).`)} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"><Database className="h-3 w-3" />Employees</button>
            <button disabled={busy} onClick={() => applyPreset('default', 'Reset to 10-employee sample RB tree')} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"><RotateCcw className="mr-1 inline h-3 w-3" />Sample</button>
            <button disabled={busy} onClick={() => applyPreset('empty', 'Cleared RB visualizer tree')} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200">Clear</button>
          </div>
        </div>

        <div className="card-surface flex flex-col justify-between p-4 xl:col-span-5">
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {[
              { label: 'Nodes', val: isAnimatingStep ? liveMetrics.count : (state?.size ?? 0), c: 'text-slate-900' },
              { label: 'Height', val: isAnimatingStep ? liveMetrics.height : (state?.height ?? 0), c: 'text-slate-800' },
              { label: 'Black-H', val: isAnimatingStep ? liveMetrics.blackHeight : (state?.blackHeight ?? 0), c: 'text-slate-900' },
              { label: 'Rotations', val: state?.rotations ?? 0, c: 'text-purple-700' },
              { label: 'Recolors', val: state?.recolorings ?? 0, c: 'text-amber-600' },
            ].map((m) => (
              <div key={m.label} className="rounded-xl bg-slate-50 p-2.5 text-center">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{m.label}</div>
                <div className={`mt-1 font-mono text-lg font-bold ${m.c}`}>{m.val}</div>
              </div>
            ))}
          </div>

          {/* Live Color & Invariant Pills */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-700">R:{liveMetrics.redCount}</span>
              <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">B:{liveMetrics.blackCount}</span>
              {[
                { label: 'Root Black', ok: !state ? null : (isAnimatingStep ? liveMetrics.rootBlack : (invariants?.rootBlackOk ?? state.valid)) },
                { label: 'No Double-Red', ok: !state ? null : (isAnimatingStep ? liveMetrics.doubleRedCount === 0 : (invariants?.noDoubleRedOk ?? state.valid)) },
                { label: 'Black-H', ok: !state ? null : (isAnimatingStep ? liveMetrics.blackHeightEqual : (invariants?.blackHeightOk ?? state.valid)) },
              ].map((inv) => (
                <span key={inv.label} className={`inline-flex items-center gap-1 font-semibold ${inv.ok === null ? 'text-slate-400' : inv.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {inv.ok === null ? <RefreshCw className="h-3 w-3" /> : inv.ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                  {inv.label}
                </span>
              ))}
            </div>
            {lastDelta && (lastDelta.rotations > 0 || lastDelta.recolorings > 0) && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                +{lastDelta.rotations} rot · +{lastDelta.recolorings} col
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Animated Tree Canvas */}
      <TreeCanvas
        tree={activeTree}
        mode="rb"
        showNil={showNil}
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

      {/* Timeline Playback & Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card-surface p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Fix-Up Trace {steps.length > 0 && `(${stepIdx + 1}/${steps.length})`}
              </h3>
              <span className="hidden text-[10px] text-slate-400 sm:inline">Space: Play/Pause · ←/→: Step</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600"
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={1.5}>1.5×</option>
                <option value={2}>2×</option>
              </select>
              <button disabled={stepIdx <= 0} onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40" title="Previous step"><SkipBack className="h-3.5 w-3.5" /></button>
              <button disabled={!steps.length} onClick={() => { if (stepIdx >= steps.length - 1) setStepIdx(0); setPlaying((p) => !p); }} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40" title="Play / Pause / Replay">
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
                className="h-full rounded-full bg-gradient-to-r from-red-500 via-amber-500 to-purple-600 transition-all duration-300"
                style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }}
              />
            </div>
          )}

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
              Insert, search, run a sequence, or delete any Employee ID to animate red-uncle recoloring (R↔B), double-black fix-ups, and CLRS rotations.
            </p>
          )}
        </div>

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
              <div className="flex justify-between"><span className="text-slate-500">Employee ID</span><span className="font-mono font-bold text-slate-900">#{selectedNode.id}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Name</span><span className="font-semibold">{selectedNode.name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Color</span><span className={`font-mono font-bold ${selectedNode.color === 'RED' ? 'text-red-600' : 'text-slate-900'}`}>{selectedNode.color}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Parent ID</span><span className="font-mono">{selectedNode.parentId > 0 ? `#${selectedNode.parentId}` : 'NIL (root)'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Department</span><span>{selectedNode.department}</span></div>
              <div className="flex justify-between">
                <span className="text-slate-500">Children</span>
                <span className="font-mono text-slate-600">
                  L:{selectedNode.left && !selectedNode.left.isNil ? `#${selectedNode.left.id}` : 'NIL'} · R:{selectedNode.right && !selectedNode.right.isNil ? `#${selectedNode.right.id}` : 'NIL'}
                </span>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  disabled={busy}
                  onClick={() => runOperation('search', selectedNode.id)}
                  className="flex-1 rounded-lg bg-slate-100 py-1.5 font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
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
            <p className="mt-3 text-xs text-slate-400">Click any RED or BLACK node on the canvas or Inorder strip to inspect its color, parent, and children.</p>
          )}
        </div>
      </div>

      {/* 5 Properties */}
      <div className="card-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">The 5 Red-Black Tree Properties (Enforced on Every Mutation)</div>
          {invariants && (
            <div className="flex flex-wrap gap-2 text-[10px] font-semibold">
              <span className={invariants.bstOrderOk ? 'text-emerald-700' : 'text-rose-600'}>BST: {invariants.bstOrderOk ? 'PASS' : 'FAIL'}</span>
              <span className={invariants.rootBlackOk ? 'text-emerald-700' : 'text-rose-600'}>Root: {invariants.rootBlackOk ? 'BLACK' : 'FAIL'}</span>
              <span className={invariants.nilBlackOk ? 'text-emerald-700' : 'text-rose-600'}>NIL: {invariants.nilBlackOk ? 'BLACK' : 'FAIL'}</span>
              <span className={invariants.noDoubleRedOk ? 'text-emerald-700' : 'text-rose-600'}>No R-R: {invariants.noDoubleRedOk ? 'PASS' : 'FAIL'}</span>
              <span className={invariants.blackHeightOk ? 'text-emerald-700' : 'text-rose-600'}>BH: {invariants.blackHeightOk ? 'PASS' : 'FAIL'}</span>
              <span className={invariants.parentLinksOk ? 'text-emerald-700' : 'text-rose-600'}>Parents: {invariants.parentLinksOk ? 'PASS' : 'FAIL'}</span>
            </div>
          )}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
          {[
            '1. Every node is either RED or BLACK.',
            '2. The root node is always BLACK.',
            '3. Every NIL sentinel leaf is BLACK.',
            '4. RED nodes cannot have RED children.',
            '5. All paths to NIL share equal black height.',
          ].map((p) => (
            <div key={p} className="rounded-xl bg-slate-50 p-3 font-medium text-slate-700 ring-1 ring-slate-200/70">
              {p}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
