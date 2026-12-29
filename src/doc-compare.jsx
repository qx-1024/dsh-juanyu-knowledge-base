import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ModalShell } from './modal-shell.jsx';
import { Icon, KindBadge } from './icons.jsx';
import { rpc, formatSize } from './util.js';
import { diffLines } from './doc-diff.js';
import { aiFormatLabel } from './ai-prompt.js';
import { aiDocBrief } from './ai-context.js';

const MAX_RENDER_ROWS = 2400;
const MAX_DIFF_LINES_CELLS = 1000000;

function isComparable(doc) {
  return !!doc && (doc.kind === 'markdown' || doc.kind === 'text' || doc.kind === 'code');
}

function DocPicker({ label, value, options, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const current = options.find(function (o) { return o.path === value; }) || null;
  useEffect(function () {
    if (!open) return undefined;
    function onDown(e) { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } }
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return function () { document.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey, true); };
  }, [open]);
  return (
    <div className={'kb-compare-picker' + (open ? ' is-open' : '')} ref={wrapRef}>
      <span className="kb-compare-picklabel">{label}</span>
      <button type="button" className="kb-compare-trigger" aria-haspopup="listbox" aria-expanded={open} aria-label={label} disabled={disabled} onClick={function () { setOpen(function (v) { return !v; }); }}>
        {current ? <><KindBadge doc={current} size="sm" /><span className="kb-compare-trigger-title">{current.title || current.name}</span><small>{current.path}</small></> : <span className="kb-compare-placeholder">选择一篇文本类文档…</span>}
        <Icon name="chevron" size={13} className="kb-compare-caret" />
      </button>
      {open && (
        <div className="kb-compare-menu" role="listbox" aria-label={label}>
          {options.map(function (o) {
            const on = o.path === value;
            return (
              <button type="button" key={o.path} role="option" aria-selected={on} className={'kb-compare-option' + (on ? ' is-on' : '')} onClick={function () { onChange(o.path); setOpen(false); }}>
                <KindBadge doc={o} size="sm" /><span className="kb-compare-option-main"><b>{o.title || o.name}</b><small>{o.path} · {formatSize(o.size || 0)}</small></span>{on && <Icon name="check" size={14} />}
              </button>
            );
          })}
          {!options.length && <div className="kb-compare-empty-option">知识库里还没有可对比的 Markdown、文本或代码文件。</div>}
        </div>
      )}
    </div>
  );
}

