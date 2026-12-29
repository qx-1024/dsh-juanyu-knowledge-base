import React, { useMemo, useState } from 'react';
import { rpc } from './util.js';
import { Icon } from './icons.jsx';
import { ModalShell } from './modal-shell.jsx';

function parseTagList(text) {
  const out = [];
  const seen = new Set();
  String(text || '').split(/[,，、\n]+/).forEach(function (part) {
    const value = part.trim().replace(/^#+/, '').trim();
    if (!value) return;
    const key = value.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(value);
  });
  return out;
}

export function BatchTagDialog({ ctx, items, docs, skipWritePaths, canWrite, onClose, onCompleted, notify }) {
  const [addText, setAddText] = useState('');
  const [removeText, setRemoveText] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [batchResult, setBatchResult] = useState(null);
  const [writeResult, setWriteResult] = useState(null);

  const docsByPath = useMemo(function () {
    const map = new Map();
    (docs || []).forEach(function (doc) { map.set(doc.path, doc); });
    return map;
  }, [docs]);
  const files = useMemo(function () {
    const wanted = new Set();
    const dirPrefixes = [];
    (items || []).forEach(function (item) {
      if (item.type === 'dir') dirPrefixes.push(item.path + '/');
      else wanted.add(item.path);
    });
    const out = [];
    docsByPath.forEach(function (_doc, p) {
      if (wanted.has(p) || dirPrefixes.some(function (prefix) { return p.startsWith(prefix); })) out.push(p);
    });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }, [items, docsByPath]);
  const writeTargets = useMemo(function () {
    return files.filter(function (p) { return !(skipWritePaths && skipWritePaths.has(p)); });
  }, [files, skipWritePaths]);
  const bases = useMemo(function () {
    const out = {};
    writeTargets.forEach(function (p) {
      const doc = docsByPath.get(p);
      if (doc) out[p] = { mtime: doc.mtime, size: doc.size };
    });
    return out;
  }, [writeTargets, docsByPath]);

  async function applyTags() {
    const add = parseTagList(addText);
    const remove = parseTagList(removeText);
    if (!add.length && !remove.length) { setError('请至少填写一个要添加或移除的标签。'); return; }
    if (!files.length) { setError('当前没有可处理的文档。'); return; }
    setBusy('batch');
    setError('');
    try {
      const res = await rpc(ctx, 'tags.batch', { paths: files, add: add, remove: remove });
      setBatchResult(res);
      const failed = res.failed || [];
      if (res.updated && res.updated.length) {
        setAddText('');
        setRemoveText('');
      }
      if (onCompleted) await onCompleted(res, 'batch');
      if (failed.length) notify('已更新 ' + (res.updated || []).length + ' 篇，' + failed.length + ' 篇失败', 'info');
      else if (res.updated && res.updated.length) notify('已更新 ' + res.updated.length + ' 篇文档的标签', 'success');
      else notify('所选文档的标签没有变化', 'info');
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }

  async function writeBack() {
    if (!writeTargets.length) { setError('没有可写回原文的文档。'); return; }
    setBusy('write');
    setError('');
    try {
      const res = await rpc(ctx, 'tags.batchWrite', { paths: writeTargets, bases: bases });
      setWriteResult(res);
      if (onCompleted) await onCompleted(res, 'write');
      const written = (res.written || []).length;
      const failed = (res.failed || []).length;
      const skipped = (res.skipped || []).length;
      if (failed) notify('已写回 ' + written + ' 篇，' + failed + ' 篇因冲突或错误未写回', 'info');
      else notify('已写回 ' + written + ' 篇，跳过 ' + skipped + ' 篇', written ? 'success' : 'info');
    } catch (err) {
      setError(err && err.message ? err.message : String(err));
    } finally {
      setBusy('');
    }
  }

  const previewFiles = files.slice(0, 6);
  return (
    <ModalShell label="批量管理标签" className="kb-modal-wide" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-wide">
      <div className="kb-modal-head">
        <div>
          <div className="kb-modal-kicker">BATCH TAGS</div>
          <h2>批量管理标签</h2>
        </div>
        <button type="button" className="kb-iconbtn" aria-label="关闭" onClick={onClose} disabled={!!busy}><Icon name="close" size={18} /></button>
      </div>
      <div className="kb-modal-body kb-batch-tag">
        {error ? <div className="kb-form-error" role="alert">{error}</div> : null}
        <div className="kb-batch-selection">
          <div className="kb-manage-label">已选 {items.length} 项，共 {files.length} 篇文档</div>
          {previewFiles.length ? (
            <div className="kb-bt-files">
              {previewFiles.map(function (p) {
                return <div className="kb-bt-file" key={p}><span className="kb-bt-ico"><Icon name="file" size={14} /></span><span className="kb-bt-name">{p}</span></div>;
              })}
              {files.length > previewFiles.length ? <div className="kb-bt-more">还有 {files.length - previewFiles.length} 篇…</div> : null}
            </div>
          ) : <div className="kb-settings-note">所选项目里没有文档。若选择了空文件夹，请返回后重新选择。</div>}
        </div>
        <section className="kb-batch-section">
          <h3>添加或移除标签</h3>
          <p className="kb-batch-hint">修改会先保存在知识库的 <code>.kb/meta.json</code> 中，不改动原文件。多个标签用逗号分隔，单篇最多 20 个标签。此操作会覆盖所选文档原有的标签来源，使这些标签以元数据为准。</p>
          <div className="kb-batch-two">
            <label className="kb-field"><span>添加标签</span><input type="text" value={addText} onChange={function (e) { setAddText(e.target.value); }} placeholder="例如：项目, 待整理" disabled={!!busy || !canWrite} /></label>
            <label className="kb-field"><span>移除标签</span><input type="text" value={removeText} onChange={function (e) { setRemoveText(e.target.value); }} placeholder="例如：草稿" disabled={!!busy || !canWrite} /></label>
          </div>
          <div className="kb-batch-actions">
            <button type="button" className="kb-btn kb-btn-gold" onClick={applyTags} disabled={!!busy || !canWrite || !files.length}><Icon name="tag" size={15} />{busy === 'batch' ? '正在应用…' : '应用标签修改'}</button>
          </div>
          {batchResult ? (
            <div className="kb-batch-result" role="status">
              <div>已更新 <b>{batchResult.updated.length}</b> 篇，未变化 <b>{batchResult.unchanged.length}</b> 篇，失败 <b>{batchResult.failed.length}</b> 篇。</div>
              {batchResult.failed.length ? <ul className="kb-batch-fail">{batchResult.failed.slice(0, 6).map(function (f) { return <li key={f.path}>{f.path}：{f.message}</li>; })}</ul> : null}
            </div>
          ) : null}
        </section>
        <section className="kb-batch-section">
          <h3>把标签写回原文</h3>
          <p className="kb-batch-hint">只处理标签来源为“元数据覆盖”、且不大于 2 MB 的 Markdown 文档。写回时会在 frontmatter 中生成 <code>tags</code>，原文件会先备份到 <code>.kb/backups</code>。标签已经在原文、非 Markdown 或超过 2 MB 的文件会自动跳过，修改后可以再次点击「把标签写回原文」处理刚批量改过标签的文档。</p>
          <div className="kb-batch-actions">
            <button type="button" className="kb-btn kb-btn-outline" onClick={writeBack} disabled={!!busy || !canWrite || !writeTargets.length}><Icon name="save" size={15} />{busy === 'write' ? '正在写回…' : '把标签写回原文'}</button>
            <span className="kb-batch-hint-inline">可写回 {writeTargets.length} 篇；其余 {files.length - writeTargets.length} 篇已在原文、非 Markdown、超过 2 MB 或暂不支持写回，会自动跳过</span>
          </div>
          {writeResult ? (
            <div className="kb-batch-result" role="status">
              <div>已写回 <b>{writeResult.written.length}</b> 篇，未变化 <b>{writeResult.unchanged.length}</b> 篇，跳过 <b>{writeResult.skipped.length}</b> 篇，失败 <b>{writeResult.failed.length}</b> 篇。</div>
              {writeResult.skipped.length ? <ul className="kb-batch-fail">{writeResult.skipped.slice(0, 4).map(function (s) { return <li key={s.path}>{s.path}：{s.message}</li>; })}</ul> : null}
              {writeResult.failed.length ? <ul className="kb-batch-fail">{writeResult.failed.slice(0, 4).map(function (f) { return <li key={f.path}>{f.path}：{f.message}</li>; })}</ul> : null}
            </div>
          ) : null}
        </section>
        {!canWrite ? <div className="kb-settings-note">当前知识库处于只读模式，无法批量修改标签。</div> : null}
      </div>
      <div className="kb-modal-foot">
        <span className="kb-batch-footnote">建议先改标签，再按需写回原文。</span>
        <button type="button" className="kb-btn kb-btn-outline" onClick={onClose} disabled={!!busy}>关闭</button>
      </div>
      </div>
    </ModalShell>
  );
}
