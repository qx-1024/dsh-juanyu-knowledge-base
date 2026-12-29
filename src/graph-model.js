// Pure graph helpers shared by the Canvas view and the Node benchmark.
// Keeping filtering, clustering and the force step outside JSX lets both the
// browser and scripts/bench-graph.mjs exercise exactly the same logic.

export const GRAPH_TAG_LIMIT = 60;

export function topFolderKey(dir) {
  const p = String(dir || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  return p ? p.split('/')[0] : '';
}

export function topFolderLabel(key) {
  return key || '根目录';
}

export function allTagNodes(data) {
  const map = new Map();
  for (const doc of (data && data.nodes) || []) {
    for (const rawTag of doc.tags || []) {
      const tag = String(rawTag);
      let node = map.get(tag);
      if (!node) {
        node = { id: 'tag:' + tag, title: '#' + tag, tag: tag, isTag: true, ghost: false, kind: 'tag', path: null, dir: '', count: 0, tags: [], degree: 0, excerpt: '' };
        map.set(tag, node);
      }
      node.count += 1;
    }
  }
  const list = Array.from(map.values());
  list.forEach(function (node) { node.degree = node.count; });
  list.sort(function (a, b) { return b.count - a.count || a.tag.localeCompare(b.tag, 'zh-Hans-CN'); });
  return list;
}

export function folderOptions(data) {
  const counts = new Map();
  for (const doc of (data && data.nodes) || []) {
    const key = topFolderKey(doc.dir);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from(counts, function (entry) { return { key: entry[0], label: topFolderLabel(entry[0]), count: entry[1] }; })
    .sort(function (a, b) { if (a.key === '') return -1; if (b.key === '') return 1; return a.key.localeCompare(b.key, 'zh-Hans-CN'); });
}

// Applies search, kind / folder filters, the orphan toggle and optional tag
// nodes. Base docs keep their full-graph degree for sizing, like before.
export function buildGraphView(data, options) {
  data = data || {};
  options = options || {};
  const filter = String(options.filter || '').trim().toLowerCase();
  const showOrphans = options.showOrphans !== false;
  const showTags = !!options.showTags;
  const kind = options.kind || 'all';
  const folder = options.folder === undefined ? 'all' : options.folder;
  const degree = new Map();
  for (const edge of data.edges || []) {
    degree.set(edge.source, (degree.get(edge.source) || 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) || 0) + 1);
  }
  const keptDocs = [];
  const keptGhosts = [];
  const keep = new Set();
  for (const doc of data.nodes || []) {
    const node = { ...doc, id: doc.path, ghost: false, topFolder: topFolderKey(doc.dir), degree: degree.get(doc.path) || 0 };
    if (kind !== 'all' && node.kind !== kind) continue;
    if (folder !== 'all' && node.topFolder !== folder) continue;
    if (!showOrphans && node.degree === 0) continue;
    if (filter) {
      const hay = (node.title || '') + ' ' + node.path + ' ' + (node.tags || []).join(' ');
      if (!hay.toLowerCase().includes(filter)) continue;
    }
    keptDocs.push(node);
    keep.add(node.id);
  }
  for (const ghost of data.ghosts || []) {
    if (!showOrphans || kind !== 'all' || folder !== 'all') continue;
    if (filter && !(ghost.title || '').toLowerCase().includes(filter)) continue;
    const node = { id: ghost.id, title: ghost.title, ghost: true, count: ghost.count, sources: ghost.sources || [], degree: degree.get(ghost.id) || 0 };
    keptGhosts.push(node);
    keep.add(node.id);
  }
  const nodes = keptDocs.concat(keptGhosts);
  const edges = [];
  for (const edge of data.edges || []) {
    if (keep.has(edge.source) && keep.has(edge.target)) edges.push(edge);
  }
  let tagNodes = [];
  let tagsTruncated = false;
  if (showTags) {
    const allTags = allTagNodes({ nodes: keptDocs });
    const chosen = allTags.slice(0, GRAPH_TAG_LIMIT);
    tagsTruncated = allTags.length > chosen.length;
    if (chosen.length) {
      tagNodes = chosen.map(function (node) { return { ...node }; });
      const allowed = new Set(chosen.map(function (node) { return node.tag; }));
      for (const node of tagNodes) nodes.push(node);
      for (const doc of keptDocs) {
        for (const tag of doc.tags || []) {
          if (allowed.has(tag)) edges.push({ source: doc.path, target: 'tag:' + tag, kind: 'tag', ghost: false, weak: true });
        }
      }
    }
  }
  return {
    nodes: nodes,
    edges: edges,
    keptDocs: keptDocs,
    counts: {
      docs: keptDocs.length,
      ghosts: keptGhosts.length,
      tags: tagNodes.length,
      tagEdges: edges.filter(function (e) { return e.kind === 'tag'; }).length,
      edges: edges.filter(function (e) { return !e.ghost && e.kind !== 'tag'; }).length,
      totalNodes: nodes.length,
    },
    tagsTruncated: tagsTruncated,
  };
}

export function buildNodeMap(data) {
  const map = new Map();
  const degree = new Map();
  for (const edge of (data && data.edges) || []) {
    degree.set(edge.source, (degree.get(edge.source) || 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) || 0) + 1);
  }
  for (const doc of (data && data.nodes) || []) map.set(doc.path, { ...doc, id: doc.path, ghost: false, topFolder: topFolderKey(doc.dir), degree: degree.get(doc.path) || 0 });
  for (const ghost of (data && data.ghosts) || []) map.set(ghost.id, { id: ghost.id, title: ghost.title, ghost: true, count: ghost.count, sources: ghost.sources || [], degree: degree.get(ghost.id) || 0 });
  for (const tag of allTagNodes(data)) map.set(tag.id, tag);
  return map;
}

