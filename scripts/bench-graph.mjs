// Benchmark and numerical smoke test for the shared graph model.
// Run from knowledge-base/plugin: node scripts/bench-graph.mjs
import { performance } from 'node:perf_hooks';
import { buildGraphView, buildNodeMap, computeClusterAnchors, clusterKeyOf, stepForceLayout } from '../src/graph-model.js';

const DOCS = 2000;
const GHOSTS = 80;
const STEPS = 100;
const W = 1280;
const H = 800;
const FOLDERS = ['项目', '方法', '阅读', '日记', '资料', '其他', '归档'];
const TAGS = Array.from({ length: 90 }, function (_, i) { return '标签' + String(i + 1).padStart(2, '0'); });

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261228);

const nodes = [];
for (let i = 0; i < DOCS; i++) {
  const folder = FOLDERS[i % FOLDERS.length];
  const tags = [TAGS[(i * 7) % TAGS.length], TAGS[(i * 13 + 5) % TAGS.length]];
  nodes.push({ path: folder + '/doc-' + String(i).padStart(4, '0') + '.md', title: '文档 ' + i, dir: folder, kind: 'markdown', tags: tags });
}
const ghosts = [];
const edges = [];
for (let i = 1; i < DOCS; i++) {
  edges.push({ source: nodes[i - 1].path, target: nodes[i].path, kind: i % 3 === 0 ? 'wiki' : 'link', ghost: false });
}
for (let k = 0; k < 900; k++) {
  const a = Math.floor(rnd() * DOCS);
  const b = Math.floor(rnd() * DOCS);
  if (a === b) continue;
  edges.push({ source: nodes[a].path, target: nodes[b].path, kind: k % 4 === 0 ? 'wiki' : 'link', ghost: false });
}
for (let g = 0; g < GHOSTS; g++) {
  const id = 'ghost:待补-' + g;
  const src = nodes[(g * 97) % DOCS];
  ghosts.push({ id: id, title: '待补 ' + g, count: 1, sources: [{ path: src.path, title: src.title }] });
  edges.push({ source: src.path, target: id, kind: 'wiki', ghost: true });
}
const data = { nodes: nodes, ghosts: ghosts, edges: edges };
const visible = buildGraphView(data, { showOrphans: true, showTags: true, groupFolder: false, kind: 'all', folder: 'all' });
const nodeMap = buildNodeMap(data);
const byId = new Map();
const positioned = [];
for (let i = 0; i < visible.nodes.length; i++) {
  const n = visible.nodes[i];
  const angle = i * 2.399963229728653;
  const radius = Math.sqrt(i / Math.max(1, visible.nodes.length - 1));
  const nd = { ...n, x: W / 2 + Math.cos(angle) * radius * W * 0.38, y: H / 2 + Math.sin(angle) * radius * H * 0.38, vx: 0, vy: 0, r: 3 };
  positioned.push(nd);
  byId.set(nd.id, nd);
}

function run(label, clusters, clusterOf) {
  for (const nd of positioned) { nd.vx = 0; nd.vy = 0; }
  let alpha = 1;
  const started = performance.now();
  for (let step = 0; step < STEPS; step++) {
    stepForceLayout(positioned, visible.edges, byId, { w: W, h: H, alpha: alpha, clusters: clusters, clusterOf: clusterOf });
    alpha *= positioned.length > 900 ? 0.945 : 0.972;
  }
  const elapsed = performance.now() - started;
  let finite = true;
  for (const nd of positioned) if (!Number.isFinite(nd.x) || !Number.isFinite(nd.y)) finite = false;
  console.log(label + ': ' + elapsed.toFixed(1) + ' ms total · ' + (elapsed / STEPS).toFixed(2) + ' ms/frame · finite=' + finite);
  return { elapsed: elapsed, finite: finite };
}

console.log('Knowledge graph benchmark');
console.log('nodes=' + visible.nodes.length + ' (docs=' + visible.counts.docs + ', ghosts=' + visible.counts.ghosts + ', tags=' + visible.counts.tags + ') edges=' + visible.edges.length + ' steps=' + STEPS + ' viewport=' + W + 'x' + H);
const free = run('free layout', null, null);
const anchors = computeClusterAnchors(visible.nodes, nodeMap, W, H);
const result = run('folder clusters', anchors.anchors, function (nd) { return clusterKeyOf(nd, nodeMap); });
if (!free.finite || !result.finite) process.exitCode = 1;
