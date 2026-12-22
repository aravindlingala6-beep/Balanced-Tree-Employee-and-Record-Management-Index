import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info } from 'lucide-react';

export default function StatusBadge({ status, label }) {
  const s = String(status || '').toUpperCase();
  if (s === 'PASS' || s === 'TRUE' || s === 'OK' || s === 'VALID') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {label || 'PASS'}
      </span>
    );
  }
  if (s === 'FAIL' || s === 'FALSE' || s === 'ERROR' || s === 'INVALID') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
        <XCircle className="h-3.5 w-3.5" />
        {label || 'FAIL'}
      </span>
    );
  }
  if (s === 'WARN' || s === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
        <AlertTriangle className="h-3.5 w-3.5" />
        {label || status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
      <Info className="h-3.5 w-3.5" />
      {label || status}
    </span>
  );
}