export function clusterKeyOf(node, nodeMap) {
  if (!node || node.isTag) return null;
  if (node.ghost) {
    for (const source of node.sources || []) {
      const src = nodeMap.get(source.path);
      if (src && !src.isTag && !src.ghost) return topFolderKey(src.dir);
    }
    return null;
  }
  return topFolderKey(node.dir);
}

export function computeClusterAnchors(nodes, nodeMap, w, h) {
  const keys = [];
  const seen = new Set();
  for (const node of nodes) {
    const key = clusterKeyOf(node, nodeMap);
    if (key === null || seen.has(key)) continue;
    seen.add(key); keys.push(key);
  }
  keys.sort(function (a, b) { if (a === '') return -1; if (b === '') return 1; return a.localeCompare(b, 'zh-Hans-CN'); });
  const cx = w / 2;
  const cy = h / 2;
  const m = keys.length;
  const rx = Math.max(90, Math.min(w * 0.34, 170 + m * 7));
  const ry = Math.max(70, Math.min(h * 0.32, 120 + m * 5));
  const anchors = new Map();
  const list = [];
  keys.forEach(function (key, i) {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(1, m);
    const x = m === 1 ? cx : cx + Math.cos(angle) * rx;
    const y = m === 1 ? cy : cy + Math.sin(angle) * ry;
    const item = { key: key, label: topFolderLabel(key), x: x, y: y, tone: 0.018 + (i % 4) * 0.008 };
    anchors.set(key, item); list.push(item);
  });
  return { anchors: anchors, list: list };
}

// One synchronous force step. Small graphs keep the original all-pairs
// repulsion; above 600 nodes a spatial hash limits repulsion to a 200px
// neighborhood, which makes 2000-node startup practical in a browser.
export function stepForceLayout(nodes, edges, byId, options) {
  const w = options.w; const h = options.h; const alpha = options.alpha == null ? 1 : options.alpha;
  const clusters = options.clusters || null;
  const clusterOf = options.clusterOf || null;
  const n = nodes.length;
  const cx = w / 2; const cy = h / 2;
  const large = n > 600;
  const gravity = large ? 0.011 : 0.0045;
  for (let i = 0; i < n; i++) {
    const nd = nodes[i];
    nd.vx = nd.vx * 0.84 + (cx - nd.x) * gravity * alpha;
    nd.vy = nd.vy * 0.84 + (cy - nd.y) * gravity * alpha;
    if (clusters && clusterOf) {
      const key = clusterOf(nd);
      const anchor = key === null || key === undefined ? null : clusters.get(key);
      if (anchor) {
        nd.vx += (anchor.x - nd.x) * 0.0085 * alpha;
        nd.vy += (anchor.y - nd.y) * 0.0085 * alpha;
      }
    }
  }
  if (!large) {
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        let dx = b.x - a.x; let dy = b.y - a.y; let d2 = dx * dx + dy * dy;
        if (d2 > 900 * 900) continue;
        if (d2 < 1) { d2 = 1; dx = 0.7; dy = 0.7; }
        const d = Math.sqrt(d2);
        const f = (alpha * 2500) / d2;
        const fx = (dx / d) * f; const fy = (dy / d) * f;
        a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
        const minD = a.r + b.r + 26;
        if (d < minD) {
          const push = ((minD - d) / d) * 0.22;
          a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
        }
      }
    }
  } else {
    const CELL = 200;
    const grid = new Map();
    for (let i = 0; i < n; i++) {
      const nd = nodes[i];
      const key = Math.floor(nd.x / CELL) + '|' + Math.floor(nd.y / CELL);
      let bucket = grid.get(key);
      if (!bucket) { bucket = []; grid.set(key, bucket); }
      bucket.push(i);
    }
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      const gx = Math.floor(a.x / CELL); const gy = Math.floor(a.y / CELL);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const bucket = grid.get((gx + ox) + '|' + (gy + oy));
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const j = bucket[k];
          if (j <= i) continue;
          const b = nodes[j];
          let dx = b.x - a.x; let dy = b.y - a.y; let d2 = dx * dx + dy * dy;
          if (d2 > 200 * 200) continue;
          if (d2 < 1) { d2 = 1; dx = 0.7; dy = 0.7; }
          const d = Math.sqrt(d2);
          const f = (alpha * 1800) / d2;
          const fx = (dx / d) * f; const fy = (dy / d) * f;
          a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
          const minD = a.r + b.r + 26;
          if (d < minD) {
            const push = ((minD - d) / d) * 0.22;
            a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
          }
        }
      }
    }
  }
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    const a = byId.get(edge.source); const b = byId.get(edge.target);
    if (!a || !b) continue;
    const dx = b.x - a.x; const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
    const rest = edge.ghost ? 112 : (edge.kind === 'tag' ? 78 : (edge.kind === 'wiki' ? 124 : 136));
    const strength = edge.kind === 'tag' ? 0.010 : 0.014;
    const f = ((d - rest) / d) * alpha * strength;
    a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
  }
  const pad = large ? 34 : 46;
  for (let i = 0; i < n; i++) {
    const nd = nodes[i];
    nd.vx = Math.max(-24, Math.min(24, nd.vx));
    nd.vy = Math.max(-24, Math.min(24, nd.vy));
    nd.x = Math.max(pad, Math.min(w - pad, nd.x + nd.vx));
    nd.y = Math.max(pad, Math.min(h - pad, nd.y + nd.vy));
  }
  return nodes;
}
