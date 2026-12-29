import React from 'react';
import { ModalShell } from './modal-shell.jsx';
import { Icon } from './icons.jsx';
import { formatSize, formatTime } from './util.js';
import { draftStatusText } from './draft-queue.js';

export function DraftQueueDialog({ root, drafts, activePath, activeDirty, canWrite, busyPath, onClose, onOpen, onRetry, onRemove, onClearAll }) {
  const items = Object.keys(drafts || {}).map(function (key) { return drafts[key]; }).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
  const bytes = items.reduce(function (sum, item) { return sum + (item.bytes || 0); }, 0);
  const clearBlocked = !items.length || !canWrite || !!(activePath && activeDirty) || !!busyPath;
  return (
    <ModalShell label="本地草稿队列" onDismiss={onClose}>
      <div className="kb-modal kb-modal-wide kb-draft-modal" role="document">
        <div className="kb-modal-head">
          <div><div className="kb-eyebrow">LOCAL DRAFTS</div><h2>本地草稿</h2></div>
          <button type="button" className="kb-iconbtn" aria-label="关闭" onClick={onClose}><Icon name="close" size={18} /></button>
        </div>
        <div className="kb-modal-body">
          <p className="kb-draft-note">编辑中尚未写入本地文件的修改会自动暂存在当前浏览器（localStorage），按知识库根目录隔离，最多保留 20 条、合计约 3 MB，不会写入知识库文件夹。切换文档或关闭 DSH 后草稿仍在；再次打开文档时会自动恢复。保存冲突会暂停写入，可重新载入或确认覆盖；保存失败会保留为暂停草稿，可在这里重试。</p>
          {items.length === 0 ? (
            <div className="kb-draft-empty"><Icon name="save" size={22} /><b>草稿队列是空的</b><span>编辑文档时若尚未写入本地文件，或离线保存失败，修改会暂存在这里。</span></div>
          ) : (
            <ul className="kb-draft-list">
              {items.map(function (item) {
                const isActive = activePath === item.path && activeDirty;
                const busy = busyPath === item.path;
                return (
                  <li key={item.path} className={'kb-draft-item is-' + item.state}>
                    <div className="kb-draft-main">
                      <div className="kb-draft-title"><Icon name="file" size={15} /><b>{item.title || item.path}</b><span className={'kb-draft-state is-' + item.state}>{draftStatusText(item)}</span></div>
                      <div className="kb-draft-meta"><span className="kb-draft-path">{item.path}</span><span>{formatSize(item.bytes || 0)}</span><span>{item.updatedAt ? formatTime(item.updatedAt) : ''}</span>{isActive && <em>当前编辑中</em>}</div>
                      {item.error && <div className="kb-draft-error"><Icon name="alert" size={13} />{item.error}</div>}
                    </div>
                    <div className="kb-draft-actions">
                      <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { onOpen(item); }}>{isActive ? '回到编辑器' : '继续编辑'}</button>
                      <button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={function () { onRetry(item); }} disabled={!canWrite || busy || isActive} title={isActive ? '请在编辑器中按保存' : (!canWrite ? '当前知识库只读' : '按草稿记录的基准版本尝试写入本地文件')}>{busy ? '正在写入…' : '重试写入'}</button>
                      <button type="button" className="kb-btn kb-btn-quiet-danger kb-btn-sm" onClick={function () { onRemove(item); }} disabled={isActive || busy} title={isActive ? '当前草稿正在编辑器中，请先保存或取消编辑' : '丢弃这份本地草稿'}>删除草稿</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="kb-modal-foot kb-draft-foot">
          <span className="kb-draft-summary">{items.length} 份草稿 · 共 {formatSize(bytes)}{root ? ' · 根目录 ' + root : ''}</span>
          <div className="kb-draft-foot-actions">
            <button type="button" className="kb-btn kb-btn-quiet-danger kb-btn-sm" onClick={onClearAll} disabled={clearBlocked} title={activePath && activeDirty ? '请先保存或取消当前文档的编辑，再清空全部草稿' : '丢弃当前知识库的全部本地草稿'}>清空全部草稿</button>
            <button type="button" className="kb-btn kb-btn-outline" onClick={onClose}>关闭</button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
