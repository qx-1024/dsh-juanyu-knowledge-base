import React, { useEffect, useMemo, useRef } from 'react';
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import hljs from 'highlight.js/lib/common';
import DOMPurify from 'dompurify';
import mermaid from 'mermaid';
import { rpc, resolveRelative, escapeHtml } from './util.js';

function escapeAttr(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function wikiLinks(md) {
  md.inline.ruler.before('link', 'kb_wikilink', function (state, silent) {
    const src = state.src;
    const pos = state.pos;
    if (src.charCodeAt(pos) !== 0x5b || src.charCodeAt(pos + 1) !== 0x5b) return false;
    const end = src.indexOf(']]', pos + 2);
    if (end < 0) return false;
    const inner = src.slice(pos + 2, end);
    if (!inner || inner.includes('\n')) return false;
    const m = inner.match(/^([^|\]]+)(?:\|([^\]]+))?$/);
    if (!m) return false;
    if (!silent) {
      const token = state.push('kb_wikilink', 'a', 0);
      token.meta = { raw: m[1].trim(), alias: (m[2] || '').trim() };
    }
    state.pos = end + 2;
    return true;
  });
  md.renderer.rules.kb_wikilink = function (tokens, idx) {
    const meta = tokens[idx].meta;
    const label = meta.alias || meta.raw.replace(/#.*$/, '');
    const ghostClass = ' kb-wikilink-ghost';
    return '<a href="#" class="kb-wikilink' + ghostClass + '" data-kb-wiki="' + escapeAttr(meta.raw) + '">' + escapeHtml(label) + '</a>';
  };
}

const md = new MarkdownIt({ html: true, linkify: true, breaks: false, typographer: false });
md.use(taskLists, { enabled: true, label: true, labelAfter: false });
wikiLinks(md);

md.renderer.rules.fence = function (tokens, idx) {
  const token = tokens[idx];
  const info = String(token.info || '').trim().split(/\s+/)[0] || '';
  const code = token.content || '';
  if (info.toLowerCase() === 'mermaid') {
    return '<div class="kb-mermaid"><div class="kb-mermaid-loading">正在绘制图表…</div><pre class="kb-mermaid-src" hidden>' + escapeHtml(code) + '</pre></div>';
  }
  let highlighted;
  let langLabel = info || 'text';
  try {
    if (info && hljs.getLanguage(info)) {
      highlighted = hljs.highlight(code, { language: info, ignoreIllegals: true }).value;
    } else if (code.length <= 12000) {
      const auto = hljs.highlightAuto(code);
      highlighted = auto.value;
      if (!info && auto.language) langLabel = auto.language;
    } else {
      highlighted = escapeHtml(code);
    }
  } catch (_e) {
    highlighted = escapeHtml(code);
  }
  return '<div class="kb-codeblock"><div class="kb-codebar"><span class="kb-codelang">' + escapeHtml(langLabel) + '</span><button type="button" class="kb-copy" data-kb-copy="1">复制</button></div><pre class="kb-code"><code class="hljs">' + highlighted + '</code></pre></div>';
};

export function renderMarkdown(source) {
  try {
    let text = String(source || '').replace(/^\uFEFF/, '');
    // YAML frontmatter is metadata, not reading content: keep it in the
    // editable source but hide it from the rendered view.
    text = text.replace(/^---\r?\n(?:[\s\S]*?\r?\n)?---(?:\r?\n|$)/, '');
    const raw = md.render(text);
    return DOMPurify.sanitize(raw, { ADD_ATTR: ['target'] });
  } catch (err) {
    return '<div class="kb-render-error">Markdown 渲染失败：' + escapeHtml(err && err.message ? err.message : String(err)) + '</div>';
  }
}

let mermaidReady = false;
let mermaidSeq = 0;

