import { rpc, base64ToBytes } from './util.js';
import { parseOfficeBytes } from './office-view.jsx';
import { extractPdfFullText } from './pdf-view.jsx';
import { AI_TEXT_LIMIT, aiFormatLabel, codePointLength } from './ai-prompt.js';

const AI_CHUNK_SIZE = 128 * 1024;
const MAX_CHUNKS = 64;
const SELECTABLE_SELECTOR = '.kb-docbody, .kb-editor-pane, .kb-split-preview .kb-markdown';

export function isAiDocumentSupported(detail) {
  if (!detail) return false;
  return ['markdown', 'text', 'code', 'pdf', 'office'].includes(detail.kind);
}

export function aiDocBrief(detail) {
  return {
    path: detail.path || '',
    name: detail.name || '',
    title: detail.title || detail.name || detail.path || '',
    kind: detail.kind || '',
    ext: detail.ext || '',
  };
}

export function selectionFormatLabel(detail, selection) {
  const raw = aiFormatLabel(detail, 'selection');
  if (!selection) return raw;
  const fromEditor = selection.source === 'editor';
  if (!fromEditor) {
    if (detail.kind === 'markdown') return 'Markdown 渲染文本';
    return raw;
  }
  if (detail.kind === 'markdown') return 'Markdown 源码选区';
  if (detail.kind === 'text') return '纯文本源码';
  if (detail.kind === 'code' && (detail.ext === 'html' || detail.ext === 'htm')) return 'HTML 源码选区';
  if (detail.kind === 'code') return (String(detail.ext || '').toUpperCase() || '代码') + ' 源码';
  return raw;
}

/**
 * 读取浏览器中位于文档正文/编辑器里的非空选区。
 * 侧栏、弹窗、搜索框、图片说明或 iframe 里的选区不会触发。
 */
export function captureAiSelection(root) {
  if (typeof window === 'undefined' || !root) return null;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
  const text = String(sel.toString() || '').replace(/\r\n?/g, '\n').trim();
  if (!text) return null;
  const range = sel.getRangeAt(0);
  const startNode = range.startContainer;
  const startEl = startNode && startNode.nodeType === 1 ? startNode : (startNode && startNode.parentElement);
  if (!startEl || !root.contains(startEl)) return null;
  const box = startEl.closest(SELECTABLE_SELECTOR);
  if (!box || !root.contains(box)) return null;
  if (startEl.closest('.kb-ai-bar, .kb-overlay')) return null;
  let rect = null;
  const rects = range.getClientRects ? range.getClientRects() : [];
  for (const r of Array.from(rects || [])) {
    if (r && r.width > 0 && r.height > 0) { rect = r; break; }
  }
  if (!rect) { const b = range.getBoundingClientRect(); if (b && (b.width > 0 || b.height > 0)) rect = b; }
  if (!rect) return null;
  return {
    text: text,
    rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height },
    source: box.classList.contains('kb-editor-pane') ? 'editor' : 'rendered',
  };
}

async function readTextPrefix(ctx, docPath, limit) {
  let offset = 0;
  let text = '';
  let eof = false;
  let total = 0;
  let guard = 0;
  while (!eof && codePointLength(text) < limit && guard < MAX_CHUNKS) {
    const res = await rpc(ctx, 'doc.chunk', { path: docPath, offset: offset, limit: AI_CHUNK_SIZE });
    let part = String(res && res.text != null ? res.text : '');
    if (offset === 0) part = part.replace(/^\uFEFF/, '');
    text += part;
    total = Number(res && res.total) || 0;
    const next = Number(res && res.next);
    eof = !!(res && res.eof) || !(next > offset);
    if (next > offset) offset = next;
    guard += 1;
    if (!part && !eof) break;
  }
  const chars = Array.from(text);
  const partial = !eof;
  return { text: chars.slice(0, limit).join(''), partial: partial, totalBytes: total };
}

/**
 * 提取可供 AI 分析的整篇文档文字；大文本只读取开头 AI_TEXT_LIMIT 字。
 */
export async function extractWholeDocument(ctx, detail, options) {
  const opts = options || {};
  if (!detail) throw new Error('当前没有打开的文档。');
  const kind = detail.kind;
  const ext = String(detail.ext || '').toLowerCase();
  if (kind === 'image') throw new Error('图片文件不含可分析的文本内容。');
  if (kind === 'markdown' || kind === 'text' || kind === 'code') {
    let text = '';
    let partial = false;
    if (opts.editing && opts.editorText != null) {
      text = String(opts.editorText);
    } else if (detail.tooLarge) {
      const prefix = await readTextPrefix(ctx, detail.path, AI_TEXT_LIMIT);
      text = prefix.text;
      partial = prefix.partial;
    } else {
      text = String(detail.content == null ? '' : detail.content);
    }
    if (!text.trim()) throw new Error('这份文档没有可用于分析的文本内容。');
    return { text: text, partial: partial, formatLabel: aiFormatLabel(detail, 'document') };
  }
  if (kind === 'pdf' || kind === 'office') {
    const bytes = await rpc(ctx, 'doc.bytes', { path: detail.path });
    const data = base64ToBytes(bytes.base64);
    if (kind === 'pdf') {
      let text = '';
      try { text = await extractPdfFullText(data); } catch (err) { throw new Error('无法读取这份 PDF 的文字：' + ((err && err.message) || String(err))); }
      if (!text.trim()) throw new Error('这份 PDF 没有可提取的文字，可能是扫描件或纯图片。可以改用外部程序打开。');
      return { text: text, partial: false, formatLabel: 'PDF 提取文字' };
    }
    let parsed;
    try { parsed = parseOfficeBytes(data, ext); } catch (err) { throw new Error('无法读取这份 Office 文档的文字：' + ((err && err.message) || String(err))); }
    const officeText = String(parsed && parsed.text != null ? parsed.text : '');
    if (!officeText.trim()) throw new Error('没有从这份 Office 文档中提取到可分析的文本内容。');
    return { text: officeText, partial: false, formatLabel: ext.toUpperCase() + ' 提取文字' };
  }
  throw new Error('这种文件格式暂不支持 AI 分析。');
}
