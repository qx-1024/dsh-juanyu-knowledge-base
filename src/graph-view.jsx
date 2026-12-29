import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { rpc, clamp } from './util.js';
import { Icon } from './icons.jsx';
import { GRAPH_TAG_LIMIT, allTagNodes, folderOptions, buildGraphView, buildNodeMap, computeClusterAnchors, clusterKeyOf, stepForceLayout } from './graph-model.js';

const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
const PREFS_KEY = 'kb.graph.prefs.v1';
const DEFAULT_PREFS = { showOrphans: true, showTags: false, groupFolder: false, kind: 'all', folder: 'all' };
const KIND_FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'markdown', label: 'Markdown' },
  { key: 'text', label: '文本' },
  { key: 'code', label: '代码' },
  { key: 'image', label: '图片' },
  { key: 'pdf', label: 'PDF' },
  { key: 'office', label: 'Office' },
];

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      showOrphans: parsed.showOrphans !== false,
      showTags: parsed.showTags === true,
      groupFolder: parsed.groupFolder === true,
      kind: typeof parsed.kind === 'string' && KIND_FILTERS.some(function (k) { return k.key === parsed.kind; }) ? parsed.kind : 'all',
      folder: typeof parsed.folder === 'string' ? parsed.folder : 'all',
    };
  } catch (_e) { return { ...DEFAULT_PREFS }; }
}

function savePrefs(prefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (_e) { /* storage unavailable */ }
}

