import React, { useMemo, useState } from 'react';
import { ModalShell } from './modal-shell.jsx';
import { Icon } from './icons.jsx';
import {
  AI_TEMPLATE_LIMITS, AI_TEMPLATE_VARIABLES, addCustomTemplate, deleteCustomTemplate, getAiTemplate,
  normalizeTemplateInput, resetAiTemplate, resetAllSystemTemplates, updateAiTemplate,
} from './ai-templates.js';

export function AiTemplatesDialog({ state, onChange, onClose }) {
  const [selectedId, setSelectedId] = useState(state.templates[0] ? state.templates[0].id : 'analyze');
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(function () { return draftFrom(state, selectedId); });
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState('');
  const selected = state.templates.find(function (t) { return t.id === selectedId; }) || null;
  const customCount = state.custom.length;
  const systemModified = state.templates.filter(function (t) { return t.system && t.modified; }).length;

  const varsPreview = useMemo(function () { return AI_TEMPLATE_VARIABLES; }, []);

  function draftFrom(store, id) {
    const t = getAiTemplate(store, id);
    return { name: t.name || '', description: t.description || '', instruction: t.instruction || '' };
  }
  function choose(id) {
    setSelectedId(id); setCreating(false); setDraft(draftFrom(state, id)); setError(null); setSaved('');
  }
  function startCreate() {
    setCreating(true); setError(null); setSaved('');
    setDraft({ name: '', description: '', instruction: '' });
  }
  function commit(next, message) {
    onChange(next); setSaved(message); setError(null);
    if (selectedId && !getAiTemplate(next, selectedId)) {
      const nextId = next.templates[0] ? next.templates[0].id : 'analyze';
      setSelectedId(nextId); setDraft(draftFrom(next, nextId)); setCreating(false);
    }
  }
  function handleSave() {
    try {
      const valid = normalizeTemplateInput(draft);
      let next;
      if (creating) next = addCustomTemplate(state, valid);
      else next = updateAiTemplate(state, selectedId, valid);
      if (creating) {
        const added = next.custom[next.custom.length - 1];
        setSelectedId(added.id); setCreating(false);
        setDraft({ name: added.name, description: added.description, instruction: added.instruction });
        commit(next, '已创建并保存模板「' + added.name + '」。');
      } else {
        setDraft({ name: valid.name, description: valid.description, instruction: valid.instruction });
        commit(next, '已保存模板「' + valid.name + '」，下次切换或打开分析弹窗时生效。');
      }
    } catch (err) { setError((err && err.message) || String(err)); setSaved(''); }
  }
  function handleResetOne() {
    if (!selected || !selected.system) return;
    const next = resetAiTemplate(state, selectedId);
    setDraft(draftFrom(next, selectedId)); commit(next, '已把「' + selected.name + '」恢复为系统默认。');
  }
  function handleResetAll() {
    const next = resetAllSystemTemplates(state);
    setDraft(creating ? draft : draftFrom(next, selectedId)); commit(next, '已恢复全部系统预设，自定义模板保留。');
  }
  function handleDelete() {
    if (!selected || selected.system) return;
    if (typeof window !== 'undefined' && !window.confirm('删除自定义模板「' + selected.name + '」？已填入输入框的提示词不会被改动。')) return;
    const next = deleteCustomTemplate(state, selectedId);
    const nextId = next.templates[0] ? next.templates[0].id : 'analyze';
    setSelectedId(nextId); setDraft(draftFrom(next, nextId)); setCreating(false);
    commit(next, '已删除自定义模板。');
  }
  function insertVariable(name) {
    setDraft(function (prev) { return { ...prev, instruction: prev.instruction + '{{' + name + '}}' }; });
  }
  const isModified = !!(selected && selected.system && selected.modified);

  return (
    <ModalShell label="管理 AI 模板" onDismiss={onClose}>
      <div className="kb-modal kb-modal-wide kb-tpl-modal" onKeyDown={function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
        <div className="kb-modal-head kb-tpl-head">
          <div>
            <div className="kb-kicker">PROMPT TEMPLATES · 分析要求</div>
            <h3>管理 AI 模板</h3>
            <p className="kb-ai-sub">模板只保存「分析要求」。每次分析仍会重新附上原文、来源与分隔声明，可在填入草稿前继续手改。保存于本机浏览器。</p>
          </div>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" aria-label="关闭" title="关闭" onClick={onClose}><Icon name="close" size={16} /></button>
        </div>
        <div className="kb-modal-body kb-tpl-body">
          <div className="kb-tpl-list" role="tablist" aria-label="分析模板">
            {state.templates.map(function (t) {
              const on = !creating && t.id === selectedId;
              return (
                <button type="button" key={t.id} role="tab" aria-selected={on} className={'kb-tpl-item' + (on ? ' is-on' : '')} onClick={function () { choose(t.id); }}>
                  <b>{t.name}</b>
                  <small>{t.system ? (t.modified ? '系统预设 · 已修改' : '系统预设') : '自定义'}</small>
                </button>
              );
            })}
            <button type="button" className={'kb-tpl-item kb-tpl-new' + (creating ? ' is-on' : '')} aria-selected={creating} onClick={startCreate}><span><Icon name="plus" size={13} />新建自定义模板</span><small>{customCount}/{AI_TEMPLATE_LIMITS.custom}</small></button>
          </div>
          <div className="kb-tpl-editor">
            {creating ? <div className="kb-tpl-mode"><Icon name="plus" size={13} />正在创建自定义模板</div> : (
              <div className="kb-tpl-mode"><Icon name={selected && selected.system ? 'settings' : 'edit'} size={13} />{selected && selected.system ? '系统预设可直接修改；恢复默认不会影响自定义模板。' : '自定义模板可随时改名、修改要求或删除。'}</div>
            )}
            <label className="kb-field"><span>模板名称</span><input value={draft.name} maxLength={AI_TEMPLATE_LIMITS.name} onChange={function (e) { setDraft({ ...draft, name: e.target.value }); }} placeholder="例如：课程笔记梳理" aria-label="模板名称" /></label>
            <label className="kb-field"><span>一句话说明</span><input value={draft.description} maxLength={AI_TEMPLATE_LIMITS.description} onChange={function (e) { setDraft({ ...draft, description: e.target.value }); }} placeholder="显示在模板列表与提示词旁，便于区分用途" aria-label="模板说明" /></label>
            <label className="kb-field kb-tpl-instruction"><span>分析要求（支持变量）</span><textarea value={draft.instruction} maxLength={AI_TEMPLATE_LIMITS.instruction} onChange={function (e) { setDraft({ ...draft, instruction: e.target.value }); }} placeholder="告诉 AI 如何分析资料…" aria-label="模板分析要求" spellCheck={false} /></label>
            <div className="kb-tpl-vars">
              <div className="kb-tpl-vars-title">可用变量 <span>点击追加到要求末尾；未知变量会原样保留</span></div>
              <div className="kb-tpl-vars-list">
                {varsPreview.map(function (v) {
                  return <button type="button" key={v.name} className="kb-tpl-var" title={v.label} onClick={function () { insertVariable(v.name); }}>{'{{' + v.name + '}}'}</button>;
                })}
              </div>
            </div>
            {error && <div className="kb-tpl-error" role="alert"><Icon name="alert" size={14} /><span>{error}</span></div>}
            {saved && <div className="kb-tpl-saved" role="status"><Icon name="check" size={14} /><span>{saved}</span></div>}
            <div className="kb-tpl-actions">
              <button type="button" className="kb-btn kb-btn-gold kb-btn-sm" onClick={handleSave}>{creating ? '创建并保存模板' : '保存修改'}</button>
              {!creating && selected && selected.system && <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={handleResetOne} disabled={!isModified}>恢复此模板默认</button>}
              {!creating && selected && !selected.system && <button type="button" className="kb-btn kb-btn-quiet-danger kb-btn-sm" onClick={handleDelete}><Icon name="trash" size={13} />删除模板</button>}
              <button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={handleResetAll} disabled={systemModified === 0} title="只重置系统预设，自定义模板保留">恢复全部系统默认</button>
              <span className="kb-tpl-count">{draft.instruction.length}/{AI_TEMPLATE_LIMITS.instruction}</span>
            </div>
          </div>
        </div>
        <div className="kb-modal-foot"><span className="kb-ai-foot-note">修改模板不会改动任何文档，也不会自动发送消息</span><button type="button" className="kb-btn kb-btn-outline" onClick={onClose}>完成</button></div>
      </div>
    </ModalShell>
  );
}

export default AiTemplatesDialog;