async function renderMermaidBlock(el) {
  const srcEl = el.querySelector('.kb-mermaid-src');
  const src = srcEl ? srcEl.textContent || '' : '';
  if (!src.trim()) {
    el.innerHTML = '<div class="kb-mermaid-error">Mermaid 代码块为空。</div>';
    return;
  }
  const id = 'kb-mermaid-' + Date.now().toString(36) + '-' + (++mermaidSeq);
  try {
    if (!mermaidReady) {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif',
        themeVariables: {
          primaryColor: '#FBF4E7', primaryTextColor: '#2C2A26', primaryBorderColor: '#C2603C',
          lineColor: '#8C7A5E', secondaryColor: '#EEF2EA', tertiaryColor: '#F7F1E6',
          clusterBkg: '#F3EDE0', clusterBorder: '#D8CCB6', fontSize: '14px',
        },
        flowchart: { useMaxWidth: true, htmlLabels: true, curve: 'basis', padding: 14 },
      });
      mermaidReady = true;
    }
    const out = await mermaid.render(id, src);
    if (!el.isConnected) return;
    el.innerHTML = typeof out === 'string' ? out : out.svg;
    el.classList.add('kb-mermaid-done');
    if (out && typeof out.bindFunctions === 'function') {
      try { out.bindFunctions(el); } catch (_e) { /* non-fatal */ }
    }
  } catch (err) {
    if (!el.isConnected) return;
    el.classList.remove('kb-mermaid-done');
    el.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'kb-mermaid-error';
    const title = document.createElement('div');
    title.className = 'kb-mermaid-err-title';
    title.textContent = 'Mermaid 图表渲染失败';
    const msg = document.createElement('pre');
    msg.className = 'kb-mermaid-err-msg';
    msg.textContent = err && err.message ? String(err.message) : String(err);
    const original = document.createElement('pre');
    original.className = 'kb-mermaid-err-src';
    original.textContent = src;
    box.appendChild(title);
    box.appendChild(msg);
    box.appendChild(original);
    el.appendChild(box);
  }
}

const assetCache = new Map();
const assetPending = new Map();

function loadAsset(ctx, rel) {
  if (assetCache.has(rel)) return Promise.resolve(assetCache.get(rel));
  if (assetPending.has(rel)) return assetPending.get(rel);
  const promise = rpc(ctx, 'doc.bytes', { path: rel }).then(function (res) {
    const url = 'data:' + res.mime + ';base64,' + res.base64;
    assetCache.set(rel, url);
    assetPending.delete(rel);
    return url;
  }).catch(function (err) {
    assetPending.delete(rel);
    throw err;
  });
  assetPending.set(rel, promise);
  return promise;
}

export function clearAssetCache() {
  assetCache.clear();
  assetPending.clear();
}

async function enhance(root, ctx, detail) {
  const images = Array.from(root.querySelectorAll('img'));
  images.forEach(function (img) {
    const src = img.getAttribute('src') || '';
    if (!src) return;
    if (/^(https?:)?\/\//i.test(src) || /^data:/i.test(src)) {
      img.setAttribute('loading', 'lazy');
      img.classList.add('kb-img');
      return;
    }
    const rel = resolveRelative(detail.path, src);
    if (!rel) {
      img.removeAttribute('src');
      img.classList.add('kb-img-broken');
      img.setAttribute('alt', '无法加载本地图片：' + src);
      return;
    }
    img.removeAttribute('src');
    img.classList.add('kb-img', 'kb-img-pending');
    img.setAttribute('alt', img.getAttribute('alt') || rel);
    img.setAttribute('data-kb-image', rel);
    loadAsset(ctx, rel).then(function (url) {
      if (!img.isConnected) return;
      img.src = url;
      img.classList.remove('kb-img-pending');
      img.classList.add('kb-img-ready');
    }).catch(function () {
      if (!img.isConnected) return;
      img.classList.remove('kb-img-pending');
      img.classList.add('kb-img-broken');
      img.setAttribute('alt', '图片无法加载：' + rel);
    });
  });

  const anchors = Array.from(root.querySelectorAll('a'));
  anchors.forEach(function (a) {
    if (a.classList.contains('kb-wikilink')) return;
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#')) return;
    if (/^(https?:|mailto:)/i.test(href)) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      return;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return;
    a.classList.add('kb-mdlink');
    a.setAttribute('data-kb-href', href);
    a.setAttribute('href', '#');
  });

  const linkMap = new Map((detail.links || []).filter(function (l) { return l.wiki; }).map(function (l) { return [l.raw, l]; }));
  root.querySelectorAll('a.kb-wikilink').forEach(function (a) {
    const info = linkMap.get(a.getAttribute('data-kb-wiki') || '');
    if (info && info.path) a.classList.remove('kb-wikilink-ghost');
    if (!info || !info.path) a.setAttribute('title', '尚未创建的笔记：点击查看提示');
  });

  const blocks = Array.from(root.querySelectorAll('.kb-mermaid'));
  for (const block of blocks) {
    if (!block.isConnected) break;
    await renderMermaidBlock(block);
  }
}