function layoutKeyFor(root) {
  return 'kb.graph.layout.v1:' + String(root || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function readLayout(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_e) { return null; }
}

function writeLayout(key, payload) {
  try { localStorage.setItem(key, JSON.stringify(payload)); return true; } catch (_e) { return false; }
}

function buildStars(w, h) {
  const stars = [];
  let seed = 20261228;
  const rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const count = Math.round((w * h) / 5200);
  for (let i = 0; i < count; i++) {
    stars.push({ x: rnd() * w, y: rnd() * h, r: 0.3 + rnd() * 0.45, a: 0.14 + rnd() * 0.26 });
  }
  return stars;
}

function relationLabel(node, edge) {
  if (edge.kind === 'tag' || (node && node.isTag)) return '标签';
  if (node && node.ghost) return '待补';
  return edge.kind === 'wiki' ? '双链' : '链接';
}

function GraphTooltip({ tip, node }) {
  if (!tip || !node) return null;
  const subtitle = node.ghost ? '未解析链接 · 尚未创建这篇笔记' : node.isTag ? '标签节点 · ' + node.count + ' 篇文档（双击按标签搜索）' : (node.path || node.title);
  return (
    <div className="kb-graph-tip" style={{ left: tip.x + 16, top: tip.y + 14 }}>
      <div className="kb-graph-tip-title">{node.title}</div>
      <div className="kb-graph-tip-sub">{subtitle}</div>
      {!node.ghost && !node.isTag && node.excerpt ? <div className="kb-graph-tip-ex">{node.excerpt.slice(0, 56)}{node.excerpt.length > 56 ? '…' : ''}</div> : null}
    </div>
  );
}

export function GraphView({ ctx, refreshKey, onOpenDoc, onTagClick, root = '' }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [localKey, setLocalKey] = useState(0);
  const [filter, setFilter] = useState('');
  const [prefs, setPrefs] = useState(loadPrefs);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [hoverId, setHoverId] = useState(null);
  const [hoverTip, setHoverTip] = useState(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [layoutNonce, setLayoutNonce] = useState(0);
  const { showOrphans, showTags, groupFolder, kind, folder } = prefs;

  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const filterPanelRef = useRef(null);
  const filterBtnRef = useRef(null);
  const posRef = useRef(new Map());
  const transformRef = useRef({ k: 1, tx: 0, ty: 0 });
  const apiRef = useRef(null);
  const hoverRef = useRef(null);
  const selectedRef = useRef(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const drawnSizeRef = useRef({ w: 0, h: 0 });
  const layoutRootRef = useRef(null);
  const layoutLoadedRef = useRef(false);
  const saveTimerRef = useRef(0);
  const onOpenDocRef = useRef(onOpenDoc);
  const onTagClickRef = useRef(onTagClick);
  onOpenDocRef.current = onOpenDoc;
  onTagClickRef.current = onTagClick;

  const layoutKey = useMemo(function () { return layoutKeyFor(root); }, [root]);
  const updatePref = useCallback(function (key, value) {
    setPrefs(function (prev) { return { ...prev, [key]: value }; });
  }, []);

  useEffect(function () {
    let alive = true;
    setLoading(true);
    setError(null);
    if (layoutRootRef.current !== root) {
      layoutRootRef.current = root;
      posRef.current.clear();
      transformRef.current = { k: 1, tx: 0, ty: 0 };
      drawnSizeRef.current = { w: 0, h: 0 };
      layoutLoadedRef.current = false;
      setSelectedId(null);
      setData(null);
    }
    rpc(ctx, 'graph').then(function (res) {
      if (!alive) return;
      setData(res);
      setLoading(false);
      const valid = new Set();
      (res.nodes || []).forEach(function (n) {
        valid.add(n.path);
        (n.tags || []).forEach(function (tag) { valid.add('tag:' + tag); });
      });
      (res.ghosts || []).forEach(function (g) { valid.add(g.id); });
      for (const key of Array.from(posRef.current.keys())) if (!valid.has(key)) posRef.current.delete(key);
      setSelectedId(function (prev) { return prev && valid.has(prev) ? prev : null; });
    }).catch(function (err) {
      if (!alive) return;
      setError((err && err.message) || String(err));
      setLoading(false);
    });
    return function () { alive = false; };
  }, [ctx, refreshKey, localKey, root]);

  useEffect(function () { savePrefs(prefs); }, [prefs]);

  useEffect(function () {
    if (!data) return;
    const options = folderOptions(data);
    if (folder !== 'all' && !options.some(function (o) { return o.key === folder; })) updatePref('folder', 'all');
  }, [data, folder, updatePref]);

  const visibleGraph = useMemo(function () {
    return buildGraphView(data, { filter: filter, showOrphans: showOrphans, showTags: showTags, kind: kind, folder: folder });
  }, [data, filter, showOrphans, showTags, kind, folder]);

  const nodeMap = useMemo(function () { return data ? buildNodeMap(data) : new Map(); }, [data]);
  const folders = useMemo(function () { return data ? folderOptions(data) : []; }, [data]);
  const allTagCount = useMemo(function () { return data ? allTagNodes(data).length : 0; }, [data]);
  const totalNodeCount = data ? (data.nodes || []).length + (data.ghosts || []).length + (showTags ? allTagCount : 0) : 0;

  const selectedNode = selectedId ? nodeMap.get(selectedId) || null : null;
  const hoverNode = hoverId ? nodeMap.get(hoverId) || null : null;

  useEffect(function () {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const update = function () {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w && h && (w !== sizeRef.current.w || h !== sizeRef.current.h)) {
        sizeRef.current = { w: w, h: h };
        setSize({ w: w, h: h });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return function () { ro.disconnect(); };
  }, [data]);

  useEffect(function () { hoverRef.current = hoverId; if (apiRef.current) apiRef.current.draw(); }, [hoverId]);
  useEffect(function () { selectedRef.current = selectedId; if (apiRef.current) apiRef.current.draw(); }, [selectedId]);
  useEffect(function () {
    if (selectedId && !visibleGraph.nodes.some(function (n) { return n.id === selectedId; })) setSelectedId(null);
  }, [visibleGraph, selectedId]);

  useEffect(function () {
    if (!filtersOpen) return undefined;
    const onDown = function (event) {
      if (filterPanelRef.current && filterPanelRef.current.contains(event.target)) return;
      if (filterBtnRef.current && filterBtnRef.current.contains(event.target)) return;
      setFiltersOpen(false);
    };
    const onKey = function (event) { if (event.key === 'Escape') setFiltersOpen(false); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return function () {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [filtersOpen]);

  const persistLayout = useCallback(function () {
    if (!layoutKey) return undefined;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(function () {
      saveTimerRef.current = 0;
      const positions = {};
      posRef.current.forEach(function (p, id) {
        if (Number.isFinite(p.x) && Number.isFinite(p.y)) positions[id] = [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10];
      });
      const curSize = sizeRef.current;
      const curT = transformRef.current;
      writeLayout(layoutKey, { v: 1, size: { w: curSize.w, h: curSize.h }, view: { k: curT.k, tx: curT.tx, ty: curT.ty }, positions: positions });
    }, 350);
    return undefined;
  }, [layoutKey]);

  useEffect(function () {
    return function () { if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = 0; } };
  }, [layoutKey]);

  const relayout = useCallback(function () {
    if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = 0; }
    try { localStorage.removeItem(layoutKey); } catch (_e) { /* ignore */ }
    posRef.current.clear();
    transformRef.current.k = 1; transformRef.current.tx = 0; transformRef.current.ty = 0;
    drawnSizeRef.current = { w: 0, h: 0 };
    layoutLoadedRef.current = true;
    setZoomPct(100);
    setLayoutNonce(function (n) { return n + 1; });
  }, [layoutKey]);

  useEffect(function () {
    const canvas = canvasRef.current;
    if (!canvas || !size.w || !size.h) return undefined;
    const g = canvas.getContext('2d');
    if (!g) return undefined;
    const w = size.w;
    const h = size.h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';

    const t = transformRef.current;
    if (!layoutLoadedRef.current) {
      layoutLoadedRef.current = true;
      const saved = readLayout(layoutKey);
      if (saved) {
        const dx = saved.size && Number.isFinite(saved.size.w) ? (w - saved.size.w) / 2 : 0;
        const dy = saved.size && Number.isFinite(saved.size.h) ? (h - saved.size.h) / 2 : 0;
        const savedPositions = saved.positions && typeof saved.positions === 'object' ? saved.positions : {};
        Object.keys(savedPositions).forEach(function (id) {
          const xy = savedPositions[id];
          if (Array.isArray(xy) && Number.isFinite(xy[0]) && Number.isFinite(xy[1])) posRef.current.set(id, { x: xy[0] + dx, y: xy[1] + dy });
        });
        if (saved.view && typeof saved.view === 'object') {
          const savedK = Number(saved.view.k); const savedTx = Number(saved.view.tx); const savedTy = Number(saved.view.ty);
          t.k = Number.isFinite(savedK) ? clamp(savedK, 0.35, 3.4) : 1;
          t.tx = Number.isFinite(savedTx) ? savedTx : 0;
          t.ty = Number.isFinite(savedTy) ? savedTy + dy : 0;
        }
      }
    }
    const prevDrawn = drawnSizeRef.current;
    if (prevDrawn.w && prevDrawn.h && (prevDrawn.w !== w || prevDrawn.h !== h)) {
      const dx = (w - prevDrawn.w) / 2;
      const dy = (h - prevDrawn.h) / 2;
      posRef.current.forEach(function (p) { p.x += dx; p.y += dy; });
      t.tx += dx; t.ty += dy;
    }
    drawnSizeRef.current = { w: w, h: h };

    const wideSeeds = visibleGraph.nodes.length > 600;
    const clusterInfo = groupFolder ? computeClusterAnchors(visibleGraph.nodes, nodeMap, w, h) : null;
    const nodes = visibleGraph.nodes.map(function (n, i) {
      let p = posRef.current.get(n.id);
      if (!p) {
        let x = w / 2; let y = h / 2;
        if (n.isTag) {
          const angle = i * 2.399963229728653 + 0.7;
          const radius = Math.min(w, h) * 0.34;
          x = w / 2 + Math.cos(angle) * radius;
          y = h / 2 + Math.sin(angle) * radius * 0.72;
        } else if (clusterInfo) {
          const ck = clusterKeyOf(n, nodeMap);
          const anchor = ck !== null && ck !== undefined ? clusterInfo.anchors.get(ck) : null;
          if (anchor) {
            const angle = i * 2.399963229728653;
            const radius = 9 + 17 * Math.sqrt(i);
            x = anchor.x + Math.cos(angle) * radius;
            y = anchor.y + Math.sin(angle) * radius;
          }
        } else if (n.ghost && n.sources && n.sources.length) {
          const src = posRef.current.get(n.sources[0].path);
          if (src) { x = src.x + 90; y = src.y - 40; }
        } else {
          const isRootStart = !n.ghost && !n.isTag && n.path === '开始.md';
          const total = Math.max(1, visibleGraph.nodes.length - 1);
          const radius = isRootStart ? 0 : wideSeeds ? (Math.min(w, h) * 0.44 - 62) * Math.sqrt(i / total) : 62 + 40 * Math.sqrt(i);
          const angle = i * 2.399963229728653 + 0.4;
          x = w / 2 + Math.cos(angle) * radius;
          y = h / 2 + Math.sin(angle) * radius;
        }
        p = { x: clamp(x, 46, w - 46), y: clamp(y, 46, h - 46) };
        posRef.current.set(n.id, p);
      }
      const r = n.isTag ? 3.1 + Math.min(1.7, Math.sqrt(n.count || 1) * 0.45) : n.ghost ? 2.2 + Math.min(1, Math.sqrt(n.count || 1) * 0.3) : 2.6 + Math.min(2.2, Math.sqrt(n.degree || 0) * 0.6);
      return { ...n, x: p.x, y: p.y, vx: 0, vy: 0, r: r, color: n.isTag ? '#474540' : n.ghost ? '#85837E' : (n.degree > 2 ? '#363532' : '#55534E') };
    });
    const byId = new Map();
    nodes.forEach(function (n) { byId.set(n.id, n); });
    const edges = visibleGraph.edges.filter(function (e) { return byId.has(e.source) && byId.has(e.target); });
    const adjacency = new Map();
    nodes.forEach(function (n) { adjacency.set(n.id, new Set()); });
    edges.forEach(function (e) { adjacency.get(e.source).add(e.target); adjacency.get(e.target).add(e.source); });
    const clusters = clusterInfo ? clusterInfo.anchors : null;
    const clusterOfFn = clusterInfo ? function (nd) { return clusterKeyOf(nd, nodeMap); } : null;
    const largeGraph = nodes.length > 420;
    const decay = nodes.length > 900 ? 0.945 : nodes.length > 350 ? 0.972 : 0.986;
    const priorityIds = new Set();
    if (nodes.length > 48) {
      nodes.slice().sort(function (a, b) { return (b.isTag ? b.count : b.degree || 0) - (a.isTag ? a.count : a.degree || 0); })
        .slice(0, nodes.length > 1200 ? 8 : 16).forEach(function (n) { priorityIds.add(n.id); });
    }

    const stars = buildStars(w, h);
    let alpha = 1;
    let raf = 0;
    let destroyed = false;
    let drag = null;
    let pan = null;
    let pointerDown = null;

    function neighborsOf(id) {
      const set = new Set();
      if (!id) return set;
      set.add(id);
      const adj = adjacency.get(id);
      if (adj) adj.forEach(function (x) { set.add(x); });
      return set;
    }

    function worldToScreen(x, y) { return { x: x * t.k + t.tx, y: y * t.k + t.ty }; }
    function screenToWorld(x, y) { return { x: (x - t.tx) / t.k, y: (y - t.ty) / t.k }; }

    function hitTest(sx, sy) {
      const wpt = screenToWorld(sx, sy);
      let hit = null;
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const dx = wpt.x - n.x; const dy = wpt.y - n.y;
        const rr = Math.max(n.r + 6 / t.k, 11 / t.k);
        if (dx * dx + dy * dy <= rr * rr) { hit = n; break; }
      }
      return hit;
    }

    function drawClusterRegions() {
      if (!clusterInfo || !clusterInfo.list.length) return;
      const membersByKey = new Map();
      for (const nd of nodes) {
        const key = clusterKeyOf(nd, nodeMap);
        if (key === null || key === undefined) continue;
        let list = membersByKey.get(key);
        if (!list) { list = []; membersByKey.set(key, list); }
        list.push(nd);
      }
      for (const item of clusterInfo.list) {
        const members = membersByKey.get(item.key);
        if (!members || !members.length) continue;
        let mx = 0; let my = 0;
        for (const nd of members) { mx += nd.x; my += nd.y; }
        mx /= members.length; my /= members.length;
        let spread = 0;
        for (const nd of members) spread += Math.sqrt((nd.x - mx) * (nd.x - mx) + (nd.y - my) * (nd.y - my));
        spread /= members.length;
        const p = worldToScreen(mx, my);
        const rx = Math.max(42, (spread * 1.2 + 56) * t.k);
        const ry = Math.max(30, rx * 0.72);
        g.save();
        g.beginPath(); g.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
        g.fillStyle = 'rgba(0,0,0,' + item.tone + ')'; g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.11)'; g.setLineDash([2, 6]); g.lineWidth = 1; g.stroke();
        g.restore();
        if (rx > 34) {
          const label = item.label + ' · ' + members.length;
          const ly = Math.max(15, p.y - ry - 5);
          g.save();
          g.font = '600 11px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'bottom';
          g.strokeStyle = 'rgba(251,250,247,0.94)'; g.lineWidth = 3.2; g.strokeText(label, p.x, ly);
          g.fillStyle = 'rgba(73,69,62,0.82)'; g.fillText(label, p.x, ly);
          g.restore();
        }
      }
    }

    function draw() {
      if (destroyed) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const grad = g.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.55, '#FBFAF7');
      grad.addColorStop(1, '#F3F1EB');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        g.globalAlpha = s.a; g.fillStyle = '#A9A69F';
        g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      drawClusterRegions();

      const focusId = selectedRef.current || hoverRef.current;
      const focusSet = focusId ? neighborsOf(focusId) : null;

      if (largeGraph && !focusSet) {
        const styles = [
          { id: 'ghost', color: 'rgba(112,108,101,0.42)', width: 1, dash: [4, 6] },
          { id: 'tag', color: 'rgba(120,116,108,0.18)', width: 0.8, dash: [2, 5] },
          { id: 'link', color: 'rgba(130,125,117,0.32)', width: 1, dash: [] },
          { id: 'wiki', color: 'rgba(88,84,78,0.40)', width: 1.05, dash: [] },
        ];
        for (const style of styles) {
          g.save(); g.beginPath();
          let any = false;
          for (let i = 0; i < edges.length; i++) {
            const e = edges[i];
            const key = e.ghost ? 'ghost' : (e.kind === 'tag' ? 'tag' : (e.kind === 'wiki' ? 'wiki' : 'link'));
            if (key !== style.id) continue;
            const a = byId.get(e.source); const b = byId.get(e.target);
            if (!a || !b) continue;
            const p1 = worldToScreen(a.x, a.y); const p2 = worldToScreen(b.x, b.y);
            g.moveTo(p1.x, p1.y); g.lineTo(p2.x, p2.y); any = true;
          }
          if (any) { g.strokeStyle = style.color; g.lineWidth = style.width; g.setLineDash(style.dash); g.stroke(); }
          g.restore();
        }
      } else {
        for (let i = 0; i < edges.length; i++) {
          const e = edges[i];
          const a = byId.get(e.source); const b = byId.get(e.target);
          if (!a || !b) continue;
          const p1 = worldToScreen(a.x, a.y); const p2 = worldToScreen(b.x, b.y);
          const active = focusSet && (e.source === focusId || e.target === focusId);
          const dimmed = focusSet && !active;
          g.save();
          g.beginPath(); g.moveTo(p1.x, p1.y); g.lineTo(p2.x, p2.y);
          if (e.kind === 'tag') {
            g.setLineDash([2, 5]);
            g.strokeStyle = active ? 'rgba(40,38,34,0.72)' : 'rgba(120,116,108,' + (dimmed ? 0.04 : 0.20) + ')';
            g.lineWidth = active ? 1.25 : 0.8;
          } else if (e.ghost) {
            g.setLineDash([4, 6]);
            g.strokeStyle = active ? 'rgba(47,46,42,0.82)' : 'rgba(112,108,101,' + (dimmed ? 0.05 : 0.42) + ')';
            g.lineWidth = active ? 1.5 : 1;
          } else if (e.kind === 'wiki') {
            g.strokeStyle = active ? 'rgba(28,27,24,0.9)' : 'rgba(88,84,78,' + (dimmed ? 0.05 : 0.42) + ')';
            g.lineWidth = active ? 1.7 : 1.05;
          } else {
            g.strokeStyle = active ? 'rgba(45,43,39,0.86)' : 'rgba(130,125,117,' + (dimmed ? 0.04 : 0.34) + ')';
            g.lineWidth = active ? 1.5 : 1;
          }
          g.stroke();
          g.restore();
        }
      }

      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        const p = worldToScreen(nd.x, nd.y);
        const r = clamp(nd.r * t.k, nd.isTag ? 2.3 : nd.ghost ? 1.8 : 2.1, nd.isTag ? 7.2 : 6.2);
        const inFocus = focusSet ? focusSet.has(nd.id) : false;
        const isFocus = focusId === nd.id;
        const fade = focusSet && !inFocus ? 0.28 : 1;
        g.save();
        g.globalAlpha = fade;
        if (nd.isTag) {
          g.translate(p.x, p.y);
          if (inFocus || isFocus) { g.shadowColor = 'rgba(35,33,28,0.30)'; g.shadowBlur = 6; }
          g.rotate(Math.PI / 4);
          const side = r * 1.02;
          g.fillStyle = '#474540';
          g.fillRect(-side, -side, side * 2, side * 2);
          g.shadowBlur = 0;
          if (isFocus) {
            g.rotate(-Math.PI / 4);
            g.beginPath(); g.arc(0, 0, r + 4.5, 0, Math.PI * 2);
            g.strokeStyle = 'rgba(31,30,27,0.55)'; g.lineWidth = 1.2; g.stroke();
          }
          g.restore();
          continue;
        }
        if (largeGraph) {
          if (nd.ghost) {
            g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2);
            g.fillStyle = 'rgba(105,103,97,0.10)'; g.fill();
            g.setLineDash([2, 3]); g.strokeStyle = 'rgba(100,98,92,' + (inFocus ? 0.9 : 0.72) + ')'; g.lineWidth = 1; g.stroke();
          } else {
            g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2);
            g.fillStyle = nd.color; g.fill();
          }
          if (isFocus) {
            g.beginPath(); g.arc(p.x, p.y, r + 3.4, 0, Math.PI * 2);
            g.strokeStyle = 'rgba(31,30,27,0.55)'; g.lineWidth = 1.2; g.stroke();
          }
          g.restore();
          continue;
        }
        if (nd.ghost) {
          g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2);
          g.fillStyle = 'rgba(105,103,97,0.08)'; g.fill();
          g.setLineDash([2.5, 3.5]); g.strokeStyle = 'rgba(100,98,92,' + (inFocus ? 0.9 : 0.72) + ')'; g.lineWidth = 1.2; g.stroke();
        } else {
          if (inFocus || isFocus) { g.shadowColor = 'rgba(35,33,28,0.32)'; g.shadowBlur = isFocus ? 12 : 7; }
          const halo = g.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r * 1.8);
          halo.addColorStop(0, nd.color + '38'); halo.addColorStop(1, nd.color + '00');
          g.fillStyle = halo; g.beginPath(); g.arc(p.x, p.y, r * 1.8, 0, Math.PI * 2); g.fill();
          g.shadowBlur = inFocus || isFocus ? 9 : 0;
          g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fillStyle = nd.color; g.fill();
          g.shadowBlur = 0;
          const core = g.createRadialGradient(p.x - r * 0.32, p.y - r * 0.36, r * 0.08, p.x, p.y, r * 1.05);
          core.addColorStop(0, 'rgba(255,255,255,0.72)'); core.addColorStop(0.42, 'rgba(255,255,255,0.06)'); core.addColorStop(1, 'rgba(0,0,0,0.24)');
          g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fillStyle = core; g.fill();
          if (isFocus) {
            g.beginPath(); g.arc(p.x, p.y, r + 3.4, 0, Math.PI * 2);
            g.strokeStyle = 'rgba(31,30,27,0.55)'; g.lineWidth = 1.2; g.stroke();
          }
        }
        g.restore();
      }

      const showAll = nodes.length <= 48 && t.k > 0.62;
      g.save(); g.textAlign = 'center'; g.textBaseline = 'top';
      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        const inFocus = focusSet ? focusSet.has(nd.id) : false;
        const isFocus = focusId === nd.id;
        const priority = !focusSet && priorityIds.has(nd.id) && t.k > (nodes.length > 1000 ? 0.72 : 0.55);
        if (!showAll && !isFocus && !(focusSet && inFocus) && !priority) continue;
        if (focusSet && !inFocus) continue;
        const p = worldToScreen(nd.x, nd.y);
        const r = clamp(nd.r * t.k, nd.isTag ? 2.3 : nd.ghost ? 1.8 : 2.1, nd.isTag ? 7.2 : 6.2);
        const size = isFocus ? 13 : (nd.ghost ? 10.5 : 11.5);
        g.font = (isFocus || nd.isTag ? '600 ' : (nd.ghost ? 'italic ' : '500 ')) + size + 'px ' + FONT;
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(251,250,247,0.95)'; g.lineWidth = 3.2;
        g.strokeText(nd.title, p.x, p.y + r + 6);
        g.fillStyle = nd.ghost ? 'rgba(100,97,91,0.9)' : nd.isTag ? 'rgba(60,58,53,0.92)' : (isFocus ? '#181714' : 'rgba(46,44,40,0.9)');
        g.fillText(nd.title, p.x, p.y + r + 6);
      }
      g.restore();
      g.globalAlpha = 1;
    }

    function tick() {
      raf = 0;
      if (destroyed) return;
      if (alpha > 0.004) {
        stepForceLayout(nodes, edges, byId, { w: w, h: h, alpha: alpha, clusters: clusters, clusterOf: clusterOfFn });
        for (let i = 0; i < nodes.length; i++) {
          const nd = nodes[i];
          const p = posRef.current.get(nd.id);
          if (p) { p.x = nd.x; p.y = nd.y; }
        }
        alpha *= decay;
        draw();
        if (alpha > 0.004) { raf = requestAnimationFrame(tick); }
        else { alpha = 0; persistLayout(); }
      } else { alpha = 0; draw(); }
    }
    function kick(v) {
      alpha = Math.max(alpha, v == null ? 0.4 : v);
      if (!raf && !destroyed) raf = requestAnimationFrame(tick);
    }

    function localPos(event) {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function onPointerDown(event) {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const p = localPos(event);
      const hit = hitTest(p.x, p.y);
      pointerDown = { x: p.x, y: p.y, hitId: hit ? hit.id : null, moved: false };
      try { canvas.setPointerCapture(event.pointerId); } catch (_e) { /* ignore */ }
      if (hit) {
        const wpt = screenToWorld(p.x, p.y);
        drag = { id: hit.id, offX: hit.x - wpt.x, offY: hit.y - wpt.y };
        canvas.style.cursor = 'grabbing';
        setHoverId(null); setHoverTip(null);
      } else {
        pan = { sx: p.x, sy: p.y, tx: t.tx, ty: t.ty };
        canvas.style.cursor = 'grabbing';
      }
    }

    function onPointerMove(event) {
      const p = localPos(event);
      if (pointerDown && (Math.abs(p.x - pointerDown.x) > 3 || Math.abs(p.y - pointerDown.y) > 3)) pointerDown.moved = true;
      if (drag) {
        const nd = byId.get(drag.id);
        if (nd) {
          const wpt = screenToWorld(p.x, p.y);
          nd.x = clamp(wpt.x + drag.offX, 24, w - 24);
          nd.y = clamp(wpt.y + drag.offY, 24, h - 24);
          const pos = posRef.current.get(nd.id);
          if (pos) { pos.x = nd.x; pos.y = nd.y; }
          kick(0.28);
          draw();
        }
        return;
      }
      if (pan) {
        t.tx = pan.tx + (p.x - pan.sx);
        t.ty = pan.ty + (p.y - pan.sy);
        draw();
        return;
      }
      const hit = hitTest(p.x, p.y);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      const nextId = hit ? hit.id : null;
      if (nextId !== hoverRef.current) { hoverRef.current = nextId; setHoverId(nextId); }
      if (hit) {
        const nd = byId.get(hit.id);
        const sp = nd ? worldToScreen(nd.x, nd.y) : p;
        setHoverTip({ id: hit.id, x: sp.x, y: sp.y });
      } else {
        setHoverTip(null);
      }
    }

    function onPointerUp(event) {
      const wasClick = pointerDown && !pointerDown.moved;
      const hitId = pointerDown ? pointerDown.hitId : null;
      drag = null; pan = null; pointerDown = null;
      try { canvas.releasePointerCapture(event.pointerId); } catch (_e) { /* ignore */ }
      canvas.style.cursor = 'grab';
      if (wasClick) {
        if (hitId) setSelectedId(hitId); else setSelectedId(null);
      }
      persistLayout();
    }

    function onPointerLeave() {
      if (!drag && !pan) { hoverRef.current = null; setHoverId(null); setHoverTip(null); }
    }

    function onWheel(event) {
      event.preventDefault();
      const p = localPos(event);
      const factor = Math.exp(-event.deltaY * 0.0012);
      const k2 = clamp(t.k * factor, 0.35, 3.4);
      const wpt = screenToWorld(p.x, p.y);
      t.tx = p.x - wpt.x * k2; t.ty = p.y - wpt.y * k2; t.k = k2;
      setZoomPct(Math.round(k2 * 100));
      persistLayout();
      draw();
    }

    function onDblClick(event) {
      const p = localPos(event);
      const hit = hitTest(p.x, p.y);
      if (!hit) return;
      if (hit.isTag) { if (onTagClickRef.current) onTagClickRef.current(hit.tag); }
      else if (!hit.ghost && onOpenDocRef.current) onOpenDocRef.current(hit.path);
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);

    const api = {
      draw: draw,
      kick: kick,
      zoomBy: function (factor) {
        const k2 = clamp(t.k * factor, 0.35, 3.4);
        const cx = w / 2; const cy = h / 2;
        const wpt = screenToWorld(cx, cy);
        t.tx = cx - wpt.x * k2; t.ty = cy - wpt.y * k2; t.k = k2;
        setZoomPct(Math.round(k2 * 100));
        persistLayout();
        draw();
      },
      resetView: function () {
        t.k = 1; t.tx = 0; t.ty = 0;
        setZoomPct(100);
        persistLayout();
        kick(0.35); draw();
      },
    };
    apiRef.current = api;
    canvas.style.cursor = 'grab';
    setZoomPct(Math.round(t.k * 100));
    kick(1);

    return function () {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
      if (apiRef.current === api) apiRef.current = null;
    };
  }, [visibleGraph, size.w, size.h, groupFolder, layoutNonce, layoutKey, persistLayout]);

  const outgoing = useMemo(function () {
    if (!selectedId || !data) return [];
    const rows = [];
    (data.edges || []).forEach(function (e) {
      if (e.source !== selectedId) return;
      const node = nodeMap.get(e.target);
      if (node) rows.push({ ...e, node: node });
    });
    if (showTags) {
      visibleGraph.edges.forEach(function (e) {
        if (e.kind !== 'tag' || e.source !== selectedId) return;
        const node = nodeMap.get(e.target);
        if (node) rows.push({ ...e, node: node });
      });
    }
    return rows;
  }, [selectedId, data, nodeMap, showTags, visibleGraph]);

  const incoming = useMemo(function () {
    if (!selectedId || !data) return [];
    const rows = [];
    (data.edges || []).forEach(function (e) {
      if (e.target !== selectedId) return;
      const node = nodeMap.get(e.source);
      if (node) rows.push({ ...e, node: node });
    });
    if (selectedNode && selectedNode.isTag) {
      visibleGraph.edges.forEach(function (e) {
        if (e.kind !== 'tag' || e.target !== selectedId) return;
        const node = nodeMap.get(e.source);
        if (node) rows.push({ ...e, node: node });
      });
    }
    return rows;
  }, [selectedId, data, nodeMap, selectedNode, visibleGraph]);

  function selectNeighbor(id) { setSelectedId(id); }

  const countInfo = (data && data.counts) || {};
  const counts = data ? {
    docs: typeof countInfo.docs === 'number' ? countInfo.docs : (data.nodes || []).length,
    edges: typeof countInfo.edges === 'number' ? countInfo.edges : (data.edges || []).filter(function (e) { return !e.ghost; }).length,
    ghosts: typeof countInfo.ghosts === 'number' ? countInfo.ghosts : (data.ghosts || []).length,
  } : null;

  return (
    <div className="kb-graphview">
      <div className="kb-graph-body" ref={wrapRef}>
        <canvas ref={canvasRef} className="kb-graph-canvas" aria-label="知识星图画布" />

        <div className="kb-graph-heading">
          <div className="kb-graph-kicker">KNOWLEDGE CONSTELLATION</div>
          <h2>知识星图</h2>
          <p>{counts ? counts.docs + ' 颗文档星 · ' + counts.edges + ' 条连接' + (counts.ghosts ? ' · ' + counts.ghosts + ' 颗待补星' : '') + (showTags ? ' · ' + visibleGraph.counts.tags + ' 颗标签星' : '') : '正在观测星空…'}</p>
        </div>

        <div className="kb-graph-topright">
        <div className="kb-graph-tools">
          <label className="kb-graph-search">
            <Icon name="search" size={15} />
            <input value={filter} onChange={function (e) { setFilter(e.target.value); }} placeholder="筛选星图中的节点" aria-label="筛选星图中的节点" />
            {filter && <button type="button" onClick={function () { setFilter(''); }} aria-label="清空筛选"><Icon name="close" size={13} /></button>}
          </label>
          <button type="button" className={'kb-graph-toggle' + (showTags ? ' is-on' : '')} onClick={function () { updatePref('showTags', !showTags); }} title={'显示或隐藏标签星（最多 ' + GRAPH_TAG_LIMIT + ' 个）'} aria-pressed={showTags}>
            <span className="kb-toggle-dot" />标签星
          </button>
          <button type="button" className={'kb-graph-toggle' + (groupFolder ? ' is-on' : '')} onClick={function () { updatePref('groupFolder', !groupFolder); }} title="按顶级文件夹聚类排布星图，不移动任何文件" aria-pressed={groupFolder}>
            <span className="kb-toggle-dot" />文件夹聚类
          </button>
          <button type="button" className={'kb-graph-toggle' + (showOrphans ? ' is-on' : '')} onClick={function () { updatePref('showOrphans', !showOrphans); }} title="显示或隐藏没有连接和尚未创建的节点" aria-pressed={showOrphans}>
            <span className="kb-toggle-dot" />孤立 / 待补
          </button>
          <button ref={filterBtnRef} type="button" className={'kb-graph-iconbtn' + (filtersOpen ? ' is-open' : '')} onClick={function () { setFiltersOpen(function (v) { return !v; }); }} aria-expanded={filtersOpen} aria-controls="kb-graph-filter-panel" title="筛选节点类型与文件夹" aria-label="筛选星图节点">
            <Icon name="filter" size={16} />
          </button>
          <button type="button" className="kb-graph-iconbtn" title="重新扫描知识库" onClick={function () { setLocalKey(function (k) { return k + 1; }); }}>
            <Icon name="refresh" size={16} />
          </button>
        </div>

        {filtersOpen && (
          <div className="kb-graph-filters" id="kb-graph-filter-panel" ref={filterPanelRef} role="dialog" aria-label="筛选与分组">
            <div className="kb-graph-filter-head">
              <span><Icon name="filter" size={14} /> 筛选与分组</span>
              <button type="button" onClick={function () { setFiltersOpen(false); }} aria-label="关闭筛选面板"><Icon name="close" size={14} /></button>
            </div>
            <div className="kb-graph-filter-summary">当前显示 <b>{visibleGraph.nodes.length}</b> / {totalNodeCount} 个节点{visibleGraph.counts.tags ? ' · 含 ' + visibleGraph.counts.tags + ' 个标签星' : ''}</div>
            <div className="kb-graph-filter-sect">
              <div className="kb-graph-filter-label">文件类型</div>
              <div className="kb-graph-filter-chips">
                {KIND_FILTERS.map(function (item) {
                  return <button type="button" key={item.key} className={'kb-graph-chip' + (kind === item.key ? ' is-on' : '')} aria-pressed={kind === item.key} onClick={function () { updatePref('kind', item.key); }}>{item.label}</button>;
                })}
              </div>
            </div>
            <div className="kb-graph-filter-sect">
              <div className="kb-graph-filter-label">文件夹</div>
              <div className="kb-graph-filter-chips">
                <button type="button" className={'kb-graph-chip' + (folder === 'all' ? ' is-on' : '')} aria-pressed={folder === 'all'} onClick={function () { updatePref('folder', 'all'); }}>全部</button>
                {folders.map(function (item) {
                  return <button type="button" key={item.key || '__root__'} className={'kb-graph-chip' + (folder === item.key ? ' is-on' : '')} aria-pressed={folder === item.key} onClick={function () { updatePref('folder', item.key); }}>{item.label} <em>{item.count}</em></button>;
                })}
              </div>
            </div>
            {visibleGraph.tagsTruncated && <div className="kb-graph-filter-note">标签数量较多，只显示前 {GRAPH_TAG_LIMIT} 个标签星；可用搜索框缩小范围。</div>}
            <p className="kb-graph-filter-note">标签星和文件夹聚类只影响这张星图的显示与排布，不会移动或改写文件。筛选条件会记住，节点位置和视角按当前知识库根目录保存在本机浏览器。</p>
            <div className="kb-graph-filter-foot">
              <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={relayout}>重新布局</button>
              <span>清除已保存的节点位置与视角</span>
            </div>
          </div>
        )}
        </div>

        <div className="kb-graph-legend">
          <span className="kb-legend-item"><i className="kb-legend-doc" />文档星</span>
          <span className="kb-legend-item"><i className="kb-legend-ghost" />待补链接</span>
          <span className="kb-legend-item"><i className="kb-legend-line" />双链</span>
          <span className="kb-legend-item"><i className="kb-legend-line kb-legend-line-soft" />相对链接</span>
          {showTags && <span className="kb-legend-item"><i className="kb-legend-tag" />标签星</span>}
          {showTags && <span className="kb-legend-item"><i className="kb-legend-line kb-legend-line-tag" />标签关联</span>}
          {groupFolder && <span className="kb-legend-item"><i className="kb-legend-cluster" />文件夹聚类</span>}
        </div>

        <div className="kb-graph-zoom">
          <button type="button" title="缩小" onClick={function () { if (apiRef.current) apiRef.current.zoomBy(0.84); }}><Icon name="zoomOut" size={16} /></button>
          <button type="button" title="放大" onClick={function () { if (apiRef.current) apiRef.current.zoomBy(1.19); }}><Icon name="zoomIn" size={16} /></button>
          <span className="kb-graph-pct">{zoomPct}%</span>
          <button type="button" title="回到默认视角" onClick={function () { if (apiRef.current) apiRef.current.resetView(); }}><Icon name="target" size={16} /></button>
        </div>

        {data && counts && counts.docs + counts.ghosts === 0 && (
          <div className="kb-graph-empty"><div className="kb-graph-empty-title">这片星空还是空的</div><div>在左侧新建第一篇笔记，星图会从第一颗星开始生长。</div></div>
        )}
        {data && counts && counts.docs + counts.ghosts > 0 && visibleGraph.nodes.length === 0 && (
          <div className="kb-graph-empty"><div className="kb-graph-empty-title">没有符合筛选的星点</div><div>清空筛选词，或在筛选面板中放宽类型 / 文件夹条件再试试。</div></div>
        )}

        <div className="kb-graph-hint">滚轮缩放 · 拖拽星点调整位置 · 拖拽空白平移 · 双击文档星打开 · 单击查看关系</div>

        <GraphTooltip tip={hoverTip} node={hoverNode} />

        {selectedNode && (
          <aside className="kb-graph-info">
            <div className="kb-graph-info-head">
              <span className="kb-graph-info-kicker">{selectedNode.isTag ? 'TAG' : (selectedNode.ghost ? 'UNRESOLVED LINK' : 'DOCUMENT')}</span>
              <button type="button" className="kb-graph-info-close" onClick={function () { setSelectedId(null); }} aria-label="关闭信息栏"><Icon name="close" size={15} /></button>
            </div>
            <div className="kb-graph-info-title">{selectedNode.title}</div>
            {selectedNode.isTag ? (
              <>
                <div className="kb-graph-info-path">标签节点 · {selectedNode.count} 篇文档</div>
                <p className="kb-graph-info-desc">标签来自文档的 frontmatter 或知识库元数据。开启标签星后，它与每篇带此标签的文档用浅色虚线相连。</p>
                <div className="kb-graph-info-sect"><span>关联文档</span><em>{incoming.length}</em></div>
                <div className="kb-graph-info-list">
                  {incoming.length === 0 && <div className="kb-graph-info-empty">当前筛选下没有关联文档</div>}
                  {incoming.map(function (e, i) {
                    const n = e.node;
                    return <button type="button" key={'tag-rel-' + n.id + '-' + i} onClick={function () { selectNeighbor(n.id); }}><span className="kb-graph-dot" />{n.title}<em>文档</em></button>;
                  })}
                </div>
                <div className="kb-graph-info-actions">
                  <button type="button" className="kb-btn kb-btn-gold" onClick={function () { if (onTagClickRef.current) onTagClickRef.current(selectedNode.tag); }}><Icon name="search" size={15} />按此标签搜索</button>
                </div>
              </>
            ) : selectedNode.ghost ? (
              <>
                <div className="kb-graph-info-path">尚未创建的笔记</div>
                <p className="kb-graph-info-desc">有 {selectedNode.count} 处双链提到了「{selectedNode.title}」，但知识库里还没有对应的文件。它的星点因此以虚线显示。</p>
                <div className="kb-graph-info-sect"><span>来自这些文档</span></div>
                <div className="kb-graph-info-list">
                  {(selectedNode.sources || []).map(function (s) {
                    return <button type="button" key={s.path} onClick={function () { setSelectedId(s.path); }}><span className="kb-graph-dot kb-graph-dot-ghost" />{s.title}</button>;
                  })}
                </div>
                <div className="kb-graph-info-note">新建一篇同名笔记后，链接会自动连上，虚线的待补星也会变成真正的文档星。</div>
              </>
            ) : (
              <>
                <div className="kb-graph-info-path">{selectedNode.path}</div>
                {selectedNode.excerpt && <p className="kb-graph-info-desc">{selectedNode.excerpt}</p>}
                {selectedNode.tags && selectedNode.tags.length > 0 && (
                  <div className="kb-graph-info-tags">
                    {selectedNode.tags.map(function (tag) {
                      return <button type="button" key={tag} className="kb-tag kb-tag-btn" onClick={function () { if (onTagClickRef.current) onTagClickRef.current(tag); }}>#{tag}</button>;
                    })}
                  </div>
                )}
                <div className="kb-graph-info-stats">
                  <div><b>{outgoing.length}</b><span>出链</span></div>
                  <div><b>{incoming.length}</b><span>反向链接</span></div>
                  <div><b>{selectedNode.degree || 0}</b><span>连接数</span></div>
                </div>
                <div className="kb-graph-info-sect"><span>链向</span><em>{outgoing.length}</em></div>
                <div className="kb-graph-info-list">
                  {outgoing.length === 0 && <div className="kb-graph-info-empty">还没有指向其他笔记的链接</div>}
                  {outgoing.map(function (e, i) {
                    const n = e.node;
                    return <button type="button" key={'o-' + n.id + '-' + e.kind + '-' + i} onClick={function () { selectNeighbor(n.id); }}><span className={'kb-graph-dot' + (n.ghost ? ' kb-graph-dot-ghost' : '')} />{n.title}<em>{relationLabel(n, e)}</em></button>;
                  })}
                </div>
                <div className="kb-graph-info-sect"><span>被引用</span><em>{incoming.length}</em></div>
                <div className="kb-graph-info-list">
                  {incoming.length === 0 && <div className="kb-graph-info-empty">还没有其他笔记链接到这里</div>}
                  {incoming.map(function (e, i) {
                    const n = e.node;
                    return <button type="button" key={'i-' + n.id + '-' + e.kind + '-' + i} onClick={function () { selectNeighbor(n.id); }}><span className="kb-graph-dot" />{n.title}<em>{relationLabel(n, e)}</em></button>;
                  })}
                </div>
                <div className="kb-graph-info-actions">
                  <button type="button" className="kb-btn kb-btn-gold" onClick={function () { if (onOpenDocRef.current) onOpenDocRef.current(selectedNode.path); }}><Icon name="book" size={15} />打开文档</button>
                </div>
              </>
            )}
          </aside>
        )}

        {loading && !data && (
          <div className="kb-graph-loading"><div className="kb-spinner kb-spinner-dark" /><div>正在绘制知识星图…</div></div>
        )}
        {error && !data && (
          <div className="kb-graph-loading kb-graph-loading-error">
            <Icon name="alert" size={26} />
            <div className="kb-graph-empty-title">星图观测失败</div>
            <div>{error}</div>
            <button type="button" className="kb-btn kb-btn-gold" onClick={function () { setLocalKey(function (k) { return k + 1; }); }}>重新加载</button>
          </div>
        )}
      </div>
    </div>
  );
}
