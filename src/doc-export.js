import DOMPurify from 'dompurify';
import { escapeHtml, formatDate } from './util.js';

/* ---------------------------------------------------------- 单文档导出/打印 ---- */
// 这个模块只生成自包含 HTML 与纯文本；真正的保存由 Host 的 doc.export 完成，
// 打印则写入隐藏 iframe，只输出文档内容，不会把整个工作台界面打印出来。

const EXPORT_CSS = `
@page{size:A4;margin:16mm 15mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff;color:#24231f}
body{font:15px/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.kb-export-sheet{max-width:860px;margin:0 auto;padding:42px 46px 64px}
.kb-export-head{border-bottom:1px solid #e4ded4;margin:0 0 28px;padding:0 0 18px}
.kb-export-head h1{font:600 30px/1.3 "Songti SC","Noto Serif CJK SC",Georgia,serif;letter-spacing:.01em;margin:0 0 8px;color:#1f1e1b}
.kb-export-head p{color:#8c8477;font-size:12px;letter-spacing:.03em;margin:0}
.kb-export-wikilink,.kb-export-link{color:#6f5939;border-bottom:1px dotted #bba88b;text-decoration:none}
.kb-markdown{font-size:15px;line-height:1.82;color:#2b2925;word-break:break-word}
.kb-markdown h1,.kb-markdown h2,.kb-markdown h3,.kb-markdown h4{font-family:"Songti SC","Noto Serif CJK SC",Georgia,serif;color:#1f1e1b;line-height:1.35;margin:1.55em 0 .65em;font-weight:650}
.kb-markdown h1{font-size:1.85em;border-bottom:2px solid #e9e3d9;padding-bottom:.3em}
.kb-markdown h2{font-size:1.45em;border-bottom:1px solid #ece7de;padding-bottom:.24em}
.kb-markdown h3{font-size:1.18em}
.kb-markdown p{margin:.78em 0}
.kb-markdown a{color:#7c5c2e;text-decoration:underline;text-underline-offset:3px}
.kb-markdown strong{color:#1f1e1b}
.kb-markdown blockquote{border-left:3px solid #c9ac7b;background:#faf7f0;color:#5e574c;margin:1em 0;padding:9px 16px;border-radius:0 8px 8px 0}
.kb-markdown blockquote p{margin:.3em 0}
.kb-markdown ul,.kb-markdown ol{padding-left:1.6em;margin:.7em 0}
.kb-markdown li{margin:.25em 0}
.kb-markdown table{border-collapse:collapse;width:100%;margin:1em 0;font-size:.92em}
.kb-markdown th,.kb-markdown td{border:1px solid #ded6c9;padding:7px 11px;text-align:left;vertical-align:top}
.kb-markdown th{background:#f6f1e8;font-weight:650}
.kb-markdown tr:nth-child(even) td{background:#fcfaf6}
.kb-markdown code{font-family:"Cascadia Code","JetBrains Mono",Consolas,monospace;font-size:.88em;background:#f3efe7;border:1px solid #e8e1d5;border-radius:5px;padding:1px 5px;overflow-wrap:anywhere}
.kb-markdown pre,.kb-export-code{background:#f8f6f1!important;border:1px solid #e7e1d6;border-radius:10px;padding:14px 16px;overflow:auto;white-space:pre-wrap;word-break:break-word;font:12.5px/1.65 "Cascadia Code","JetBrains Mono",Consolas,monospace;color:#2c2a26}
.kb-markdown pre code,.kb-export-code code{background:none;border:0;padding:0;font-size:inherit;color:inherit}
.kb-kb-codeblock,.kb-codeblock{margin:1em 0}
.kb-codebar{display:none!important}
.kb-markdown img{max-width:100%;height:auto;border-radius:8px}
.kb-mermaid{margin:1em 0;text-align:center}
.kb-mermaid svg{max-width:100%;height:auto}
.kb-export-figure{margin:0;text-align:center}
.kb-export-figure img{max-width:100%;max-height:240mm;height:auto;border-radius:6px;object-fit:contain}
.kb-export-empty{color:#8c8477;font-style:italic}
.kb-markdown hr{border:0;border-top:1px solid #e4ded4;margin:1.6em 0}
@media print{.kb-export-sheet{max-width:none;padding:0}.kb-markdown pre,.kb-export-code{overflow:visible}.kb-markdown a{color:inherit}}
`;

export function canExportDoc(detail) {
  return !!(detail && !detail.tooLarge && (detail.kind === 'markdown' || detail.kind === 'text' || detail.kind === 'code'));
}

export function canPrintDoc(detail) {
  return !!(detail && !detail.tooLarge && (detail.kind === 'markdown' || detail.kind === 'text' || detail.kind === 'code' || detail.kind === 'image'));
}

export function exportKindLabel(detail) {
  if (!detail) return '文档';
  if (detail.kind === 'markdown') return 'Markdown';
  if (detail.kind === 'text') return '文本';
  if (detail.kind === 'code') return String(detail.ext || 'code').toUpperCase() + ' 代码';
  if (detail.kind === 'image') return '图片';
  if (detail.kind === 'pdf') return 'PDF';
  if (detail.kind === 'office') return String(detail.ext || 'Office').toUpperCase();
  return detail.kind || '文档';
}

export function markdownPreviewRoot(paperEl) {
  if (!paperEl) return null;
  return paperEl.querySelector('.kb-markdown');
}

