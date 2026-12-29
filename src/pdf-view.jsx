import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs';
import { rpc, base64ToBytes, highlightParts } from './util.js';
import { Icon } from './icons.jsx';

void pdfjsWorker;

function extractPageText(content) {
  const items = (content && content.items) || [];
  let out = '';
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    out += item.str;
    if (item.hasEOL) out += '\n';
  }
  return out.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// 供 AI 分析整篇文档：逐页提取文字层并释放 PDF 文档。扫描件通常返回空字符串。
export async function extractPdfFullText(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data, isEvalSupported: false, useSystemFonts: true });
  let pdf;
  try { pdf = await loadingTask.promise; } catch (err) { try { await loadingTask.destroy(); } catch (_e) { /* ignore */ } throw err; }
  try {
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      try {
        const page = await pdf.getPage(n);
        const content = await page.getTextContent();
        pages.push(extractPageText(content));
      } catch (_err) { pages.push(''); }
    }
    return pages.join('\n\n').trim();
  } finally {
    try { await pdf.destroy(); } catch (_e) { /* ignore */ }
  }
}

export function PdfView({ ctx, detail }) {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ phase: 'loading', pdf: null, numPages: 0, error: null });
  const [zoom, setZoom] = useState(1);
  const [textPages, setTextPages] = useState([]);
  const [textPhase, setTextPhase] = useState('idle');
  const [showText, setShowText] = useState(false);
  const [query, setQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef(null);
  const pageRefs = useRef({});
  const baseWidthRef = useRef(0);

  useEffect(function () {
    let alive = true;
    let loadingTask = null;
    let pdf = null;
    setState({ phase: 'loading', pdf: null, numPages: 0, error: null });
    setTextPages([]);
    setTextPhase('idle');
    setQuery('');
    if (wrapRef.current) wrapRef.current.innerHTML = '';
    baseWidthRef.current = 0;

    (async function () {
      try {
        const bytes = await rpc(ctx, 'doc.bytes', { path: detail.path });
        if (!alive) return;
        const data = base64ToBytes(bytes.base64);
        loadingTask = pdfjsLib.getDocument({ data, isEvalSupported: false, useSystemFonts: true });
        pdf = await loadingTask.promise;
        if (!alive) { try { await pdf.destroy(); } catch (_e) { /* ignore */ } return; }
        setState({ phase: 'ready', pdf, numPages: pdf.numPages, error: null });
      } catch (err) {
        if (!alive) return;
        setState({ phase: 'error', pdf: null, numPages: 0, error: (err && err.message) || String(err) });
      }
    })();

    return function () {
      alive = false;
      try { if (loadingTask) loadingTask.destroy(); } catch (_e) { /* ignore */ }
      try { if (pdf) pdf.destroy(); } catch (_e) { /* ignore */ }
    };
  }, [ctx, detail.path, reloadKey]);

  // 提取每页文字，供内文搜索、定位与复制使用（扫描件可能为空）。
  useEffect(function () {
    if (state.phase !== 'ready' || !state.pdf) return undefined;
    let cancelled = false;
    const pdf = state.pdf;
    setTextPhase('extracting');
    (async function () {
      const pages = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        if (cancelled) return;
        try {
          const page = await pdf.getPage(n);
          if (cancelled) return;
          const content = await page.getTextContent();
          pages.push(extractPageText(content));
        } catch (_e) {
          pages.push('');
        }
      }
      if (cancelled) return;
      setTextPages(pages);
      setTextPhase('ready');
    })();
    return function () { cancelled = true; };
  }, [state.phase, state.pdf]);

  useEffect(function () {
    if (state.phase !== 'ready' || !state.pdf) return undefined;
    let cancelled = false;
    const tasks = [];
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    wrap.innerHTML = '';
    pageRefs.current = {};

    (async function () {
      const pdf = state.pdf;
      for (let n = 1; n <= pdf.numPages; n++) {
        if (cancelled) return;
        const page = await pdf.getPage(n);
        if (cancelled) return;
        const baseVp = page.getViewport({ scale: 1 });
        if (!baseWidthRef.current) baseWidthRef.current = baseVp.width;
        const fitScale = Math.min(1.45, Math.max(0.85, 860 / baseVp.width));
        const viewport = page.getViewport({ scale: fitScale * zoom });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const holder = document.createElement('div');
        holder.className = 'kb-pdf-sheet';
        holder.dataset.page = String(n);
        pageRefs.current[n] = holder;
        const canvas = document.createElement('canvas');
        canvas.className = 'kb-pdf-page';
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = Math.floor(viewport.width) + 'px';
        canvas.style.height = Math.floor(viewport.height) + 'px';
        const label = document.createElement('div');
        label.className = 'kb-pdf-pageno';
        label.textContent = n + ' / ' + pdf.numPages;
        holder.appendChild(canvas);
        holder.appendChild(label);
        wrap.appendChild(holder);
        const task = page.render({
          canvas,
          canvasContext: canvas.getContext('2d'),
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
        });
        tasks.push(task);
        try { await task.promise; } catch (err) { if (cancelled) return; throw err; }
      }
    })().catch(function (err) {
      if (cancelled) return;
      if (err && err.name === 'RenderingCancelledException') return;
      setState(function (prev) { return { ...prev, phase: 'error', error: 'PDF 渲染失败：' + ((err && err.message) || String(err)) }; });
    });

    return function () {
      cancelled = true;
      tasks.forEach(function (t) { try { t.cancel(); } catch (_e) { /* ignore */ } });
    };
  }, [state.phase, state.pdf, zoom]);

  const matches = useMemo(function () {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    const list = [];
    for (let p = 0; p < textPages.length && list.length < 2000; p++) {
      const hay = String(textPages[p] || '').toLowerCase();
      let from = 0;
      while (from <= hay.length - needle.length && list.length < 2000) {
        const at = hay.indexOf(needle, from);
        if (at < 0) break;
        list.push({ page: p + 1, at: at });
        from = at + Math.max(1, needle.length);
      }
    }
    return list;
  }, [query, textPages]);

  useEffect(function () { setMatchIndex(0); }, [query]);

  const currentMatch = matches.length ? matches[Math.min(matchIndex, matches.length - 1)] : null;
  useEffect(function () {
    if (!currentMatch) return;
    const el = pageRefs.current[currentMatch.page];
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [currentMatch]);

  const zoomBy = useCallback(function (delta) {
    setZoom(function (z) { return Math.min(2.4, Math.max(0.55, Math.round((z + delta) * 100) / 100)); });
  }, []);
  const stepMatch = useCallback(function (delta) {
    setMatchIndex(function (i) {
      if (!matches.length) return 0;
      return (i + delta + matches.length) % matches.length;
    });
  }, [matches.length]);
  const copyAllText = useCallback(async function () {
    const all = textPages.map(function (t, i) { return '--- 第 ' + (i + 1) + ' 页 ---\n' + t; }).join('\n\n');
    try { await navigator.clipboard.writeText(all); setCopied(true); setTimeout(function () { setCopied(false); }, 1800); } catch (_e) { /* clipboard blocked */ }
  }, [textPages]);
  const hasText = textPages.some(function (t) { return !!t; });

  return (
    <div className="kb-pdfview">
      <div className="kb-pdfbar">
        <div className="kb-pdfinfo">
          <span className="kb-pdfpill">PDF</span>
          {state.phase === 'ready' ? <span>{state.numPages} 页 · {Math.round(zoom * 100)}%</span> : state.phase === 'loading' ? <span>正在加载…</span> : <span>加载失败</span>}
          {state.phase === 'ready' && textPhase === 'extracting' && <span className="kb-pdftextstate">正在提取文字…</span>}
        </div>
        <div className="kb-pdftools">
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" title="缩小" onClick={function () { zoomBy(-0.1); }} disabled={state.phase !== 'ready'}><Icon name="zoomOut" size={17} /></button>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" title="放大" onClick={function () { zoomBy(0.1); }} disabled={state.phase !== 'ready'}><Icon name="zoomIn" size={17} /></button>
          <button type="button" className="kb-pdfreset" onClick={function () { setZoom(1); }} disabled={state.phase !== 'ready'}>适应宽度</button>
        </div>
      </div>
      {state.phase === 'ready' && (
        <div className="kb-pdfsearch">
          <div className="kb-pdfsearchfield">
            <Icon name="search" size={14} />
            <input type="search" aria-label="在 PDF 中搜索" placeholder={textPhase === 'extracting' ? '正在提取内文…' : hasText ? '在 PDF 内文中搜索…' : '未提取到文字（可能是扫描件）'} value={query} onChange={function (e) { setQuery(e.target.value); }} onKeyDown={function (e) { if (e.key === 'Enter') { e.preventDefault(); stepMatch(e.shiftKey ? -1 : 1); } }} disabled={textPhase !== 'ready'} />
            {query.trim() && <span className="kb-pdfmatchcount" role="status">{matches.length ? (Math.min(matchIndex, matches.length - 1) + 1) + ' / ' + matches.length : '0 条'}</span>}
          </div>
          <button type="button" className="kb-pdfsearchnav" title="上一处（Shift+Enter）" aria-label="上一处匹配" onClick={function () { stepMatch(-1); }} disabled={!matches.length}>↑</button>
          <button type="button" className="kb-pdfsearchnav" title="下一处（Enter）" aria-label="下一处匹配" onClick={function () { stepMatch(1); }} disabled={!matches.length}>↓</button>
          <button type="button" className={'kb-pdftexttoggle' + (showText ? ' is-on' : '')} aria-pressed={showText} onClick={function () { setShowText(function (v) { return !v; }); }} disabled={textPhase !== 'ready'}><Icon name="file" size={13} />{showText ? '收起文字' : '文字提取'}</button>
          <button type="button" className="kb-pdftexttoggle" onClick={copyAllText} disabled={!hasText}><Icon name="copy" size={13} />{copied ? '已复制' : '复制全文'}</button>
        </div>
      )}
      {state.phase === 'loading' && (
        <div className="kb-statebox"><div className="kb-spinner" /><div className="kb-state-title">正在打开 PDF</div><div className="kb-state-sub">文档在面板内直接渲染，不会上传到任何地方。</div></div>
      )}
      {state.phase === 'error' && (
        <div className="kb-statebox kb-statebox-error">
          <div className="kb-state-icon"><Icon name="alert" size={28} /></div>
          <div className="kb-state-title">无法预览这份 PDF</div>
          <div className="kb-state-sub">{state.error}</div>
          <button type="button" className="kb-btn kb-btn-primary" onClick={function () { setReloadKey(function (k) { return k + 1; }); }}>重新加载</button>
        </div>
      )}
      <div className="kb-pdfbody">
        {showText && state.phase === 'ready' && (
          <aside className="kb-pdftext" aria-label="PDF 提取文字">
            <div className="kb-pdftexthead"><b>提取的文字</b><span>{hasText ? '可按页复制' : '未检测到文字层'}</span></div>
            <div className="kb-pdftextpages">
              {textPhase === 'extracting' ? <div className="kb-pdftextempty"><div className="kb-spinner kb-spinner-ink" />正在逐页提取…</div> : !hasText ? <div className="kb-pdftextempty">这份 PDF 没有可提取的文字，可能是扫描图片。仍可查看页面并使用缩放。</div> : textPages.map(function (text, i) {
                const isCur = currentMatch && currentMatch.page === i + 1;
                return (
                  <section className={'kb-pdftextpage' + (isCur ? ' is-current' : '')} key={i}>
                    <div className="kb-pdftextpageno">第 {i + 1} 页</div>
                    {text ? <pre dangerouslySetInnerHTML={{ __html: highlightParts(text, query) }} /> : <em className="kb-pdftextnone">本页无可提取文字</em>}
                  </section>
                );
              })}
            </div>
          </aside>
        )}
        <div className="kb-pdfpages" ref={wrapRef} style={{ display: state.phase === 'ready' ? 'flex' : 'none' }} />
      </div>
    </div>
  );
}

