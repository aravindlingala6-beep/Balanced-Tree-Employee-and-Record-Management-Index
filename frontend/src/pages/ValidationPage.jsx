import React, { useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';

export default function ValidationPage({ notify, onDataChanged }) {
  const [report, setReport] = useState(null);
  const [autoValidate, setAutoValidate] = useState(false);
  const [running, setRunning] = useState(false);

  const runCheck = async () => {
    setRunning(true);
    try {
      const res = await api.runValidation();
      setReport(res);
      if (typeof res.autoValidate === 'boolean') {
        setAutoValidate(res.autoValidate);
      }
      notify(`Validation ${res.status}: all tree invariants & reference checks executed.`, res.overallPass ? 'success' : 'error');
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runCheck();
  }, []);

  const toggleAuto = async () => {
    const next = !autoValidate;
    try {
      await api.setAutoValidate(next);
      setAutoValidate(next);
      notify(`Testing-mode auto-validation ${next ? 'enabled' : 'disabled'}`, 'info');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const CheckRow = ({ label, ok, detail }) => (
    <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
      <div>
        <div className="font-semibold text-slate-800">{label}</div>
        {detail && <div className="text-[11px] text-slate-500">{detail}</div>}
      </div>
      {ok ? (
        <span className="inline-flex items-center gap-1 font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> PASS</span>
      ) : (
        <span className="inline-flex items-center gap-1 font-bold text-rose-700"><XCircle className="h-4 w-4" /> FAIL</span>
      )}
    </div>
  );

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Tree Validation &amp; Testing</h2>
          <p className="text-xs text-slate-500">
            Exhaustive C++17 invariant audit of AVL Tree, Red-Black Tree, Hash Table, and sorted reference dataset
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={toggleAuto}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              autoValidate
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            Testing Mode Auto-Validate: {autoValidate ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={runCheck}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${running ? 'animate-spin' : ''}`} />
            Run Full Validation
          </button>
        </div>
      </div>

      {/* Overall banner */}
      {report && (
        <div className={`rounded-2xl border p-5 ${
          report.overallPass
            ? 'border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50'
            : 'border-rose-200 bg-rose-50'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldCheck className={`h-8 w-8 ${report.overallPass ? 'text-emerald-600' : 'text-rose-600'}`} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold text-slate-900">Overall Integrity Status</span>
                  <StatusBadge status={report.status} />
                </div>
                <p className="mt-0.5 text-xs text-slate-600">{report.note}</p>
              </div>
            </div>
            <div className="text-right font-mono text-xs text-slate-600">
              <div>Records verified: <strong className="text-slate-900">{report.expectedCount.toLocaleString()}</strong></div>
              <div className="text-[11px] text-slate-400">{report.timestamp}</div>
            </div>
          </div>
        </div>
      )}

      {report && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* AVL Validation */}
          <div className="card-surface space-y-2.5 p-5">
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-sm font-bold text-slate-900">AVL Tree Invariants</h3>
              <StatusBadge status={report.avl.valid ? 'PASS' : 'FAIL'} />
            </div>
            <CheckRow label="BST Key Ordering" ok={report.avl.bstOrderOk} detail="left < node < right strictly" />
            <CheckRow label="Stored Node Heights" ok={report.avl.heightOk} detail={`Tree height: ${report.avl.treeHeight}`} />
            <CheckRow label="Balance Factors ∈ {-1,0,+1}" ok={report.avl.balanceFactorOk} detail={`${report.avl.nodeCount.toLocaleString()} nodes checked`} />
            {report.avl.errors.length > 0 && (
              <div className="rounded-lg bg-rose-50 p-2.5 font-mono text-[11px] text-rose-700">
                {report.avl.errors.map((e, i) => <div key={i}>• {e}</div>)}
              </div>
            )}
          </div>

          {/* Red-Black Validation */}
          <div className="card-surface space-y-2.5 p-5">
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-sm font-bold text-slate-900">Red-Black 5 Properties</h3>
              <StatusBadge status={report.rb.valid ? 'PASS' : 'FAIL'} />
            </div>
            <CheckRow label="BST Key Ordering" ok={report.rb.bstOrderOk} detail={`${report.rb.nodeCount.toLocaleString()} nodes checked`} />
            <CheckRow label="Root Is BLACK" ok={report.rb.rootBlackOk} detail="Property 2" />
            <CheckRow label="NIL Sentinel Is BLACK" ok={report.rb.nilBlackOk} detail="Property 3" />
            <CheckRow label="NIL Sentinel Link Integrity" ok={report.rb.nilIntegrityOk ?? true} detail="left/right/parent point to NIL" />
            <CheckRow label="Parent Pointer Links" ok={report.rb.parentLinksOk ?? true} detail="child->parent matches parent" />
            <CheckRow label="No Double-RED Violation" ok={report.rb.noDoubleRedOk} detail="Property 4" />
            <CheckRow label="Equal Black Height" ok={report.rb.blackHeightOk} detail={`Black height: ${report.rb.blackHeight} · Height: ${report.rb.treeHeight}`} />
            {report.rb.errors.length > 0 && (
              <div className="rounded-lg bg-rose-50 p-2.5 font-mono text-[11px] text-rose-700">
                {report.rb.errors.map((e, i) => <div key={i}>• {e}</div>)}
              </div>
            )}
          </div>

          {/* Reference Cross-Index Consistency */}
          <div className="card-surface space-y-2.5 p-5">
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-sm font-bold text-slate-900">Sorted Reference Consistency</h3>
              <StatusBadge
                status={
                  report.reference.avlMatchesRef &&
                  report.reference.rbMatchesRef &&
                  report.reference.hashMatchesRef &&
                  report.reference.rangeQueryMatchesRef
                    ? 'PASS'
                    : 'FAIL'
                }
              />
            </div>
            <CheckRow label="AVL == Reference Vector" ok={report.reference.avlMatchesRef} detail="All fields match sorted order" />
            <CheckRow label="Red-Black == Reference Vector" ok={report.reference.rbMatchesRef} detail="All fields match sorted order" />
            <CheckRow label="Hash Table == Reference Vector" ok={report.reference.hashMatchesRef} detail="All IDs resolve identically" />
            <CheckRow label="Range Query Accuracy" ok={report.reference.rangeQueryMatchesRef} detail="25%–75% slice identical across trees" />
            {report.reference.errors.length > 0 && (
              <div className="rounded-lg bg-rose-50 p-2.5 font-mono text-[11px] text-rose-700">
                {report.reference.errors.map((e, i) => <div key={i}>• {e}</div>)}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Automated CLI Test Suite Info */}
      <div className="card-surface p-5">
        <h3 className="text-sm font-bold text-slate-900">Automated C++17 Unit &amp; Stress Test Suite</h3>
        <p className="mt-1 text-xs text-slate-600">
          Run the compiled native test executable to verify edge cases including empty tree, single node, duplicate rejection, LL/RR/LR/RL rotations, sequential/reverse/random insertions, root/leaf/one-child/two-child deletions, range queries, FIFO batch queue, singly linked history list, and a full <strong>300,000-record stress test</strong> with 30,000 deletions.
        </p>
        <div className="mt-3 rounded-xl bg-slate-900 px-4 py-3 font-mono text-xs text-emerald-300">
          .\backend\bin\tests.exe
        </div>
      </div>
    </div>
  );
}