function markdownDomClone(root) {
  const clone = root.cloneNode(true);
  clone.querySelectorAll('[data-kb-copy],.kb-copy').forEach(function (node) { node.remove(); });
  clone.querySelectorAll('a.kb-wikilink, a.kb-mdlink').forEach(function (link) {
    const span = document.createElement('span');
    span.className = link.classList.contains('kb-wikilink') ? 'kb-export-wikilink' : 'kb-export-link';
    span.textContent = link.textContent || '';
    const hint = link.getAttribute('data-kb-wiki') || link.getAttribute('data-kb-href');
    if (hint) span.setAttribute('title', hint);
    link.replaceWith(span);
  });
  clone.querySelectorAll('.kb-img-pending').forEach(function (img) {
    if (!img.getAttribute('src')) img.setAttribute('alt', img.getAttribute('alt') || '图片尚未加载完成');
  });
  return clone;
}

function sanitizeExportedHtml(html) {
  return DOMPurify.sanitize(String(html || ''), {
    USE_PROFILES: { html: true, svg: true, svgFilters: true },
    ADD_TAGS: ['style'],
    ADD_ATTR: ['target', 'rel'],
    FORBID_TAGS: ['script', 'iframe', 'frame', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });
}

function wrapExportHtml(detail, inner, opts) {
  const title = (detail && (detail.title || detail.name)) || '未命名文档';
  const meta = [exportKindLabel(detail)];
  const date = formatDate(detail && detail.mtime);
  if (date && date !== '—') meta.push(date);
  meta.push(opts && opts.meta ? opts.meta : '由知识库导出');
  return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeHtml(title) + '</title><style>' + EXPORT_CSS + '</style></head><body><main class="kb-export-sheet"><header class="kb-export-head"><h1>' + escapeHtml(title) + '</h1><p>' + escapeHtml(meta.join(' · ')) + '</p></header>' + inner + '</main></body></html>';
}

export function buildMarkdownHtml(detail, previewRoot) {
  if (!previewRoot) throw new Error('预览还没有准备好，请稍后再试。');
  if (!previewRoot.classList.contains('kb-enhanced')) throw new Error('预览仍在加载图片或图表，请稍后再试。');
  const clone = markdownDomClone(previewRoot);
  const inner = sanitizeExportedHtml(clone.innerHTML);
  return wrapExportHtml(detail, '<article class="kb-markdown">' + inner + '</article>');
}

export function buildTextHtml(detail, content) {
  const body = String(content == null ? '' : content);
  const inner = body ? '<pre class="kb-export-code"><code>' + escapeHtml(body) + '</code></pre>' : '<p class="kb-export-empty">（空文档）</p>';
  return wrapExportHtml(detail, inner);
}

export function buildImageHtml(detail, dataUrl) {
  const inner = '<figure class="kb-export-figure"><img src="' + escapeHtml(dataUrl) + '" alt="' + escapeHtml((detail && (detail.title || detail.name)) || '图片') + '"></figure>';
  return wrapExportHtml(detail, inner, { meta: '由知识库导出 · 图片' });
}

export function markdownPlainText(previewRoot) {
  if (!previewRoot) throw new Error('预览还没有准备好，请稍后再试。');
  const clone = previewRoot.cloneNode(true);
  clone.querySelectorAll('[data-kb-copy],.kb-copy,.kb-codebar').forEach(function (node) { node.remove(); });
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;width:760px;opacity:0;pointer-events:none';
  host.appendChild(clone);
  document.body.appendChild(host);
  let text = '';
  try { text = clone.innerText || clone.textContent || ''; } finally { host.remove(); }
  return text.replace(/[ \t]+$/gm, '').replace(/\n{4,}/g, '\n\n\n').replace(/^\s+\n/gm, '').trimEnd() + '\n';
}

export function docExportContent(detail, format, opts) {
  const options = opts || {};
  if (!canExportDoc(detail)) throw new Error('这种文档不支持文本导出，请用外部程序打开。');
  if (format === 'md') {
    if (detail.kind !== 'markdown') throw new Error('只有 Markdown 文档可以导出为 .md 文件。');
    return String(detail.content == null ? '' : detail.content);
  }
  if (format === 'txt') {
    if (detail.kind === 'markdown') return markdownPlainText(options.previewRoot);
    return String(detail.content == null ? '' : detail.content);
  }
  if (format === 'html') {
    if (detail.kind === 'markdown') return buildMarkdownHtml(detail, options.previewRoot);
    return buildTextHtml(detail, detail.content);
  }
  throw new Error('不支持的导出格式。');
}

export function printHtmlDocument(html) {
  return new Promise(function (resolve, reject) {
    let iframe;
    try { iframe = document.createElement('iframe'); } catch (error) { reject(error); return; }
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    let cleaned = false;
    let timer = 0;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (timer) clearTimeout(timer);
      try { iframe.remove(); } catch (_e) { /* ignore */ }
      resolve(true);
    }
    timer = setTimeout(cleanup, 120000);
    iframe.onload = function () {
      const win = iframe.contentWindow;
      if (!win) { cleanup(); return; }
      try {
        win.addEventListener('afterprint', cleanup, { once: true });
        setTimeout(function () {
          if (cleaned) return;
          try { win.focus(); win.print(); } catch (error) { cleanup(); reject(error); }
        }, 80);
      } catch (error) { cleanup(); reject(error); }
    };
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}