export function DocCompareDialog({ ctx, docs, initialLeft, initialRight, onClose, onUsePrompt }) {
  const allDocs = useMemo(function () { return docs || []; }, [docs]);
  const options = useMemo(function () { return allDocs.filter(isComparable); }, [allDocs]);
  const [leftPath, setLeftPath] = useState(function () {
    if (initialLeft && options.some(function (o) { return o.path === initialLeft; })) return initialLeft;
    const preferred = options.find(function (o) { return o.path === '开始.md'; }) || options[0];
    return preferred ? preferred.path : '';
  });
  const [rightPath, setRightPath] = useState(function () {
    if (initialRight && options.some(function (o) { return o.path === initialRight; })) return initialRight;
    const other = options.find(function (o) { return o.path !== initialLeft; });
    return other ? other.path : '';
  });
  const [loaded, setLoaded] = useState({ loading: false, error: null, docs: {}, left: null, right: null });
  const loadSeq = useRef(0);

  useEffect(function () {
    if (!leftPath || !rightPath) return;
    if (leftPath === rightPath) { setLoaded({ loading: false, error: '左右选择的是同一份文档，请换一篇对比。', docs: loaded.docs, left: null, right: null }); return; }
    const id = ++loadSeq.current;
    setLoaded(function (prev) { return { ...prev, loading: true, error: null }; });
    Promise.all([
      rpc(ctx, 'doc.get', { path: leftPath }),
      rpc(ctx, 'doc.get', { path: rightPath }),
    ]).then(function (pair) {
      if (id !== loadSeq.current) return;
      const left = pair[0], right = pair[1];
      if (!left || typeof left.content !== 'string') throw new Error('「' + (left && (left.title || left.name)) + '」暂时无法以文本方式读取，可能大于 2 MB。');
      if (!right || typeof right.content !== 'string') throw new Error('「' + (right && (right.title || right.name)) + '」暂时无法以文本方式读取，可能大于 2 MB。');
      setLoaded({ loading: false, error: null, docs: {}, left: left, right: right });
    }).catch(function (err) {
      if (id !== loadSeq.current) return;
      setLoaded(function (prev) { return { ...prev, loading: false, error: (err && err.message) || String(err), left: null, right: null }; });
    });
  }, [ctx, leftPath, rightPath]);

  const diff = useMemo(function () {
    if (!loaded.left || !loaded.right) return null;
    return diffLines(loaded.left.content, loaded.right.content, { maxCells: MAX_DIFF_LINES_CELLS });
  }, [loaded.left, loaded.right]);
  const stats = diff ? diff.stats : null;
  const visibleRows = diff ? diff.rows.slice(0, MAX_RENDER_ROWS) : [];
  const truncatedRender = diff ? diff.rows.length > visibleRows.length : false;
  const canPrompt = !!(loaded.left && loaded.right && diff && !loaded.loading && !loaded.error);

  function swap() {
    if (loaded.loading) return;
    setLeftPath(rightPath); setRightPath(leftPath);
  }

  function usePrompt() {
    if (!canPrompt) return;
    const left = loaded.left, right = loaded.right;
    const sources = [
      { scope: 'document', doc: aiDocBrief(left), text: left.content, partial: false, formatLabel: aiFormatLabel(left, 'document') },
      { scope: 'document', doc: aiDocBrief(right), text: right.content, partial: false, formatLabel: aiFormatLabel(right, 'document') },
    ];
    onUsePrompt({ left: aiDocBrief(left), right: aiDocBrief(right), sources: sources, templateId: 'compare' });
  }

  return (
    <ModalShell label="对比两篇文档" onDismiss={onClose}>
      <div className="kb-modal kb-compare-modal" onKeyDown={function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
        <div className="kb-modal-head kb-compare-head">
          <div>
            <div className="kb-kicker">DOCUMENT DIFF · 并排核对</div>
            <h3>对比两篇文档</h3>
            <p className="kb-ai-sub">按行标出相同、增加与删除的内容；只读取这两篇文档，不修改任何文件。也可以把两篇一起交给 AI 做语义对比。</p>
          </div>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" aria-label="关闭" title="关闭" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>
        <div className="kb-modal-body kb-compare-body">
          <div className="kb-compare-pickers">
            <DocPicker label="左侧 · A" value={leftPath} options={options} onChange={setLeftPath} disabled={loaded.loading} />
            <button type="button" className="kb-compare-swap" aria-label="交换左右文档" title="交换左右文档" onClick={swap} disabled={loaded.loading || !leftPath || !rightPath}><Icon name="refresh" size={15} /></button>
            <DocPicker label="右侧 · B" value={rightPath} options={options} onChange={setRightPath} disabled={loaded.loading} />
          </div>
          {loaded.error && <div className="kb-ai-bridge-note is-error" role="alert"><Icon name="alert" size={14} /><span>{loaded.error}</span></div>}
          {loaded.loading && <div className="kb-compare-loading" role="status"><div className="kb-spinner kb-spinner-ink" /><span>正在读取文档并计算差异…</span></div>}
          {diff && !loaded.loading && !loaded.error && (
            <>
              <div className="kb-compare-stats" role="status" aria-label="差异统计">
                <span className="kb-compare-stat"><i className="is-add" />增加 <b>{stats.added}</b> 行</span>
                <span className="kb-compare-stat"><i className="is-del" />删除 <b>{stats.removed}</b> 行</span>
                <span className="kb-compare-stat"><i className="is-same" />相同 <b>{stats.unchanged}</b> 行</span>
                <span className="kb-compare-stat-meta">A 共 {stats.totalLeft} 行 · B 共 {stats.totalRight} 行</span>
                {diff.fallback && <span className="kb-compare-fallback">正文差异较大，已用整段替换展示；统计仍然准确。</span>}
              </div>
              <div className="kb-compare-legend"><span><i className="is-del" />仅左侧（删除）</span><span><i className="is-add" />仅右侧（增加）</span><span><i className="is-same" />两侧相同</span><span className="kb-compare-legend-hint">行号对应原文件</span></div>
              <div className="kb-compare-scroll" tabIndex={0} aria-label="文档差异内容">
                <div className="kb-compare-diff" role="table" aria-label="并排差异">
                  <div className="kb-compare-row kb-compare-rowhead" role="row">
                    <div className="kb-compare-side" role="columnheader"><KindBadge doc={loaded.left} size="sm" /><b>{loaded.left.title || loaded.left.name}</b></div>
                    <div className="kb-compare-side" role="columnheader"><KindBadge doc={loaded.right} size="sm" /><b>{loaded.right.title || loaded.right.name}</b></div>
                  </div>
                  {visibleRows.map(function (row, idx) {
                    const leftCls = row.type === 'del' ? ' is-del' : (row.type === 'add' ? ' is-blank' : ' is-same');
                    const rightCls = row.type === 'add' ? ' is-add' : (row.type === 'del' ? ' is-blank' : ' is-same');
                    return (
                      <div key={idx} className={'kb-compare-row is-' + row.type} role="row">
                        <div className={'kb-compare-side' + leftCls} role="cell">
                          <span className="kb-compare-no" aria-hidden="true">{row.leftNo == null ? '' : row.leftNo}</span>
                          <code className="kb-compare-line">{row.leftNo == null ? '' : row.left}</code>
                        </div>
                        <div className={'kb-compare-side' + rightCls} role="cell">
                          <span className="kb-compare-no" aria-hidden="true">{row.rightNo == null ? '' : row.rightNo}</span>
                          <code className="kb-compare-line">{row.rightNo == null ? '' : row.right}</code>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              {truncatedRender && <div className="kb-compare-truncated" role="note"><Icon name="info" size={14} />差异共有 {diff.rows.length.toLocaleString('zh-CN')} 行，为保持流畅只显示前 {MAX_RENDER_ROWS.toLocaleString('zh-CN')} 行；上方统计基于全部内容。</div>}
            </>
          )}
          {!loaded.loading && !loaded.error && !options.length && <div className="kb-compare-empty"><div className="kb-compare-empty-title">还没有可以对比的文本</div><div>导入 Markdown、TXT 或代码 / 数据文件后，就可以在这里按行查看差异。</div></div>}
        </div>
        <div className="kb-modal-foot kb-compare-foot">
          <span className="kb-ai-foot-note">对比只在本地进行 · 不会自动修改文件</span>
          <button type="button" className="kb-btn kb-btn-outline" onClick={onClose}>关闭</button>
          <button type="button" className="kb-btn kb-btn-gold" onClick={usePrompt} disabled={!canPrompt}><Icon name="sparkles" size={15} />用 AI 对比两篇</button>
        </div>
      </div>
    </ModalShell>
  );
}

export default DocCompareDialog;
