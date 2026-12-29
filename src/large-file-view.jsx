import React, { useEffect, useRef, useState } from 'react';
import { rpc, formatSize } from './util.js';
import { Icon } from './icons.jsx';

const CHUNK_SIZE = 128 * 1024;
const BATCH_BYTES = 2 * 1024 * 1024;

// Read-only streaming preview for editable formats above the 2 MB editing limit.
// The Host streams UTF-8 chunks cut on character boundaries; the client keeps
// chunks as separate nodes and appends in batches so huge files never become one
// giant state string or a single monolithic DOM text node.
export function LargeFileView({ ctx, detail }) {
  const [chunks, setChunks] = useState([]);
  const [loaded, setLoaded] = useState(0);
  const [total, setTotal] = useState(detail.size || 0);
  const [eof, setEof] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const runRef = useRef(null);
  const liveRef = useRef(null);
  const textRef = useRef('');

  useEffect(function () {
    const state = { cancelled: false, offset: 0, chunks: [], text: '' };
    liveRef.current = state;
    setChunks([]); setLoaded(0); setEof(false); setError(''); setTotal(detail.size || 0); setLoading(false); textRef.current = '';
    async function run(budgetBytes) {
      if (state.cancelled) return;
      setLoading(true); setError('');
      let budget = budgetBytes;
      let knownTotal = total || detail.size || 0;
      let pending = []; let pendingLen = 0;
      try {
        while (!state.cancelled && state.offset < knownTotal && budget > 0) {
          const res = await rpc(ctx, 'doc.chunk', { path: detail.path, offset: state.offset, limit: CHUNK_SIZE });
          if (state.cancelled) return;
          let text = res.text || '';
          if (state.offset === 0 && text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
          if (text) { pending.push(text); pendingLen += text.length; state.text += text; }
          state.chunks.push(text);
          state.offset = res.next; state.eof = !!res.eof;
          const nextTotal = res.total || 0;
          knownTotal = nextTotal;
          if (nextTotal !== total) setTotal(nextTotal);
          budget -= (res.next - (res.offset == null ? state.offset : res.offset)) || text.length;
          if (budget <= 0 && res.eof) break;
          if (res.eof) break;
          if (!text && res.next <= (res.offset || 0)) { setError('读取在未到达文件末尾时停滞了。'); break; }
          if (state.offset >= (nextTotal || Infinity)) break;
          if (pending.length >= 4 || budget <= 0) {
            const batch = pending; pending = [];
            setChunks(function (prev) { return prev.concat(batch); });
            setLoaded(state.offset); setEof(state.eof);
            await new Promise(function (resolve) { setTimeout(resolve, 0); });
          }
        }
        if (!state.cancelled && pending.length) setChunks(function (prev) { return prev.concat(pending); });
        if (!state.cancelled) { setLoaded(state.offset); setEof(!!state.eof || state.offset >= knownTotal); }
        textRef.current = state.text;
      } catch (err) {
        if (!state.cancelled) { setError((err && err.message) || String(err)); textRef.current = state.text; }
      } finally {
        if (!state.cancelled) setLoading(false);
      }
    }
    runRef.current = run;
    run(BATCH_BYTES);
    return function () { state.cancelled = true; if (runRef.current === run) runRef.current = null; };
  }, [ctx, detail.path]);

  function loadMore() { if (runRef.current) runRef.current(BATCH_BYTES); }
  function loadAll() { if (runRef.current) runRef.current(Number.POSITIVE_INFINITY); }
  function copyLoaded() {
    const text = textRef.current || '';
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(function () { /* clipboard can be denied */ });
  }

  return (
    <div className="kb-largefile">
      <div className="kb-large-bar">
        <div className="kb-large-title"><span className="kb-large-badge">大文件 · 只读流式预览</span><span className="kb-large-meta">{formatSize(loaded)} / {formatSize(total)}</span></div>
        <div className="kb-large-actions">
          <button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={copyLoaded} disabled={!chunks.length}><Icon name="copy" size={13} /> 复制已加载</button>
        </div>
      </div>
      <div className="kb-large-note">超过 2 MB 的文本文件不允许在知识库中直接编辑。这里按 UTF-8 分块读取，只读展示已加载的部分；需要修改时请用外部编辑器打开原文件。</div>
      {error && <div className="kb-statebox kb-statebox-err"><Icon name="alert" size={18} /><div><b>无法读取这个文件</b><p>{error}</p></div></div>}
      {!error && !chunks.length && loading && <div className="kb-statebox"><span className="kb-spinner" /><p>正在读取文件开头…</p></div>}
      {chunks.length > 0 && <pre className="kb-large-text" aria-label="大文件只读预览">{chunks.map(function (c, i) { return <span key={i}>{c}</span>; })}</pre>}
      <div className="kb-large-foot" role="status">
        {loading && <span className="kb-large-status"><span className="kb-spinner" /> 正在流式读取…</span>}
        {!loading && !eof && !error && <><span>已加载 {formatSize(loaded)} / {formatSize(total)}（后续内容尚未读取）</span><button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={loadMore}>再加载 2 MB</button><button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={loadAll}>加载到末尾</button></>}
        {!loading && eof && !error && <span className="kb-large-status"><Icon name="check" size={13} /> 已到文件末尾</span>}
      </div>
    </div>
  );
}