export function ImageView({ ctx, detail }) {
  const [state, setState] = useState({ status: 'loading', url: null, error: null });

  useEffect(function () {
    let alive = true;
    setState({ status: 'loading', url: null, error: null });
    rpc(ctx, 'doc.bytes', { path: detail.path }).then(function (res) {
      if (!alive) return;
      setState({ status: 'ready', url: 'data:' + res.mime + ';base64,' + res.base64, error: null });
    }).catch(function (err) {
      if (!alive) return;
      setState({ status: 'error', url: null, error: (err && err.message) || String(err) });
    });
    return function () { alive = false; };
  }, [ctx, detail.path]);

  return (
    <div className="kb-imageview">
      {state.status === 'loading' && <div className="kb-statebox"><div className="kb-spinner" /><div className="kb-state-title">正在加载图片…</div></div>}
      {state.status === 'error' && <div className="kb-statebox kb-statebox-error"><div className="kb-state-title">无法显示图片</div><div className="kb-state-sub">{state.error}</div></div>}
      {state.status === 'ready' && (
        <div className="kb-imagestage">
          <div className="kb-imageframe">
            <img src={state.url} alt={detail.title || detail.name} draggable="false" />
            <div className="kb-imagecaption"><span>{detail.name}</span><span>{detail.ext ? detail.ext.toUpperCase() : 'IMAGE'} · 本地原图</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
