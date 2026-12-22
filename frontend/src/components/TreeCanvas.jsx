import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Maximize2, Tag } from 'lucide-react';

// --- Color helpers for smooth RGB cross-fading (e.g. RB RED <-> BLACK) ---
function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(hexA, hexB, t) {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  const toHex = (v) => v.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function getNodeColors(node, mode) {
  if (node.isNil) return { fill: '#1e293b', stroke: '#0f172a' };
  if (mode === 'rb') {
    return node.color === 'RED'
      ? { fill: '#dc2626', stroke: '#991b1b' }
      : { fill: '#0f172a', stroke: '#334155' };
  }
  const isImbalanced = Math.abs(node.bf) > 1;
  if (isImbalanced) return { fill: '#dc2626', stroke: '#991b1b' };
  if (node.bf === 0) return { fill: '#2563eb', stroke: '#1d4ed8' };
  return { fill: '#4f46e5', stroke: '#3730a3' };
}

function stableKey(node) {
  if (node.uid !== undefined && node.uid !== null) return `u-${node.uid}`;
  return `n-${node.id}`;
}

// Computes stable inorder X & depth Y coordinates + inorder sorted IDs
function computeLayout(root, mode, showNil) {
  const nodes = [];
  const edges = [];
  const inorderNodes = [];
  const nodesMap = new Map();

  if (!root || (mode === 'rb' && root.isNil)) {
    return { nodes, edges, inorderNodes, nodesMap, width: 680, height: 300 };
  }

  let index = 0;
  let maxDepth = 0;
  const xGap = showNil && mode === 'rb' ? 56 : 80;
  const yGap = 90;

  function traverse(node, depth, parentKey, side) {
    if (!node) return null;
    if (mode === 'rb' && node.isNil) {
      if (!showNil) return null;
      const x = index++ * xGap + 56;
      const y = depth * yGap + 58;
      if (depth > maxDepth) maxDepth = depth;
      const key = `nil-${parentKey}-${side}`;
      const nilNode = {
        key,
        parentKey,
        side,
        isNil: true,
        color: 'BLACK',
        x,
        y,
        fill: '#1e293b',
        stroke: '#0f172a',
      };
      nodes.push(nilNode);
      nodesMap.set(key, nilNode);
      return nilNode;
    }

    if (depth > maxDepth) maxDepth = depth;
    const myY = depth * yGap + 64;
    const key = stableKey(node);
    const leftChild = traverse(node.left, depth + 1, key, 'L');
    const myX = index++ * xGap + 72;
    const rightChild = traverse(node.right, depth + 1, key, 'R');
    const colors = getNodeColors(node, mode);

    const item = {
      key,
      uid: node.uid,
      parentKey,
      side,
      id: node.id,
      name: node.name,
      department: node.department,
      height: node.height,
      bf: node.bf,
      color: node.color,
      parentId: node.parentId,
      isNil: false,
      x: myX,
      y: myY,
      fill: colors.fill,
      stroke: colors.stroke,
      leftRef: leftChild,
      rightRef: rightChild,
    };
    nodes.push(item);
    nodesMap.set(key, item);
    inorderNodes.push({ id: node.id, key, bf: node.bf, color: node.color });
    return item;
  }

  const rootItem = traverse(root, 0, null, 'C');
  // Re-sort inorderNodes by X coordinate so left-to-right matches exact BST order
  inorderNodes.sort((a, b) => nodesMap.get(a.key).x - nodesMap.get(b.key).x);

  function buildEdges(item) {
    if (!item || item.isNil) return;
    if (item.leftRef) {
      edges.push({
        key: `e-${item.leftRef.key}`,
        fromKey: item.key,
        toKey: item.leftRef.key,
        x1: item.x,
        y1: item.y,
        x2: item.leftRef.x,
        y2: item.leftRef.y,
        isNil: item.leftRef.isNil,
        side: 'L',
        fromId: item.id,
        toId: item.leftRef.id,
      });
      buildEdges(item.leftRef);
    }
    if (item.rightRef) {
      edges.push({
        key: `e-${item.rightRef.key}`,
        fromKey: item.key,
        toKey: item.rightRef.key,
        x1: item.x,
        y1: item.y,
        x2: item.rightRef.x,
        y2: item.rightRef.y,
        isNil: item.rightRef.isNil,
        side: 'R',
        fromId: item.id,
        toId: item.rightRef.id,
      });
      buildEdges(item.rightRef);
    }
  }
  buildEdges(rootItem);

  const width = Math.max(700, index * xGap + 144);
  const height = Math.max(320, (maxDepth + 1) * yGap + 108);
  return { nodes, edges, inorderNodes, nodesMap, width, height };
}

// Compute a nice curved arrow path around a pivot node for LEFT (CCW) / RIGHT (CW) rotation
function rotationArcPath(cx, cy, r, dir) {
  if (dir === 'RIGHT') {
    // Clockwise arc over top-left -> top -> top-right
    const startAngle = (-155 * Math.PI) / 180;
    const endAngle = (-25 * Math.PI) / 180;
    const sx = cx + r * Math.cos(startAngle);
    const sy = cy + r * Math.sin(startAngle);
    const ex = cx + r * Math.cos(endAngle);
    const ey = cy + r * Math.sin(endAngle);
    return `M ${sx} ${sy} A ${r} ${r} 0 0 1 ${ex} ${ey}`;
  }
  // Counter-clockwise arc over top-right -> top -> top-left
  const startAngle = (-25 * Math.PI) / 180;
  const endAngle = (-155 * Math.PI) / 180;
  const sx = cx + r * Math.cos(startAngle);
  const sy = cy + r * Math.sin(startAngle);
  const ex = cx + r * Math.cos(endAngle);
  const ey = cy + r * Math.sin(endAngle);
  return `M ${sx} ${sy} A ${r} ${r} 0 0 0 ${ex} ${ey}`;
}

export default function TreeCanvas({
  tree,
  mode = 'avl', // 'avl' | 'rb'
  showNil = true,
  highlightId = -1,
  secondaryId = -1,
  pivotId = -1,
  rotationDir = '',
  selectedKey = null,
  selectedId = -1,
  activeAction = '',
  durationMs = 520,
  onSelectNode,
}) {
  const viewportRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [showEdgeLabels, setShowEdgeLabels] = useState(false);
  const [hoveredNode, setHoveredNode] = useState(null);

  const layout = useMemo(() => computeLayout(tree, mode, showNil), [tree, mode, showNil]);

  // Animation state & refs (no jumps even if user steps mid-animation!)
  const prevSnapshotRef = useRef(null); // Map<key, renderedNode>
  const rafRef = useRef(null);
  const [frame, setFrame] = useState({
    nodes: [],
    ghosts: [],
    edges: [],
    meta: new Map(), // key -> { isNew, recolorBadge, bfChanged, edgeRewired }
    progress: 1,
  });

  useEffect(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const prevMap = prevSnapshotRef.current;
    const isFirstRender = !prevMap;

    // Build transition descriptors for every target node & edge
    const nodeTransitions = [];
    const ghostTransitions = [];
    const meta = new Map();

    for (const target of layout.nodes) {
      const prev = prevMap ? prevMap.get(target.key) : null;
      if (isFirstRender || (!prev && target.isNil)) {
        // Snap immediately on first mount or for new NIL sentinel leaves
        nodeTransitions.push({
          target,
          fromX: target.x,
          fromY: target.y,
          fromScale: target.isNil ? 0.8 : 0.96,
          fromOpacity: 1,
          fromFill: target.fill,
          fromStroke: target.stroke,
          fromColor: target.color,
        });
      } else if (prev) {
        const recolorBadge =
          mode === 'rb' && !target.isNil && prev.color && prev.color !== target.color
            ? prev.color === 'RED' ? 'R→B' : 'B→R'
            : null;
        const bfChanged =
          mode === 'avl' && !target.isNil && (prev.bf !== target.bf || prev.height !== target.height);
        const edgeRewired = !target.isNil && prev.parentKey && prev.parentKey !== target.parentKey;
        meta.set(target.key, { isNew: false, recolorBadge, bfChanged, edgeRewired });
        nodeTransitions.push({
          target,
          fromX: prev.x,
          fromY: prev.y,
          fromScale: prev.scale ?? 1,
          fromOpacity: prev.opacity ?? 1,
          fromFill: prev.rawFill || target.fill,
          fromStroke: prev.rawStroke || target.stroke,
          fromColor: prev.color,
        });
      } else {
        // Newly inserted non-NIL node: spawn near parent's previous/target position
        const parentPrev = target.parentKey && prevMap ? prevMap.get(target.parentKey) : null;
        const parentTarget = target.parentKey ? layout.nodesMap.get(target.parentKey) : null;
        const spawnX = parentPrev ? parentPrev.x : parentTarget ? parentTarget.x : target.x;
        const spawnY = parentPrev ? parentPrev.y : parentTarget ? parentTarget.y : Math.max(24, target.y - 40);
        meta.set(target.key, { isNew: true, recolorBadge: null, bfChanged: false, edgeRewired: false });
        nodeTransitions.push({
          target,
          fromX: spawnX,
          fromY: spawnY,
          fromScale: 0.2,
          fromOpacity: 0.05,
          fromFill: target.fill,
          fromStroke: target.stroke,
          fromColor: target.color,
        });
      }
    }

    // Deleted nodes become fading ghosts
    if (prevMap && !isFirstRender) {
      for (const [key, prev] of prevMap.entries()) {
        if (!layout.nodesMap.has(key) && !prev.isNil) {
          ghostTransitions.push({
            ...prev,
            fromX: prev.x,
            fromY: prev.y,
            fromScale: prev.scale ?? 1,
            fromOpacity: prev.opacity ?? 1,
          });
        }
      }
    }

    const animDuration = isFirstRender ? 1 : Math.max(180, Math.min(820, durationMs));
    const startTime = performance.now();

    const tick = (now) => {
      const rawT = Math.min(1, (now - startTime) / animDuration);
      const t = easeOutCubic(rawT);

      const curMap = new Map();
      const renderedNodes = nodeTransitions.map((nt) => {
        const { target } = nt;
        const x = nt.fromX + (target.x - nt.fromX) * t;
        const y = nt.fromY + (target.y - nt.fromY) * t;
        const scale = nt.fromScale + (1 - nt.fromScale) * t;
        const opacity = nt.fromOpacity + (1 - nt.fromOpacity) * t;
        const fill =
          rawT >= 1 || nt.fromFill === target.fill
            ? target.fill
            : lerpColor(nt.fromFill, target.fill, t);
        const stroke =
          rawT >= 1 || nt.fromStroke === target.stroke
            ? target.stroke
            : lerpColor(nt.fromStroke, target.stroke, t);

        const rNode = {
          ...target,
          x,
          y,
          scale,
          opacity,
          fill,
          stroke,
          rawFill: fill,
          rawStroke: stroke,
        };
        curMap.set(target.key, rNode);
        return rNode;
      });

      const renderedGhosts =
        rawT >= 1
          ? []
          : ghostTransitions.map((g) => ({
              ...g,
              x: g.fromX,
              y: g.fromY - 12 * t,
              scale: g.fromScale * (1 - 0.85 * t),
              opacity: g.fromOpacity * (1 - t),
            }));

      // Edges always bind directly to current animated parent & child centers
      const renderedEdges = layout.edges.map((e) => {
        const p = curMap.get(e.fromKey);
        const c = curMap.get(e.toKey);
        const x1 = p ? p.x : e.x1;
        const y1 = p ? p.y : e.y1;
        const x2 = c ? c.x : e.x2;
        const y2 = c ? c.y : e.y2;
        const m = meta.get(e.toKey);
        return {
          ...e,
          x1,
          y1,
          x2,
          y2,
          isRewired: Boolean(m?.edgeRewired),
          isNew: Boolean(m?.isNew),
          opacity: c ? c.opacity : 1,
        };
      });

      prevSnapshotRef.current = curMap;
      setFrame({
        nodes: renderedNodes,
        ghosts: renderedGhosts,
        edges: renderedEdges,
        meta,
        progress: rawT,
      });

      if (rawT < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [layout, mode, durationMs]);

  const fitToView = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const pad = 28;
    const availW = Math.max(200, vp.clientWidth - pad);
    const availH = Math.max(200, vp.clientHeight - pad);
    const nextZoom = Math.max(0.35, Math.min(1.15, Math.min(availW / layout.width, availH / layout.height)));
    setZoom(+nextZoom.toFixed(2));
    setPan({ x: 0, y: 0 });
  }, [layout.width, layout.height]);

  // Auto-fit when tree grows large enough to clip horizontally
  const prevWidthRef = useRef(layout.width);
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || layout.nodes.length === 0) return;
    if (layout.width !== prevWidthRef.current) {
      prevWidthRef.current = layout.width;
      if (layout.width * zoom > vp.clientWidth * 1.08) {
        fitToView();
      }
    }
  }, [layout.width, layout.nodes.length, zoom, fitToView]);

  const handleWheel = (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((z) => Math.max(0.3, Math.min(2.2, +(z + delta).toFixed(2))));
    }
  };

  const handlePointerDown = (e) => {
    if (e.target.closest('[data-tree-node="true"]')) return;
    setIsPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y };
  };

  const handlePointerMove = (e) => {
    if (!isPanning) return;
    setPan({
      x: panStartRef.current.ox + (e.clientX - panStartRef.current.x),
      y: panStartRef.current.oy + (e.clientY - panStartRef.current.y),
    });
  };

  const handlePointerUp = () => setIsPanning(false);

  const isEmpty = !tree || (mode === 'rb' && tree.isNil);
  const isRotationStep = activeAction.includes('ROTATE');
  const isImbalanceStep = activeAction === 'IMBALANCE';
  const isRecolorStep = activeAction === 'RECOLOR';
  const isBalanceStep = activeAction === 'BALANCE';

  // Find pivot node in current frame for curved rotation arc overlay
  const pivotNode =
    (isRotationStep || isImbalanceStep) && pivotId > 0 && rotationDir
      ? frame.nodes.find((n) => !n.isNil && n.id === pivotId)
      : null;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50/90 to-white shadow-sm">
      {/* Live Action Overlay Pill */}
      {activeAction && (
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold shadow-sm ring-1 backdrop-blur-sm ${
              isRotationStep
                ? 'bg-purple-600/95 text-white ring-purple-700'
                : isImbalanceStep
                ? 'bg-rose-600/95 text-white ring-rose-700'
                : isRecolorStep
                ? 'bg-amber-500/95 text-white ring-amber-600'
                : isBalanceStep
                ? 'bg-cyan-600/95 text-white ring-cyan-700'
                : activeAction === 'FOUND' || activeAction === 'COMPLETE'
                ? 'bg-emerald-600/95 text-white ring-emerald-700'
                : activeAction === 'DELETE'
                ? 'bg-rose-700/95 text-white ring-rose-800'
                : 'bg-slate-900/90 text-white ring-slate-800'
            }`}
          >
            {isRotationStep && <RotateCcw className="spin-once h-3 w-3" />}
            {activeAction.replace('_', ' ')}
            {rotationDir && (isRotationStep || isImbalanceStep) && (
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">
                {rotationDir === 'RIGHT' ? '↻ CW' : '↺ CCW'}
              </span>
            )}
          </span>
        </div>
      )}

      {/* Viewport Controls */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-sm">
        <button
          onClick={() => setShowEdgeLabels((v) => !v)}
          className={`rounded-lg p-1.5 transition ${
            showEdgeLabels
              ? 'bg-indigo-100 text-indigo-700'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
          title="Toggle L/R edge labels"
        >
          <Tag className="h-4 w-4" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-slate-200" />
        <button
          onClick={() => setZoom((z) => Math.max(0.3, +(z - 0.15).toFixed(2)))}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          title="Zoom out"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="min-w-[44px] text-center font-mono text-[11px] font-semibold text-slate-600">
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          title="Zoom in"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          onClick={fitToView}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          title="Fit tree to view"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        <button
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          title="Reset view"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Hover Tooltip */}
      {hoveredNode && !hoveredNode.isNil && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[11px] shadow-md backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-slate-900">#{hoveredNode.id}</span>
            <span className="font-semibold text-slate-700">{hoveredNode.name}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap gap-2 text-slate-500">
            <span>{hoveredNode.department}</span>
            {mode === 'avl' ? (
              <>
                <span>· h={hoveredNode.height}</span>
                <span className={Math.abs(hoveredNode.bf) > 1 ? 'font-bold text-rose-600' : 'font-semibold text-emerald-700'}>
                  · BF={hoveredNode.bf > 0 ? `+${hoveredNode.bf}` : hoveredNode.bf}
                </span>
              </>
            ) : (
              <>
                <span className={hoveredNode.color === 'RED' ? 'font-bold text-red-600' : 'font-bold text-slate-900'}>
                  · {hoveredNode.color}
                </span>
                <span>· parent={hoveredNode.parentId > 0 ? `#${hoveredNode.parentId}` : 'NIL'}</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Dotted pan/zoom viewport */}
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative overflow-hidden p-4 ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{
          height: '440px',
          backgroundImage: 'radial-gradient(#cbd5e1 0.85px, transparent 0.85px)',
          backgroundSize: '20px 20px',
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      >
        {isEmpty ? (
          <div className="flex h-full flex-col items-center justify-center text-slate-400">
            <p className="text-sm font-semibold text-slate-500">Tree is empty</p>
            <p className="mt-1 text-xs">Insert an Employee ID or load a preset to animate balancing operations.</p>
          </div>
        ) : (
          <div
            className="flex h-full w-full items-start justify-center"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px)`,
              transition: isPanning ? 'none' : 'transform 120ms ease-out',
            }}
          >
            <svg
              width={layout.width * zoom}
              height={layout.height * zoom}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              className="select-none overflow-visible"
            >
              <defs>
                <marker id="rot-arrow-purple" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
                  <path d="M 1 1 L 7 4 L 1 7 z" fill="#7c3aed" />
                </marker>
                <marker id="rot-arrow-rose" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
                  <path d="M 1 1 L 7 4 L 1 7 z" fill="#e11d48" />
                </marker>
              </defs>

              {/* Edges always locked to animated node positions */}
              {frame.edges.map((e) => {
                const isActiveEdge =
                  !e.isNil &&
                  ((e.fromId === highlightId && e.toId === secondaryId) ||
                    (e.fromId === secondaryId && e.toId === highlightId));
                const strokeColor = e.isRewired
                  ? '#7c3aed'
                  : isActiveEdge
                  ? isImbalanceStep
                    ? '#ef4444'
                    : isRotationStep
                    ? '#7c3aed'
                    : '#f59e0b'
                  : e.isNew
                  ? '#10b981'
                  : e.isNil
                  ? '#cbd5e1'
                  : '#94a3b8';

                const mx = (e.x1 + e.x2) / 2;
                const my = (e.y1 + e.y2) / 2;

                return (
                  <g key={e.key} opacity={e.opacity}>
                    <line
                      x1={e.x1}
                      y1={e.y1}
                      x2={e.x2}
                      y2={e.y2}
                      stroke={strokeColor}
                      strokeWidth={e.isRewired || isActiveEdge ? 3.4 : e.isNil ? 1.2 : 2.2}
                      strokeDasharray={e.isNil ? '3 3' : undefined}
                    />
                    {showEdgeLabels && !e.isNil && (
                      <g transform={`translate(${mx}, ${my})`}>
                        <rect
                          x={-7}
                          y={-7}
                          width={14}
                          height={14}
                          rx={4}
                          fill="#ffffff"
                          stroke={strokeColor}
                          strokeWidth={1}
                        />
                        <text
                          textAnchor="middle"
                          dy="3.5"
                          fill={strokeColor}
                          fontSize="8.5"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="700"
                        >
                          {e.side}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Fading exit ghosts for deleted nodes */}
              {frame.ghosts.map((g) => (
                <g
                  key={`ghost-${g.key}`}
                  transform={`translate(${g.x}, ${g.y}) scale(${g.scale})`}
                  opacity={g.opacity}
                  className="pointer-events-none"
                >
                  <circle r={24} fill="#f43f5e" stroke="#be123c" strokeWidth={2.5} />
                  <text
                    textAnchor="middle"
                    dy="4"
                    fill="#ffffff"
                    fontSize="12"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    {g.id}
                  </text>
                </g>
              ))}

              {/* Active curved rotation arc indicator around the backend pivot node */}
              {pivotNode && (
                <g className="pointer-events-none">
                  <path
                    d={rotationArcPath(pivotNode.x, pivotNode.y, 40, rotationDir)}
                    fill="none"
                    stroke={isRotationStep ? '#7c3aed' : '#e11d48'}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeDasharray={isImbalanceStep ? '5 4' : undefined}
                    markerEnd={`url(#${isRotationStep ? 'rot-arrow-purple' : 'rot-arrow-rose'})`}
                    className={isRotationStep ? 'rotation-arc-sweep' : ''}
                  />
                  <g transform={`translate(${pivotNode.x}, ${pivotNode.y - 52})`}>
                    <rect
                      x={-36}
                      y={-9}
                      width={72}
                      height={17}
                      rx={8}
                      fill={isRotationStep ? '#7c3aed' : '#e11d48'}
                    />
                    <text
                      textAnchor="middle"
                      dy="3"
                      fill="#ffffff"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                    >
                      {rotationDir === 'RIGHT' ? '↻ RIGHT' : '↺ LEFT'}
                    </text>
                  </g>
                </g>
              )}

              {/* Smoothly animated nodes keyed by stable backend UID */}
              {frame.nodes.map((n) => {
                if (n.isNil) {
                  return (
                    <g
                      key={n.key}
                      transform={`translate(${n.x}, ${n.y}) scale(${n.scale})`}
                      opacity={n.opacity}
                    >
                      <rect
                        x={-14}
                        y={-9}
                        width={28}
                        height={18}
                        rx={5}
                        fill="#1e293b"
                        stroke="#0f172a"
                        strokeWidth={1.2}
                      />
                      <text
                        textAnchor="middle"
                        dy="3.2"
                        fill="#e2e8f0"
                        fontSize="8"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="600"
                      >
                        NIL
                      </text>
                    </g>
                  );
                }

                const m = frame.meta.get(n.key);
                const isPrimary = n.id === highlightId;
                const isSecondary = n.id === secondaryId;
                const isSelected = selectedKey ? n.key === selectedKey : n.id === selectedId;
                const isImbalanced = mode === 'avl' && Math.abs(n.bf) > 1;
                const isRecolored = Boolean(m?.recolorBadge);
                const isNew = Boolean(m?.isNew);
                const bfChanged = Boolean(m?.bfChanged);

                const ringColor =
                  isImbalanced || (isImbalanceStep && (isPrimary || isSecondary))
                    ? '#ef4444'
                    : isRotationStep && (isPrimary || isSecondary)
                    ? '#9333ea'
                    : isRecolored || (isRecolorStep && (isPrimary || isSecondary))
                    ? '#f59e0b'
                    : isNew
                    ? '#10b981'
                    : isPrimary
                    ? '#f59e0b'
                    : isSecondary
                    ? '#a855f7'
                    : '#06b6d4';

                const showRing =
                  isPrimary || isSecondary || isSelected || isImbalanced || isRecolored || isNew;

                return (
                  <g
                    key={n.key}
                    data-tree-node="true"
                    transform={`translate(${n.x}, ${n.y}) scale(${n.scale})`}
                    opacity={n.opacity}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectNode?.(n);
                    }}
                    onMouseEnter={() => setHoveredNode(n)}
                    onMouseLeave={() => setHoveredNode(null)}
                    className="cursor-pointer"
                  >
                    {/* Animated halo ring */}
                    {showRing && (
                      <circle
                        r={31}
                        fill={ringColor}
                        fillOpacity={isRecolored || isNew ? 0.2 : 0.13}
                        stroke={ringColor}
                        strokeWidth={isSelected ? 3.2 : 2.8}
                        strokeDasharray={isImbalanced || (isRotationStep && isPrimary) ? '6 4' : undefined}
                        className="node-highlight-ring"
                      />
                    )}

                    {/* Main node circle with smooth RGB fill/stroke cross-fade */}
                    <circle
                      r={24}
                      fill={n.fill}
                      stroke={n.stroke}
                      strokeWidth={2.5}
                      style={{ filter: 'drop-shadow(0 4px 6px rgba(15,23,42,0.18))' }}
                    />

                    {/* Key label */}
                    <text
                      textAnchor="middle"
                      dy={mode === 'avl' ? '2' : '5'}
                      fill="#ffffff"
                      fontSize="13"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                    >
                      {n.id}
                    </text>

                    {/* AVL height sub-label */}
                    {mode === 'avl' && (
                      <text
                        textAnchor="middle"
                        dy="14"
                        fill={bfChanged ? '#fef08a' : '#dbeafe'}
                        fontSize="8.5"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="700"
                      >
                        h:{n.height}
                      </text>
                    )}

                    {/* AVL Balance Factor pill */}
                    {mode === 'avl' && (
                      <g transform="translate(21, -21)">
                        <rect
                          x={-16}
                          y={-9}
                          width={32}
                          height={17}
                          rx={8}
                          fill={
                            isImbalanced
                              ? '#fef2f2'
                              : bfChanged
                              ? '#fef9c3'
                              : n.bf === 0
                              ? '#ecfdf5'
                              : '#eff6ff'
                          }
                          stroke={
                            isImbalanced
                              ? '#ef4444'
                              : bfChanged
                              ? '#eab308'
                              : n.bf === 0
                              ? '#10b981'
                              : '#6366f1'
                          }
                          strokeWidth={bfChanged ? 1.8 : 1.3}
                        />
                        <text
                          textAnchor="middle"
                          dy="3"
                          fill={
                            isImbalanced
                              ? '#b91c1c'
                              : bfChanged
                              ? '#a16207'
                              : n.bf === 0
                              ? '#047857'
                              : '#4338ca'
                          }
                          fontSize="9"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="700"
                        >
                          {n.bf > 0 ? `+${n.bf}` : n.bf}
                        </text>
                      </g>
                    )}

                    {/* RB Color badge */}
                    {mode === 'rb' && (
                      <g transform="translate(20, -20)">
                        <rect
                          x={-10}
                          y={-8}
                          width={20}
                          height={15}
                          rx={6}
                          fill={n.color === 'RED' ? '#fef2f2' : '#f1f5f9'}
                          stroke={n.color === 'RED' ? '#dc2626' : '#0f172a'}
                          strokeWidth={1.3}
                        />
                        <text
                          textAnchor="middle"
                          dy="3"
                          fill={n.color === 'RED' ? '#b91c1c' : '#0f172a'}
                          fontSize="8.5"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="800"
                        >
                          {n.color === 'RED' ? 'R' : 'B'}
                        </text>
                      </g>
                    )}

                    {/* Animated R→B / B→R transition pill */}
                    {isRecolored && (
                      <g transform="translate(0, -37)" className="badge-pop">
                        <rect x={-18} y={-8} width={36} height={15} rx={7} fill="#f59e0b" />
                        <text
                          textAnchor="middle"
                          dy="3"
                          fill="#ffffff"
                          fontSize="8.5"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="800"
                        >
                          {m.recolorBadge}
                        </text>
                      </g>
                    )}

                    {/* Newly inserted badge */}
                    {isNew && (
                      <g transform="translate(0, -37)" className="badge-pop">
                        <rect x={-17} y={-8} width={34} height={15} rx={7} fill="#10b981" />
                        <text
                          textAnchor="middle"
                          dy="3"
                          fill="#ffffff"
                          fontSize="8.5"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="800"
                        >
                          NEW
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Live Interactive Sorted Inorder Readout */}
      {layout.inorderNodes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px]">
          <span className="mr-1 font-semibold uppercase tracking-wide text-slate-400">Inorder (Sorted):</span>
          {layout.inorderNodes.map((item) => {
            const nodeObj = layout.nodesMap.get(item.key);
            const isSel = selectedKey ? item.key === selectedKey : item.id === selectedId;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => nodeObj && onSelectNode?.(nodeObj)}
                className={`rounded-md px-1.5 py-0.5 font-mono font-semibold transition ${
                  item.id === highlightId
                    ? 'bg-amber-200 text-amber-900 ring-1 ring-amber-400'
                    : item.id === secondaryId
                    ? 'bg-purple-200 text-purple-900 ring-1 ring-purple-400'
                    : isSel
                    ? 'bg-cyan-200 text-cyan-900 ring-1 ring-cyan-400'
                    : mode === 'rb' && item.color === 'RED'
                    ? 'bg-red-50 text-red-700 ring-1 ring-red-200 hover:bg-red-100'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                }`}
                title={`Select node #${item.id}`}
              >
                {item.id}
              </button>
            );
          })}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-4 py-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3.5">
          {mode === 'avl' ? (
            <>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-blue-600" /> BF = 0</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-indigo-600" /> BF = ±1</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-rose-600" /> |BF| &gt; 1</span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-red-600" /> RED</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-slate-900" /> BLACK</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-slate-800" /> NIL leaf</span>
            </>
          )}
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-purple-500" /> Rotation / Rewired</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-amber-500" /> Active / Recolor</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-emerald-500" /> New</span>
        </div>
        <span className="text-slate-400">Drag to pan · Ctrl+Scroll to zoom · Click any node</span>
      </div>
    </div>
  );
}
