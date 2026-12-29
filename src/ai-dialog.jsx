import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ModalShell } from './modal-shell.jsx';
import { Icon } from './icons.jsx';
import { AI_TEXT_LIMIT, buildPromptSet, codePointLength } from './ai-prompt.js';
import { applyAiPrompt, inspectCurrentDraft } from './ai-bridge.js';
import {
  AI_TEMPLATE_LIMITS, getAiTemplate, loadAiTemplateStore, saveAiTemplateStore,
} from './ai-templates.js';
import { AiTemplatesDialog } from './ai-templates-dialog.jsx';

const BUSY_PHASES = ['adjudicating', 'claimed', 'submitting', 'sending'];

export function AiPromptDialog({ ctx, source, sources, initialTemplateId, onClose, onApplied }) {
  const sourceList = useMemo(function () {
    if (Array.isArray(sources) && sources.length) return sources;
    return source ? [source] : [];
  }, [sources, source]);
  const [store, setStore] = useState(function () { return loadAiTemplateStore(null); });
  const [templateId, setTemplateId] = useState(function () {
    const id = initialTemplateId || 'analyze';
    return getAiTemplate(loadAiTemplateStore(null), id).id;
  });
  const [prompt, setPrompt] = useState(function () {
    const initialStore = loadAiTemplateStore(null);
    return buildPromptSet({ sources: sourceList, template: getAiTemplate(initialStore, initialTemplateId || 'analyze') }).prompt;
  });
  const [tplOpen, setTplOpen] = useState(false);
  const [target, setTarget] = useState('current');
  const [whenDraftExists, setWhenDraftExists] = useState('append');
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const multi = sourceList.length > 1;
  const template = getAiTemplate(store, templateId);

  const info = useMemo(function () {
    return buildPromptSet({ sources: sourceList, template: template });
  }, [sourceList, template]);

  const refreshDraft = useCallback(function () {
    const next = inspectCurrentDraft(ctx);
    setDraft(next);
    if (!next.hasCurrent || next.busy) setTarget('new');
    return next;
  }, [ctx]);

  useEffect(function () { refreshDraft(); }, [refreshDraft]);

  const bridgeReady = !!(draft && draft.available);
  const currentUsable = !!(bridgeReady && draft.hasCurrent && !draft.busy);
  const canSubmit = !busy && bridgeReady && (target === 'current' ? currentUsable : true) && prompt.trim().length > 0 && sourceList.length > 0;

  function close() { if (!busy) onClose(); }
  function chooseTemplate(id) {
    const nextTemplate = getAiTemplate(store, id);
    setTemplateId(nextTemplate.id);
    setPrompt(buildPromptSet({ sources: sourceList, template: nextTemplate }).prompt);
    setError(null);
  }
  function handleStoreChange(next) {
    saveAiTemplateStore(null, next);
    setStore(next);
    if (!next.templates.some(function (t) { return t.id === templateId; })) {
      setTemplateId('analyze');
    }
  }
  function chooseTarget(next) {
    setTarget(next);
    setError(null);
    if (next === 'new') setWhenDraftExists('append');
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const chosenTarget = target;
    const hadDraft = !!(draft && draft.hasDraft);
    const chosenWhen = chosenTarget === 'current' && hadDraft ? whenDraftExists : 'append';
    try {
      const result = await applyAiPrompt(ctx, { prompt: prompt, target: chosenTarget, whenDraftExists: chosenWhen });
      let notice;
      if (chosenTarget === 'current') {
        notice = hadDraft ? (chosenWhen === 'replace' ? '已替换当前对话的草稿，检查后请手动发送。' : '已追加到当前对话的草稿，检查后请手动发送。') : '已填入当前对话的草稿，检查后请手动发送。';
      } else {
        notice = result && result.deferred ? '已请求新建对话并填入草稿，请稍候检查。' : '已在新对话中填入草稿，检查后请手动发送。';
      }
      onApplied(result, notice);
    } catch (err) {
      setError((err && err.message) || String(err));
      setBusy(false);
    }
  }

  const single = sourceList[0] || null;
  const singleScope = single && single.scope === 'selection' ? '选中的文字' : '整篇文档';
  const draftText = !draft ? '正在检查当前对话输入框…' : !draft.available ? draft.reason : !draft.hasCurrent ? draft.reason : draft.busy ? '当前对话正在处理消息，暂时不能写入草稿。' : draft.hasDraft ? '输入框已有草稿（约 ' + draft.draftLength.toLocaleString('zh-CN') + ' 字）' : '当前输入框为空';
  const phaseLabel = draft && draft.phase && BUSY_PHASES.includes(draft.phase) ? ' · ' + draft.phase : '';

  return (
    <ModalShell label="用 AI 分析" onDismiss={busy ? null : close}>
      <div
        className="kb-modal kb-ai-modal"
        onKeyDown={function (e) { if (e.key === 'Escape' && !busy && !tplOpen) { e.preventDefault(); e.stopPropagation(); onClose(); } }}
      >
        <div className="kb-modal-head kb-ai-head">
          <div>
            <div className="kb-kicker">ASK AI · 本地资料{multi ? ' · ' + sourceList.length + ' 份' : ''}</div>
            <h3>用 AI 分析</h3>
            <p className="kb-ai-sub">先确认来源与提示词，再填入对话输入框。不会自动发送消息。</p>
          </div>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" aria-label="关闭" title="关闭" onClick={close} disabled={busy}><Icon name="close" size={16} /></button>
        </div>

        <div className="kb-modal-body kb-ai-body">
          {multi ? (
            <div className="kb-ai-source kb-ai-source-multi">
              <span className="kb-ai-sourceicon" aria-hidden="true"><Icon name="book" size={18} /></span>
              <div className="kb-ai-sourcemain">
                <div className="kb-ai-kicker">来源资料 · {sourceList.length} 份</div>
                <ol className="kb-ai-srclist">
                  {sourceList.map(function (s, idx) {
                    const included = info.sources && info.sources[idx] ? info.sources[idx].includedChars : 0;
                    const total = info.sources && info.sources[idx] ? info.sources[idx].chars : codePointLength(s.text);
                    return (
                      <li key={s.doc.path + ':' + idx} className="kb-ai-srcitem">
                        <strong className="kb-ai-sourcetitle">{s.doc.title || s.doc.name || s.doc.path}</strong>
                        <div className="kb-ai-sourcepath">{s.doc.path}</div>
                        <div className="kb-ai-sourcemeta">
                          <span className={'kb-ai-pill' + (s.scope === 'selection' ? ' is-selection' : '')}><Icon name={s.scope === 'selection' ? 'sparkles' : 'file'} size={11} />{s.scope === 'selection' ? '选中的文字' : '整篇文档'}</span>
                          <span>{s.formatLabel}</span>
                          <span>{total.toLocaleString('zh-CN')} 字{included < total ? ' → 纳入 ' + included.toLocaleString('zh-CN') + ' 字' : ''}</span>
                          {s.partial && <span className="kb-ai-warn-pill">仅读取文件开头</span>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div className="kb-ai-sourcemeta kb-ai-totalmeta"><span>原文合计 {info.chars.toLocaleString('zh-CN')} 字</span><span>实际纳入 {info.includedChars.toLocaleString('zh-CN')} 字</span><span>{template.name}</span></div>
              </div>
            </div>
          ) : single && (
            <div className="kb-ai-source">
              <span className="kb-ai-sourceicon" aria-hidden="true"><Icon name="sparkles" size={18} /></span>
              <div className="kb-ai-sourcemain">
                <div className="kb-ai-kicker">来源文档</div>
                <strong className="kb-ai-sourcetitle">{single.doc.title || single.doc.name || single.doc.path}</strong>
                <div className="kb-ai-sourcepath">{single.doc.path}</div>
                <div className="kb-ai-sourcemeta">
                  <span className={'kb-ai-pill' + (single.scope === 'selection' ? ' is-selection' : '')}><Icon name={single.scope === 'selection' ? 'sparkles' : 'file'} size={11} />{singleScope}</span>
                  <span>{single.formatLabel || info.formatLabel}</span>
                  <span>{info.chars.toLocaleString('zh-CN')} 字</span>
                  {info.truncated && <span className="kb-ai-warn-pill">只包含前 {info.includedChars.toLocaleString('zh-CN')} 字</span>}
                  {single.partial && <span className="kb-ai-warn-pill">仅读取文件开头</span>}
                </div>
              </div>
            </div>
          )}

          {(info.truncated || info.partial) && (
            <div className="kb-ai-warning" role="note">
              <Icon name="info" size={15} />
              <div>
                {info.partial && <div>有文件较大，这次只读取了开头部分，以避免一次填入过多内容。</div>}
                {info.truncated && <div>{multi ? '多份资料合计超过' : '资料超过'}单次 {AI_TEXT_LIMIT.toLocaleString('zh-CN')} 字上限，会按顺序公平分配并只纳入前 {info.includedChars.toLocaleString('zh-CN')} 字。可以减少资料、缩小选区或分段分析。</div>}
              </div>
            </div>
          )}

          <section className="kb-ai-section">
            <div className="kb-ai-step"><span>01</span><h4>分析方式</h4><em>切换模板会重新生成下方提示词</em></div>
            <div className="kb-ai-presets" role="group" aria-label="分析方式">
              {store.templates.map(function (p) {
                return (
                  <button type="button" key={p.id} className={'kb-ai-preset' + (template && template.id === p.id ? ' is-on' : '') + (p.system ? '' : ' is-custom')} aria-pressed={!!(template && template.id === p.id)} disabled={busy} title={p.description || ''} onClick={function () { chooseTemplate(p.id); }}>
                    {p.name}{p.system && p.modified ? <i aria-label="已修改">·</i> : null}{p.system ? null : <i aria-label="自定义">✦</i>}
                  </button>
                );
              })}
              <button type="button" className="kb-ai-preset kb-tpl-open" onClick={function () { setTplOpen(true); }} disabled={busy} title={'修改系统预设，或创建自定义模板（最多 ' + AI_TEMPLATE_LIMITS.custom + ' 个）'}><Icon name="settings" size={12} />管理模板</button>
            </div>
            {template && template.description && <div className="kb-ai-tpl-desc"><span>{template.system ? (template.modified ? '系统预设（已修改）' : '系统预设') : '自定义模板'}</span>{template.description}</div>}
          </section>

          <section className="kb-ai-section">
            <div className="kb-ai-step"><span>02</span><h4>提示词</h4><em>可直接修改</em></div>
            <label className="kb-ai-prompt">
              <span className="kb-ai-sr">AI 提示词</span>
              <textarea
                aria-label="AI 提示词"
                className="kb-ai-textarea"
                value={prompt}
                spellCheck={false}
                onChange={function (e) { setPrompt(e.target.value); setError(null); }}
                disabled={busy}
              />
            </label>
            <div className="kb-ai-promptfoot">
              <span>{codePointLength(prompt).toLocaleString('zh-CN')} 字 · 将原样填入对话输入框</span>
              <span>资料与要求都在同一个草稿中</span>
            </div>
          </section>

          <section className="kb-ai-section">
            <div className="kb-ai-step"><span>03</span><h4>填入哪里</h4><em>只填草稿，不发送</em></div>
            <div className="kb-ai-targets" role="group" aria-label="填入位置">
              <button type="button" className={'kb-ai-target' + (target === 'current' ? ' is-on' : '')} aria-pressed={target === 'current'} aria-disabled={!currentUsable} disabled={!currentUsable || busy} onClick={function () { chooseTarget('current'); }}>
                <span className="kb-ai-radio" aria-hidden="true" />
                <span className="kb-ai-targettext"><b>当前对话</b><small>{draftText}{phaseLabel}</small></span>
              </button>
              <button type="button" className={'kb-ai-target' + (target === 'new' ? ' is-on' : '')} aria-pressed={target === 'new'} disabled={!bridgeReady || busy} onClick={function () { chooseTarget('new'); }}>
                <span className="kb-ai-radio" aria-hidden="true" />
                <span className="kb-ai-targettext"><b>新对话</b><small>打开一个新对话并填入草稿</small></span>
              </button>
            </div>

            {draft && !draft.available && <div className="kb-ai-bridge-note is-error" role="alert"><Icon name="alert" size={14} /><span>{draft.reason}</span></div>}

            {target === 'current' && currentUsable && draft.hasDraft && (
              <div className="kb-ai-draft-choice">
                <div className="kb-ai-draft-title"><Icon name="info" size={14} />当前输入框已有草稿，如何处理？</div>
                <div className="kb-ai-draft-opts" role="group" aria-label="已有草稿的处理方式">
                  <button type="button" className={whenDraftExists === 'append' ? 'is-on' : ''} aria-pressed={whenDraftExists === 'append'} disabled={busy} onClick={function () { setWhenDraftExists('append'); }}><Icon name="plus" size={12} />追加到原有草稿（推荐）</button>
                  <button type="button" className={whenDraftExists === 'replace' ? 'is-on' : ''} aria-pressed={whenDraftExists === 'replace'} disabled={busy} onClick={function () { setWhenDraftExists('replace'); }}><Icon name="refresh" size={12} />替换原有草稿</button>
                </div>
                {whenDraftExists === 'replace' && <div className="kb-ai-replace-note"><Icon name="alert" size={13} />替换会移除当前输入框中原有的文字。若想保留，请先取消并保存已有草稿。</div>}
              </div>
            )}
            {target === 'new' && bridgeReady && (
              <div className="kb-ai-bridge-note"><Icon name="info" size={14} /><span>新对话会在当前工作区打开。若可复用的空白对话已有草稿，将追加而不覆盖。</span></div>
            )}
          </section>

          {error && <div className="kb-ai-bridge-note is-error" role="alert"><Icon name="alert" size={14} /><span>{error}</span></div>}
          <div className="kb-ai-assurance"><Icon name="check" size={14} /><span>点击下方按钮后，DSH 会切换到对话并选中草稿。检查无误后，请由你手动点击发送。</span></div>
        </div>

        <div className="kb-modal-foot kb-ai-foot">
          <span className="kb-ai-foot-note">只填草稿 · 不会自动发送</span>
          <button type="button" className="kb-btn kb-btn-outline" onClick={close} disabled={busy}>取消</button>
          <button type="button" className="kb-btn kb-btn-gold kb-ai-submit" onClick={handleSubmit} disabled={!canSubmit}><Icon name="sparkles" size={15} />{busy ? '正在填入…' : (target === 'new' ? '填入新对话（不发送）' : '填入当前对话（不发送）')}</button>
        </div>
      </div>
      {tplOpen && <AiTemplatesDialog state={store} onChange={handleStoreChange} onClose={function () { setTplOpen(false); }} />}
    </ModalShell>
  );
}

export default AiPromptDialog;
