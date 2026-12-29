import React, { useEffect, useMemo, useRef, useState } from 'react';
import { rpc } from './util.js';
import { Icon } from './icons.jsx';
import { ModalShell } from './modal-shell.jsx';

function changeSummary(prefix, res) {
  const bits = [];
  if (res.updatedDocs) bits.push('更新 ' + res.updatedDocs + ' 篇文档');
  if (res.files && res.files.length) bits.push(res.files.length + ' 篇写回原文');
  if (res.collectionsUpdated) bits.push(res.collectionsUpdated + ' 个分类同步更新');
  return bits.length ? prefix + ' · ' + bits.join('，') : '';
}

export function TagManagerDialog({ ctx, tags, canWrite, onClose, onChanged, notify }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(function () { return new Set(); });
  const [editing, setEditing] = useState(null);
  const [mergeTarget, setMergeTarget] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const searchRef = useRef(null);

  useEffect(function () { if (searchRef.current) searchRef.current.focus(); }, []);
  useEffect(function () {
    setSelected(function (prev) {
      const valid = new Set((tags || []).map(function (t) { return t.name; }));
      let changed = false;
      const next = new Set();
      prev.forEach(function (name) { if (valid.has(name)) next.add(name); else changed = true; });
      return changed ? next : prev;
    });
  }, [tags]);

  const filtered = useMemo(function () {
    const needle = query.trim().toLowerCase();
    return (tags || []).filter(function (t) { return !needle || t.name.toLowerCase().includes(needle); });
  }, [tags, query]);
  const selectedNames = useMemo(function () {
    return (tags || []).filter(function (t) { return selected.has(t.name); }).map(function (t) { return t.name; });
  }, [tags, selected]);
  const allChecked = filtered.length > 0 && filtered.every(function (t) { return selected.has(t.name); });

  function toggle(name) {
    setSelected(function (prev) { const next = new Set(prev); if (next.has(name)) next.delete(name); else next.add(name); return next; });
  }
  function toggleAll() {
    setSelected(function (prev) {
      const next = new Set(prev);
      if (allChecked) filtered.forEach(function (t) { next.delete(t.name); });
      else filtered.forEach(function (t) { next.add(t.name); });
      return next;
    });
  }

  function startEdit(tag) {
    if (busy || !canWrite) return;
    setError(null);
    setEditing({ from: tag.name, value: tag.name });
  }

  async function rename() {
    if (!editing || busy) return;
    const to = editing.value.trim().replace(/^#+/, '').trim();
    if (!to) { setError('请输入新的标签名。'); return; }
    if (to === editing.from) { setEditing(null); setError(null); return; }
    setBusy('rename'); setError(null);
    try {
      const res = await rpc(ctx, 'tags.rename', { from: editing.from, to: to });
      setEditing(null);
      if (onChanged) await onChanged(res);
      const done = changeSummary('已把 #' + res.from + ' 改为 #' + res.to, res);
      notify(done || '标签没有变化', done ? 'success' : 'info');
    } catch (err) {
      setError((err && err.message) || String(err));
    } finally { setBusy(null); }
  }

  async function merge() {
    if (busy || !canWrite) return;
    const from = selectedNames.slice();
    if (!from.length) { setError('先勾选要合并的标签。'); return; }
    const to = mergeTarget.trim().replace(/^#+/, '').trim();
    if (!to) { setError('请输入合并后的标签名；可以沿用已有标签，也可以创建新名称。'); return; }
    setBusy('merge'); setError(null);
    try {
      const res = await rpc(ctx, 'tags.merge', { from: from, to: to });
      setSelected(new Set()); setMergeTarget(''); setEditing(null);
      if (onChanged) await onChanged(res);
      const done = changeSummary('已把 ' + res.from.length + ' 个标签合并为 #' + res.to, res);
      notify(done || '标签没有变化', done ? 'success' : 'info');
    } catch (err) {
      setError((err && err.message) || String(err));
    } finally { setBusy(null); }
  }

  function onKeyDown(event) {
    if (event.key !== 'Escape' || busy) return;
    if (editing) { setEditing(null); setError(null); }
    else onClose();
  }

  return (
    <ModalShell label="标签管理" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-wide kb-tagmanager" onKeyDown={onKeyDown}>
        <div className="kb-modal-head">
          <div><div className="kb-kicker">TAG MANAGER</div><h3>标签管理</h3></div>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" onClick={onClose} aria-label="关闭" disabled={!!busy}><Icon name="close" size={17} /></button>
        </div>
        <div className="kb-modal-body">
          <p className="kb-modal-lead">把写法不同的标签合并成一个，或给标签改名。来自原文 frontmatter 的会直接写回文档（自动备份）；来自元数据的改在 .kb/meta.json，并同步搜索索引与分类规则。</p>
          <div className="kb-tagmanager-toolbar">
            <label className="kb-tagmanager-search"><Icon name="search" size={15} /><input ref={searchRef} value={query} onChange={function (e) { setQuery(e.target.value); }} placeholder="筛选标签…" aria-label="筛选标签" spellCheck={false} /></label>
            <label className="kb-tagmanager-all"><input type="checkbox" checked={allChecked} onChange={toggleAll} disabled={!filtered.length} aria-label="选择当前显示的全部标签" /><span>全选当前 {filtered.length} 个</span></label>
            <span className="kb-tagmanager-total">共 {(tags || []).length} 个标签</span>
          </div>
          {error && <div className="kb-form-error" role="alert"><Icon name="alert" size={15} />{error}</div>}
          {!canWrite && <div className="kb-settings-note"><b>只读模式</b><span>当前知识库文件夹或 .kb/meta.json 不可写，可以查看标签，但不能改名或合并。</span></div>}
          {filtered.length === 0 ? (
            <div className="kb-tagmanager-empty">{query.trim() ? '没有匹配「' + query.trim() + '」的标签。' : '还没有标签。在文档右侧的「文档信息」里给笔记添加标签吧。'}</div>
          ) : (
            <div className="kb-tagmanager-list">
              {filtered.map(function (t) {
                const isEditing = editing && editing.from === t.name;
                return (
                  <div key={t.name} className={'kb-tagmanager-row' + (selected.has(t.name) ? ' is-selected' : '') + (isEditing ? ' is-editing' : '')}>
                    <input type="checkbox" className="kb-tagmanager-check" checked={selected.has(t.name)} onChange={function () { toggle(t.name); }} disabled={!!busy || isEditing} aria-label={'选择标签 #' + t.name} />
                    <div className="kb-tagmanager-main">
                      {isEditing ? (
                        <form className="kb-tagmanager-rename" onSubmit={function (e) { e.preventDefault(); rename(); }}>
                          <span className="kb-tagmanager-hash">#</span>
                          <input autoFocus value={editing.value} onChange={function (e) { setEditing(function (prev) { return prev ? { ...prev, value: e.target.value } : prev; }); }} maxLength={32} disabled={!!busy} aria-label={'标签 #' + t.name + ' 的新名称'} spellCheck={false} placeholder="新的标签名" />
                          <button type="submit" className="kb-btn kb-btn-gold kb-btn-sm" disabled={!!busy || !editing.value.trim()}>{busy === 'rename' ? '保存中…' : '保存'}</button>
                          <button type="button" className="kb-btn kb-btn-sm" onClick={function () { setEditing(null); setError(null); }} disabled={!!busy}>取消</button>
                        </form>
                      ) : (
                        <React.Fragment>
                          <span className="kb-tagmanager-name">#{t.name}</span>
                          <span className="kb-tagmanager-meta">{t.count} 篇文档 <i>·</i> 原文 {t.frontmatterCount || 0} <i>·</i> 元数据 {t.metaCount || 0}</span>
                        </React.Fragment>
                      )}
                    </div>
                    {!isEditing && <button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={function () { startEdit(t); }} disabled={!!busy || !canWrite}>改名</button>}
                  </div>
                );
              })}
            </div>
          )}
          <div className={'kb-tagmanager-merge' + (selectedNames.length ? ' has-selection' : '')}>
            <div className="kb-tagmanager-mergemark"><Icon name="link" size={15} /></div>
            <div className="kb-tagmanager-mergecopy">
              <b>{selectedNames.length ? '已选 ' + selectedNames.length + ' 个标签：' + selectedNames.map(function (n) { return '#' + n; }).join('、') : '合并标签'}</b>
              <span>{selectedNames.length ? '输入保留或新建的标签名，所选标签的文档、分类规则都会归并到它。' : '在上方勾选一个或多个标签，再填写要保留的标签名。'}</span>
            </div>
            <div className="kb-tagmanager-mergeact">
              <input value={mergeTarget} onChange={function (e) { setMergeTarget(e.target.value); }} placeholder="合并为…" aria-label="合并后的标签名" maxLength={32} disabled={!!busy || !canWrite} spellCheck={false} onKeyDown={function (e) { if (e.key === 'Enter') { e.preventDefault(); merge(); } }} />
              <button type="button" className="kb-btn kb-btn-gold kb-btn-sm" onClick={merge} disabled={!!busy || !canWrite || !selectedNames.length || !mergeTarget.trim()}>{busy === 'merge' ? '合并中…' : '合并所选'}</button>
            </div>
          </div>
        </div>
        <div className="kb-modal-foot">
          <span className="kb-tagmanager-footnote">改名与合并不会删除任何文档；原文被改写前会自动保存历史版本。</span>
          <button type="button" className="kb-btn" onClick={onClose} disabled={!!busy}>完成</button>
        </div>
      </div>
    </ModalShell>
  );
}
