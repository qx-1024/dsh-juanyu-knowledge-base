export const CHANNEL = '/knowledge-base';

export async function rpc(ctx, endpoint, payload, signal) {
  let res;
  try {
    res = await ctx.connection.rpc.call(CHANNEL, endpoint, payload || {}, signal);
  } catch (err) {
    if (err && (err.name === 'AbortError' || err.code === 'ABORT_ERR')) throw err;
    const wrapped = new Error((err && err.message) || '无法连接到知识库引擎');
    wrapped.code = (err && err.code) || 'knowledge-base/network';
    throw wrapped;
  }
  if (res && res.ok === true) return res.value;
  const info = (res && res.error) || {};
  const err = new Error(info.message || '知识库请求失败');
  err.code = info.code || 'knowledge-base/failed';
  err.details = info.details;
  throw err;
}

export function isAbort(err) {
  return !!err && (err.name === 'AbortError' || err.code === 'ABORT_ERR');
}

export function basename(p) {
  const parts = String(p || '').split('/');
  return parts[parts.length - 1] || '';
}

export function dirname(p) {
  const s = String(p || '');
  const i = s.lastIndexOf('/');
  return i < 0 ? '' : s.slice(0, i);
}

export function stripExt(name) {
  return String(name || '').replace(/\.[^.\/]+$/, '');
}

export function formatSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
}

const dtf = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
export function formatTime(ms) {
  if (!ms) return '—';
  try { return dtf.format(new Date(ms)); } catch (_e) { return '—'; }
}

export function formatDate(ms) {
  if (!ms) return '—';
  try {
    const d = new Date(ms);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  } catch (_e) { return '—'; }
}

const KIND = {
  markdown: { label: 'MD', color: '#B0562F', bg: '#F7E4D8' },
  text: { label: 'TXT', color: '#5F7264', bg: '#E6EEE6' },
  code: { label: 'CODE', color: '#48607A', bg: '#E2EAF2' },
  image: { label: 'IMG', color: '#2F7C78', bg: '#DBEFEC' },
  pdf: { label: 'PDF', color: '#A6423A', bg: '#F8E1DE' },
  office: { label: 'OFFICE', color: '#6B4E8E', bg: '#ECE4F5' },
};
export function kindMeta(doc) {
  const base = KIND[doc && doc.kind] || { label: 'FILE', color: '#77736A', bg: '#ECE8DF' };
  if (doc && doc.kind === 'code' && doc.ext) {
    const ext = String(doc.ext).toUpperCase();
    return { ...base, label: ext.length <= 4 ? ext : ext.slice(0, 4) };
  }
  if (doc && doc.kind === 'office' && doc.ext) {
    return { ...base, label: String(doc.ext).toUpperCase() };
  }
  return base;
}

export const KIND_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'text', label: '文本' },
  { value: 'code', label: '代码 / 数据' },
  { value: 'image', label: '图片' },
  { value: 'pdf', label: 'PDF' },
  { value: 'office', label: 'Office' },
];

export function resolveRelative(fromPath, href) {
  let raw = String(href || '').trim().replace(/\\/g, '/');
  if (!raw || raw.startsWith('#')) return null;
  raw = raw.split('#')[0].split('?')[0];
  if (!raw) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) return null;
  try { raw = decodeURIComponent(raw); } catch (_e) { /* keep raw */ }
  const parts = raw.startsWith('/') ? [] : dirname(fromPath).split('/').filter(Boolean);
  for (const seg of raw.replace(/^\/+/, '').split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.length ? parts.join('/') : null;
}

export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function base64ToBytes(b64) {
  const bin = atob(String(b64 || ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function highlightParts(text, query) {
  const source = String(text == null ? '' : text);
  const raw = Array.isArray(query) ? query : String(query || '').trim().split(/\s+/);
  const terms = Array.from(new Set(raw.map(function (t) { return String(t == null ? '' : t).trim(); }).filter(Boolean))).sort(function (a, b) { return b.length - a.length; });
  if (!terms.length) return escapeHtml(source);
  const re = new RegExp('(' + terms.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
  return source.split(re).map(function (part, i) {
    if (i % 2 === 1) return '<mark class="kb-mark">' + escapeHtml(part) + '</mark>';
    return escapeHtml(part);
  }).join('');
}

export const FOLDER_PALETTE = ['#F0B95C', '#7FC8A9', '#88A6E8', '#C792EA', '#E58A8A', '#7FC8C8', '#E7A06B', '#A6C276'];

export function colorForDoc(doc, index) {
  if (!doc) return FOLDER_PALETTE[0];
  if (!doc.dir) return '#F4C46A';
  const top = doc.dir.split('/')[0];
  let hash = 0;
  for (let i = 0; i < top.length; i++) hash = (hash * 31 + top.charCodeAt(i)) >>> 0;
  if (index != null) hash += index;
  return FOLDER_PALETTE[hash % FOLDER_PALETTE.length];
}

export function folderLabel(dir) {
  return dir ? dir.split('/')[0] : '根目录';
}

export function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
