import React from 'react';
import { ModalShell } from './modal-shell.jsx';
import { Icon, KindBadge } from './icons.jsx';
import { codePointLength } from './ai-prompt.js';

export const AI_BASKET_LIMIT = 12;

function excerpt(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(clean);
  return chars.length > 150 ? chars.slice(0, 150).join('') + '…' : clean;
}

export function AiBasketDialog({ basket, onRemove, onClear, onUse, onClose }) {
  const items = basket || [];
  function useAll() {
    if (!items.length) return;
    onUse(items.map(function (item) { return item.source; }));
  }
  return (
    <ModalShell label="AI 资料篮" onDismiss={onClose}>
      <div className="kb-modal kb-basket-modal" onKeyDown={function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
        <div className="kb-modal-head kb-ai-head">
          <div>
            <div className="kb-kicker">RESEARCH BASKET · 多资料分析</div>
            <h3>资料篮 <em className="kb-basket-count">{items.length}/{AI_BASKET_LIMIT}</em></h3>
            <p className="kb-ai-sub">把多篇文档或几段选区先收集在这里，再一起组成一份带来源清单的提示词。条目只是本次会话的文字快照，不会复制或改动原文件。</p>
          </div>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" aria-label="关闭" title="关闭" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>
        <div className="kb-modal-body kb-basket-body">
          {!items.length ? (
            <div className="kb-basket-empty">
              <span className="kb-basket-emptyicon"><Icon name="book" size={26} /></span>
              <b>资料篮还是空的</b>
              <p>打开一篇支持分析的文档，点击「加入资料」，或在正文中选中文字后点浮动条上的「加入资料篮」。最多收集 {AI_BASKET_LIMIT} 份，单次提示词仍受 24,000 字上限约束。</p>
            </div>
          ) : (
            <>
              <div className="kb-basket-toolbar">
                <div><b>已收集 {items.length} 份资料</b><span>提示词会按此顺序为每份资料保留独立分隔与来源说明。</span></div>
                <button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={onClear}><Icon name="trash" size={13} />清空资料篮</button>
              </div>
              <ol className="kb-basket-list">
                {items.map(function (item, idx) {
                  const s = item.source;
                  const chars = codePointLength(s.text);
                  return (
                    <li key={item.id} className="kb-basket-item">
                      <div className="kb-basket-itemmain">
                        <div className="kb-basket-itemhead">
                          <span className="kb-basket-no">{idx + 1}</span>
                          <KindBadge doc={s.doc} size="sm" />
                          <strong className="kb-basket-title">{s.doc.title || s.doc.name || s.doc.path}</strong>
                          <span className="kb-basket-chars">{chars.toLocaleString('zh-CN')} 字</span>
                        </div>
                        <div className="kb-basket-path">{s.doc.path}</div>
                        <div className="kb-basket-meta">
                          <span className={'kb-ai-pill' + (s.scope === 'selection' ? ' is-selection' : '')}><Icon name={s.scope === 'selection' ? 'sparkles' : 'file'} size={11} />{s.scope === 'selection' ? '选中的文字' : '整篇文档'}</span>
                          <span>{s.formatLabel}</span>
                          {s.partial && <span className="kb-ai-warn-pill">仅读取文件开头</span>}
                        </div>
                        <div className="kb-basket-excerpt">{excerpt(s.text)}</div>
                      </div>
                      <button type="button" className="kb-basket-remove" aria-label={'从资料篮移除 ' + (s.doc.title || s.doc.name)} title="移除" onClick={function () { onRemove(item.id); }}><Icon name="close" size={14} /></button>
                    </li>
                  );
                })}
              </ol>
              <div className="kb-ai-assurance"><Icon name="info" size={14} /><span>生成提示词时会把选中的全部资料一起附上；如果合计超过 24,000 字，会按顺序公平分配并标注每份资料是否截断。你仍可在填入草稿前编辑提示词，或移除某些资料。</span></div>
            </>
          )}
        </div>
        <div className="kb-modal-foot kb-basket-foot">
          <span className="kb-ai-foot-note">只生成提示词草稿 · 不会自动发送</span>
          <button type="button" className="kb-btn kb-btn-outline" onClick={onClose}>关闭</button>
          <button type="button" className="kb-btn kb-btn-gold kb-ai-submit" onClick={useAll} disabled={!items.length}><Icon name="sparkles" size={15} />用这 {items.length} 份资料问 AI</button>
        </div>
      </div>
    </ModalShell>
  );
}

export default AiBasketDialog;