export function MarkdownView({ ctx, detail, content, onOpenWiki, onOpenLink }) {
  const ref = useRef(null);
  const html = useMemo(function () { return renderMarkdown(content); }, [content]);

  useEffect(function () {
    const root = ref.current;
    if (!root) return undefined;
    let cancelled = false;
    root.classList.remove('kb-enhanced');
    const run = async function () {
      await Promise.resolve();
      if (cancelled || !root.isConnected) return;
      await enhance(root, ctx, detail);
      if (!cancelled) root.classList.add('kb-enhanced');
    };
    run();
    return function () { cancelled = true; };
  }, [html, detail.path, ctx]);

  function handleClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const copyBtn = target.closest('[data-kb-copy]');
    if (copyBtn) {
      const block = copyBtn.closest('.kb-codeblock');
      const codeEl = block ? block.querySelector('code') : null;
      if (codeEl) {
        const text = codeEl.textContent || '';
        const done = function () {
          copyBtn.textContent = '已复制';
          copyBtn.classList.add('kb-copied');
          setTimeout(function () { if (copyBtn.isConnected) { copyBtn.textContent = '复制'; copyBtn.classList.remove('kb-copied'); } }, 1400);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
        } else { fallbackCopy(text); done(); }
      }
      return;
    }
    const wiki = target.closest('a.kb-wikilink');
    if (wiki) {
      event.preventDefault();
      if (onOpenWiki) onOpenWiki(wiki.getAttribute('data-kb-wiki') || '', wiki.getAttribute('data-kb-explicit') || '');
      return;
    }
    const link = target.closest('a.kb-mdlink');
    if (link) {
      event.preventDefault();
      if (onOpenLink) onOpenLink(link.getAttribute('data-kb-href') || '');
    }
  }

  return <div ref={ref} className="kb-markdown" onClick={handleClick} dangerouslySetInnerHTML={{ __html: html }} />;
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  } catch (_e) { /* ignore */ }
}

export function normalizeLang(ext) {
  const e = String(ext || '').toLowerCase().replace(/^\./, '');
  const map = { js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', py: 'python', rb: 'ruby', sh: 'bash', bash: 'bash', zsh: 'bash', ps1: 'powershell', yml: 'yaml', toml: 'ini', md: 'markdown', html: 'html', htm: 'html', jsonc: 'json', rs: 'rust', kt: 'kotlin', cs: 'csharp', cpp: 'cpp', hpp: 'cpp', c: 'c', h: 'c', sql: 'sql', vue: 'html', svelte: 'html' };
  return map[e] || e || 'text';
}

export function CodePreview({ text, lang, plain }) {
  const result = useMemo(function () {
    const source = String(text || '');
    if (plain || !lang || !hljs.getLanguage(lang)) return { html: escapeHtml(source), label: lang || 'text' };
    try {
      return { html: hljs.highlight(source, { language: lang, ignoreIllegals: true }).value, label: lang };
    } catch (_e) {
      return { html: escapeHtml(source), label: lang };
    }
  }, [text, lang, plain]);
  return (
    <div className="kb-codeblock kb-codeblock-standalone">
      <div className="kb-codebar"><span className="kb-codelang">{result.label}</span><span className="kb-codelines">{String(text || '').split('\n').length} 行</span></div>
      <pre className="kb-code"><code className="hljs" dangerouslySetInnerHTML={{ __html: result.html }} /></pre>
    </div>
  );
}
