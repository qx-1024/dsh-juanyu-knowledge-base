import React, { useEffect, useMemo, useRef, useState } from 'react';
import { rpc, formatSize, formatTime, dirname } from './util.js';
import { Icon } from './icons.jsx';
import { ModalShell } from './modal-shell.jsx';
import { FolderSelect } from './folder-select.jsx';

const IMPORT_LIMIT = 24 * 1024 * 1024;

function ErrorBox({ children }) {
  if (!children) return null;
  return <div className="kb-form-error" role="alert"><Icon name="alert" size={15} /><span>{children}</span></div>;
}

function rootDirOption(directories) {
  const list = Array.isArray(directories) ? directories.slice() : [];
  if (!list.some(function (d) { return d.path === ''; })) list.unshift({ name: '根目录', path: '', count: 0 });
  return list;
}

// 选中文件夹时忽略其内部子项，避免同一批操作重复处理同一个子树。
export function prunePaths(paths) {
  const sorted = Array.from(new Set((paths || []).filter(Boolean))).sort(function (a, b) { return a.length - b.length; });
  const out = [];
  sorted.forEach(function (p) {
    if (!out.some(function (q) { return p === q || p.startsWith(q + '/'); })) out.push(p);
  });
  return out;
}

/* ---------- create an empty folder ---------- */
export function NewFolderDialog({ ctx, directories, initialParent, onClose, onDone }) {
  const options = useMemo(function () { return rootDirOption(directories); }, [directories]);
  const initial = options.some(function (d) { return d.path === (initialParent || ''); }) ? (initialParent || '') : '';
  const [name, setName] = useState('');
  const [parent, setParent] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(event) {
    if (event) event.preventDefault();
    const clean = name.trim();
    if (!clean) { setError('请输入文件夹名称。'); return; }
    setBusy(true); setError(null);
    try {
      const res = await rpc(ctx, 'folder.create', { parent: parent || '', name: clean });
      onDone(res, parent || '');
    } catch (err) { setError((err && err.message) || String(err)); setBusy(false); }
  }
  return (
    <ModalShell label="新建文件夹" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-small">
      <div className="kb-modal-head"><div><div className="kb-kicker">NEW FOLDER</div><h2>新建文件夹</h2></div><button type="button" className="kb-modal-x" aria-label="关闭" onClick={onClose} disabled={busy}><Icon name="close" size={16} /></button></div>
      <form className="kb-modal-body kb-manage-form" onSubmit={submit}>
        <label className="kb-field"><span>文件夹名称</span><input value={name} onChange={function (e) { setName(e.target.value); setError(null); }} placeholder="例如：读书笔记" maxLength={80} disabled={busy} autoFocus /></label>
        <div className="kb-field"><FolderSelect label="创建在" value={parent} options={options} onChange={setParent} disabled={busy} /></div>
        <p className="kb-manage-note">文件夹会直接创建在本地知识库中，可以用「管理」重命名、移动或移入回收站。</p>
        <ErrorBox>{error}</ErrorBox>
        <div className="kb-modal-foot"><button type="button" className="kb-btn kb-btn-outline" onClick={onClose} disabled={busy}>取消</button><button type="submit" className="kb-btn kb-btn-gold" disabled={busy || !name.trim()}>{busy ? '创建中…' : '创建文件夹'}</button></div>
      </form>
      </div>
    </ModalShell>
  );
}

/* ---------- import local files into the vault ---------- */
function readFileBase64(file) {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onload = function () { const text = String(reader.result || ''); resolve(text.slice(text.indexOf(',') + 1)); };
    reader.onerror = function () { reject(new Error('浏览器无法读取这个文件')); };
    reader.readAsDataURL(file);
  });
}

