/**
 * Host half of the 知识库 (Knowledge Base) bundle.
 * Reads a local vault (Markdown / TXT / code / images / PDF) through
 * DSH's authenticated RPC channel. No extra ports, no external process.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { SearchStore } from './search-index.js';

export const name = 'knowledge-base';
export const inject = ['connection', 'webServer'];

const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEMO_ROOT = path.join(PLUGIN_DIR, 'demo-vault');
const CHANNEL = '/knowledge-base';
const EDITABLE_LIMIT = 2 * 1024 * 1024;
const BINARY_LIMIT = 24 * 1024 * 1024;
const STREAM_LIMIT = 64 * 1024 * 1024;
const STREAM_CHUNK_DEFAULT = 128 * 1024;
const STREAM_CHUNK_MAX = 512 * 1024;

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}
const SKIP_DIRS = new Set(['.kb', '.git', 'node_modules', '.obsidian', '.trash']);
const SETTINGS_FILE = process.env.KB_SETTINGS_FILE || path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'knowledge-base', 'settings.json');
const INDEX_DIR = process.env.KB_INDEX_DIR || path.join(path.dirname(SETTINGS_FILE), 'indexes');
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;
const BAD_SEGMENT_CHARS = /[<>:"|?*\u0000-\u001F]/;

const KIND_BY_EXT = new Map();
function reg(kind, exts) { for (const e of exts) KIND_BY_EXT.set(e, kind); }
reg('markdown', ['md', 'markdown', 'mdown', 'mkd', 'mdx']);
reg('text', ['txt', 'text', 'log']);
reg('code', ['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'json', 'jsonc', 'jsonl', 'ndjson', 'yaml', 'yml', 'toml', 'xml', 'html', 'htm', 'css', 'scss', 'less', 'vue', 'svelte', 'py', 'rb', 'java', 'kt', 'dart', 'swift', 'scala', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'php', 'lua', 'sql', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'ini', 'cfg', 'conf', 'csv', 'tsv', 'graphql', 'proto', 'dot', 'tex']);
reg('image', ['png', 'apng', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif']);
reg('pdf', ['pdf']);
reg('office', ['docx', 'xlsx', 'pptx']);

const MIME_BY_EXT = {
  png: 'image/png', apng: 'image/apng', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif', pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

class KbError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = 'KbError'; this.code = code; this.details = details; }
}
function rpcSuccess(value) { return { ok: true, value }; }
function rpcFailure(code, message, details = {}) { return { ok: false, error: { code, message, details } }; }
function canWrite(dir) { try { fs.accessSync(dir, fs.constants.W_OK); return true; } catch { return false; } }
function nowStamp() { return new Date().toISOString(); }

function readSettings() {
  try {
    const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_e) { return {}; }
}

function writeSettings(patch) {
  const next = Object.assign({}, readSettings(), patch);
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
  const tmp = SETTINGS_FILE + '.tmp-' + process.pid + '-' + Date.now();
  try {
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, SETTINGS_FILE);
  } catch (error) {
    try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ }
    throw error;
  }
  return next;
}

// The real vault is always chosen by the user in the settings dialog. There is
// deliberately no default folder: a missing or unusable value means "not
// configured yet", so the built-in guide is shown instead of guessing a path.
function readLibraryRoot() {
  const stored = readSettings().libraryRoot;
  if (typeof stored !== 'string' || !stored.trim() || !path.isAbsolute(stored.trim())) return '';
  return existingRoot(stored.trim()) || '';
}

const FEATURE_KEYS = ['import', 'export', 'print', 'openExternal', 'stats', 'compare', 'graph'];
const DEFAULT_FEATURES = Object.freeze({ import: true, export: true, print: true, openExternal: true, stats: true, compare: true, graph: true });
const FEATURE_LABELS = Object.freeze({ import: '导入', export: '导出', print: '打印', openExternal: '外部打开', stats: '统计', compare: '文档对比', graph: '星图' });

function readFeatures() {
  const stored = readSettings().features;
  const features = Object.assign({}, DEFAULT_FEATURES);
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    for (const key of FEATURE_KEYS) {
      if (typeof stored[key] === 'boolean') features[key] = stored[key];
    }
  }
  return features;
}

// Server-side guard shared by Host-only capabilities. Print and compare are
// enforced in the client because they need no Host operation.
function ensureFeature(key) {
  if (readFeatures()[key]) return null;
  return rpcFailure('knowledge-base/feature-disabled', '「' + FEATURE_LABELS[key] + '」功能已在知识库设置中关闭。');
}

function existingRoot(candidate) {
  try {
    if (typeof candidate !== 'string' || !candidate.trim() || !path.isAbsolute(candidate)) return null;
    const stat = fs.statSync(candidate);
    if (!stat.isDirectory()) return null;
    return fs.realpathSync(candidate);
  } catch (_e) { return null; }
}

function badSegment(seg) {
  return !seg || seg === '.' || seg === '..' || seg.startsWith('.') || BAD_SEGMENT_CHARS.test(seg) || /[. ]$/.test(seg) || WINDOWS_RESERVED.test(seg);
}

function assertEntryName(name) {
  const value = String(name == null ? '' : name).trim();
  if (!value) throw new KbError('knowledge-base/bad-name', '名称不能为空。');
  if (value.length > 120) throw new KbError('knowledge-base/bad-name', '名称请控制在 120 个字符以内。');
  if (value.includes('/') || value.includes('\\') || badSegment(value)) throw new KbError('knowledge-base/bad-name', '名称包含不支持的字符，或以点、空格开头/结尾。');
  return value;
}

function cleanScalar(input) {
  let v = String(input == null ? '' : input).trim();
  v = v.replace(/\s+#.*$/, '').trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1).trim();
  return v;
}

function parseFrontmatter(text) {
  const result = { meta: {}, body: text };
  const m = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return result;
  result.body = text.slice(m[0].length);
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    const val = kv[2].trim();
    if (key === 'tags') {
      const tags = [];
      if (val.startsWith('[')) {
        val.replace(/^\[|\]$/g, '').split(',').forEach(function (s) { const t = cleanScalar(s); if (t) tags.push(t); });
      } else if (val) {
        val.split(',').forEach(function (s) { const t = cleanScalar(s); if (t) tags.push(t); });
      } else {
        let j = i + 1;
        while (j < lines.length && /^\s*-\s+/.test(lines[j])) {
          const t = cleanScalar(lines[j].replace(/^\s*-\s+/, ''));
          if (t) tags.push(t);
          j++;
        }
        i = j - 1;
      }
      result.meta.tags = tags;
    } else if (key === 'title' || key === 'date' || key === 'description' || key === 'category') {
      result.meta[key] = cleanScalar(val);
    }
  }
  return result;
}

function normalizeTags(input) {
  const seen = new Set();
  const out = [];
  (Array.isArray(input) ? input : []).forEach(function (item) {
    let t = String(item == null ? '' : item).trim().replace(/^#/, '');
    if (!t || t.length > 32) return;
    const key = t.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(t);
  });
  return out;
}

function cleanTagName(raw, label) {
  const value = String(raw == null ? '' : raw).trim().replace(/^#+/, '').trim();
  if (!value) throw new KbError('knowledge-base/bad-request', (label || '标签') + '不能为空。');
  if (value.length > 32) throw new KbError('knowledge-base/bad-request', (label || '标签') + '请控制在 32 个字符以内。');
  if (/[\r\n,，]/.test(value)) throw new KbError('knowledge-base/bad-request', (label || '标签') + '不能包含逗号或换行。');
  return value;
}

function yamlTagValue(tag) {
  return /^[A-Za-z0-9_\u3400-\u9FFF.-]+$/.test(tag) ? tag : JSON.stringify(tag);
}

// Replace only the tags entry of a Markdown frontmatter block, leaving every
// other line, the body, BOM and line-ending style untouched.
function rewriteFrontmatterTags(text, nextTags) {
  const source = String(text == null ? '' : text);
  const bom = source.charCodeAt(0) === 0xFEFF ? '\uFEFF' : '';
  const body = bom ? source.slice(1) : source;
  const eol = body.includes('\r\n') ? '\r\n' : '\n';
  const tags = normalizeTags(nextTags);
  const line = 'tags: [' + tags.map(yamlTagValue).join(', ') + ']';
  const m = /^---[ \t]*(?:\r?\n)([\s\S]*?)(?:\r?\n)---[ \t]*(?:\r?\n|$)/.exec(body);
  if (!m) return bom + '---' + eol + line + eol + '---' + eol + (body ? eol + body : '');
  const block = m[1] || '';
  const lines = block ? block.split(/\r?\n/) : [];
  let start = -1;
  for (let i = 0; i < lines.length; i++) { if (/^tags\s*:/i.test(lines[i])) { start = i; break; } }
  let next;
  if (start < 0) {
    next = [line].concat(lines);
  } else {
    let end = start + 1;
    while (end < lines.length && (/^\s*-\s+/.test(lines[end]) || /^\s*$/.test(lines[end]))) end++;
    next = lines.slice(0, start).concat([line], lines.slice(end));
  }
  return bom + '---' + eol + next.join(eol) + eol + '---' + eol + body.slice(m[0].length);
}

const COLLECTION_KINDS = new Set(['all', 'markdown', 'text', 'code', 'image', 'pdf', 'office']);

// Built-in search synonyms can be overridden as a complete list from settings.
const DEFAULT_SYNONYM_GROUPS = [
  ['搜索', '检索', '查找'],
  ['知识库', 'wiki', '百科'],
  ['图片', '图像', 'img'],
  ['标签', 'tag'],
  ['文档', '文件', 'doc'],
  ['星图', '知识图谱', '图谱'],
];
const SEARCH_HISTORY_LIMIT = 12;
const SEARCH_SYNONYM_SEPARATOR = /[=＝,，、|｜\r\n]/;
function normalizeSynonymGroups(input) {
  if (!Array.isArray(input)) throw new KbError('knowledge-base/bad-request', '同义词配置格式不正确。');
  if (input.length > 30) throw new KbError('knowledge-base/bad-request', '同义词组最多 30 组。');
  const out = [];
  for (const rawGroup of input) {
    if (!Array.isArray(rawGroup)) throw new KbError('knowledge-base/bad-request', '每个同义词组都必须是一个列表。');
    const group = [];
    const seen = new Set();
    for (const raw of rawGroup) {
      const token = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
      if (!token) continue;
      if (token.length > 32) throw new KbError('knowledge-base/bad-request', '单个同义词请控制在 32 个字符以内。');
      if (SEARCH_SYNONYM_SEPARATOR.test(token)) throw new KbError('knowledge-base/bad-request', '同义词中不要包含 =、逗号、顿号或竖线这类分隔符。');
      const lower = token.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      group.push(token);
      if (group.length > 12) throw new KbError('knowledge-base/bad-request', '每组同义词最多 12 个词。');
    }
    if (group.length >= 2) out.push(group);
  }
  return out;
}
function readSearchSynonyms() {
  const settings = readSettings();
  if (Array.isArray(settings.searchSynonyms)) {
    try { return normalizeSynonymGroups(settings.searchSynonyms); } catch (_error) { /* corrupted settings use defaults */ }
  }
  return DEFAULT_SYNONYM_GROUPS.map(function (group) { return group.slice(); });
}
function searchHistoryKey(root) { return String(root || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase(); }
function cleanHistoryQuery(raw) { return String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ').slice(0, 200); }
function readSearchHistory(root) {
  const settings = readSettings();
  const map = settings.searchHistory && typeof settings.searchHistory === 'object' ? settings.searchHistory : {};
  const list = map[searchHistoryKey(root)];
  if (!Array.isArray(list)) return [];
  return list.map(cleanHistoryQuery).filter(Boolean).slice(0, SEARCH_HISTORY_LIMIT);
}
function writeSearchHistory(root, list) {
  const settings = readSettings();
  const map = settings.searchHistory && typeof settings.searchHistory === 'object' ? Object.assign({}, settings.searchHistory) : {};
  map[searchHistoryKey(root)] = list.map(cleanHistoryQuery).filter(Boolean).slice(0, SEARCH_HISTORY_LIMIT);
  writeSettings({ searchHistory: map });
}
function searchMaxFuzzyDistance(term) {
  const length = Array.from(term).length;
  if (/^[a-z0-9][a-z0-9_-]*$/.test(term)) return length >= 8 ? 2 : length >= 4 ? 1 : 0;
  return length >= 8 ? 2 : length >= 3 ? 1 : 0;
}
function boundedEdit(a, b, max) {
  const aa = Array.from(a);
  const bb = Array.from(b);
  if (aa.length === 0) return bb.length;
  if (bb.length === 0) return aa.length;
  let prev = Array.from({ length: bb.length + 1 }, function (_, i) { return i; });
  for (let i = 1; i <= aa.length; i++) {
    const cur = [i];
    for (let j = 1; j <= bb.length; j++) {
      const cost = aa[i - 1] === bb[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[bb.length];
}
// Find the closest substring/word within a small edit distance. Used only for
// the fuzzy fallback after an exact (and synonym-expanded) search finds nothing.
function fuzzyFind(text, term, maxDist) {
  if (!text || !term || maxDist <= 0) return null;
  const direct = text.indexOf(term);
  if (direct >= 0) return { dist: 0, variant: term, index: direct };
  if (/^[a-z0-9][a-z0-9_-]*$/.test(term)) {
    const wordRe = /[a-z0-9][a-z0-9_-]*/g;
    let match; let best = null; let scanned = 0;
    while ((match = wordRe.exec(text))) {
      if (++scanned > 400) break;
      const word = match[0];
      if (Math.abs(word.length - term.length) > maxDist) continue;
      const dist = boundedEdit(word, term, maxDist);
      if (dist <= maxDist && (!best || dist < best.dist)) best = { dist: dist, variant: word, index: match.index };
    }
    return best;
  }
  const chars = Array.from(text);
  const target = Array.from(term);
  const minLen = Math.max(1, target.length - maxDist);
  const maxLen = target.length + maxDist;
  let best = null;
  for (let i = 0; i < chars.length && i <= 4000; i++) {
    for (let len = minLen; len <= maxLen && i + len <= chars.length; len++) {
      const slice = chars.slice(i, i + len);
      const dist = boundedEdit(slice, target, maxDist);
      if (dist <= maxDist && (!best || dist < best.dist)) best = { dist: dist, variant: slice.join(''), index: i };
      if (best && best.dist === 0) return best;
    }
  }
  return best;
}
function searchBigrams(text) {
  const chars = Array.from(String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''));
  const set = new Set();
  for (let i = 0; i < chars.length - 1; i++) set.add(chars[i] + chars[i + 1]);
  return set;
}


function readCollections(meta) {
  return Array.isArray(meta && meta.collections) ? meta.collections.filter(function (c) {
    return c && typeof c.id === 'string' && typeof c.name === 'string' && c.name.trim();
  }) : [];
}

const COLLECTION_RULE_FIELDS = new Set(['query', 'kind', 'tag', 'folder']);
const COLLECTION_RULE_MAX_DEPTH = 4;
const COLLECTION_RULE_MAX_CONDITIONS = 24;

// A rule is a small AND/OR tree. Conditions are leaves:
// { field: 'query' | 'kind' | 'tag' | 'folder', value: string }.
function ruleFromLegacyFields(rule) {
  const children = [];
  const query = String(rule.query == null ? '' : rule.query).trim();
  if (query) children.push({ field: 'query', value: query });
  const kind = String(rule.kind || 'all');
  if (kind && kind !== 'all') children.push({ field: 'kind', value: kind });
  const tag = String(rule.tag == null ? '' : rule.tag).trim().replace(/^#+/, '').trim();
  if (tag) children.push({ field: 'tag', value: tag });
  const folder = String(rule.folder == null ? '' : rule.folder).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
  if (folder) children.push({ field: 'folder', value: folder });
  return { op: 'and', children: children };
}

// Legacy top-level fields remain as a simple summary for older callers.
// Complex nested rules are authoritative whenever collection.rule exists.
function legacyFieldsFromRule(rule) {
  const out = { query: '', kind: 'all', tag: '', folder: '' };
  if (rule && rule.op === 'and' && Array.isArray(rule.children)) {
    for (const child of rule.children) {
      if (!child || typeof child.field !== 'string') continue;
      if (child.field === 'query' && !out.query) out.query = child.value;
      else if (child.field === 'kind' && out.kind === 'all') out.kind = child.value;
      else if (child.field === 'tag' && !out.tag) out.tag = child.value;
      else if (child.field === 'folder' && !out.folder) out.folder = child.value;
    }
  }
  return out;
}

function normalizeRuleCondition(raw, index) {
  if (!raw || typeof raw !== 'object' || typeof raw.field !== 'string') throw new KbError('knowledge-base/bad-request', '分类筛选条件的格式不正确。');
  if (!COLLECTION_RULE_FIELDS.has(raw.field)) throw new KbError('knowledge-base/bad-request', '分类筛选条件的字段不合法。');
  const field = raw.field;
  let value = String(raw.value == null ? '' : raw.value).trim();
  if (field === 'query') {
    if (value.length > 200) throw new KbError('knowledge-base/bad-request', '关键词请控制在 200 个字符以内。');
    return { field: field, value: value };
  }
  if (field === 'kind') {
    value = value || 'all';
    if (!COLLECTION_KINDS.has(value)) throw new KbError('knowledge-base/bad-request', '分类的文件类型筛选不合法。');
    return { field: field, value: value };
  }
  if (field === 'tag') {
    value = value.replace(/^#+/, '').trim();
    if (value.length > 32) throw new KbError('knowledge-base/bad-request', '标签筛选过长。');
    return { field: field, value: value };
  }
  value = value.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
  if (value) {
    const match = index.directories.find(function (d) { return d.path && d.path.toLowerCase() === value.toLowerCase(); });
    if (!match) throw new KbError('knowledge-base/bad-request', '分类限定的文件夹已不存在，请重新选择。');
    value = match.path;
  }
  return { field: 'folder', value: value };
}

function normalizeRuleNode(raw, index, state, depth) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new KbError('knowledge-base/bad-request', '筛选规则分组的格式不正确。');
  if (raw.op !== 'and' && raw.op !== 'or') throw new KbError('knowledge-base/bad-request', '筛选规则分组必须是全部满足（and）或任一满足（or）。');
  if (depth > COLLECTION_RULE_MAX_DEPTH) throw new KbError('knowledge-base/bad-request', '筛选规则最多嵌套 ' + COLLECTION_RULE_MAX_DEPTH + ' 层。');
  if (!Array.isArray(raw.children)) throw new KbError('knowledge-base/bad-request', '筛选规则分组缺少条件列表。');
  const children = [];
  for (const child of raw.children) {
    if (child && typeof child === 'object' && typeof child.field === 'string') {
      state.conditions += 1;
      if (state.conditions > COLLECTION_RULE_MAX_CONDITIONS) throw new KbError('knowledge-base/bad-request', '筛选规则最多包含 ' + COLLECTION_RULE_MAX_CONDITIONS + ' 个条件。');
      children.push(normalizeRuleCondition(child, index));
    } else {
      children.push(normalizeRuleNode(child, index, state, depth + 1));
    }
  }
  return { op: raw.op, children: children };
}

function normalizeCollectionRule(raw, index) {
  if (raw == null) return null;
  return normalizeRuleNode(raw, index, { conditions: 0 }, 1);
}

function collectionRuleOf(collection, index) {
  if (collection && collection.rule) {
    try { return normalizeCollectionRule(collection.rule, index); } catch (_error) { /* fall back to legacy fields below */ }
  }
  return normalizeCollectionRule(ruleFromLegacyFields(collection || {}), index) || { op: 'and', children: [] };
}

function ruleMatchesCondition(doc, condition, synonyms) {
  const field = condition.field;
  const value = String(condition.value == null ? '' : condition.value);
  if (field === 'query') {
    const terms = value.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return true;
    const title = String(doc.title || '').toLowerCase();
    const rel = String(doc.path || '').toLowerCase();
    const tags = (doc.tags || []).map(function (t) { return t.toLowerCase(); });
    const content = typeof doc.content === 'string' ? doc.content.toLowerCase() : '';
    return terms.every(function (term) {
      const variants = new Set([term]);
      for (const group of synonyms) {
        if (group.some(function (word) { return word.toLowerCase() === term; })) {
          for (const word of group) variants.add(word.toLowerCase());
        }
      }
      for (const variant of variants) {
        if (title.includes(variant) || rel.includes(variant) || content.includes(variant) || tags.some(function (t) { return t.includes(variant); })) return true;
      }
      return false;
    });
  }
  if (field === 'kind') return !value || value === 'all' || doc.kind === value;
  if (field === 'tag') {
    const wanted = value.replace(/^#+/, '').toLowerCase();
    return !wanted || (doc.tags || []).some(function (t) { return t.toLowerCase() === wanted; });
  }
  if (field === 'folder') {
    const folder = value.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
    if (!folder) return true;
    const dir = String(doc.dir || '').toLowerCase();
    return dir === folder || dir.startsWith(folder + '/');
  }
  return false;
}

function ruleMatchesDoc(doc, rule, synonyms) {
  if (!rule || !Array.isArray(rule.children) || rule.children.length === 0) return true;
  const test = function (child) { return child && Array.isArray(child.children) ? ruleMatchesDoc(doc, child, synonyms) : ruleMatchesCondition(doc, child, synonyms); };
  return rule.op === 'or' ? rule.children.some(test) : rule.children.every(test);
}

function renameTagInRule(node, lowerSet, toName) {
  let count = 0;
  if (!node || !Array.isArray(node.children)) return 0;
  for (const child of node.children) {
    if (child && typeof child.field === 'string') {
      if (child.field === 'tag' && typeof child.value === 'string' && lowerSet.has(child.value.trim().toLowerCase()) && child.value !== toName) {
        child.value = toName;
        count += 1;
      }
    } else {
      count += renameTagInRule(child, lowerSet, toName);
    }
  }
  return count;
}

function summarizeRuleText(rule) {
  const leaf = function (child) {
    if (child && Array.isArray(child.children)) return summarizeRuleText(child);
    if (!child) return '';
    const names = { query: '关键词', kind: '类型', tag: '标签', folder: '文件夹' };
    if (child.field === 'kind' && (!child.value || child.value === 'all')) return '';
    if (!child.value) return '';
    return (names[child.field] || child.field) + '=' + child.value;
  };
  const parts = (rule && Array.isArray(rule.children) ? rule.children : []).map(leaf).filter(Boolean);
  if (!parts.length) return '全部文档';
  return parts.join(rule && rule.op === 'or' ? ' 或 ' : ' 且 ');
}

// ---- collection export: dependency-free ZIP (stored entries) + readable manifests ----
let zipCrcTable = null;
function zipCrc32(buffer) {
  if (!zipCrcTable) {
    zipCrcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      zipCrcTable[n] = c >>> 0;
    }
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buffer.length; i++) crc = zipCrcTable[(crc ^ buffer[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function buildStoredZip(entries, date) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const stamp = date instanceof Date ? date : new Date();
  const time = ((stamp.getHours() << 11) | (stamp.getMinutes() << 5) | Math.floor(stamp.getSeconds() / 2)) & 0xFFFF;
  const day = (((Math.max(1980, stamp.getFullYear()) - 1980) << 9) | ((stamp.getMonth() + 1) << 5) | stamp.getDate()) & 0xFFFF;
  for (const entry of entries) {
    const nameBuf = Buffer.from(String(entry.name).replace(/\\/g, '/'), 'utf8');
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data == null ? '' : entry.data);
    const crc = zipCrc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(day, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
    if (offset > 0xFFFFFFFF) throw new KbError('knowledge-base/too-large', '导出的 ZIP 超过 4GB，请缩小分类范围。');
  }
  const centralSize = centralParts.reduce(function (n, part) { return n + part.length; }, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat(localParts.concat(centralParts, [end]));
}
function safeExportBase(name) {
  const cleaned = String(name || '分类').replace(/[\\/:*?\"<>|\x00-\x1f]/g, '-').replace(/[. ]+$/g, '').trim().slice(0, 48);
  return cleaned || '分类';
}
function exportCollectionFile(root, index, collection, format, docs, rule) {
  if (!['zip', 'md', 'json'].includes(format)) throw new KbError('knowledge-base/bad-request', '导出格式只支持 ZIP、Markdown 或 JSON。');
  if (docs.length > 5000) throw new KbError('knowledge-base/too-large', '一次最多导出 5000 篇文档，请缩小分类范围。');
  const exportedAt = new Date().toISOString();
  const textDocs = function (doc) { return doc.kind === 'markdown' || doc.kind === 'text' || doc.kind === 'code'; };
  let buffer;
  let ext = format;
  if (format === 'zip') {
    const totalBytes = docs.reduce(function (n, doc) { return n + (doc.size || 0); }, 0);
    if (totalBytes > 256 * 1024 * 1024) throw new KbError('knowledge-base/too-large', '所选文档合计超过 256MB，请缩小分类范围后再导出。');
    const entries = [];
    for (const doc of docs) {
      try {
        const guard = makeGuard(root);
        const full = guard(doc.path).full;
        entries.push({ name: doc.path, data: fs.readFileSync(full) });
      } catch (error) {
        const mapped = convertFsError(error);
        throw new KbError('knowledge-base/failed', '读取「' + doc.path + '」失败，无法导出：' + mapped.message);
      }
    }
    const manifest = {
      format: 'knowledge-base-collection-export', version: 1, exportedAt: exportedAt,
      collection: { id: collection.id, name: collection.name, description: collection.description || '', rule: rule },
      count: docs.length,
      docs: docs.map(function (doc) { return { path: doc.path, title: doc.title, kind: doc.kind, ext: doc.ext, size: doc.size, mtime: doc.mtime, tags: doc.tags, tagSource: doc.tagSource }; }),
    };
    entries.unshift({ name: '.kb-export.json', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') });
    buffer = buildStoredZip(entries, new Date());
  } else if (format === 'md') {
    ext = 'md';
    const lines = ['# ' + collection.name, ''];
    if (collection.description) lines.push('> ' + collection.description, '');
    lines.push('- 导出时间：' + exportedAt, '- 匹配文档：' + docs.length + ' 篇', '- 筛选规则：' + summarizeRuleText(rule), '');
    for (const doc of docs) {
      lines.push('---', '', '## ' + (doc.title || doc.name || doc.path), '', '- 路径：`' + doc.path + '`', '- 类型：' + doc.kind + (doc.tags && doc.tags.length ? ' · 标签：' + doc.tags.map(function (t) { return '#' + t; }).join(' ') : ''), '');
      if (textDocs(doc) && typeof doc.content === 'string') lines.push(doc.content.replace(/^\uFEFF/, ''), '');
      else lines.push('> 此文件不是可内联的文本格式（' + doc.kind + '），原文保留在知识库中。', '');
    }
    buffer = Buffer.from(lines.join('\n'), 'utf8');
    if (buffer.length > 8 * 1024 * 1024) throw new KbError('knowledge-base/too-large', 'Markdown 导出超过 8MB，请改用 ZIP 或缩小分类范围。');
  } else {
    const payload = {
      format: 'knowledge-base-collection-export', version: 1, exportedAt: exportedAt,
      collection: { id: collection.id, name: collection.name, description: collection.description || '', rule: rule },
      count: docs.length,
      docs: docs.map(function (doc) { return { path: doc.path, title: doc.title, dir: doc.dir, kind: doc.kind, ext: doc.ext, size: doc.size, mtime: doc.mtime, tags: doc.tags, tagSource: doc.tagSource, content: textDocs(doc) && typeof doc.content === 'string' ? doc.content : null }; }),
    };
    buffer = Buffer.from(JSON.stringify(payload, null, 2), 'utf8');
    if (buffer.length > 16 * 1024 * 1024) throw new KbError('knowledge-base/too-large', 'JSON 导出超过 16MB，请改用 ZIP 或缩小分类范围。');
  }
  const dir = path.join(root, '.kb', 'exports');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const base = safeExportBase(collection.name) + '-' + stamp;
  let filename = base + '.' + ext;
  let serial = 2;
  while (fs.existsSync(path.join(dir, filename))) { filename = base + '-' + serial + '.' + ext; serial += 1; }
  const full = path.join(dir, filename);
  const tmp = full + '.tmp-' + process.pid + '-' + Date.now();
  try { fs.writeFileSync(tmp, buffer); fs.renameSync(tmp, full); } catch (error) { try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ } throw error; }
  return { path: '.kb/exports/' + filename, absolutePath: full, bytes: buffer.length, count: docs.length };
}

// ---- Single-document export & system hand-off -----------------------------
// Export files always live under <vault>/.kb/exports, never overwrite originals.
const EXPORT_TEXT_LIMIT = 32 * 1024 * 1024;
function exportDocumentFile(root, doc, format, content) {
  if (format !== 'md' && format !== 'txt' && format !== 'html') throw new KbError('knowledge-base/bad-request', '导出格式只支持 Markdown、纯文本或 HTML。');
  if (format === 'md' && doc.kind !== 'markdown') throw new KbError('knowledge-base/unsupported', '只有 Markdown 文档可以导出为 .md 源文件。');
  if (typeof content !== 'string') throw new KbError('knowledge-base/bad-request', '缺少要导出的文档内容。');
  const buffer = Buffer.from(content, 'utf8');
  if (buffer.length > EXPORT_TEXT_LIMIT) throw new KbError('knowledge-base/too-large', '单文档导出超过 32MB，请改用外部程序打开。');
  const dir = path.join(root, '.kb', 'exports');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const base = safeExportBase(path.parse(doc.name).name || doc.title || '文档') + '-' + stamp;
  let filename = base + '.' + format;
  let serial = 2;
  while (fs.existsSync(path.join(dir, filename))) { filename = base + '-' + serial + '.' + format; serial += 1; }
  const full = path.join(dir, filename);
  const tmp = full + '.tmp-' + process.pid + '-' + Date.now();
  try { fs.writeFileSync(tmp, buffer); fs.renameSync(tmp, full); } catch (error) { try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ } throw error; }
  return { path: '.kb/exports/' + filename, absolutePath: full, bytes: buffer.length, format: format };
}

// Open one validated vault file with the platform's default application.
// KB_OPEN_DRY_RUN=1 is a test hook so automated checks never launch a GUI app.
function launchExternal(filePath) {
  const command = process.platform === 'win32' ? 'explorer.exe' : (process.platform === 'darwin' ? 'open' : 'xdg-open');
  if (process.env.KB_OPEN_DRY_RUN === '1') return Promise.resolve({ command: command, dryRun: true });
  return new Promise(function (resolve, reject) {
    let child;
    try {
      child = spawn(command, [filePath], { detached: true, stdio: 'ignore', windowsHide: false });
    } catch (error) {
      reject(new KbError('knowledge-base/open-failed', '无法调用系统默认程序：' + (error && error.message ? error.message : String(error))));
      return;
    }
    let settled = false;
    child.once('error', function (error) {
      if (settled) return; settled = true;
      reject(new KbError('knowledge-base/open-failed', '无法调用系统默认程序：' + (error && error.message ? error.message : String(error))));
    });
    child.once('spawn', function () {
      if (settled) return; settled = true;
      try { child.unref(); } catch (_e) { /* ignore */ }
      resolve({ command: command, dryRun: false });
    });
  });
}

function normalizeCollectionInput(index, payload, meta) {
  const name = String(payload.name == null ? '' : payload.name).trim();
  if (!name) throw new KbError('knowledge-base/bad-request', '请输入分类名称。');
  if (name.length > 48) throw new KbError('knowledge-base/bad-request', '分类名称请控制在 48 个字符以内。');
  const description = String(payload.description == null ? '' : payload.description).trim();
  if (description.length > 160) throw new KbError('knowledge-base/bad-request', '分类说明请控制在 160 个字符以内。');
  const query = String(payload.query == null ? '' : payload.query).trim();
  if (query.length > 200) throw new KbError('knowledge-base/bad-request', '关键词请控制在 200 个字符以内。');
  const kind = String(payload.kind || 'all');
  if (!COLLECTION_KINDS.has(kind)) throw new KbError('knowledge-base/bad-request', '分类的文件类型筛选不合法。');
  let tag = String(payload.tag == null ? '' : payload.tag).trim().replace(/^#+/, '').trim();
  if (tag.length > 32) throw new KbError('knowledge-base/bad-request', '标签筛选过长。');
  let folder = String(payload.folder == null ? '' : payload.folder).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
  if (folder) {
    const match = index.directories.find(function (d) { return d.path && d.path.toLowerCase() === folder.toLowerCase(); });
    if (!match) throw new KbError('knowledge-base/bad-request', '分类限定的文件夹已不存在，请重新选择。');
    folder = match.path;
  }
  let rule;
  let legacy;
  if (payload.rule != null) {
    rule = normalizeCollectionRule(payload.rule, index);
    legacy = legacyFieldsFromRule(rule);
  } else {
    legacy = { query: query, kind: kind, tag: tag, folder: folder };
    rule = normalizeCollectionRule(ruleFromLegacyFields(legacy), index);
  }
  const existing = readCollections(meta);
  const id = typeof payload.id === 'string' && payload.id ? payload.id : 'col-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
  if (!/^[a-z0-9-]{4,48}$/i.test(id)) throw new KbError('knowledge-base/bad-request', '分类编号不合法。');
  if (existing.some(function (c) { return c.id !== id && c.name.trim().toLowerCase() === name.toLowerCase(); })) throw new KbError('knowledge-base/exists', '已经有同名分类了，请换一个名称。');
  return { id: id, name: name, description: description, query: legacy.query, kind: legacy.kind, tag: legacy.tag, folder: legacy.folder, rule: rule };
}

function replaceTagsEverywhere(root, index, sources, toName) {
  const lowerSet = new Set(sources.map(function (s) { return s.toLowerCase(); }));
  const meta = readMeta(root);
  if (!meta.docs || typeof meta.docs !== 'object') meta.docs = {};
  const metaKeys = new Map();
  for (const key of Object.keys(meta.docs)) metaKeys.set(key.toLowerCase(), key);
  let metaChanged = false;
  const updated = [];
  const files = [];
  let collectionsUpdated = 0;
  for (const doc of index.docs) {
    if (!doc.tags.some(function (t) { return lowerSet.has(t.toLowerCase()); })) continue;
    const next = normalizeTags(doc.tags.map(function (t) { return lowerSet.has(t.toLowerCase()) ? toName : t; }));
    if (next.length === doc.tags.length && next.every(function (t, i) { return t === doc.tags[i]; })) continue;
    if (doc.tagSource === 'frontmatter' && doc.kind === 'markdown') {
      const guard = makeGuard(root);
      const { full } = guard(doc.path);
      const raw = fs.readFileSync(full, 'utf8');
      const rewritten = rewriteFrontmatterTags(raw, next);
      if (rewritten === raw) continue;
      createBackup(root, doc.path, full);
      const tmp = full + '.kb-tmp-' + process.pid + '-' + Date.now();
      try { fs.writeFileSync(tmp, rewritten, 'utf8'); fs.renameSync(tmp, full); } catch (error) { try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ } throw error; }
      files.push(doc.path);
      updated.push(doc.path);
    } else {
      const key = metaKeys.get(doc.path.toLowerCase()) || doc.path;
      const entry = meta.docs[key] && typeof meta.docs[key] === 'object' ? meta.docs[key] : {};
      meta.docs[key] = Object.assign({}, entry, { tags: next });
      metaChanged = true;
      updated.push(doc.path);
    }
  }
  // Saved smart collections follow a renamed or merged tag so their rules do
  // not silently point at a tag name that no longer exists.
  if (Array.isArray(meta.collections)) {
    for (const collection of meta.collections) {
      if (!collection) continue;
      let changed = false;
      if (typeof collection.tag === 'string' && lowerSet.has(collection.tag.trim().toLowerCase()) && collection.tag !== toName) {
        collection.tag = toName;
        changed = true;
      }
      const nested = renameTagInRule(collection.rule, lowerSet, toName);
      if (nested > 0) changed = true;
      if (changed) { collectionsUpdated += 1; metaChanged = true; }
    }
  }
  if (metaChanged) writeMeta(root, meta);
  return { updated: updated, files: files, collectionsUpdated: collectionsUpdated };
}

function stripMarkdown(text) {
  let s = String(text || '');
  s = s.replace(/\x60\x60\x60[\s\S]*?\x60\x60\x60/g, ' ');
  s = s.replace(/~~~[\s\S]*?~~~/g, ' ');
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  s = s.replace(/\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g, function (_m, a, b) { return b || a; });
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  s = s.replace(/\x60([^\x60\n]+)\x60/g, '$1');
  // 去掉表格分隔行、Setext 标题下划线与分隔线，避免它们混进搜索结果摘要。
  s = s.replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(?:\|[ \t]*:?-{2,}:?[ \t]*)+\|?[ \t]*$/gm, ' ');
  s = s.replace(/^[ \t]{0,3}(?:=+|~+)[ \t]*$/gm, ' ');
  s = s.replace(/^[ \t]{0,3}(?:-[ \t]*){3,}$/gm, ' ');
  s = s.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '');
  s = s.replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, '$1');
  s = s.replace(/<[^>]+>/g, ' ');
  s = s.replace(/[|]/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

function firstHeading(body) {
  const m = /^\s{0,3}#\s+(.+?)\s*#*\s*$/m.exec(body || '');
  if (!m) return '';
  return m[1].replace(/[*_~]/g, '').trim();
}

function metaPath(root) { return path.join(root, '.kb', 'meta.json'); }

function readMeta(root) {
  try {
    const raw = fs.readFileSync(metaPath(root), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.docs && typeof parsed.docs === 'object') return parsed;
  } catch (_e) { /* no user metadata yet */ }
  return { docs: {} };
}

function writeMeta(root, meta) {
  const dir = path.join(root, '.kb');
  fs.mkdirSync(dir, { recursive: true });
  const target = metaPath(root);
  const tmp = target + '.tmp-' + process.pid + '-' + Date.now();
  try {
    fs.writeFileSync(tmp, JSON.stringify(meta, null, 2), 'utf8');
    fs.renameSync(tmp, target);
  } catch (error) {
    try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ }
    throw error;
  }
}

function walkFiles(root) {
  const out = [];
  function walk(absDir, relDir) {
    let ents;
    try { ents = fs.readdirSync(absDir, { withFileTypes: true }); } catch (_e) { return; }
    for (const ent of ents) {
      if (ent.name.startsWith('.')) continue;
      if (SKIP_DIRS.has(ent.name)) continue;
      if (ent.name === 'Thumbs.db' || ent.name === 'desktop.ini' || ent.name.startsWith('~$')) continue;
      if (ent.isSymbolicLink()) continue;
      const abs = path.join(absDir, ent.name);
      const rel = relDir ? relDir + '/' + ent.name : ent.name;
      if (ent.isDirectory()) { walk(abs, rel); continue; }
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name).slice(1).toLowerCase();
      const kind = KIND_BY_EXT.get(ext);
      if (!kind) continue;
      let stat;
      try { stat = fs.statSync(abs); } catch (_e) { continue; }
      out.push({ path: rel, name: ent.name, dir: relDir, ext: ext, kind: kind, size: stat.size, mtime: Math.round(stat.mtimeMs), mtimeMs: stat.mtimeMs, abs: abs });
    }
  }
  walk(root, '');
  return out;
}

function listDirectories(root) {
  const out = [];
  function walk(absDir, relDir) {
    let ents;
    try { ents = fs.readdirSync(absDir, { withFileTypes: true }); } catch (_e) { return; }
    for (const ent of ents) {
      if (ent.name.startsWith('.') || SKIP_DIRS.has(ent.name) || ent.isSymbolicLink() || !ent.isDirectory()) continue;
      const rel = relDir ? relDir + '/' + ent.name : ent.name;
      out.push({ name: ent.name, path: rel });
      walk(path.join(absDir, ent.name), rel);
    }
  }
  walk(root, '');
  return out;
}

function hasAnyDoc(root) {
  try {
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return false;
  } catch (_e) { return false; }
  return walkFiles(root).length > 0;
}

function buildIndex(root, previous) {
  const meta = readMeta(root);
  const entries = walkFiles(root);
  const directoryEntries = listDirectories(root);
  const docs = [];
  const byLower = new Map();
  const byBasename = new Map();

  for (const entry of entries) {
    let content = null;
    let readError = false;
    const prev = previous && previous.byLower ? previous.byLower.get(entry.path.toLowerCase()) : null;
    const reusable = !!(prev && prev.kind === entry.kind && prev.size === entry.size && prev._mtimeMs === entry.mtimeMs && !prev.readError && typeof prev.content === 'string');
    if (entry.kind === 'markdown' || entry.kind === 'text' || entry.kind === 'code') {
      if (reusable) {
        content = prev.content;
      } else {
        try {
          content = fs.readFileSync(entry.abs, 'utf8');
          if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);
        } catch (_e) { content = ''; readError = true; }
      }
    }
    const fm = entry.kind === 'markdown' ? parseFrontmatter(content || '') : { meta: {}, body: content || '' };
    const stored = meta.docs && meta.docs[entry.path];
    const metaTags = stored && Array.isArray(stored.tags) ? stored.tags : null;
    const frontmatterTags = normalizeTags(fm.meta.tags || []);
    const doc = {
      path: entry.path, name: entry.name, ext: entry.ext, kind: entry.kind, dir: entry.dir,
      size: entry.size, mtime: entry.mtime, _mtimeMs: entry.mtimeMs, content: content, body: fm.body, fm: fm.meta,
      title: (fm.meta.title || '').trim() || firstHeading(fm.body) || entry.name.replace(/\.[^.]+$/, ''),
      tags: normalizeTags(metaTags !== null ? metaTags : frontmatterTags),
      tagSource: metaTags !== null ? 'meta' : (frontmatterTags.length ? 'frontmatter' : 'none'),
      frontmatterTags: frontmatterTags,
      excerpt: '', plain: '', links: [], backlinks: [], readError: readError,
    };
    doc.plain = doc.kind === 'markdown' ? stripMarkdown(doc.body) : String(content || '').replace(/\s+/g, ' ').trim();
    doc.excerpt = doc.plain.slice(0, 150);
    docs.push(doc);
    byLower.set(doc.path.toLowerCase(), doc);
    const baseKey = doc.name.replace(/\.[^.]+$/, '').toLowerCase();
    if (!byBasename.has(baseKey)) byBasename.set(baseKey, []);
    byBasename.get(baseKey).push(doc);
  }

  docs.sort(function (a, b) { return a.path.localeCompare(b.path, 'zh-Hans-CN'); });
  const lowerKeyOf = function (d) { return d.path.toLowerCase(); };

  function docByCandidate(candidate) {
    return byLower.get(candidate.toLowerCase()) || null;
  }

  function resolveTarget(sourceDoc, rawTarget, isWiki) {
    let t = String(rawTarget || '').trim();
    if (!t) return null;
    t = t.replace(/\\/g, '/');
    try { t = decodeURIComponent(t); } catch (_e) { /* keep raw */ }
    if (isWiki) {
      t = t.split('#')[0].split('|')[0].trim();
    } else {
      t = t.replace(/^<|>$/g, '').trim();
      if (!t || t.startsWith('#')) return null;
    }
    if (!t) return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(t) || t.startsWith('//')) return null;
    const dir = sourceDoc.dir;
    const candidates = [];
    const push = function (base) {
      const normalized = path.posix.normalize(base);
      if (!normalized || normalized === '.' || normalized === '..' || normalized.startsWith('../')) return;
      if (!candidates.includes(normalized)) candidates.push(normalized);
    };
    if (t.startsWith('/')) {
      push(t.slice(1));
    } else {
      push(path.posix.join(dir || '.', t));
    }
    const first = candidates.slice();
    for (const c of first) { if (!/\.[A-Za-z0-9]+$/.test(c)) push(c + '.md'); }
    if (isWiki) {
      const rootCand = path.posix.normalize(t);
      push(rootCand);
      if (!/\.[A-Za-z0-9]+$/.test(rootCand)) push(rootCand + '.md');
      const baseKey = path.posix.basename(t).replace(/\.[^.]+$/, '').toLowerCase();
      const matches = byBasename.get(baseKey) || [];
      if (matches.length === 1) return matches[0];
      if (matches.length > 1) {
        const sameDir = matches.find(function (d) { return d.dir === dir; });
        return sameDir || matches[0];
      }
    }
    for (const c of candidates) {
      const hit = docByCandidate(c);
      if (hit) return hit;
    }
    return null;
  }

  const wikiRe = /\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g;
  const mdRe = /(!?)\[([^\]\n]*)\]\(([^)\n]+?)\)/g;
  // Link examples inside fenced blocks or inline code spans are documentation, not graph edges.
  function stripMarkdownCode(text) {
    const lines = String(text || '').split('\n');
    const kept = [];
    let fence = null;
    for (const line of lines) {
      const m = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (fence) {
        if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) fence = null;
        kept.push('');
        continue;
      }
      if (m && !(m[1][0] === '`' && m[2].includes('`'))) {
        fence = m[1];
        kept.push('');
        continue;
      }
      kept.push(line);
    }
    return kept.join('\n').replace(/`+[^`\n]*`+/g, ' ');
  }
  for (const doc of docs) {
    if (doc.kind !== 'markdown') continue;
    const text = stripMarkdownCode(doc.body || '');
    const seen = new Set();
    const links = [];
    let m;
    wikiRe.lastIndex = 0;
    while ((m = wikiRe.exec(text))) {
      const raw = m[1].trim();
      if (!raw) continue;
      const target = resolveTarget(doc, raw, true);
      const alias = (m[2] || '').trim() || null;
      const key = (target ? 'd:' + lowerKeyOf(target) : 'g:' + raw.toLowerCase());
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ ok: true, wiki: true, raw: raw, alias: alias, target: target ? lowerKeyOf(target) : null, ghost: target ? null : raw.replace(/\.(md|markdown)$/i, '') });
    }
    mdRe.lastIndex = 0;
    while ((m = mdRe.exec(text))) {
      if (m[1] === '!') continue;
      const raw = m[3].trim();
      if (!raw || raw.startsWith('#')) continue;
      const target = resolveTarget(doc, raw, false);
      const key = target ? 'd:' + lowerKeyOf(target) : null;
      if (!key || seen.has(key)) continue;
      // Only treat markdown / readable local documents as graph edges.
      if (target.kind === 'image' || target.kind === 'pdf') continue;
      seen.add(key);
      links.push({ ok: true, wiki: false, raw: raw, alias: null, target: lowerKeyOf(target), ghost: null });
    }
    doc.links = links;
  }

  // Resolve target -> public info, collect backlinks, ghost nodes and edges.
  const ghosts = new Map();
  const edges = [];
  const edgeSeen = new Set();
  for (const doc of docs) {
    for (const link of doc.links) {
      let targetNode;
      if (link.target) {
        const tdoc = byLower.get(link.target);
        if (!tdoc) { link.ok = false; continue; }
        link.title = tdoc.title;
        link.path = tdoc.path;
        targetNode = lowerKeyOf(tdoc);
        if (!tdoc.backlinks.some(function (b) { return b.path === doc.path; })) {
          tdoc.backlinks.push({ path: doc.path, title: doc.title, kind: doc.kind });
        }
      } else {
        const gname = link.ghost || link.raw;
        const gid = 'missing:' + gname.toLowerCase();
        if (!ghosts.has(gid)) ghosts.set(gid, { id: gid, title: gname, ghost: true, count: 0, sources: [] });
        const ghost = ghosts.get(gid);
        ghost.count += 1;
        if (!ghost.sources.some(function (s) { return s.path === doc.path; })) ghost.sources.push({ path: doc.path, title: doc.title });
        targetNode = gid;
        link.path = null;
        link.title = gname;
        link.ghostId = gid;
      }
      const ekey = doc.path + '\u0000' + targetNode;
      if (edgeSeen.has(ekey)) continue;
      edgeSeen.add(ekey);
      edges.push({ source: doc.path, target: targetNode, kind: link.wiki ? 'wiki' : 'link', ghost: !link.target });
    }
  }

  // Global link resolution (for backlinks that were computed with raw targets).
  const tagCounts = new Map();
  const folderCounts = new Map();
  for (const doc of docs) {
    for (const tag of doc.tags) {
      const bucket = tagCounts.get(tag) || { name: tag, count: 0, frontmatterCount: 0, metaCount: 0 };
      bucket.count += 1;
      if (doc.tagSource === 'meta') bucket.metaCount += 1; else bucket.frontmatterCount += 1;
      tagCounts.set(tag, bucket);
    }
    const top = doc.dir ? doc.dir.split('/')[0] : '';
    folderCounts.set(top, (folderCounts.get(top) || 0) + 1);
  }
  const tags = Array.from(tagCounts.values()).sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, 'zh-Hans-CN'); });
  const folders = Array.from(folderCounts.entries()).map(function (e) { return { name: e[0] || '根目录', path: e[0], count: e[1] }; }).sort(function (a, b) { if (a.path === '') return -1; if (b.path === '') return 1; return a.name.localeCompare(b.name, 'zh-Hans-CN'); });
  const directories = [{ name: '根目录', path: '', count: docs.length }].concat(directoryEntries.map(function (d) {
    const pathLower = d.path.toLowerCase();
    const count = docs.filter(function (doc) { return doc.dir === d.path || doc.dir.toLowerCase().startsWith(pathLower + '/'); }).length;
    return { name: d.name, path: d.path, count: count };
  }).sort(function (a, b) { return a.path.localeCompare(b.path, 'zh-Hans-CN'); }));

  // Tree from doc paths.
  const treeRoot = { type: 'dir', name: '', path: '', children: [] };
  for (const directory of directoryEntries) {
    const parts = directory.path.split('/');
    let node = treeRoot;
    for (let i = 0; i < parts.length; i++) {
      let child = node.children.find(function (c) { return c.type === 'dir' && c.name === parts[i]; });
      if (!child) {
        child = { type: 'dir', name: parts[i], path: parts.slice(0, i + 1).join('/'), children: [] };
        node.children.push(child);
      }
      node = child;
    }
  }
  for (const doc of docs) {
    const parts = doc.path.split('/');
    let node = treeRoot;
    for (let i = 0; i < parts.length - 1; i++) {
      let child = node.children.find(function (c) { return c.type === 'dir' && c.name === parts[i]; });
      if (!child) {
        child = { type: 'dir', name: parts[i], path: parts.slice(0, i + 1).join('/'), children: [] };
        node.children.push(child);
      }
      node = child;
    }
    node.children.push({ type: 'file', name: doc.name, title: doc.title, path: doc.path, kind: doc.kind });
  }
  function sortTree(node) {
    node.children.sort(function (a, b) {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-Hans-CN');
    });
    for (const c of node.children) if (c.type === 'dir') sortTree(c);
  }
  sortTree(treeRoot);

  return { root: root, docs: docs, byLower: byLower, lowerKeyOf: lowerKeyOf, ghosts: Array.from(ghosts.values()), edges: edges, tags: tags, folders: folders, directories: directories, tree: treeRoot.children.sort(function (a, b) { if (a.type !== b.type) return a.type === 'dir' ? -1 : 1; return a.name.localeCompare(b.name, 'zh-Hans-CN'); }) };
}

function briefOf(doc) {
  return { path: doc.path, name: doc.name, title: doc.title, dir: doc.dir, kind: doc.kind, ext: doc.ext, size: doc.size, mtime: doc.mtime, tags: doc.tags, tagSource: doc.tagSource, frontmatterTags: doc.frontmatterTags, excerpt: doc.excerpt };
}

function linkInfo(link) {
  return { title: link.title || link.raw, path: link.path || null, raw: link.raw, wiki: !!link.wiki, alias: link.alias || null, ghost: !link.path, ghostId: link.ghostId || null };
}

function makeGuard(root) {
  const rootAbs = path.resolve(root);
  let rootReal = rootAbs;
  try { rootReal = fs.realpathSync(rootAbs); } catch (_e) { /* root may not exist yet */ }
  return function guard(rel) {
    if (typeof rel !== 'string' || !rel) throw new KbError('knowledge-base/bad-path', '缺少文件路径。');
    if (rel.includes('\u0000')) throw new KbError('knowledge-base/bad-path', '路径不合法。');
    const p = rel.replace(/\\/g, '/').trim();
    if (!p || p.startsWith('/') || /^[A-Za-z]:/.test(p) || p.startsWith('//')) throw new KbError('knowledge-base/bad-path', '只允许访问知识库内的相对路径。');
    const norm = path.posix.normalize(p);
    if (norm === '.' || norm === '..' || norm.startsWith('../')) throw new KbError('knowledge-base/bad-path', '路径超出了知识库范围。');
    for (const seg of norm.split('/')) {
      if (badSegment(seg)) throw new KbError('knowledge-base/bad-path', '路径包含隐藏目录、系统保留名称或不支持的字符。');
    }
    const full = path.resolve(rootAbs, norm.split('/').join(path.sep));
    if (full !== rootAbs && !full.startsWith(rootAbs + path.sep)) throw new KbError('knowledge-base/bad-path', '路径超出了知识库范围。');
    try {
      const real = fs.realpathSync(full);
      if (real !== rootReal && !real.startsWith(rootReal + path.sep)) throw new KbError('knowledge-base/bad-path', '路径指向了知识库之外。');
    } catch (error) {
      if (error instanceof KbError) throw error;
    }
    return { rel: norm, full: full };
  };
}

function getNestedDir(root, dir) {
  const cleaned = String(dir || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
  if (!cleaned || cleaned === '.') return { rel: '', full: root };
  const parts = cleaned.split('/');
  for (const part of parts) {
    if (!part || part === '.' || part === '..') throw new KbError('knowledge-base/bad-path', '文件夹不合法。');
    if (/[<>:"|?*\u0000-\u001F]/.test(part) || /[. ]$/.test(part)) throw new KbError('knowledge-base/bad-path', '文件夹名称包含不支持的字符。');
  }
  const rel = path.posix.normalize(cleaned);
  const guard = makeGuard(root);
  const resolved = guard(rel + '/__placeholder__');
  const full = path.dirname(resolved.full);
  let stat;
  try { stat = fs.statSync(full); } catch (_e) { throw new KbError('knowledge-base/no-folder', '目标文件夹不存在。'); }
  if (!stat.isDirectory()) throw new KbError('knowledge-base/no-folder', '目标不是文件夹。');
  return { rel: rel, full: full };
}

function convertFsError(error) {
  if (error instanceof KbError) return error;
  const code = error && error.code;
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') return new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
  if (code === 'ENOENT') return new KbError('knowledge-base/not-found', '文件不存在，可能已被移动或删除。');
  if (code === 'ENOSPC') return new KbError('knowledge-base/disk-full', '磁盘空间不足，无法写入文件。');
  return new KbError('knowledge-base/failed', '知识库操作失败：' + (error && error.message ? error.message : String(error)));
}

function buildStatus(root, index) {
  if (!index) index = buildIndex(root);
  const isDemo = path.resolve(root).toLowerCase() === path.resolve(DEMO_ROOT).toLowerCase();
  const libraryRoot = readLibraryRoot();
  return {
    root: root,
    displayName: isDemo ? '内置指南' : (path.basename(root) || root),
    isDemo: isDemo,
    mode: isDemo ? 'demo' : 'vault',
    demoRoot: DEMO_ROOT,
    libraryRoot: libraryRoot,
    writable: canWrite(root),
    features: readFeatures(),
    counts: { docs: index.docs.length, folders: index.folders.length, tags: index.tags.length, edges: index.edges.filter(function (e) { return !e.ghost; }).length, ghosts: index.ghosts.length },
    scannedAt: nowStamp(),
  };
}

// Read-only catalogue metrics derived from the same in-memory index as tree,
// graph and search, so every surface reports the same numbers for a scan.
function buildStats(index) {
  const docs = index.docs;
  const incoming = new Map();
  const outgoing = new Map();
  let links = 0;
  for (const edge of index.edges) {
    if (edge.ghost) continue;
    links += 1;
    const source = edge.source.toLowerCase();
    const target = edge.target.toLowerCase();
    outgoing.set(source, (outgoing.get(source) || 0) + 1);
    incoming.set(target, (incoming.get(target) || 0) + 1);
  }
  const kindMap = new Map();
  let bytes = 0;
  let chars = 0;
  let linkedDocs = 0;
  for (const doc of docs) {
    const key = doc.path.toLowerCase();
    if (((incoming.get(key) || 0) + (outgoing.get(key) || 0)) > 0) linkedDocs += 1;
    bytes += doc.size;
    if (doc.kind === 'markdown' || doc.kind === 'text' || doc.kind === 'code') chars += doc.plain.replace(/\s+/g, '').length;
    const bucket = kindMap.get(doc.kind) || { kind: doc.kind, count: 0, bytes: 0 };
    bucket.count += 1;
    bucket.bytes += doc.size;
    kindMap.set(doc.kind, bucket);
  }
  const kinds = ['markdown', 'text', 'code', 'image', 'pdf', 'office']
    .map(function (kind) { return kindMap.get(kind); })
    .filter(Boolean)
    .sort(function (a, b) { return b.count - a.count; });
  const topDocs = docs.map(function (doc) {
    const key = doc.path.toLowerCase();
    const inCount = incoming.get(key) || 0;
    const outCount = outgoing.get(key) || 0;
    return Object.assign(briefOf(doc), { incoming: inCount, outgoing: outCount, degree: inCount + outCount });
  }).sort(function (a, b) {
    return b.degree - a.degree || b.incoming - a.incoming || b.mtime - a.mtime || a.path.localeCompare(b.path, 'zh-Hans-CN');
  }).slice(0, 6);
  const recent = docs.slice().sort(function (a, b) {
    return b.mtime - a.mtime || a.path.localeCompare(b.path, 'zh-Hans-CN');
  }).slice(0, 6).map(briefOf);
  return {
    generatedAt: nowStamp(),
    root: index.root,
    totals: {
      docs: docs.length,
      folders: Math.max(0, index.folders.length - 1),
      tags: index.tags.length,
      links: links,
      ghosts: index.ghosts.length,
      bytes: bytes,
      chars: chars,
      linkedDocs: linkedDocs,
      orphanDocs: docs.length - linkedDocs,
    },
    kinds: kinds,
    folders: index.folders.slice(0, 8),
    tags: index.tags.slice(0, 8),
    topDocs: topDocs,
    recent: recent,
  };
}

function moveMetaEntries(root, oldRel, newRel, isDirectory) {
  const meta = readMeta(root);
  const docs = meta.docs || {};
  const next = {};
  const oldLower = oldRel.toLowerCase();
  let changed = false;
  for (const [key, value] of Object.entries(docs)) {
    const lower = key.toLowerCase();
    const inside = isDirectory ? (lower === oldLower || lower.startsWith(oldLower + '/')) : lower === oldLower;
    if (inside) {
      const target = isDirectory ? newRel + key.slice(oldRel.length) : newRel;
      next[target] = value;
      changed = true;
    } else {
      next[key] = value;
    }
  }
  if (changed) writeMeta(root, Object.assign({}, meta, { docs: next }));
}

function takeMetaEntries(root, matches) {
  const meta = readMeta(root);
  const removed = {};
  let changed = false;
  for (const [key, value] of Object.entries(meta.docs || {})) {
    if (matches(key)) { removed[key] = value; delete meta.docs[key]; changed = true; }
  }
  if (changed) writeMeta(root, meta);
  return removed;
}

function mergeMetaEntries(root, entries) {
  if (!entries || !Object.keys(entries).length) return;
  const meta = readMeta(root);
  let changed = false;
  for (const [key, value] of Object.entries(entries)) {
    if (!meta.docs[key]) { meta.docs[key] = value; changed = true; }
  }
  if (changed) writeMeta(root, meta);
}

function makeTrashId() { return Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'); }
function trashRootOf(root) { return path.join(root, '.kb', 'trash'); }
function trashDirOf(root, id) {
  const value = String(id || '');
  if (!/^[a-z0-9-]+$/i.test(value)) throw new KbError('knowledge-base/bad-request', '回收站项目编号不合法。');
  return path.join(trashRootOf(root), value);
}
function readTrashMeta(root, id) {
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(trashDirOf(root, id), 'meta.json'), 'utf8'));
    if (meta && typeof meta.originalPath === 'string' && typeof meta.name === 'string') return meta;
  } catch (_e) { /* invalid or already removed */ }
  return null;
}
function listTrashItems(root) {
  const base = trashRootOf(root);
  let entries = [];
  try { entries = fs.readdirSync(base, { withFileTypes: true }); } catch (_e) { return []; }
  const items = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^[a-z0-9-]+$/i.test(entry.name)) continue;
    const meta = readTrashMeta(root, entry.name);
    if (!meta) continue;
    let size = 0;
    try { size = fs.statSync(path.join(base, entry.name, 'item')).size; } catch (_e) { /* folder or missing */ }
    items.push({ id: entry.name, originalPath: meta.originalPath, name: meta.name, kind: meta.kind || 'file', deletedAt: meta.deletedAt || '', deletedAtMs: Date.parse(meta.deletedAt || 0) || 0, size: size });
  }
  return items.sort(function (a, b) { return b.deletedAtMs - a.deletedAtMs || a.name.localeCompare(b.name, 'zh-Hans-CN'); });
}

function backupDirFor(root, rel) {
  const hash = crypto.createHash('sha1').update(rel.replace(/\\/g, '/').toLowerCase()).digest('hex');
  return path.join(root, '.kb', 'backups', hash);
}
function createBackup(root, rel, full) {
  let stat;
  try { stat = fs.statSync(full); } catch (_e) { return null; }
  if (!stat.isFile() || stat.size > EDITABLE_LIMIT) return null;
  const dir = backupDirFor(root, rel);
  fs.mkdirSync(dir, { recursive: true });
  const name = new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomBytes(3).toString('hex') + '.bak';
  const target = path.join(dir, name);
  fs.copyFileSync(full, target);
  const keep = fs.readdirSync(dir).filter(function (n) { return n.endsWith('.bak'); }).map(function (n) {
    const fullName = path.join(dir, n);
    let s; try { s = fs.statSync(fullName); } catch (_e) { s = null; }
    return s ? { name: n, mtimeMs: s.mtimeMs } : null;
  }).filter(Boolean).sort(function (a, b) { return b.mtimeMs - a.mtimeMs; });
  for (const old of keep.slice(10)) { try { fs.unlinkSync(path.join(dir, old.name)); } catch (_e) { /* best effort */ } }
  return target;
}
function listBackups(root, rel) {
  const dir = backupDirFor(root, rel);
  let names;
  try { names = fs.readdirSync(dir); } catch (_e) { return []; }
  const files = [];
  for (const name of names) {
    if (!name.endsWith('.bak')) continue;
    let stat; try { stat = fs.statSync(path.join(dir, name)); } catch (_e) { continue; }
    files.push({ name: name, size: stat.size, mtime: Math.round(stat.mtimeMs) });
  }
  return files.sort(function (a, b) { return b.mtime - a.mtime; });
}

function ensureContainedDir(root, relDir) {
  const rootAbs = path.resolve(root);
  const rootReal = fs.realpathSync(rootAbs);
  let current = rootAbs;
  if (!relDir) return current;
  for (const seg of relDir.split('/')) {
    if (badSegment(seg)) throw new KbError('knowledge-base/bad-path', '文件夹路径不合法。');
    const next = path.join(current, seg);
    if (fs.existsSync(next)) {
      const stat = fs.lstatSync(next);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new KbError('knowledge-base/bad-path', '目标文件夹路径不安全。');
      const real = fs.realpathSync(next);
      if (real !== rootReal && !real.startsWith(rootReal + path.sep)) throw new KbError('knowledge-base/bad-path', '目标文件夹超出了知识库范围。');
    } else {
      fs.mkdirSync(next);
    }
    current = next;
  }
  return current;
}

function decodeBase64(value) {
  if (typeof value !== 'string') throw new KbError('knowledge-base/bad-request', '缺少要导入的文件内容。');
  let data = value.trim();
  if (data.startsWith('data:')) { const comma = data.indexOf(','); data = comma >= 0 ? data.slice(comma + 1) : ''; }
  if (!data || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw new KbError('knowledge-base/bad-request', '导入内容不是有效的 Base64 数据。');
  if (data.length > Math.ceil(BINARY_LIMIT / 3) * 4 + 4) throw new KbError('knowledge-base/too-large', '单个文件不能超过 24 MB。');
  const buffer = Buffer.from(data, 'base64');
  if (buffer.length > BINARY_LIMIT) throw new KbError('knowledge-base/too-large', '单个文件不能超过 24 MB。');
  return buffer;
}

function uniqueFileName(fullDir, base, ext) {
  let name = base + ext;
  for (let i = 2; fs.existsSync(path.join(fullDir, name)); i++) {
    if (i > 999) throw new KbError('knowledge-base/exists', '同名文件太多，请先整理目标文件夹。');
    name = base + '-' + i + ext;
  }
  return name;
}

export function apply(ctx) {
  let root = '';
  const stored = readSettings();
  if (stored && typeof stored.root === 'string') {
    const found = existingRoot(stored.root);
    if (found) root = found;
  }
  if (!root) {
  try {
    const fallbackRoot = readLibraryRoot();
    if (fallbackRoot && fs.existsSync(fallbackRoot) && hasAnyDoc(fallbackRoot)) root = fallbackRoot;
  } catch (_e) { /* fall through to demo */ }
  }
  if (!root) root = DEMO_ROOT;

  let cache = null;
  let cacheDirty = false;
  let revision = 0;
  let searchStore = null;
  let searchStoreRoot = null;
  let watchTimer = null;
  let watcher = null;
  let pollTimer = null;
  let fallbackSig = '';
  let disposed = false;

  function closeSearchStore() {
    if (searchStore) { searchStore.close(); searchStore = null; searchStoreRoot = null; }
  }

  function getSearchStore(forRoot) {
    if (!searchStore || searchStoreRoot !== forRoot) {
      closeSearchStore();
      searchStore = new SearchStore(forRoot, INDEX_DIR);
      searchStoreRoot = forRoot;
    }
    return searchStore;
  }

  function syncSearch(index) {
    const store = getSearchStore(index.root);
    store.sync(index.docs);
    return store;
  }

  function bumpRevision() {
    // Keep the parsed cache so the next read can reuse unchanged file text and
    // update the persistent search index incrementally.
    cacheDirty = true;
    revision += 1;
    return revision;
  }

  function getIndex() {
    if (!cache || cache.root !== root) {
      cache = buildIndex(root, null);
      cacheDirty = false;
      syncSearch(cache);
    } else if (cacheDirty) {
      cache = buildIndex(root, cache.byLower);
      cacheDirty = false;
      syncSearch(cache);
    }
    return cache;
  }

  function listCollections(index) {
    // Array.prototype.sort is stable, so collections with the same pin state
    // keep the manual order saved by collections.reorder.
    return readCollections(readMeta(root)).map(function (c) {
      const rule = collectionRuleOf(c, index);
      const count = searchIndex(index, { rule: rule, limit: 1, offset: 0 }).total;
      return Object.assign({}, c, { rule: rule, pinned: c.pinned === true, count: count });
    }).sort(function (a, b) { return Number(b.pinned) - Number(a.pinned); });
  }

  function ignoredWatchName(filename) {
    if (!filename) return false;
    const value = String(filename).replace(/\\/g, '/');
    const first = value.split('/')[0];
    return first === '.kb' || first.startsWith('.$') || value.includes('/.kb/') || /\.kb-tmp-/.test(value) || /\.tmp-/.test(value);
  }

  function armWatcher() {
    if (watchTimer) { clearTimeout(watchTimer); watchTimer = null; }
    if (watcher) { try { watcher.close(); } catch (_e) { /* already closed */ } watcher = null; }
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (disposed) return;
    const schedule = function () {
      if (watchTimer) return;
      watchTimer = setTimeout(function () { watchTimer = null; bumpRevision(); }, 300);
      if (watchTimer.unref) watchTimer.unref();
    };
    try {
      watcher = fs.watch(root, { recursive: true, persistent: false }, function (_event, filename) {
        if (ignoredWatchName(filename)) return;
        schedule();
      });
      watcher.on('error', function () {
        try { if (watcher) watcher.close(); } catch (_e) { /* ignore */ }
        watcher = null;
        if (!disposed) armWatcher();
      });
      if (watcher.unref) watcher.unref();
    } catch (_e) {
      watcher = null;
      const signature = function () { return walkFiles(root).map(function (e) { return e.path + ':' + e.size + ':' + e.mtime; }).join('|'); };
      try { fallbackSig = signature(); } catch (_err) { fallbackSig = ''; }
      pollTimer = setInterval(function () {
        try { const current = signature(); if (current !== fallbackSig) { fallbackSig = current; bumpRevision(); } } catch (_err) { /* retry later */ }
      }, 3000);
      if (pollTimer.unref) pollTimer.unref();
    }
  }
  armWatcher();

  function searchIndex(index, payload) {
    const q = String(payload && payload.query != null ? payload.query : '').trim();
    const rawTerms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const kind = payload && payload.kind && payload.kind !== 'all' ? String(payload.kind) : null;
    const tag = payload && payload.tag ? String(payload.tag).toLowerCase() : null;
    const folder = payload && typeof payload.folder === 'string' && payload.folder ? payload.folder : null;
    const explicitRule = payload && payload.rule != null ? normalizeCollectionRule(payload.rule, index) : null;
    const rawLimit = Number.parseInt(payload && payload.limit, 10);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 20;
    const rawOffset = Number.parseInt(payload && payload.offset, 10);
    const offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;
    const store = getSearchStore(index.root);
    const synonyms = readSearchSynonyms();
    // Each original query term becomes a group of OR-ed variants; groups are
    // still AND-ed with each other. Without configured synonyms a group has
    // one item and the result is identical to the original strict search.
    const groups = rawTerms.map(function (term) {
      const variants = new Set([term]);
      for (const synonymGroup of synonyms) {
        if (synonymGroup.some(function (word) { return word.toLowerCase() === term; })) {
          for (const word of synonymGroup) variants.add(word.toLowerCase());
        }
      }
      return Array.from(variants);
    });
    const allVariants = Array.from(new Set([].concat.apply([], groups)));
    const synonymUsed = groups.some(function (group) { return group.length > 1; });
    let candidates = null;
    let method = 'filter-only';
    let fallbackReason = null;
    if (groups.length) {
      const found = store.candidates(groups);
      if (found) {
        candidates = found.paths;
        method = found.method;
      } else {
        method = 'memory';
        fallbackReason = store.error || '持久索引不可用，已回退到内存扫描。';
      }
    }
    const filterDoc = function (doc) {
      if (explicitRule) return ruleMatchesDoc(doc, explicitRule, synonyms);
      if (kind && doc.kind !== kind) return false;
      if (tag && !doc.tags.some(function (t) { return t.toLowerCase() === tag; })) return false;
      if (folder && !(doc.dir === folder || doc.dir.startsWith(folder + '/'))) return false;
      return true;
    };
    const fieldsFor = function (doc) {
      return {
        title: doc.title.toLowerCase(),
        path: doc.path.toLowerCase(),
        tags: doc.tags.map(function (t) { return t.toLowerCase(); }),
        content: doc.kind === 'markdown' || doc.kind === 'text' || doc.kind === 'code' ? String(doc.content || '').toLowerCase() : '',
      };
    };
    const exactScore = function (fields, variants) {
      let best = 0;
      for (const term of variants) {
        let score = 0;
        if (fields.title === term) score += 26;
        else if (fields.title.includes(term)) score += 14;
        if (fields.path.includes(term)) score += 5;
        if (fields.tags.some(function (t) { return t.includes(term); })) score += 7;
        if (fields.content && fields.content.includes(term)) {
          const occurrences = fields.content.split(term).length - 1;
          score += 3 + Math.min(occurrences - 1, 6) * 2;
        }
        if (score > best) best = score;
      }
      return best;
    };
    const snippetFor = function (doc, variants) {
      const plain = doc.plain || '';
      const lower = plain.toLowerCase();
      let at = -1;
      for (const variant of variants) {
        const pos = lower.indexOf(variant);
        if (pos >= 0 && (at < 0 || pos < at)) at = pos;
      }
      if (at < 0) return plain.slice(0, 170);
      const start = Math.max(0, at - 42);
      return (start > 0 ? '…' : '') + plain.slice(start, start + 160) + (plain.length > start + 160 ? '…' : '');
    };
    const hits = [];
    let mode = rawTerms.length ? 'exact' : 'filter-only';
    let fuzzyUsed = false;
    let similarityUsed = false;
    if (!rawTerms.length) {
      for (const doc of index.docs) if (filterDoc(doc)) hits.push({ doc: doc, score: 0, snippet: snippetFor(doc, []) });
    } else {
      // Pass 1: exact substring hits, optionally expanded through synonyms.
      for (const doc of index.docs) {
        if (candidates && !candidates.has(doc.path.toLowerCase())) continue;
        if (!filterDoc(doc)) continue;
        const fields = fieldsFor(doc);
        let score = 0;
        let matchedAll = true;
        for (const variants of groups) {
          const termScore = exactScore(fields, variants);
          if (termScore === 0) { matchedAll = false; break; }
          score += termScore;
        }
        if (!matchedAll) continue;
        hits.push({ doc: doc, score: score, snippet: snippetFor(doc, allVariants) });
      }
      if (hits.length) {
        mode = synonymUsed ? 'synonym' : 'exact';
      } else {
        // Pass 2: only when no literal hit exists, tolerate a small typo in
        // each missing term. Lower weights keep these clearly below exact hits.
        for (const doc of index.docs) {
          if (!filterDoc(doc)) continue;
          const fields = fieldsFor(doc);
          let score = 0;
          let matchedAll = true;
          for (let i = 0; i < rawTerms.length; i++) {
            let termScore = exactScore(fields, groups[i]);
            if (termScore === 0) {
              const term = rawTerms[i];
              const maxDist = searchMaxFuzzyDistance(term);
              if (maxDist > 0) {
                let fuzzyScore = 0;
                const titleHit = fuzzyFind(fields.title, term, maxDist);
                if (titleHit) fuzzyScore = Math.max(fuzzyScore, titleHit.dist <= 1 ? 10 : 7);
                const pathHit = fuzzyFind(fields.path, term, maxDist);
                if (pathHit) fuzzyScore = Math.max(fuzzyScore, pathHit.dist <= 1 ? 4 : 3);
                for (const tagText of fields.tags) {
                  const tagHit = fuzzyFind(tagText, term, maxDist);
                  if (tagHit) fuzzyScore = Math.max(fuzzyScore, tagHit.dist <= 1 ? 6 : 5);
                }
                if (fields.content) {
                  const contentHit = fuzzyFind(fields.content.slice(0, 3500), term, maxDist);
                  if (contentHit) fuzzyScore = Math.max(fuzzyScore, contentHit.dist <= 1 ? 2 : 1);
                }
                termScore = fuzzyScore;
              }
            }
            if (termScore === 0) { matchedAll = false; break; }
            score += termScore;
          }
          if (matchedAll) hits.push({ doc: doc, score: score, snippet: (doc.plain || '').slice(0, 170) });
        }
        if (hits.length) {
          mode = 'fuzzy';
          fuzzyUsed = true;
          method = 'fuzzy';
          fallbackReason = null;
        } else {
          // Pass 3: last-resort local similarity. Character bigrams are weighted
          // by inverse document frequency inside this vault; no model or network.
          const querySet = searchBigrams(q);
          if (querySet.size) {
            const entries = [];
            for (const doc of index.docs) {
              if (!filterDoc(doc)) continue;
              const bag = [doc.title || '', (doc.tags || []).join(' '), doc.plain || ''].join(' ');
              entries.push({ doc: doc, set: searchBigrams(bag) });
            }
            const df = new Map();
            for (const entry of entries) for (const feature of entry.set) df.set(feature, (df.get(feature) || 0) + 1);
            const totalDocs = Math.max(1, entries.length);
            const idf = new Map();
            for (const [feature, count] of df) idf.set(feature, Math.log(1 + totalDocs / (count + 1)) + 1);
            let queryNorm = 0;
            for (const feature of querySet) queryNorm += Math.pow(idf.get(feature) || 1, 2);
            queryNorm = Math.sqrt(queryNorm);
            for (const entry of entries) {
              let dot = 0;
              let docNorm = 0;
              for (const feature of entry.set) { const weight = idf.get(feature) || 1; docNorm += weight * weight; }
              for (const feature of querySet) { if (entry.set.has(feature)) { const weight = idf.get(feature) || 1; dot += weight * weight; } }
              if (dot <= 0 || docNorm <= 0 || queryNorm <= 0) continue;
              const similarity = dot / (queryNorm * Math.sqrt(docNorm));
              if (similarity >= 0.1) hits.push({ doc: entry.doc, score: Math.round(similarity * 10000) / 10000, snippet: snippetFor(entry.doc, []) });
            }
          }
          if (hits.length) {
            mode = 'similarity';
            similarityUsed = true;
            method = 'similarity';
            fallbackReason = null;
          }
        }
      }
    }
    hits.sort(function (a, b) { return b.score - a.score || b.doc.mtime - a.doc.mtime || a.doc.path.localeCompare(b.doc.path, 'zh-Hans-CN'); });
    const grouped = {};
    for (const hit of hits) grouped[hit.doc.kind] = (grouped[hit.doc.kind] || 0) + 1;
    const page = hits.slice(offset, offset + limit);
    const indexInfo = Object.assign(store.stats(), { method: method, fallbackReason: fallbackReason });
    const highlightTerms = similarityUsed ? rawTerms : (fuzzyUsed || synonymUsed ? allVariants : rawTerms);
    return {
      total: hits.length, counts: grouped,
      results: page.map(function (hit) { return Object.assign(briefOf(hit.doc), { score: hit.score, snippet: hit.snippet }); }),
      offset: offset, limit: limit, hasMore: offset + page.length < hits.length, indexInfo: indexInfo,
      mode: mode, fuzzyUsed: fuzzyUsed, similarityUsed: similarityUsed, synonymUsed: synonymUsed,
      terms: rawTerms, highlightTerms: highlightTerms,
      expansions: groups.map(function (variants, i) { return { term: rawTerms[i], variants: variants }; }).filter(function (entry) { return entry.variants.length > 1; }),
    };
  }
  async function handle(endpoint, payload, _signal, peer) {

  function suggestSearch(index, rawQuery) {
    const q = String(rawQuery == null ? '' : rawQuery).trim().toLowerCase();
    const history = readSearchHistory(root);
    const ranked = index.docs.map(function (doc) {
      const title = String(doc.title || '').toLowerCase();
      const path = String(doc.path || '').toLowerCase();
      let rank = 0;
      if (q) {
        if (title.startsWith(q)) rank += 4; else if (title.includes(q)) rank += 3;
        if (path.includes(q)) rank += 1;
      }
      return { doc: doc, rank: rank };
    }).filter(function (entry) { return !q || entry.rank > 0; }).sort(function (a, b) {
      return b.rank - a.rank || b.doc.mtime - a.doc.mtime || a.doc.path.localeCompare(b.doc.path, 'zh-Hans-CN');
    });
    const titles = ranked.slice(0, 6).map(function (entry) { return { path: entry.doc.path, title: entry.doc.title, kind: entry.doc.kind }; });
    const tags = index.tags.filter(function (t) { return !q || t.name.toLowerCase().includes(q); })
      .slice().sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, 'zh-Hans-CN'); })
      .slice(0, 8).map(function (t) { return { name: t.name, count: t.count }; });
    return { query: q, history: history, titles: titles, tags: tags };
  }
    if (!peer || peer.principal?.kind !== 'owner') {
      return rpcFailure('knowledge-base/forbidden', '只有本机 DSH 所有者可以使用知识库。');
    }
    payload = payload && typeof payload === 'object' ? payload : {};
    const started = Date.now();
    try {
      switch (endpoint) {
        case 'status':
          { const index = getIndex(); return rpcSuccess(Object.assign(buildStatus(root, index), { revision: revision, index: getSearchStore(root).stats() })); }
        case 'events.since': {
          const since = Number(payload.revision);
          return rpcSuccess({ revision: revision, changed: !Number.isFinite(since) || since !== revision, root: root });
        }
        case 'tree': {
          const index = getIndex();
          return rpcSuccess({
            tree: index.tree, docs: index.docs.map(briefOf), tags: index.tags, folders: index.folders, directories: index.directories,
            collections: listCollections(index),
            root: root, scannedAt: nowStamp(), revision: revision,
          });
        }
        case 'graph': {
          { const blocked = ensureFeature('graph'); if (blocked) return blocked; }
          const index = getIndex();
          return rpcSuccess({
            nodes: index.docs.map(briefOf), edges: index.edges, ghosts: index.ghosts,
            counts: { docs: index.docs.length, edges: index.edges.filter(function (e) { return !e.ghost; }).length, ghosts: index.ghosts.length },
          });
        }
        case 'stats': {
          { const blocked = ensureFeature('stats'); if (blocked) return blocked; }
          const index = getIndex();
          return rpcSuccess(buildStats(index));
        }
        case 'search': {
          const index = getIndex();
          return rpcSuccess(Object.assign(searchIndex(index, payload), { tookMs: Date.now() - started }));
        }
        case 'search.suggest': {
          const index = getIndex();
          return rpcSuccess(suggestSearch(index, payload.query));
        }
        case 'search.history.add': {
          const clean = cleanHistoryQuery(payload.query);
          let history = readSearchHistory(root);
          if (clean) {
            history = [clean].concat(history.filter(function (item) { return item.toLowerCase() !== clean.toLowerCase(); })).slice(0, SEARCH_HISTORY_LIMIT);
            writeSearchHistory(root, history);
          }
          return rpcSuccess({ history: history });
        }
        case 'search.history.clear': {
          writeSearchHistory(root, []);
          return rpcSuccess({ history: [] });
        }
        case 'search.synonyms.get': {
          return rpcSuccess({ groups: readSearchSynonyms(), defaults: DEFAULT_SYNONYM_GROUPS.map(function (g) { return g.slice(); }) });
        }
        case 'search.synonyms.set': {
          const groups = normalizeSynonymGroups(payload.groups);
          writeSettings({ searchSynonyms: groups });
          return rpcSuccess({ groups: groups, defaults: DEFAULT_SYNONYM_GROUPS.map(function (g) { return g.slice(); }) });
        }
        case 'features.get': {
          return rpcSuccess({ features: readFeatures(), defaults: Object.assign({}, DEFAULT_FEATURES) });
        }
        case 'features.set': {
          const incoming = payload.features;
          if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new KbError('knowledge-base/bad-request', '缺少功能开关设置。');
          const next = readFeatures();
          for (const key of FEATURE_KEYS) {
            if (!Object.prototype.hasOwnProperty.call(incoming, key)) continue;
            if (typeof incoming[key] !== 'boolean') throw new KbError('knowledge-base/bad-request', '功能开关的值必须是开启或关闭。');
            next[key] = incoming[key];
          }
          writeSettings({ features: next });
          return rpcSuccess({ features: next, defaults: Object.assign({}, DEFAULT_FEATURES) });
        }
        case 'index.status': {
          const index = getIndex();
          return rpcSuccess({ index: getSearchStore(root).stats(), documents: index.docs.length, revision: revision });
        }
        case 'index.rebuild': {
          const index = getIndex();
          const store = getSearchStore(root);
          const cleared = store.reset();
          if (cleared) store.sync(index.docs);
          return rpcSuccess({ rebuilt: cleared && store.backend === 'sqlite', index: store.stats(), documents: index.docs.length, revision: revision });
        }
        case 'doc.get': {
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const index = getIndex();
          const doc = index.byLower.get(rel.toLowerCase());
          if (!doc) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          const editable = (doc.kind === 'markdown' || doc.kind === 'text' || doc.kind === 'code');
          const content = editable && doc.size <= EDITABLE_LIMIT ? (doc.content || '') : null;
          let hash = null;
          if (editable) {
            try { hash = sha256Hex(fs.readFileSync(full)); } catch (_e) { hash = null; }
          }
          return rpcSuccess(Object.assign(briefOf(doc), {
            editable: editable,
            tooLarge: editable && doc.size > EDITABLE_LIMIT,
            hash: hash,
            content: content,
            frontmatter: doc.fm || {},
            links: doc.links.map(linkInfo),
            backlinks: doc.backlinks.slice().sort(function (a, b) { return a.title.localeCompare(b.title, 'zh-Hans-CN'); }),
          }));
        }
        case 'doc.chunk': {
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const index = getIndex();
          const doc = index.byLower.get(rel.toLowerCase());
          if (!doc) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          if (doc.kind !== 'markdown' && doc.kind !== 'text' && doc.kind !== 'code') throw new KbError('knowledge-base/unsupported', '这种文件不支持流式文本读取。');
          let stat;
          try { stat = fs.statSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文件不存在，可能已被移动或删除。'); }
          if (stat.size > STREAM_LIMIT) throw new KbError('knowledge-base/too-large', '文件超过 64 MB，暂不支持流式预览。');
          const offset = payload.offset == null ? 0 : Number(payload.offset);
          if (!Number.isInteger(offset) || offset < 0 || offset > stat.size) throw new KbError('knowledge-base/bad-request', '流式读取的起始偏移无效。');
          let limit = payload.limit == null ? STREAM_CHUNK_DEFAULT : Number(payload.limit);
          if (!Number.isFinite(limit)) limit = STREAM_CHUNK_DEFAULT;
          limit = Math.max(4096, Math.min(STREAM_CHUNK_MAX, Math.floor(limit)));
          if (offset === stat.size) return rpcSuccess({ path: rel, offset: offset, next: offset, total: stat.size, eof: true, text: '', encoding: 'utf8', mtime: Math.round(stat.mtimeMs) });
          const readLen = Math.min(limit, stat.size - offset);
          const buf = Buffer.alloc(readLen + 3);
          const fd = fs.openSync(full, 'r');
          let bytesRead = 0;
          try { bytesRead = fs.readSync(fd, buf, 0, readLen + 3, offset); } finally { fs.closeSync(fd); }
          let end = offset + Math.min(readLen, bytesRead);
          while (end > offset && (buf[end - offset] & 0xC0) === 0x80) end -= 1;
          const text = buf.subarray(0, end - offset).toString('utf8');
          return rpcSuccess({ path: rel, offset: offset, next: end, total: stat.size, eof: end >= stat.size, text: text, encoding: 'utf8', mtime: Math.round(stat.mtimeMs) });
        }
        case 'doc.bytes': {
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const ext = path.extname(rel).slice(1).toLowerCase();
          const mime = MIME_BY_EXT[ext];
          if (!mime) throw new KbError('knowledge-base/unsupported', '该文件不支持二进制读取。');
          let stat;
          try { stat = fs.statSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文件不存在。'); }
          if (stat.size > BINARY_LIMIT) throw new KbError('knowledge-base/too-large', '文件超过 24 MB，原型暂不支持预览。');
          const data = fs.readFileSync(full);
          return rpcSuccess({ mime: mime, size: stat.size, base64: data.toString('base64') });
        }
        case 'doc.save': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const index = getIndex();
          const doc = index.byLower.get(rel.toLowerCase());
          if (!doc) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          if (doc.kind !== 'markdown' && doc.kind !== 'text' && doc.kind !== 'code') throw new KbError('knowledge-base/read-only-type', '该文件类型暂不支持在知识库中编辑。');
          const content = typeof payload.content === 'string' ? payload.content : null;
          if (content === null) throw new KbError('knowledge-base/bad-request', '缺少要保存的内容。');
          if (Buffer.byteLength(content, 'utf8') > EDITABLE_LIMIT) throw new KbError('knowledge-base/too-large', '文件超过 2 MB，原型暂不支持编辑保存。');
          let stat;
          try { stat = fs.statSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文件不存在，可能已被移动或删除。'); }
          const force = payload.force === true;
          const currentBuf = fs.readFileSync(full);
          const currentHash = sha256Hex(currentBuf);
          const metaChanged = payload.baseMtime != null && (Math.abs(stat.mtimeMs - Number(payload.baseMtime)) > 1.5 || stat.size !== Number(payload.baseSize));
          const hashChanged = payload.baseHash != null && String(payload.baseHash).toLowerCase() !== currentHash;
          if (!force && (metaChanged || hashChanged)) {
            return rpcFailure('knowledge-base/conflict', '文件在外部被修改过，请重新加载或确认覆盖。', { mtime: stat.mtimeMs, size: stat.size, hash: currentHash });
          }
          const tmp = full + '.kb-tmp-' + process.pid + '-' + Date.now();
          const savedBuf = Buffer.from(content, 'utf8');
          try {
            createBackup(root, rel, full);
            fs.writeFileSync(tmp, savedBuf);
            fs.renameSync(tmp, full);
          } catch (error) {
            try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ }
            throw error;
          }
          const after = fs.statSync(full);
          return rpcSuccess({ path: rel, mtime: Math.round(after.mtimeMs), size: after.size, hash: sha256Hex(savedBuf), revision: bumpRevision() });
        }
        case 'doc.create': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const title = String(payload.title || '').trim();
          if (!title) throw new KbError('knowledge-base/bad-request', '请输入笔记标题。');
          if (title.length > 80) throw new KbError('knowledge-base/bad-request', '标题请控制在 80 个字符以内。');
          const folder = getNestedDir(root, payload.dir || '');
          let base = title.replace(/[\\/:*?"<>|\u0000-\u001F#^\[\]]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/g, '').trim();
          if (!base) base = '未命名笔记';
          if (base.length > 60) base = base.slice(0, 60).trim();
          if (WINDOWS_RESERVED.test(base)) base = base + '-笔记';
          let filename = base + '.md';
          let rel = (folder.rel ? folder.rel + '/' : '') + filename;
          for (let i = 2; fs.existsSync(path.join(folder.full, filename)) && i < 1000; i++) {
            filename = base + '-' + i + '.md';
            rel = (folder.rel ? folder.rel + '/' : '') + filename;
          }
          const guard = makeGuard(root);
          const full = guard(rel).full;
          const dateStr = new Date().toISOString().slice(0, 10);
          const text = '---\ntitle: ' + title.replace(/\n/g, ' ') + '\ndate: ' + dateStr + '\ntags: []\n---\n\n' + '在这里开始记录……\n';
          fs.writeFileSync(full, text, { encoding: 'utf8', flag: 'wx' });
          return rpcSuccess({ path: rel, title: title, revision: bumpRevision() });
        }
        case 'doc.import': {
          { const blocked = ensureFeature('import'); if (blocked) return blocked; }
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const folder = getNestedDir(root, payload.dir || '');
          const name = assertEntryName(payload.name);
          const ext = path.extname(name);
          const extLower = ext.slice(1).toLowerCase();
          if (!ext || !KIND_BY_EXT.has(extLower)) throw new KbError('knowledge-base/unsupported', '暂不支持导入这种文件格式。请先导入 Markdown、TXT、代码/数据、图片或 PDF。');
          const buffer = decodeBase64(payload.data);
          const finalName = uniqueFileName(folder.full, name.slice(0, -ext.length), ext);
          const rel = (folder.rel ? folder.rel + '/' : '') + finalName;
          const full = makeGuard(root)(rel).full;
          fs.writeFileSync(full, buffer, { flag: 'wx' });
          return rpcSuccess({ path: rel, name: finalName, size: buffer.length, revision: bumpRevision() });
        }
        case 'folder.create': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const parent = getNestedDir(root, payload.parent || '');
          const name = assertEntryName(payload.name);
          const rel = parent.rel ? parent.rel + '/' + name : name;
          const dest = path.join(parent.full, name);
          if (fs.existsSync(dest)) throw new KbError('knowledge-base/exists', '同一位置已经有同名文件或文件夹。');
          makeGuard(root)(rel + '/__placeholder__');
          fs.mkdirSync(dest);
          return rpcSuccess({ path: rel, name: name, revision: bumpRevision() });
        }
        case 'entry.rename': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const name = assertEntryName(payload.name);
          let stat;
          try { stat = fs.lstatSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文件或文件夹不存在，可能已被移动或删除。'); }
          if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())) throw new KbError('knowledge-base/bad-request', '这种项目不能重命名。');
          const parentRel = path.posix.dirname(rel);
          const destRel = parentRel === '.' ? name : parentRel + '/' + name;
          if (destRel === rel) return rpcSuccess({ path: rel, oldPath: rel, revision: revision });
          const destFull = path.join(path.dirname(full), name);
          const sameLower = destRel.toLowerCase() === rel.toLowerCase();
          if (!sameLower && fs.existsSync(destFull)) throw new KbError('knowledge-base/exists', '同一位置已经有同名文件或文件夹。');
          guard(destRel + (stat.isDirectory() ? '/__placeholder__' : ''));
          fs.renameSync(full, destFull);
          moveMetaEntries(root, rel, destRel, stat.isDirectory());
          return rpcSuccess({ path: destRel, oldPath: rel, revision: bumpRevision() });
        }
        case 'entry.move': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const target = getNestedDir(root, payload.dir || '');
          let stat;
          try { stat = fs.lstatSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文件或文件夹不存在，可能已被移动或删除。'); }
          if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())) throw new KbError('knowledge-base/bad-request', '这种项目不能移动。');
          if (stat.isDirectory() && (target.rel.toLowerCase() === rel.toLowerCase() || target.rel.toLowerCase().startsWith(rel.toLowerCase() + '/'))) throw new KbError('knowledge-base/bad-move', '不能把文件夹移动到它自己的内部。');
          const destRel = target.rel ? target.rel + '/' + path.posix.basename(rel) : path.posix.basename(rel);
          if (destRel === rel) return rpcSuccess({ path: rel, oldPath: rel, revision: revision });
          const destFull = path.join(target.full, path.posix.basename(rel));
          if (fs.existsSync(destFull)) throw new KbError('knowledge-base/exists', '目标文件夹里已有同名项目。');
          guard(destRel + (stat.isDirectory() ? '/__placeholder__' : ''));
          fs.renameSync(full, destFull);
          moveMetaEntries(root, rel, destRel, stat.isDirectory());
          return rpcSuccess({ path: destRel, oldPath: rel, revision: bumpRevision() });
        }
        case 'entry.delete': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          let stat;
          try { stat = fs.lstatSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文件或文件夹不存在，可能已被移动或删除。'); }
          if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())) throw new KbError('knowledge-base/bad-request', '这种项目不能删除。');
          const isFolder = stat.isDirectory();
          const lower = rel.toLowerCase();
          const allMeta = readMeta(root);
          const kept = {};
          const removed = {};
          for (const [key, value] of Object.entries(allMeta.docs || {})) {
            const keyLower = key.toLowerCase();
            if (keyLower === lower || (isFolder && keyLower.startsWith(lower + '/'))) removed[key] = value;
            else kept[key] = value;
          }
          const id = makeTrashId();
          const destDir = trashDirOf(root, id);
          const itemPath = path.join(destDir, 'item');
          fs.mkdirSync(destDir, { recursive: true });
          try {
            fs.renameSync(full, itemPath);
            const manifest = { id: id, originalPath: rel, name: path.posix.basename(rel), kind: isFolder ? 'folder' : 'file', deletedAt: nowStamp(), metaDocs: removed };
            fs.writeFileSync(path.join(destDir, 'meta.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
            writeMeta(root, Object.assign({}, allMeta, { docs: kept }));
          } catch (error) {
            try { if (fs.existsSync(itemPath) && !fs.existsSync(full)) fs.renameSync(itemPath, full); } catch (_e) { /* recovery best effort */ }
            try { fs.rmSync(destDir, { recursive: true, force: true }); } catch (_e) { /* ignore */ }
            throw error;
          }
          return rpcSuccess({ id: id, path: rel, kind: isFolder ? 'folder' : 'file', revision: bumpRevision() });
        }
        case 'trash.list':
          return rpcSuccess({ items: listTrashItems(root) });
        case 'trash.restore': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const id = String(payload.id || '');
          const meta = readTrashMeta(root, id);
          if (!meta) throw new KbError('knowledge-base/not-found', '回收站项目不存在或已被清理。');
          const itemPath = path.join(trashDirOf(root, id), 'item');
          if (!fs.existsSync(itemPath)) throw new KbError('knowledge-base/not-found', '回收站里的文件内容已丢失。');
          const cleaned = String(meta.originalPath || '').replace(/\\/g, '/');
          const norm = path.posix.normalize(cleaned);
          if (!norm || norm === '.' || norm === '..' || norm.startsWith('../') || norm.startsWith('/') || /^[A-Za-z]:/.test(norm)) throw new KbError('knowledge-base/bad-path', '回收站记录的原路径不合法。');
          for (const seg of norm.split('/')) if (badSegment(seg)) throw new KbError('knowledge-base/bad-path', '回收站记录的原路径不合法。');
          const parentRel = path.posix.dirname(norm);
          ensureContainedDir(root, parentRel === '.' ? '' : parentRel);
          const guard = makeGuard(root);
          const target = guard(norm);
          if (fs.existsSync(target.full)) throw new KbError('knowledge-base/exists', '原位置已有同名项目，暂时无法恢复。');
          fs.renameSync(itemPath, target.full);
          mergeMetaEntries(root, meta.metaDocs || {});
          try { fs.rmSync(trashDirOf(root, id), { recursive: true, force: true }); } catch (_e) { /* leftover manifest is harmless */ }
          return rpcSuccess({ path: norm, revision: bumpRevision() });
        }
        case 'trash.delete': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const id = String(payload.id || '');
          const dir = trashDirOf(root, id);
          if (!fs.existsSync(dir)) throw new KbError('knowledge-base/not-found', '回收站项目不存在。');
          fs.rmSync(dir, { recursive: true, force: true });
          return rpcSuccess({ id: id });
        }
        case 'trash.empty': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const items = listTrashItems(root);
          fs.rmSync(trashRootOf(root), { recursive: true, force: true });
          return rpcSuccess({ removed: items.length });
        }
        case 'backup.list': {
          const guard = makeGuard(root);
          const { rel } = guard(payload.path);
          return rpcSuccess({ path: rel, items: listBackups(root, rel) });
        }
        case 'backup.restore': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const name = String(payload.name || '');
          if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.bak$/.test(name)) throw new KbError('knowledge-base/bad-request', '历史版本名称不合法。');
          const source = path.join(backupDirFor(root, rel), name);
          if (!fs.existsSync(source)) throw new KbError('knowledge-base/not-found', '历史版本不存在。');
          // Read the chosen backup before rotating: creating the safety copy can prune the oldest entry.
          const backupData = fs.readFileSync(source);
          let stat;
          try { stat = fs.statSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '原文档已不存在，无法就地恢复历史版本。'); }
          const force = payload.force === true;
          if (!force && payload.baseMtime != null && (Math.abs(stat.mtimeMs - Number(payload.baseMtime)) > 1.5 || stat.size !== Number(payload.baseSize))) {
            return rpcFailure('knowledge-base/conflict', '文档在外部被修改过，请确认是否仍然恢复这个历史版本。', { mtime: stat.mtimeMs, size: stat.size });
          }
          createBackup(root, rel, full);
          const tmp = full + '.kb-tmp-' + process.pid + '-' + Date.now();
          try { fs.writeFileSync(tmp, backupData); fs.renameSync(tmp, full); } catch (error) { try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ } throw error; }
          const after = fs.statSync(full);
          return rpcSuccess({ path: rel, mtime: Math.round(after.mtimeMs), size: after.size, revision: bumpRevision() });
        }
        case 'tags.set': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const guard = makeGuard(root);
          const { rel } = guard(payload.path);
          const index = getIndex();
          if (!index.byLower.has(rel.toLowerCase())) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          const tags = normalizeTags(payload.tags);
          if (tags.length > 20) throw new KbError('knowledge-base/bad-request', '每篇文档最多 20 个标签。');
          const meta = readMeta(root);
          if (!meta.docs) meta.docs = {};
          // Keep the actual on-disk path casing.
          const realRel = index.byLower.get(rel.toLowerCase()).path;
          meta.docs[realRel] = { tags: tags };
          writeMeta(root, meta);
          const previous = index.byLower.get(rel.toLowerCase());
          return rpcSuccess({ path: realRel, tags: tags, tagSource: 'meta', frontmatterTags: previous.frontmatterTags, revision: bumpRevision() });
        }
        case 'tags.rename': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const index = getIndex();
          const from = String(payload.from == null ? '' : payload.from).trim().replace(/^#+/, '').trim();
          if (!from) throw new KbError('knowledge-base/bad-request', '请选择要改名的标签。');
          const to = cleanTagName(payload.to, '新标签名');
          const source = index.tags.find(function (t) { return t.name.toLowerCase() === from.toLowerCase(); });
          if (!source) throw new KbError('knowledge-base/not-found', '标签已不存在，可能已被改名或移除。');
          const changed = replaceTagsEverywhere(root, index, [source.name], to);
          if (changed.updated.length) bumpRevision();
          return rpcSuccess({ from: source.name, to: to, updatedDocs: changed.updated.length, files: changed.files, collectionsUpdated: changed.collectionsUpdated, revision: revision });
        }
        case 'tags.merge': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const index = getIndex();
          const rawList = Array.isArray(payload.from) ? payload.from : [];
          const lowerSet = new Set(rawList.map(function (v) { return String(v == null ? '' : v).trim().replace(/^#+/, '').trim().toLowerCase(); }).filter(Boolean));
          if (!lowerSet.size) throw new KbError('knowledge-base/bad-request', '请至少选择一个要合并的标签。');
          const to = cleanTagName(payload.to, '合并后的标签名');
          const sources = [];
          for (const lower of lowerSet) {
            const hit = index.tags.find(function (t) { return t.name.toLowerCase() === lower; });
            if (!hit) throw new KbError('knowledge-base/not-found', '标签「' + lower + '」已不存在，请刷新后重试。');
            sources.push(hit.name);
          }
          const changed = replaceTagsEverywhere(root, index, sources, to);
          if (changed.updated.length) bumpRevision();
          return rpcSuccess({ from: sources, to: to, updatedDocs: changed.updated.length, files: changed.files, collectionsUpdated: changed.collectionsUpdated, revision: revision });
        }
        case 'tags.writeFrontmatter': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const index = getIndex();
          const doc = index.byLower.get(rel.toLowerCase());
          if (!doc) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          if (doc.kind !== 'markdown') throw new KbError('knowledge-base/bad-request', '只有 Markdown 文档可以把标签写回 frontmatter。');
          let stat;
          try { stat = fs.statSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。'); }
          if (stat.size > EDITABLE_LIMIT) throw new KbError('knowledge-base/too-large', '文档超过 2 MB，不能在面板内改写。');
          if (payload.baseMtime != null && (Math.abs(stat.mtimeMs - Number(payload.baseMtime)) > 1.5 || stat.size !== Number(payload.baseSize))) {
            return rpcFailure('knowledge-base/conflict', '文档在外部被修改了，请重新打开并确认标签后再写回原文。', { mtime: stat.mtimeMs, size: stat.size });
          }
          const raw = fs.readFileSync(full, 'utf8');
          const rewritten = rewriteFrontmatterTags(raw, doc.tags);
          if (rewritten !== raw) {
            createBackup(root, rel, full);
            const tmp = full + '.kb-tmp-' + process.pid + '-' + Date.now();
            try { fs.writeFileSync(tmp, rewritten, 'utf8'); fs.renameSync(tmp, full); } catch (error) { try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ } throw error; }
          }
          const meta = readMeta(root);
          if (meta.docs && typeof meta.docs === 'object') {
            const key = Object.keys(meta.docs).find(function (k) { return k.toLowerCase() === doc.path.toLowerCase(); });
            if (key && meta.docs[key] && Object.prototype.hasOwnProperty.call(meta.docs[key], 'tags')) {
              const kept = Object.assign({}, meta.docs[key]);
              delete kept.tags;
              if (Object.keys(kept).length) meta.docs[key] = kept; else delete meta.docs[key];
              writeMeta(root, meta);
            }
          }
          const after = fs.statSync(full);
          if (rewritten !== raw) bumpRevision();
          return rpcSuccess({ path: doc.path, tags: doc.tags, tagSource: 'frontmatter', frontmatterTags: doc.tags, mtime: Math.round(after.mtimeMs), size: after.size, revision: revision });
        }
        case 'collections.list': {
          const index = getIndex();
          return rpcSuccess({ collections: listCollections(index), revision: revision });
        }
        case 'collections.save': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const index = getIndex();
          const meta = readMeta(root);
          const collections = readCollections(meta);
          const rule = normalizeCollectionInput(index, payload, meta);
          const now = nowStamp();
          const at = collections.findIndex(function (c) { return c.id === rule.id; });
          let saved;
          if (at >= 0) {
            const previous = collections[at];
            saved = Object.assign({}, rule, { pinned: previous.pinned === true, createdAt: previous.createdAt || now, updatedAt: now });
            collections[at] = saved;
          } else {
            if (collections.some(function (c) { return c.id === rule.id; })) throw new KbError('knowledge-base/exists', '分类编号已存在，请重试。');
            saved = Object.assign({}, rule, { pinned: false, createdAt: now, updatedAt: now });
            collections.push(saved);
          }
          writeMeta(root, Object.assign({}, meta, { collections: collections }));
          bumpRevision();
          return rpcSuccess({ collection: saved, collections: listCollections(getIndex()), revision: revision });
        }
        case 'collections.delete': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const id = String(payload.id || '');
          const meta = readMeta(root);
          const collections = readCollections(meta);
          if (!collections.some(function (c) { return c.id === id; })) throw new KbError('knowledge-base/not-found', '分类不存在，可能已被删除。');
          writeMeta(root, Object.assign({}, meta, { collections: collections.filter(function (c) { return c.id !== id; }) }));
          bumpRevision();
          return rpcSuccess({ id: id, revision: revision });
        }
        case 'collections.pin': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const id = String(payload.id || '');
          const meta = readMeta(root);
          const collections = readCollections(meta);
          const target = collections.find(function (c) { return c.id === id; });
          if (!target) throw new KbError('knowledge-base/not-found', '分类不存在，可能已被删除。');
          target.pinned = payload.pinned === true;
          writeMeta(root, Object.assign({}, meta, { collections: collections }));
          bumpRevision();
          return rpcSuccess({ id: id, pinned: target.pinned, collections: listCollections(getIndex()), revision: revision });
        }
        case 'collections.reorder': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          if (!Array.isArray(payload.ids)) throw new KbError('knowledge-base/bad-request', '缺少分类排序列表。');
          const ids = payload.ids.map(function (v) { return String(v); });
          const meta = readMeta(root);
          const collections = readCollections(meta);
          const known = new Set(collections.map(function (c) { return c.id; }));
          if (new Set(ids).size !== ids.length || ids.some(function (id) { return !known.has(id); })) throw new KbError('knowledge-base/bad-request', '分类排序列表已过期，请刷新后重试。');
          const ordered = ids.map(function (id) { return collections.find(function (c) { return c.id === id; }); }).concat(collections.filter(function (c) { return !ids.includes(c.id); }));
          writeMeta(root, Object.assign({}, meta, { collections: ordered }));
          bumpRevision();
          return rpcSuccess({ ids: ordered.map(function (c) { return c.id; }), revision: revision });
        }
        case 'collections.preview': {
          const index = getIndex();
          if (payload.rule == null) throw new KbError('knowledge-base/bad-request', '缺少筛选规则。');
          const rule = normalizeCollectionRule(payload.rule, index);
          const result = searchIndex(index, { rule: rule, limit: 1, offset: 0 });
          return rpcSuccess({ total: result.total });
        }
        case 'collections.export': {
          { const blocked = ensureFeature('export'); if (blocked) return blocked; }
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const index = getIndex();
          const id = String(payload.id || '');
          const collection = readCollections(readMeta(root)).find(function (c) { return c.id === id; });
          if (!collection) throw new KbError('knowledge-base/not-found', '分类不存在，可能已被删除。');
          const format = String(payload.format || 'zip').toLowerCase();
          const rule = collectionRuleOf(collection, index);
          const synonyms = readSearchSynonyms();
          const docs = index.docs.filter(function (doc) { return ruleMatchesDoc(doc, rule, synonyms); }).slice().sort(function (a, b) { return a.path.localeCompare(b.path); });
          const result = exportCollectionFile(root, index, collection, format, docs, rule);
          return rpcSuccess(Object.assign({ format: format, collectionId: id, collectionName: collection.name }, result));
        }
        case 'tags.batch': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const addRaw = Array.isArray(payload.add) ? payload.add : [];
          const removeRaw = Array.isArray(payload.remove) ? payload.remove : [];
          if (!addRaw.length && !removeRaw.length) throw new KbError('knowledge-base/bad-request', '请至少填写要添加或移除的标签。');
          const addTags = [];
          const addSeen = new Set();
          for (const raw of addRaw) {
            const name = cleanTagName(raw, '标签');
            if (addSeen.has(name.toLowerCase())) continue;
            addSeen.add(name.toLowerCase());
            addTags.push(name);
          }
          const removeSet = new Set();
          for (const raw of removeRaw) removeSet.add(cleanTagName(raw, '标签').toLowerCase());
          const index = getIndex();
          const docsByLower = new Map(index.docs.map(function (doc) { return [doc.path.toLowerCase(), doc]; }));
          const requested = Array.from(new Set((Array.isArray(payload.paths) ? payload.paths : []).map(function (v) { return String(v); })));
          if (!requested.length) throw new KbError('knowledge-base/bad-request', '请先选择文档。');
          const updated = [];
          const unchanged = [];
          const failed = [];
          const meta = readMeta(root);
          if (!meta.docs || typeof meta.docs !== 'object') meta.docs = {};
          let metaChanged = false;
          for (const rel of requested) {
            try {
              const guard = makeGuard(root);
              const guarded = guard(rel);
              const doc = docsByLower.get(guarded.rel.toLowerCase());
              if (!doc) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
              let next = doc.tags.filter(function (t) { return !removeSet.has(t.toLowerCase()); });
              for (const name of addTags) { if (!next.some(function (t) { return t.toLowerCase() === name.toLowerCase(); })) next.push(name); }
              next = normalizeTags(next);
              if (next.length > 20) throw new KbError('knowledge-base/bad-request', '单篇文档最多保留 20 个标签。');
              const same = next.length === doc.tags.length && next.every(function (t, i) { return t === doc.tags[i]; });
              if (same) { unchanged.push(doc.path); continue; }
              const key = Object.keys(meta.docs).find(function (k) { return k.toLowerCase() === doc.path.toLowerCase(); }) || doc.path;
              const entry = meta.docs[key] && typeof meta.docs[key] === 'object' ? meta.docs[key] : {};
              meta.docs[key] = Object.assign({}, entry, { tags: next });
              metaChanged = true;
              updated.push(doc.path);
            } catch (error) {
              const mapped = convertFsError(error);
              failed.push({ path: rel, code: mapped.code || 'knowledge-base/failed', message: mapped.message });
            }
          }
          if (metaChanged) { writeMeta(root, meta); bumpRevision(); }
          return rpcSuccess({ updated: updated, unchanged: unchanged, failed: failed, added: addTags, removed: Array.from(removeSet), revision: revision });
        }
        case 'tags.batchWrite': {
          if (!canWrite(root)) throw new KbError('knowledge-base/read-only', '知识库目录不可写，请检查文件夹权限或在设置中切换根目录。');
          const requested = Array.from(new Set((Array.isArray(payload.paths) ? payload.paths : []).map(function (v) { return String(v); })));
          if (!requested.length) throw new KbError('knowledge-base/bad-request', '请先选择文档。');
          const bases = payload.bases && typeof payload.bases === 'object' ? payload.bases : {};
          const index = getIndex();
          const docsByLower = new Map(index.docs.map(function (doc) { return [doc.path.toLowerCase(), doc]; }));
          const meta = readMeta(root);
          const written = [];
          const unchanged = [];
          const skipped = [];
          const failed = [];
          let metaChanged = false;
          for (const rel of requested) {
            try {
              const guard = makeGuard(root);
              const guarded = guard(rel);
              const doc = docsByLower.get(guarded.rel.toLowerCase());
              if (!doc) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
              if (doc.kind !== 'markdown') { skipped.push({ path: doc.path, reason: 'not-markdown', message: '仅 Markdown 文档支持写回原文。' }); continue; }
              if (doc.tagSource !== 'meta') { skipped.push({ path: doc.path, reason: 'not-meta', message: '标签已经在原文里了，无需写回。' }); continue; }
              if (doc.size > EDITABLE_LIMIT) { skipped.push({ path: doc.path, reason: 'too-large', message: '文档超过 2 MB，未写回。' }); continue; }
              const base = bases[doc.path] || bases[rel];
              if (base && ((typeof base.mtime === 'number' && Math.abs(doc._mtimeMs - base.mtime) > 1.5) || (typeof base.size === 'number' && doc.size !== base.size))) {
                failed.push({ path: doc.path, code: 'knowledge-base/conflict', message: '文档在外部被修改了，请刷新后再写回。' }); continue;
              }
              const raw = fs.readFileSync(guarded.full, 'utf8');
              const rewritten = rewriteFrontmatterTags(raw, doc.tags);
              if (rewritten !== raw) {
                createBackup(root, doc.path, guarded.full);
                const tmp = guarded.full + '.kb-tmp-' + process.pid + '-' + Date.now();
                try { fs.writeFileSync(tmp, rewritten, 'utf8'); fs.renameSync(tmp, guarded.full); } catch (error) { try { fs.unlinkSync(tmp); } catch (_e) { /* ignore */ } throw error; }
                written.push(doc.path);
              } else unchanged.push(doc.path);
              if (meta.docs && typeof meta.docs === 'object') {
                const key = Object.keys(meta.docs).find(function (k) { return k.toLowerCase() === doc.path.toLowerCase(); });
                if (key && meta.docs[key] && meta.docs[key].tags !== undefined) {
                  const kept = Object.assign({}, meta.docs[key]);
                  delete kept.tags;
                  if (Object.keys(kept).length) meta.docs[key] = kept; else delete meta.docs[key];
                  metaChanged = true;
                }
              }
            } catch (error) {
              const mapped = convertFsError(error);
              failed.push({ path: rel, code: mapped.code || 'knowledge-base/failed', message: mapped.message });
            }
          }
          if (metaChanged) writeMeta(root, meta);
          if (metaChanged || written.length) bumpRevision();
          return rpcSuccess({ written: written, unchanged: unchanged, skipped: skipped, failed: failed, revision: revision });
        }
        case 'doc.export': {
          { const blocked = ensureFeature('export'); if (blocked) return blocked; }
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const index = getIndex();
          const doc = index.byLower.get(rel.toLowerCase());
          if (!doc) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          const format = String(payload.format || '').toLowerCase();
          if ((doc.kind !== 'markdown' && doc.kind !== 'text' && doc.kind !== 'code') || doc.size > EDITABLE_LIMIT) {
            throw new KbError('knowledge-base/unsupported', '这种文档不支持面板内导出，请用外部程序打开。');
          }
          let stat;
          try { stat = fs.statSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文件不存在，可能已被移动或删除。'); }
          if (!stat.isFile()) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          const out = exportDocumentFile(root, doc, format, payload.content);
          return rpcSuccess({ path: out.path, absolutePath: out.absolutePath, bytes: out.bytes, format: out.format });
        }
        case 'doc.openExternal': {
          { const blocked = ensureFeature('openExternal'); if (blocked) return blocked; }
          const guard = makeGuard(root);
          const { rel, full } = guard(payload.path);
          const index = getIndex();
          const doc = index.byLower.get(rel.toLowerCase());
          if (!doc) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          let stat;
          try { stat = fs.statSync(full); } catch (_e) { throw new KbError('knowledge-base/not-found', '文件不存在，可能已被移动或删除。'); }
          if (!stat.isFile()) throw new KbError('knowledge-base/not-found', '文档不存在，可能已被移动或删除。');
          const launched = await launchExternal(full);
          return rpcSuccess({ path: rel, opened: true, command: launched.command, dryRun: launched.dryRun });
        }
        case 'root.set': {
          const requested = String(payload.root || '').trim();
          if (!requested) throw new KbError('knowledge-base/bad-root', '请输入知识库根目录的绝对路径。');
          if (!path.isAbsolute(requested)) throw new KbError('knowledge-base/bad-root', '根目录必须是绝对路径，例如 D:\\我的知识库。');
          const next = existingRoot(requested);
          if (!next) throw new KbError('knowledge-base/bad-root', '该路径不存在或不是文件夹，请检查后重试。');
          const asLibrary = payload.asLibrary === true;
          if (asLibrary && path.resolve(next).toLowerCase() === path.resolve(DEMO_ROOT).toLowerCase()) {
            throw new KbError('knowledge-base/bad-root', '内置示例库不能设为实际知识库，请选择其他文件夹。');
          }
          let persisted = true;
          let saveError = '';
          try {
            writeSettings(asLibrary ? { root: next, libraryRoot: next } : { root: next });
          } catch (error) { persisted = false; saveError = error && error.message ? error.message : String(error); }
          root = next;
          closeSearchStore();
          bumpRevision();
          armWatcher();
          return rpcSuccess(Object.assign(buildStatus(root, getIndex()), { persisted: persisted, saveError: saveError }));
        }
        default:
          return rpcFailure('knowledge-base/not-found', '未知的知识库操作：' + String(endpoint));
      }
    } catch (error) {
      const mapped = convertFsError(error);
      const isFs = error && error.code && error.code !== 'knowledge-base';
      return rpcFailure(mapped.code || 'knowledge-base/failed', mapped.message, mapped.details || (isFs ? { osCode: error.code } : {}));
    }
  }

  ctx.effect(function () {
    const dispose = ctx.connection.rpc.handle(CHANNEL, handle);
    return function () {
      disposed = true;
      if (watchTimer) { clearTimeout(watchTimer); watchTimer = null; }
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (watcher) { try { watcher.close(); } catch (_e) { /* already closed */ } watcher = null; }
      closeSearchStore();
      try {
        const result = dispose && dispose();
        if (result && typeof result.catch === 'function') result.catch(function () {});
      } catch (_e) { /* best effort */ }
    };
  }, 'knowledge-base rpc');
}
