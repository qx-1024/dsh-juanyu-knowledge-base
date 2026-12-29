// Offline draft queue stored per knowledge-base root in localStorage.
// Pure helpers; callers pass a Storage-like object in tests.

export const DRAFT_PREFIX = 'kb.drafts.v1:';
export const DRAFT_MAX_BYTES = 3 * 1024 * 1024;
export const DRAFT_MAX_ITEMS = 20;

function pickStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_e) { return null; }
}

export function normalizeRootKey(root) {
  let s = String(root || '').trim().replace(/\\/g, '/');
  while (s.length > 1 && s.endsWith('/')) s = s.slice(0, -1);
  return s.toLowerCase();
}

export function queueStorageKey(root) {
  return DRAFT_PREFIX + encodeURIComponent(normalizeRootKey(root));
}

export function draftBytes(text) {
  const s = String(text == null ? '' : text);
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  return unescape(encodeURIComponent(s)).length;
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function normalizeDraftItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.path !== 'string' || !raw.path || raw.path.length > 1024) return null;
  if (typeof raw.content !== 'string') return null;
  const state = raw.state === 'blocked' || raw.state === 'paused' ? raw.state : 'draft';
  return {
    path: raw.path, title: String(raw.title || raw.path), kind: String(raw.kind || 'text'), ext: String(raw.ext || ''),
    content: raw.content, baseMtime: finiteNumber(raw.baseMtime), baseSize: finiteNumber(raw.baseSize),
    baseHash: typeof raw.baseHash === 'string' ? raw.baseHash : null,
    updatedAt: finiteNumber(raw.updatedAt) || 0, bytes: draftBytes(raw.content),
    state: state, error: typeof raw.error === 'string' ? raw.error : '',
  };
}

export function readDraftQueue(root, storage) {
  const st = pickStorage(storage);
  if (!st) return {};
  let parsed = null;
  try { parsed = JSON.parse(st.getItem(queueStorageKey(root)) || 'null'); } catch (_e) { parsed = null; }
  if (!parsed || typeof parsed !== 'object' || !parsed.items || typeof parsed.items !== 'object') return {};
  const items = {};
  for (const key of Object.keys(parsed.items)) {
    const item = normalizeDraftItem(parsed.items[key]);
    if (item) items[item.path] = item;
  }
  return items;
}

export function pruneDraftItems(items, options) {
  const maxBytes = options && Number.isFinite(options.maxBytes) ? options.maxBytes : DRAFT_MAX_BYTES;
  const maxItems = options && Number.isFinite(options.maxItems) ? options.maxItems : DRAFT_MAX_ITEMS;
  const all = Object.keys(items || {}).map(function (key) { return normalizeDraftItem(items[key]); }).filter(Boolean);
  all.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
  const kept = {}; const dropped = []; let total = 0;
  for (const item of all) {
    if (Object.keys(kept).length >= maxItems) { dropped.push(item.path); continue; }
    const size = draftBytes(item.content);
    if (!kept[item.path] && total + size > maxBytes) { dropped.push(item.path); continue; }
    if (kept[item.path]) {
      total -= draftBytes(kept[item.path].content);
      if (total + size > maxBytes) { dropped.push(item.path); delete kept[item.path]; continue; }
    }
    kept[item.path] = item; total += size;
  }
  return { items: kept, dropped: dropped, bytes: total };
}

export function writeDraftQueue(root, items, storage, options) {
  const st = pickStorage(storage);
  if (!st) return { ok: false, items: {}, dropped: [], error: '浏览器存储不可用，草稿只保留在当前编辑区。' };
  const pruned = pruneDraftItems(items, options);
  let kept = pruned.items; const dropped = pruned.dropped.slice();
  const key = queueStorageKey(root);
  while (true) {
    try {
      if (!Object.keys(kept).length) { st.removeItem(key); return { ok: true, items: {}, dropped: dropped, error: '' }; }
      st.setItem(key, JSON.stringify({ version: 1, root: String(root || ''), updatedAt: Date.now(), items: kept }));
      return { ok: true, items: kept, dropped: dropped, error: '' };
    } catch (err) {
      const oldest = Object.values(kept).sort(function (a, b) { return (a.updatedAt || 0) - (b.updatedAt || 0); })[0];
      if (!oldest) return { ok: false, items: {}, dropped: dropped, error: (err && err.message) || String(err) };
      dropped.push(oldest.path); delete kept[oldest.path];
    }
  }
}

export function makeDraftItem(input) {
  return normalizeDraftItem({
    path: input.path, title: input.title, kind: input.kind, ext: input.ext, content: input.content,
    baseMtime: input.baseMtime, baseSize: input.baseSize, baseHash: input.baseHash,
    updatedAt: input.updatedAt || Date.now(), state: input.state || 'draft', error: input.error || '',
  });
}

export function putDraft(root, draft, storage, options) {
  const current = readDraftQueue(root, storage);
  const item = makeDraftItem(draft);
  if (!item) return { ok: false, items: current, dropped: [], error: '草稿内容不合法。' };
  const next = Object.assign({}, current); next[item.path] = item;
  return writeDraftQueue(root, next, storage, options);
}

export function removeDraft(root, draftPath, storage) {
  const current = readDraftQueue(root, storage);
  if (!Object.prototype.hasOwnProperty.call(current, draftPath)) return { ok: true, items: current, dropped: [], error: '' };
  const next = Object.assign({}, current); delete next[draftPath];
  return writeDraftQueue(root, next, storage);
}

export function clearDraftQueue(root, storage) {
  const st = pickStorage(storage);
  if (!st) return { ok: false, error: '浏览器存储不可用。' };
  try { st.removeItem(queueStorageKey(root)); return { ok: true, error: '' }; } catch (err) { return { ok: false, error: (err && err.message) || String(err) }; }
}

export function updateDraftState(root, draftPath, state, error, storage) {
  const current = readDraftQueue(root, storage);
  const prev = current[draftPath]; if (!prev) return { ok: true, items: current, dropped: [], error: '' };
  const next = Object.assign({}, current);
  next[draftPath] = Object.assign({}, prev, { state: state || 'draft', error: error || '' });
  return writeDraftQueue(root, next, storage);
}

export function resetDraftStates(root, storage) {
  const current = readDraftQueue(root, storage);
  let changed = false; const next = {};
  Object.keys(current).forEach(function (key) {
    const item = current[key];
    if (item.state !== 'draft') changed = true;
    next[key] = Object.assign({}, item, { state: 'draft', error: '' });
  });
  if (!changed) return { ok: true, items: current, dropped: [], error: '' };
  return writeDraftQueue(root, next, storage);
}

export function draftStatusText(item) {
  if (!item) return '';
  if (item.state === 'blocked') return '保存冲突 · 已暂停';
  if (item.state === 'paused') return '写入暂停' + (item.error ? '：' + item.error : '');
  return '本地草稿';
}