export function ImportDialog({ ctx, directories, initialDir, initialFiles, canWrite, onClose, onImported, notify }) {
  const options = useMemo(function () { return rootDirOption(directories); }, [directories]);
  const [dir, setDir] = useState(initialDir || '');
  const [files, setFiles] = useState(function () { return Array.from(initialFiles || []); });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  function pick(list) {
    const next = Array.from(list || []);
    if (next.length) { setFiles(next); setError(null); }
  }
  async function submit() {
    if (!canWrite) { setError('当前知识库是只读的，无法导入文件。'); return; }
    if (!files.length) { setError('先选择要导入的文件。'); return; }
    setBusy(true); setError(null);
    const imported = []; const failed = []; const failedFiles = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgress({ index: i + 1, total: files.length, name: file.name, imported: imported.length, failed: failed.length });
      if (file.size > IMPORT_LIMIT) { failed.push(file.name + '（超过 24 MB）'); failedFiles.push(file); continue; }
      try {
        const data = await readFileBase64(file);
        const res = await rpc(ctx, 'doc.import', { dir: dir || '', name: file.name, data: data });
        imported.push(res);
      } catch (err) { failed.push(file.name + '：' + ((err && err.message) || String(err))); failedFiles.push(file); }
    }
    setBusy(false); setProgress(null);
    if (imported.length) onImported(imported, dir || '');
    if (failed.length) {
      setError((imported.length ? '已导入 ' + imported.length + ' 个，另有 ' + failed.length + ' 个未导入：' : '没有文件导入成功：') + failed.join('；'));
      setFiles(failedFiles);
    } else if (notify) { onClose(); }
  }
  return (
    <ModalShell label="导入本地文件" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-small">
      <div className="kb-modal-head"><div><div className="kb-kicker">IMPORT</div><h2>导入本地文件</h2></div><button type="button" className="kb-modal-x" aria-label="关闭" onClick={onClose} disabled={busy}><Icon name="close" size={16} /></button></div>
      <div className="kb-modal-body kb-manage-form">
        <div className="kb-field"><FolderSelect label="导入到" value={dir} options={options} onChange={setDir} disabled={busy} /></div>
        <div className={'kb-dropzone' + (dragging ? ' is-drag' : '')} onDragOver={function (e) { e.preventDefault(); setDragging(true); }} onDragLeave={function () { setDragging(false); }} onDrop={function (e) { e.preventDefault(); setDragging(false); pick(e.dataTransfer && e.dataTransfer.files); }}>
          <input ref={inputRef} className="kb-fileinput" type="file" multiple onChange={function (e) { pick(e.target.files); e.target.value = ''; }} disabled={busy || !canWrite} aria-label="选择要导入的文件" />
          <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { if (inputRef.current) inputRef.current.click(); }} disabled={busy || !canWrite}><Icon name="upload" size={15} />选择文件</button>
          <span className="kb-dropzone-hint">或把文件拖到这里 · 可多选</span>
        </div>
        {files.length > 0 && <ul className="kb-import-list">{files.map(function (f, i) { return <li key={f.name + '-' + i}><Icon name="file" size={14} /><span>{f.name}</span><em>{formatSize(f.size)}</em></li>; })}</ul>}
        <p className="kb-manage-note">支持 Markdown、TXT、代码/数据、图片、PDF 与 Office（DOCX / XLSX / PPTX），单个文件不超过 24 MB。同名文件会自动改名，不会覆盖已有内容。文件会复制到知识库，原位置的文件保持不动，因此也可以直接从其他磁盘导入。</p>
        {progress && (
          <div className="kb-import-progress" role="status" aria-live="polite">
            <div className="kb-import-progress-head"><span>正在导入 {progress.index} / {progress.total} · {progress.name}</span><b>{Math.round(((progress.index - 1) / progress.total) * 100)}%</b></div>
            <div className="kb-import-progress-track" aria-hidden="true"><span style={{ width: Math.round(((progress.index - 1) / progress.total) * 100) + '%' }} /></div>
            <div className="kb-import-progress-meta">已完成 {progress.index - 1} 项 · 成功 {progress.imported} · 失败 {progress.failed}</div>
          </div>
        )}
        <ErrorBox>{error}</ErrorBox>
        {!canWrite && <p className="kb-manage-note kb-manage-readonly">当前知识库是只读的，暂时不能导入文件。</p>}
      </div>
      <div className="kb-modal-foot"><button type="button" className="kb-btn kb-btn-outline" onClick={onClose} disabled={busy}>取消</button><button type="button" className="kb-btn kb-btn-gold" onClick={submit} disabled={busy || !canWrite || !files.length}>{busy ? '导入中…' : files.length ? '导入 ' + files.length + ' 个文件' : '导入文件'}</button></div>
      </div>
    </ModalShell>
  );
}

