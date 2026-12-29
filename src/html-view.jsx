import React, { useEffect, useState } from 'react';
import DOMPurify from 'dompurify';
import { rpc, resolveRelative } from './util.js';
import { Icon } from './icons.jsx';
import { CodePreview, normalizeLang } from './markdown-view.jsx';

const FORBID_TAGS = ['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'base', 'meta', 'link', 'form', 'input', 'button', 'select', 'textarea', 'video', 'audio', 'source', 'track'];
const CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";

export function isHtmlDoc(detail) {
  const ext = String((detail && detail.ext) || '').toLowerCase();
  return !!(detail && detail.kind === 'code' && (ext === 'html' || ext === 'htm'));
}

function safeDataUrl(mime, base64) {
  const m = /^image\/(png|jpeg|gif|webp|svg\+xml|bmp|avif|apng)$/i.test(String(mime || '')) ? mime : null;
  return m && base64 ? 'data:' + m + ';base64,' + base64 : null;
}

export function HtmlView({ ctx, detail, content }) {
  const [mode, setMode] = useState('render');
  const [html, setHtml] = useState('');
  const [status, setStatus] = useState('preparing');
  const source = content == null ? '' : String(content);

  useEffect(function () {
    let alive = true;
    setStatus('preparing');
    const sanitized = DOMPurify.sanitize(source, { FORBID_TAGS: FORBID_TAGS, FORBID_ATTR: ['srcdoc', 'formaction', 'xlink:href'], ALLOW_DATA_ATTR: false });
    (async function () {
      const doc = new DOMParser().parseFromString(sanitized, 'text/html');
      const jobs = [];
      for (const img of Array.from(doc.querySelectorAll('img'))) {
        const raw = String(img.getAttribute('src') || '').trim();
        if (!raw) continue;
        if (/^data:image\//i.test(raw)) continue;
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) { img.removeAttribute('src'); img.setAttribute('alt', img.getAttribute('alt') || '外链图片未加载'); continue; }
        const target = resolveRelative(detail.path, raw);
        if (!target) { img.removeAttribute('src'); continue; }
        img.removeAttribute('src');
        jobs.push(rpc(ctx, 'doc.bytes', { path: target }).then(function (res) {
          const url = safeDataUrl(res.mime, res.base64);
          if (url) img.setAttribute('src', url);
          else img.setAttribute('alt', img.getAttribute('alt') || '本地资源未加载');
        }).catch(function () { img.setAttribute('alt', img.getAttribute('alt') || '本地图片不存在'); }));
      }
      for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
        const href = String(a.getAttribute('href') || '');
        if (/^javascript:/i.test(href)) a.removeAttribute('href');
      }
      await Promise.all(jobs);
      if (!alive) return;
      const head = '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + CSP + '"><style>html{color-scheme:light}body{margin:0;padding:24px 28px;font:15px/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#2B2823;background:#FFFFFF;word-break:break-word}img{max-width:100%;height:auto}a{color:#8A5A22}pre{overflow:auto;padding:12px;background:#F7F4EF;border-radius:8px}code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #E3DDD3;padding:6px 9px}blockquote{margin:12px 0;padding:4px 14px;border-left:3px solid #D8C6AA;color:#6D655A}</style>';
      setHtml('<!doctype html><html><head>' + head + '</head><body>' + doc.body.innerHTML + '</body></html>');
      setStatus('ready');
    })().catch(function () { if (alive) { setHtml(''); setStatus('error'); } });
    return function () { alive = false; };
  }, [ctx, detail.path, source]);

  return (
    <div className="kb-htmlview">
      <div className="kb-htmlbar">
        <div className="kb-htmlnote"><Icon name="eye" size={14} />HTML 预览在隔离沙箱中渲染：脚本和网络请求已禁用，本地图片会内嵌显示。</div>
        <div className="kb-htmlseg" role="group" aria-label="HTML 视图">
          <button type="button" className={mode === 'render' ? 'is-on' : ''} aria-pressed={mode === 'render'} onClick={function () { setMode('render'); }}>渲染</button>
          <button type="button" className={mode === 'source' ? 'is-on' : ''} aria-pressed={mode === 'source'} onClick={function () { setMode('source'); }}>源码</button>
        </div>
      </div>
      {mode === 'source' ? (
        <div className="kb-paper kb-paper-code"><CodePreview text={source} lang={normalizeLang(detail.ext)} /></div>
      ) : status === 'preparing' ? (
        <div className="kb-statebox"><div className="kb-spinner kb-spinner-ink" /><div className="kb-state-title">正在准备 HTML 预览…</div></div>
      ) : status === 'error' ? (
        <div className="kb-statebox kb-statebox-error"><div className="kb-state-title">HTML 预览准备失败</div><div className="kb-state-sub">可以切换到源码查看原始内容。</div></div>
      ) : (
        <iframe className="kb-html-frame" title="HTML 渲染预览" sandbox="" referrerPolicy="no-referrer" srcDoc={html} />
      )}
    </div>
  );
}