/* ---------- batch file management ---------- */
function BatchItemList({ items }) {
  return (
    <ul className="kb-batch-list" aria-label="已选项目">
      {items.map(function (item) {
        return <li key={item.path}><span className="kb-batch-ico"><Icon name={item.type === 'dir' ? 'folder' : 'file'} size={15} /></span><span className="kb-batch-name">{item.name}</span><span className="kb-batch-path">{item.path}</span></li>;
      })}
    </ul>
  );
}

export function BatchMoveDialog({ ctx, items, directories, canWrite, onClose, onCompleted }) {
  const initialParent = useMemo(function () {
    if (!items.length) return '';
    const first = dirname(items[0].path);
    return items.every(function (i) { return dirname(i.path) === first; }) ? first : '';
  }, []);
  const options = useMemo(function () {
    const all = rootDirOption(directories);
    const blocked = items.filter(function (i) { return i.type === 'dir'; }).map(function (i) { return i.path; });
    return all.filter(function (d) { return !blocked.some(function (p) { return d.path === p || d.path.startsWith(p + '/'); }); });
  }, [directories, items]);
  const [remaining, setRemaining] = useState(items);
  const [targetDir, setTargetDir] = useState(initialParent);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState(null);
  const movable = remaining.filter(function (i) { return dirname(i.path) !== (targetDir || ''); });
  const skipped = remaining.length - movable.length;
  async function submit() {
    if (!canWrite) { setError('当前知识库是只读的，无法移动项目。'); return; }
    if (!movable.length) { setError('所选项目已经全部在这个位置，请选择其他目标文件夹。'); return; }
    setBusy(true); setError(null);
    const moved = []; const failed = [];
    for (let i = 0; i < movable.length; i++) {
      const item = movable[i];
      setProgress('正在移动 ' + (i + 1) + ' / ' + movable.length + ' · ' + item.name);
      try {
        const res = await rpc(ctx, 'entry.move', { path: item.path, dir: targetDir || '' });
        moved.push({ from: item.path, to: res.path });
      } catch (err) { failed.push({ path: item.path, name: item.name, type: item.type, message: (err && err.message) || String(err) }); }
    }
    setProgress(''); setBusy(false);
    if (onCompleted) await onCompleted({ moved: moved, failed: failed, targetDir: targetDir || '' });
    if (failed.length) {
      setRemaining(failed.map(function (f) { return { path: f.path, name: f.name, type: f.type }; }));
      setError((moved.length ? '已移动 ' + moved.length + ' 项，另有 ' + failed.length + ' 项未移动：' : '没有项目移动成功：') + failed.map(function (f) { return f.name + '（' + f.message + '）'; }).join('；'));
    } else { onClose(); }
  }
  return (
    <ModalShell label="批量移动" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-small">
        <div className="kb-modal-head"><div><div className="kb-kicker">BATCH · MOVE</div><h2>移动 {remaining.length} 个项目</h2><p className="kb-manage-sub">文件夹会连同内部内容一起移动；文档标签与分类规则保持不变。</p></div><button type="button" className="kb-modal-x" aria-label="关闭" onClick={onClose} disabled={busy}><Icon name="close" size={16} /></button></div>
        <div className="kb-modal-body kb-manage-form">
          {!canWrite && <p className="kb-manage-note kb-manage-readonly">当前知识库是只读的，无法移动项目。</p>}
          <BatchItemList items={remaining} />
          <div className="kb-field"><FolderSelect label="目标文件夹" value={targetDir} options={options} onChange={function (v) { setTargetDir(v); setError(null); }} disabled={busy} /></div>
          {skipped > 0 && <p className="kb-manage-hint">其中 {skipped} 项已经位于目标文件夹，会跳过。</p>}
          {progress && <div className="kb-manage-progress" role="status">{progress}</div>}
          <ErrorBox>{error}</ErrorBox>
        </div>
        <div className="kb-modal-foot"><button type="button" className="kb-btn kb-btn-outline" onClick={onClose} disabled={busy}>取消</button><button type="button" className="kb-btn kb-btn-gold" onClick={submit} disabled={!canWrite || busy || !movable.length}>{busy ? '移动中…' : '移动 ' + movable.length + ' 项'}</button></div>
      </div>
    </ModalShell>
  );
}

export function BatchDeleteDialog({ ctx, items, canWrite, onClose, onCompleted }) {
  const [remaining, setRemaining] = useState(items);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState(null);
  async function submit() {
    if (!canWrite) { setError('当前知识库是只读的，无法删除项目。'); return; }
    setBusy(true); setError(null);
    const removed = []; const failed = [];
    for (let i = 0; i < remaining.length; i++) {
      const item = remaining[i];
      setProgress('正在移入回收站 ' + (i + 1) + ' / ' + remaining.length + ' · ' + item.name);
      try { await rpc(ctx, 'entry.delete', { path: item.path }); removed.push(item); }
      catch (err) { failed.push({ path: item.path, name: item.name, type: item.type, message: (err && err.message) || String(err) }); }
    }
    setProgress(''); setBusy(false);
    if (onCompleted) await onCompleted({ removed: removed, failed: failed });
    if (failed.length) {
      setRemaining(failed.map(function (f) { return { path: f.path, name: f.name, type: f.type }; }));
      setError((removed.length ? '已移入回收站 ' + removed.length + ' 项，另有 ' + failed.length + ' 项未处理：' : '没有项目移入回收站：') + failed.map(function (f) { return f.name + '（' + f.message + '）'; }).join('；'));
    } else { onClose(); }
  }
  return (
    <ModalShell label="批量移入回收站" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-small">
        <div className="kb-modal-head"><div><div className="kb-kicker">BATCH · TRASH</div><h2>移入回收站</h2><p className="kb-manage-sub">不会立即永久删除，之后可以在回收站恢复到原位置。</p></div><button type="button" className="kb-modal-x" aria-label="关闭" onClick={onClose} disabled={busy}><Icon name="close" size={16} /></button></div>
        <div className="kb-modal-body kb-manage-form">
          <p className="kb-manage-note">确定把以下 {remaining.length} 项移入回收站吗？{remaining.some(function (i) { return i.type === 'dir'; }) ? '选中的文件夹会连同内部内容一起移入。' : ''}</p>
          <BatchItemList items={remaining} />
          {progress && <div className="kb-manage-progress" role="status">{progress}</div>}
          <ErrorBox>{error}</ErrorBox>
        </div>
        <div className="kb-modal-foot"><button type="button" className="kb-btn kb-btn-outline" onClick={onClose} disabled={busy}>取消</button><button type="button" className="kb-btn kb-btn-danger" onClick={submit} disabled={!canWrite || busy}>{busy ? '处理中…' : '确认移入回收站'}</button></div>
      </div>
    </ModalShell>
  );
}

/* ---------- trash ---------- */
export function TrashDialog({ ctx, canWrite, onClose, onRestored, notify }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [reload, setReload] = useState(0);
  useEffect(function () {
    let alive = true;
    setLoading(true);
    rpc(ctx, 'trash.list').then(function (res) { if (alive) { setItems(res.items || []); setLoading(false); } }).catch(function (err) { if (alive) { setError((err && err.message) || String(err)); setLoading(false); } });
    return function () { alive = false; };
  }, [ctx, reload]);
  async function restore(item) {
    setBusy(item.id); setError(null);
    try {
      const res = await rpc(ctx, 'trash.restore', { id: item.id });
      notify('已恢复「' + item.name + '」', 'success');
      if (onRestored) onRestored(item, res);
      setConfirm(null); setReload(function (n) { return n + 1; });
    } catch (err) { setError((err && err.message) || String(err)); }
    setBusy('');
  }
  async function purge(item) {
    setBusy(item.id); setError(null);
    try { await rpc(ctx, 'trash.delete', { id: item.id }); notify('已永久删除「' + item.name + '」', 'info'); setConfirm(null); setReload(function (n) { return n + 1; }); }
    catch (err) { setError((err && err.message) || String(err)); }
    setBusy('');
  }
  async function emptyTrash() {
    setBusy('__all__'); setError(null);
    try { const res = await rpc(ctx, 'trash.empty'); notify('已清空回收站（' + (res.removed || 0) + ' 项）', 'info'); setConfirm(null); setReload(function (n) { return n + 1; }); }
    catch (err) { setError((err && err.message) || String(err)); }
    setBusy('');
  }
  return (
    <ModalShell label="回收站" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-wide">
      <div className="kb-modal-head"><div><div className="kb-kicker">TRASH</div><h2>回收站</h2><p className="kb-manage-sub">删除的项目会先来到这里，确认不需要后再永久清除。</p></div><button type="button" className="kb-modal-x" aria-label="关闭" onClick={onClose} disabled={!!busy}><Icon name="close" size={16} /></button></div>
      <div className="kb-modal-body kb-manage-form">
        <ErrorBox>{error}</ErrorBox>
        {loading ? <div className="kb-manage-loading"><span className="kb-spinner kb-spinner-ink" />正在读取回收站…</div> : items.length === 0 ? <div className="kb-manage-empty"><Icon name="trash" size={26} /><b>回收站是空的</b><span>被移入回收站的文件和文件夹会显示在这里，可以恢复到原位置。</span></div> : (
          <ul className="kb-trash-list">
            {items.map(function (item) {
              const working = busy === item.id;
              const asking = confirm === item.id;
              return (
                <li key={item.id} className="kb-trash-item">
                  <span className="kb-trash-ico"><Icon name={item.kind === 'folder' ? 'folder' : 'file'} size={17} /></span>
                  <div className="kb-trash-main"><b>{item.name}</b><span>{item.originalPath}{item.size ? ' · ' + formatSize(item.size) : ''} · {formatTime(item.deletedAtMs)}</span></div>
                  {asking ? (
                    <div className="kb-trash-confirm"><span>{confirm === 'empty' ? '' : '永久删除后无法恢复。'}</span><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { setConfirm(null); }} disabled={!!busy}>取消</button><button type="button" className="kb-btn kb-btn-danger kb-btn-sm" onClick={function () { purge(item); }} disabled={!!busy}>{working ? '删除中…' : '确认永久删除'}</button></div>
                  ) : (
                    <div className="kb-trash-actions"><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { restore(item); }} disabled={!canWrite || !!busy}>恢复</button><button type="button" className="kb-btn kb-btn-quiet kb-btn-sm kb-btn-quiet-danger" onClick={function () { setConfirm(item.id); }} disabled={!canWrite || !!busy}>永久删除</button></div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {confirm === 'empty' && <div className="kb-manage-confirm"><span>确定清空回收站吗？其中 {items.length} 项将被永久删除，无法恢复。</span><div><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { setConfirm(null); }} disabled={!!busy}>取消</button><button type="button" className="kb-btn kb-btn-danger kb-btn-sm" onClick={emptyTrash} disabled={!!busy}>{busy === '__all__' ? '清空中…' : '确认清空'}</button></div></div>}
        <p className="kb-manage-note">恢复时会放回原来的文件夹；如果原位置已有同名项目，需要先处理同名项。回收站内容保存在知识库的 .kb/trash 中。</p>
      </div>
      <div className="kb-modal-foot"><button type="button" className="kb-btn kb-btn-outline" onClick={onClose} disabled={!!busy}>关闭</button>{items.length > 0 && canWrite && confirm !== 'empty' && <button type="button" className="kb-btn kb-btn-danger" onClick={function () { setConfirm('empty'); }} disabled={!!busy}>清空回收站</button>}</div>
      </div>
    </ModalShell>
  );
}

/* ---------- manage a file or folder: rename / move / trash / versions ---------- */
export function EntryDialog({ ctx, node, directories, canWrite, onClose, onChanged, onNewNote }) {
  const isDir = node.type === 'dir';
  const originalParent = dirname(node.path);
  const allOptions = useMemo(function () { return rootDirOption(directories); }, [directories]);
  const moveOptions = useMemo(function () {
    if (!isDir) return allOptions;
    const prefix = node.path + '/';
    return allOptions.filter(function (d) { return d.path !== node.path && !(d.path + '/').startsWith(prefix); });
  }, [allOptions, isDir, node.path]);
  const [name, setName] = useState(node.name);
  const [targetDir, setTargetDir] = useState(originalParent);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [versions, setVersions] = useState([]);
  const [versionsState, setVersionsState] = useState(isDir ? 'none' : 'loading');
  const [restoreName, setRestoreName] = useState(null);
  const [restoreConflict, setRestoreConflict] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(function () {
    if (isDir) return undefined;
    let alive = true;
    setVersionsState('loading');
    rpc(ctx, 'backup.list', { path: node.path }).then(function (res) { if (alive) { setVersions(res.items || []); setVersionsState('ready'); } }).catch(function () { if (alive) { setVersionsState('error'); } });
    return function () { alive = false; };
  }, [ctx, isDir, node.path, reloadKey]);
  async function act(kind, fn) {
    setBusy(kind); setError(null);
    try { const res = await fn(); onChanged(kind, res); }
    catch (err) { setError((err && err.message) || String(err)); setBusy(''); }
  }
  function rename() {
    const clean = name.trim();
    if (!clean) { setError('名称不能为空。'); return; }
    if (clean === node.name) { setError('名称没有变化。'); return; }
    act('rename', function () { return rpc(ctx, 'entry.rename', { path: node.path, name: clean }); });
  }
  function move() {
    if ((targetDir || '') === originalParent) { setError('目标位置和当前位置相同。'); return; }
    act('move', function () { return rpc(ctx, 'entry.move', { path: node.path, dir: targetDir || '' }); });
  }
  function remove() {
    act('delete', function () { return rpc(ctx, 'entry.delete', { path: node.path }); });
  }
  async function restore() {
    if (!restoreName) return;
    setBusy('restore'); setError(null);
    try {
      let info = null;
      try { info = await rpc(ctx, 'doc.get', { path: node.path }); } catch (_e) { info = null; }
      const payload = { path: node.path, name: restoreName, force: restoreConflict === true };
      if (info && info.mtime != null) { payload.baseMtime = info.mtime; payload.baseSize = info.size; }
      const res = await rpc(ctx, 'backup.restore', payload);
      setReloadKey(function (n) { return n + 1; });
      onChanged('restore', res);
    } catch (err) {
      if (err && err.code === 'knowledge-base/conflict') { setRestoreConflict(true); setError('这份文档在刚才又被修改过。确定仍然恢复所选版本吗？当前内容会先自动备份。'); }
      else setError((err && err.message) || String(err));
      setBusy('');
    }
  }
  const unchangedName = name.trim() === node.name;
  const unchangedDir = (targetDir || '') === originalParent;
  return (
    <ModalShell label={'管理 ' + node.name} onDismiss={busy ? null : onClose}>
      <div className="kb-modal">
      <div className="kb-modal-head"><div><div className="kb-kicker">{isDir ? 'FOLDER' : 'DOCUMENT'} · MANAGE</div><h2 className="kb-manage-title"><Icon name={isDir ? 'folder' : 'file'} size={19} /><span>{node.name}</span></h2><p className="kb-manage-sub">{node.path}</p></div><button type="button" className="kb-modal-x" aria-label="关闭" onClick={onClose} disabled={!!busy}><Icon name="close" size={16} /></button></div>
      <div className="kb-modal-body kb-manage-form">
        {!canWrite && <p className="kb-manage-note kb-manage-readonly">当前知识库是只读的，只能查看历史版本，不能修改文件。</p>}
        <ErrorBox>{error}</ErrorBox>
        <section className="kb-manage-section"><h3>名称</h3><div className="kb-manage-inline"><input aria-label="名称" className="kb-manage-input" value={name} onChange={function (e) { setName(e.target.value); setError(null); }} onKeyDown={function (e) { if (e.key === 'Enter' && canWrite && !unchangedName && !busy) rename(); }} disabled={!canWrite || !!busy} maxLength={160} /><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={rename} disabled={!canWrite || !!busy || unchangedName}>{busy === 'rename' ? '重命名中…' : '重命名'}</button></div><p className="kb-manage-hint">{isDir ? '重命名文件夹后，里面文档的路径会一起更新。' : '请保留文件扩展名（例如 .md、.txt），扩展名决定打开与预览的方式。'}</p></section>
        <section className="kb-manage-section"><h3>位置</h3><FolderSelect label="移动到" value={targetDir} options={moveOptions} onChange={setTargetDir} disabled={!canWrite || !!busy} /><div className="kb-manage-inline kb-manage-actions"><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={move} disabled={!canWrite || !!busy || unchangedDir}>{busy === 'move' ? '移动中…' : '移动到这里'}</button></div>{isDir && <p className="kb-manage-hint">只能移动到当前文件夹之外的其他位置。</p>}</section>
        {isDir && canWrite && <section className="kb-manage-section"><h3>内容</h3><div className="kb-manage-inline"><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { onClose(); onNewNote(node.path); }} disabled={!!busy}><Icon name="plus" size={14} />在此新建笔记</button></div></section>}
        {!isDir && <section className="kb-manage-section"><h3>历史版本 <em>最近 10 份</em></h3>{versionsState === 'loading' ? <div className="kb-manage-loading"><span className="kb-spinner kb-spinner-ink" />正在读取历史版本…</div> : versionsState === 'error' ? <p className="kb-manage-hint">暂时无法读取历史版本，请关闭后重试。</p> : versions.length === 0 ? <p className="kb-manage-hint">还没有历史版本。每次保存这份文档前，知识库都会自动备份旧内容。</p> : (
          <ul className="kb-version-list">
            {versions.map(function (v, i) {
              return <li key={v.name} className="kb-version-item"><div><b>{formatTime(v.mtime)}</b><span>{formatSize(v.size)}{i === 0 ? ' · 最近一次备份' : ''}</span></div>{(restoreName === v.name && canWrite) ? (
                <div className="kb-version-confirm">{restoreConflict ? <span>仍然恢复这个版本？</span> : <span>用这个版本替换当前内容？</span>}<div><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { setRestoreName(null); setRestoreConflict(false); setError(null); }} disabled={!!busy}>取消</button><button type="button" className="kb-btn kb-btn-gold kb-btn-sm" onClick={restore} disabled={!!busy}>{busy === 'restore' ? '恢复中…' : restoreConflict ? '仍然恢复' : '确认恢复'}</button></div></div>
              ) : <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { setRestoreName(v.name); setRestoreConflict(false); setError(null); }} disabled={!canWrite || !!busy}>恢复此版本</button>}</li>;
            })}
          </ul>
        )}<p className="kb-manage-hint">恢复前会先把当前内容备份一份，所以恢复操作本身也可以撤回。</p></section>}
        <section className="kb-manage-section kb-manage-danger"><h3>移入回收站</h3>{confirmDelete ? <div className="kb-manage-confirm"><span>确定把{isDir ? '文件夹' : '文件'}「{node.name}」移入回收站吗？{isDir ? '里面的全部内容会一起移入。' : ''}之后可以在回收站恢复到原位置。</span><div><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { setConfirmDelete(false); }} disabled={!!busy}>取消</button><button type="button" className="kb-btn kb-btn-danger kb-btn-sm" onClick={remove} disabled={!!busy}>{busy === 'delete' ? '移入中…' : '确认移入回收站'}</button></div></div> : <div className="kb-manage-inline"><button type="button" className="kb-btn kb-btn-danger kb-btn-sm" onClick={function () { setConfirmDelete(true); setError(null); }} disabled={!canWrite || !!busy}><Icon name="trash" size={14} />移到回收站</button><span className="kb-manage-hint">不会立即永久删除，可以先在回收站里找回。</span></div>}</section>
      </div>
      <div className="kb-modal-foot"><button type="button" className="kb-btn kb-btn-outline" onClick={onClose} disabled={!!busy}>关闭</button></div>
      </div>
    </ModalShell>
  );
}
