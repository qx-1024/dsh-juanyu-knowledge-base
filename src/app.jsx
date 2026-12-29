import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  rpc, basename, dirname, formatSize, formatTime, formatDate, kindMeta, KIND_OPTIONS,
  highlightParts, folderLabel, escapeHtml, clamp, resolveRelative,
} from './util.js';
import { Icon, KindBadge } from './icons.jsx';
import { MarkdownView, CodePreview, normalizeLang, clearAssetCache } from './markdown-view.jsx';
import { PdfView, ImageView } from './pdf-view.jsx';
import { OfficeView } from './office-view.jsx';
import { HtmlView, isHtmlDoc } from './html-view.jsx';
import { GraphView } from './graph-view.jsx';
import { StatsView } from './stats-view.jsx';
import { STYLES } from './styles.js';
import { LIGHT_THEME } from './theme-light.js';
import { ModalShell } from './modal-shell.jsx';
import { FolderSelect } from './folder-select.jsx';
import { NewFolderDialog, ImportDialog, TrashDialog, EntryDialog, BatchMoveDialog, BatchDeleteDialog, prunePaths } from './file-manager.jsx';
import { CollectionView, CollectionEditorDialog } from './collections.jsx';
import { legacyCollectionRule, collectionRule } from './rule-builder.jsx';
import { BatchTagDialog } from './batch-tags.jsx';
import { TagManagerDialog } from './tag-manager.jsx';
import { EditorPane, editorLanguageLabel } from './editor.jsx';
import { MarkdownToolbar } from './markdown-toolbar.jsx';
import { TableEditorDialog } from './table-editor.jsx';
import { blankTableModel } from './markdown-tools.js';
import { LargeFileView } from './large-file-view.jsx';
import {
  DRAFT_MAX_BYTES, DRAFT_MAX_ITEMS, readDraftQueue, putDraft, removeDraft, clearDraftQueue,
  updateDraftState, makeDraftItem,
} from './draft-queue.js';
import { DraftQueueDialog } from './draft-queue-dialog.jsx';
import {
  canExportDoc, canPrintDoc, docExportContent, markdownPreviewRoot, buildMarkdownHtml,
  buildTextHtml, buildImageHtml, printHtmlDocument, exportKindLabel,
} from './doc-export.js';
import { toggleTreeSelection, reconcileTreeSelection, indeterminatePaths as computeIndeterminatePaths } from './tree-selection.js';
import { AiPromptDialog } from './ai-dialog.jsx';
import { AiSelectionBar } from './ai-select-bar.jsx';
import { isAiDocumentSupported, aiDocBrief, captureAiSelection, selectionFormatLabel, extractWholeDocument } from './ai-context.js';
import { aiBridgeAvailable, focusCurrentInput } from './ai-bridge.js';
import { AiBasketDialog, AI_BASKET_LIMIT } from './ai-basket.jsx';
import { DocCompareDialog } from './doc-compare.jsx';
import { DEFAULT_FEATURES, featureOn } from './features.js';
import { SettingsDialog } from './settings-dialog.jsx';

const EDIT_LIMIT = 2 * 1024 * 1024;
const AUTO_SAVE_MS = 1600;
const NAV_COLLAPSED_KEY = 'kb.nav.collapsed.v1';
// 基础组件样式来自 STYLES；LIGHT_THEME 以同优先级覆盖颜色与圆角，
// 让整个面板（含弹窗、代码块和星图）统一为白纸主题。
const CSS = STYLES + LIGHT_THEME;

function useDebouncedValue(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(function () {
    const timer = setTimeout(function () { setDebounced(value); }, delay);
    return function () { clearTimeout(timer); };
  }, [value, delay]);
  return debounced;
}

function collectDirs(tree, set) {
  (tree || []).forEach(function (n) {
    if (n.type === 'dir') { set.add(n.path); collectDirs(n.children, set); }
  });
  return set;
}

function flattenTree(tree, map) {
  (tree || []).forEach(function (n) {
    map.set(n.path, n);
    if (n.type === 'dir') flattenTree(n.children, map);
  });
  return map;
}

function parentDirs(path) {
  const segs = String(path || '').split('/').slice(0, -1);
  const out = [];
  let cur = '';
  segs.forEach(function (s) { cur = cur ? cur + '/' + s : s; if (cur) out.push(cur); });
  return out;
}

function docLabel(doc) {
  return (doc && (doc.title || doc.name)) || '';
}

/* ---------------------------------------------------------------- Tree ---- */

function TreeCheck({ checked, indeterminate, onChange, label }) {
  const ref = useRef(null);
  useEffect(function () {
    if (ref.current) ref.current.indeterminate = !!(indeterminate && !checked);
  }, [checked, indeterminate]);
  return <input ref={ref} type="checkbox" className="kb-tree-check" checked={checked} onChange={onChange} aria-label={label} />;
}

function TreeItem({ node, depth, expanded, activePath, onToggle, onOpen, onManage, tree }) {
  const pad = 8 + depth * 15;
  const api = tree || {};
  const selected = !!(api.selectMode && api.selectedPaths && api.selectedPaths.has(node.path));
  const partial = !!(api.selectMode && api.indeterminatePaths && api.indeterminatePaths.has(node.path));
  const drop = api.dropTarget === node.path;
  const targetDir = node.type === 'dir' ? node.path : dirname(node.path);
  const canDrag = !!(api.canWrite && !api.selectMode);
  const wrapClass = 'kb-tree-rowwrap' + (selected ? ' is-selected' : '') + (drop ? ' is-drop' : '') + (api.draggingPath === node.path ? ' is-dragging' : '') + (api.selectMode ? ' is-selecting' : '');
  const wrapProps = {
    className: wrapClass,
    draggable: canDrag,
    onDragStart: function (e) { if (api.onDragNodeStart) api.onDragNodeStart(e, node.path); },
    onDragEnd: function () { if (api.onDragNodeEnd) api.onDragNodeEnd(); },
    onDragOver: function (e) { if (api.onDragNodeOver) api.onDragNodeOver(e, targetDir); },
    onDragLeave: function (e) { if (api.onDragNodeLeave) api.onDragNodeLeave(e, targetDir); },
    onDrop: function (e) { if (api.onDropNode) api.onDropNode(e, targetDir); },
  };
  const check = api.selectMode ? (
    <TreeCheck checked={selected} indeterminate={partial} onChange={function () { api.onSelectToggle(node); }} label={'选择 ' + node.name} />
  ) : null;
  if (node.type === 'dir') {
    const open = expanded.has(node.path);
    return (
      <div className="kb-treenode">
        <div {...wrapProps}>
          {check}
          <button type="button" className={'kb-tree-row kb-tree-dir' + (open ? ' is-open' : '')} style={{ paddingLeft: pad + 'px' }} onClick={function () { onToggle(node.path); }} title={node.path}>
            <span className="kb-tree-caret"><Icon name="chevron" size={13} /></span>
            <span className="kb-tree-folder"><Icon name={open ? 'folderOpen' : 'folder'} size={16} /></span>
            <span className="kb-tree-name">{node.name}</span>
            <span className="kb-tree-count">{node.children ? node.children.length : 0}</span>
          </button>
          {!api.selectMode && <button type="button" className="kb-tree-more" aria-label={'管理文件夹 ' + node.name} title="管理 · 重命名 / 移动 / 删除" onClick={function () { onManage(node); }}><Icon name="more" size={14} /></button>}
        </div>
        {open && (
          <div className="kb-tree-children">
            {(node.children || []).map(function (child) { return <TreeItem key={child.path} node={child} depth={depth + 1} expanded={expanded} activePath={activePath} onToggle={onToggle} onOpen={onOpen} onManage={onManage} tree={tree} />; })}
          </div>
        )}
      </div>
    );
  }
  const active = node.path === activePath;
  return (
    <div {...wrapProps}>
      {check}
      <button type="button" className={'kb-tree-row kb-tree-file' + (active ? ' is-active' : '')} style={{ paddingLeft: (pad + 18) + 'px' }} onClick={function () { if (api.selectMode) api.onSelectToggle(node); else onOpen(node.path); }} title={node.path + (node.title && node.title !== node.name ? ' — ' + node.title : '')}>
        <KindBadge doc={node} size="sm" />
        <span className="kb-tree-name">{node.name}</span>
      </button>
      {!api.selectMode && <button type="button" className="kb-tree-more" aria-label={'管理 ' + node.name} title="管理 · 重命名 / 移动 / 历史版本 / 删除" onClick={function () { onManage(node); }}><Icon name="more" size={14} /></button>}
    </div>
  );
}

/* -------------------------------------------------------- Search dialog ---- */

const SEARCH_PAGE = 20;

function SearchDialog({ ctx, initial, onClose, onOpenDoc, onSaveCollection }) {
  const [q, setQ] = useState(initial.q || '');
  const [kind, setKind] = useState(initial.kind || 'all');
  const [tag, setTag] = useState(initial.tag || null);
  const [state, setState] = useState({ loading: true, error: null, items: [], total: 0, tookMs: 0, hasMore: false, loadingMore: false, indexInfo: null, mode: 'exact', highlightTerms: [], synonymUsed: false, fuzzyUsed: false, similarityUsed: false });
  const [suggest, setSuggest] = useState({ history: [], titles: [], tags: [] });
  const [active, setActive] = useState(0);
  const seq = useRef(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(function () {
    const id = ++seq.current;
    setState(function (prev) { return { ...prev, loading: true, error: null, items: [], total: 0, tookMs: 0, hasMore: false, loadingMore: false, mode: 'exact', highlightTerms: [], synonymUsed: false, fuzzyUsed: false, similarityUsed: false }; });
    const timer = setTimeout(function () {
      rpc(ctx, 'search', { query: q.trim(), kind: kind, tag: tag || undefined, offset: 0, limit: SEARCH_PAGE }).then(function (res) {
        if (id !== seq.current) return;
        setState({ loading: false, error: null, items: res.results || [], total: res.total || 0, tookMs: res.tookMs || 0, hasMore: !!res.hasMore, loadingMore: false, indexInfo: res.indexInfo || null, mode: res.mode || 'exact', highlightTerms: res.highlightTerms || [], synonymUsed: !!res.synonymUsed, fuzzyUsed: !!res.fuzzyUsed, similarityUsed: !!res.similarityUsed });
      }).catch(function (err) {
        if (id !== seq.current) return;
        setState({ loading: false, error: (err && err.message) || String(err), items: [], total: 0, tookMs: 0, hasMore: false, loadingMore: false, indexInfo: null, mode: 'exact', highlightTerms: [], synonymUsed: false, fuzzyUsed: false, similarityUsed: false });
      });
    }, q ? 140 : 0);
    return function () { clearTimeout(timer); };
  }, [ctx, q, kind, tag]);

  useEffect(function () {
    let alive = true;
    const timer = setTimeout(function () {
      rpc(ctx, 'search.suggest', { query: q.trim() }).then(function (res) {
        if (!alive || !res) return;
        setSuggest({ history: res.history || [], titles: res.titles || [], tags: res.tags || [] });
      }).catch(function () { /* suggestions are optional */ });
    }, q ? 180 : 0);
    return function () { alive = false; clearTimeout(timer); };
  }, [ctx, q]);

  function remember(text) {
    const value = String(text || '').trim();
    if (!value) return;
    rpc(ctx, 'search.history.add', { query: value }).then(function (res) {
      if (res && Array.isArray(res.history)) setSuggest(function (prev) { return { ...prev, history: res.history }; });
    }).catch(function () { /* history is best effort */ });
  }

  async function clearHistory() {
    try {
      await rpc(ctx, 'search.history.clear');
      setSuggest(function (prev) { return { ...prev, history: [] }; });
    } catch (_err) { /* keep the visible history on failure */ }
  }

  function loadMore() {
    if (state.loading || state.loadingMore || !state.hasMore) return;
    const id = seq.current;
    const offset = state.items.length;
    setState(function (prev) { return { ...prev, loadingMore: true, error: null }; });
    rpc(ctx, 'search', { query: q.trim(), kind: kind, tag: tag || undefined, offset: offset, limit: SEARCH_PAGE }).then(function (res) {
      if (id !== seq.current) return;
      setState(function (prev) {
        const seen = new Set(prev.items.map(function (it) { return it.path; }));
        const more = (res.results || []).filter(function (it) { return !seen.has(it.path); });
        return { ...prev, loadingMore: false, error: null, items: prev.items.concat(more), total: res.total || 0, tookMs: res.tookMs || prev.tookMs, hasMore: !!res.hasMore, indexInfo: res.indexInfo || prev.indexInfo, mode: res.mode || prev.mode, highlightTerms: res.highlightTerms || prev.highlightTerms, synonymUsed: !!res.synonymUsed, fuzzyUsed: !!res.fuzzyUsed, similarityUsed: !!res.similarityUsed };
      });
    }).catch(function (err) {
      if (id !== seq.current) return;
      setState(function (prev) { return { ...prev, loadingMore: false, error: (err && err.message) || String(err) }; });
    });
  }

  useEffect(function () { setActive(0); }, [state.items]);
  useEffect(function () {
    if (!listRef.current) return;
    const el = listRef.current.querySelector('.kb-result.is-active');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }, [active]);
  useEffect(function () {
    if (inputRef.current) inputRef.current.focus();
  }, []);

  function onKeyDown(event) {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(function (a) { return clamp(a + 1, 0, Math.max(0, state.items.length - 1)); }); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(function (a) { return clamp(a - 1, 0, Math.max(0, state.items.length - 1)); }); }
    else if (event.key === 'Enter') { event.preventDefault(); const it = state.items[active]; if (it) openResult(it); }
    else if (event.key === 'Escape') { event.preventDefault(); onClose(); }
  }

  function openResult(it) {
    if (!it) return;
    remember(trimmed);
    onOpenDoc(it.path);
  }

  const trimmed = q.trim();
  const highlightTerms = state.highlightTerms && state.highlightTerms.length ? state.highlightTerms : trimmed;
  const hasSuggestions = suggest.history.length > 0 || suggest.titles.length > 0 || suggest.tags.length > 0;
  return (
    <ModalShell label="搜索知识库" className="kb-overlay-top" onDismiss={onClose}>
      <div className="kb-search" onKeyDown={onKeyDown}>
        <div className="kb-search-head">
          <Icon name="search" size={20} />
          <input ref={inputRef} value={q} onChange={function (e) { setQ(e.target.value); }} placeholder="搜索标题、正文、路径与标签…" aria-label="搜索知识库" spellCheck={false} autoComplete="off" />
          <button type="button" className="kb-search-esc" onClick={onClose}>ESC</button>
        </div>
        <div className="kb-search-filters">
          {KIND_OPTIONS.map(function (opt) {
            return <button type="button" key={opt.value} className={'kb-chip' + (kind === opt.value ? ' is-on' : '')} onClick={function () { setKind(opt.value); }}>{opt.label}</button>;
          })}
          {tag && <button type="button" className="kb-chip kb-chip-tag" onClick={function () { setTag(null); }} title="移除标签筛选"># {tag} <Icon name="close" size={11} /></button>}
          {onSaveCollection && <button type="button" className="kb-chip kb-chip-save" onClick={function () { onSaveCollection(legacyCollectionRule({ query: q.trim(), kind: kind, tag: tag || '', folder: '' })); }} title="把当前搜索条件保存成智能分类"><Icon name="plus" size={12} />保存为分类</button>}
        </div>
        {!trimmed && hasSuggestions && (
          <div className="kb-search-suggest" aria-label="搜索建议">
            {suggest.history.length > 0 && (
              <div className="kb-suggest-row">
                <span className="kb-suggest-label"><Icon name="history" size={13} />最近搜索</span>
                <div className="kb-suggest-chips">
                  {suggest.history.map(function (item) { return <button type="button" key={'h-' + item} className="kb-suggest-chip" onClick={function () { setQ(item); }}>{item}</button>; })}
                  <button type="button" className="kb-suggest-clear" onClick={clearHistory}>清空历史</button>
                </div>
              </div>
            )}
            {suggest.tags.length > 0 && (
              <div className="kb-suggest-row">
                <span className="kb-suggest-label"><Icon name="tag" size={13} />标签</span>
                <div className="kb-suggest-chips">
                  {suggest.tags.map(function (item) { return <button type="button" key={'t-' + item.name} className="kb-suggest-tag" onClick={function () { setTag(item.name); }}>#{item.name}<em>{item.count}</em></button>; })}
                </div>
              </div>
            )}
            {suggest.titles.length > 0 && (
              <div className="kb-suggest-row">
                <span className="kb-suggest-label"><Icon name="file" size={13} />最近文档</span>
                <div className="kb-suggest-chips">
                  {suggest.titles.map(function (item) { return <button type="button" key={'d-' + item.path} className="kb-suggest-doc" title={item.path} onClick={function () { onOpenDoc(item.path); }}><KindBadge doc={item} size="sm" /><span>{item.title}</span></button>; })}
                </div>
              </div>
            )}
          </div>
        )}
        {trimmed && !state.loading && !state.error && state.total === 0 && suggest.tags.length > 0 && (
          <div className="kb-search-suggest kb-search-suggest-inline" aria-label="筛选建议">
            <div className="kb-suggest-row">
              <span className="kb-suggest-label"><Icon name="tag" size={13} />按标签看看</span>
              <div className="kb-suggest-chips">
                {suggest.tags.map(function (item) { return <button type="button" key={'st-' + item.name} className="kb-suggest-tag" onClick={function () { setQ(''); setTag(item.name); }}>#{item.name}<em>{item.count}</em></button>; })}
              </div>
            </div>
          </div>
        )}
        <div className="kb-results" ref={listRef}>
          {!state.loading && !state.error && trimmed && (state.similarityUsed || state.fuzzyUsed || state.synonymUsed) && (
            <div className={'kb-search-banner' + (state.similarityUsed ? ' is-similarity' : '')}>
              <Icon name="info" size={15} />
              <span>{state.similarityUsed ? '没有找到字面匹配，以下按本地字符相似度推荐，不是向量或联网搜索。' : state.fuzzyUsed ? '没有找到精确匹配，已启用模糊容错，以下结果按相近拼写查找。' : '已把同义词一并纳入本次检索。'}</span>
            </div>
          )}
          {state.loading && state.items.length === 0 && <div className="kb-search-state"><div className="kb-spinner kb-spinner-dark" /> 正在检索…</div>}
          {state.error && <div className="kb-search-state kb-search-error"><Icon name="alert" size={16} /> {state.error}</div>}
          {!state.loading && !state.error && state.items.length === 0 && (
            <div className="kb-search-empty">
              <div className="kb-search-empty-title">{trimmed ? '没有找到匹配的文档' : '知识库里还没有文档'}</div>
              <div>{trimmed ? '试试更短的关键词，或切换上方类型筛选。' : '新建第一篇笔记后，就可以在这里搜索它。'}</div>
            </div>
          )}
          {state.items.map(function (it, idx) {
            return (
              <button type="button" key={it.path} className={'kb-result' + (idx === active ? ' is-active' : '')} onMouseEnter={function () { setActive(idx); }} onClick={function () { openResult(it); }}>
                <span className="kb-result-main">
                  <span className="kb-result-title" dangerouslySetInnerHTML={{ __html: highlightParts(it.title || it.name, highlightTerms) }} />
                  <span className="kb-result-meta">
                    <span className="kb-result-path" title={it.path}>{it.path}</span>
                    <KindBadge doc={it} size="sm" />
                  </span>
                  {it.snippet && <span className="kb-result-snippet" dangerouslySetInnerHTML={{ __html: highlightParts(it.snippet, highlightTerms) }} />}
                  {(it.tags || []).length > 0 && <span className="kb-result-tags">{it.tags.slice(0, 4).map(function (t) { return <span key={t} className="kb-tag kb-tag-sm">#{t}</span>; })}</span>}
                </span>
                <span className="kb-result-go"><Icon name="chevron" size={14} /></span>
              </button>
            );
          })}
          {state.hasMore && !state.error && (
            <div className="kb-search-more">
              <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={loadMore} disabled={state.loadingMore || state.loading}>{state.loadingMore ? '正在加载更多…' : '加载更多（已显示 ' + state.items.length + ' / ' + state.total + ' 条）'}</button>
            </div>
          )}
        </div>
        <div className="kb-search-foot">
          <div className="kb-search-count">
            {state.loading && state.items.length === 0 ? '检索中…' : (trimmed ? '找到 ' + state.total + ' 条' : '全部文档 · 按最近修改排序') + (state.items.length < state.total ? ' · 已显示 ' + state.items.length + ' / ' + state.total + ' 条' : '') + (state.tookMs ? ' · ' + state.tookMs + ' ms' : '')}
            {state.indexInfo && <span className={'kb-search-engine' + (state.indexInfo.backend === 'sqlite' ? '' : ' is-warn')} title={state.indexInfo.fallbackReason || state.indexInfo.engine || ''}>{state.indexInfo.backend === 'sqlite' ? 'SQLite FTS5' : '内存回退'}</span>}
          </div>
          <div className="kb-search-keys"><kbd>↑</kbd><kbd>↓</kbd> 选择 <kbd>↵</kbd> 打开 <kbd>ESC</kbd> 关闭</div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------------------------------------------------------- New doc ------- */

function NewDocDialog({ ctx, initial, folders, onClose, onCreated }) {
  const folderList = useMemo(function () {
    const list = (folders || []).slice();
    if (!list.some(function (f) { return f.path === ''; })) list.unshift({ name: '根目录', path: '', count: 0 });
    return list;
  }, [folders]);
  const [title, setTitle] = useState(initial.initialTitle || '');
  const [dir, setDir] = useState(initial.dir || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  useEffect(function () { if (inputRef.current) inputRef.current.focus(); }, []);

  async function submit() {
    const t = title.trim();
    if (!t) { setError('给这篇笔记起个标题吧。'); return; }
    setBusy(true); setError(null);
    try {
      const res = await rpc(ctx, 'doc.create', { title: t, dir: dir || '' });
      setBusy(false);
      onCreated(res);
    } catch (err) {
      setBusy(false);
      setError((err && err.message) || String(err));
    }
  }

  return (
    <ModalShell label="新建笔记" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-small" onKeyDown={function (e) { if (e.key === 'Escape' && !busy) onClose(); }}>
        <div className="kb-modal-head">
          <div><div className="kb-kicker">NEW NOTE</div><h3>新建 Markdown 笔记</h3></div>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" onClick={onClose} aria-label="关闭" disabled={busy}><Icon name="close" size={17} /></button>
        </div>
        <div className="kb-modal-body">
          <label className="kb-field">
            <span>标题</span>
            <input ref={inputRef} value={title} onChange={function (e) { setTitle(e.target.value); }} onKeyDown={function (e) { if (e.key === 'Enter' && !busy) submit(); }} placeholder="例如：今天的读书笔记" maxLength={80} spellCheck={false} disabled={busy} />
          </label>
          <FolderSelect label="保存到" value={dir} options={folderList} onChange={setDir} disabled={busy} />
          {error && <div className="kb-form-error"><Icon name="alert" size={15} />{error}</div>}
          <div className="kb-settings-note"><b>会生成什么？</b><span>一篇带 frontmatter 的 Markdown 文件：标题、当天日期、空标签列表和一段引导文字。文件直接写入你的知识库文件夹，同名文件会自动追加序号。</span></div>
        </div>
        <div className="kb-modal-foot">
          <button type="button" className="kb-btn" onClick={onClose} disabled={busy}>取消</button>
          <button type="button" className="kb-btn kb-btn-gold" onClick={submit} disabled={busy}>{busy ? '正在创建…' : '创建并开始书写'}</button>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------------------------------------------------------- Conflict ------ */

function ConflictDialog({ onReload, onOverwrite, onCancel }) {
  return (
    <ModalShell label="保存冲突">
      <div className="kb-modal kb-modal-small">
        <div className="kb-modal-head">
          <div><div className="kb-kicker">FILE CHANGED ON DISK</div><h3>这份文档在外部被修改了</h3></div>
          <span className="kb-conflict-ico"><Icon name="alert" size={20} /></span>
        </div>
        <div className="kb-modal-body">
          <p className="kb-modal-lead">你开始编辑之后，磁盘上的文件被其他程序改动过。直接保存会覆盖那些修改，所以先问一下你。</p>
          <div className="kb-settings-note"><b>你的编辑还在这里</b><span>选择“重新加载”会放弃你尚未保存的内容；选择“仍然保存”会用编辑器里的版本覆盖磁盘上的文件。</span></div>
        </div>
        <div className="kb-modal-foot kb-modal-foot-wrap">
          <button type="button" className="kb-btn" onClick={onCancel}>继续编辑</button>
          <button type="button" className="kb-btn kb-btn-danger" onClick={onReload}>重新加载磁盘版本</button>
          <button type="button" className="kb-btn kb-btn-gold" onClick={onOverwrite}>仍然保存我的版本</button>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------------------------------------------------------- Tag editor ---- */

function TagEditor({ ctx, detail, onChanged, notify, editing, canWrite, onWrote }) {
  const tags = detail.tags || [];
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  useEffect(function () { setInput(''); setBusy(false); setWriting(false); }, [detail.path]);
  const locked = !!editing || !canWrite || busy || writing;
  const source = detail.tagSource || (tags.length ? 'meta' : 'none');

  async function commit(next) {
    setBusy(true);
    try {
      const res = await rpc(ctx, 'tags.set', { path: detail.path, tags: next });
      const saved = (res && res.tags) || next;
      setInput('');
      onChanged(saved, { tagSource: (res && res.tagSource) || 'meta', frontmatterTags: res && res.frontmatterTags });
      notify('标签已保存', 'success');
    } catch (err) {
      notify((err && err.message) || String(err), 'error');
    } finally { setBusy(false); }
  }

  function addFromInput() {
    if (locked) return;
    const parts = String(input).split(/[,，]/).map(function (s) { return s.trim().replace(/^#+/, ''); }).filter(Boolean);
    if (!parts.length) { setInput(''); return; }
    const next = tags.slice();
    parts.forEach(function (p) {
      const clean = p.slice(0, 32);
      if (next.length < 20 && !next.some(function (t) { return t.toLowerCase() === clean.toLowerCase(); })) next.push(clean);
    });
    if (next.length === tags.length) { setInput(''); return; }
    commit(next);
  }

  function remove(tag) { if (!locked) commit(tags.filter(function (t) { return t !== tag; })); }

  async function writeBack() {
    if (locked || detail.kind !== 'markdown') return;
    setWriting(true);
    try {
      const res = await rpc(ctx, 'tags.writeFrontmatter', { path: detail.path, baseMtime: detail.mtime, baseSize: detail.size });
      if (onWrote) await onWrote(res);
      notify('已把标签写回 Markdown 原文 frontmatter，并保留历史版本', 'success');
    } catch (err) {
      notify((err && err.message) || String(err), 'error');
    } finally { setWriting(false); }
  }

  const sourceLabel = source === 'meta' ? '元数据覆盖' : source === 'frontmatter' ? '原文 frontmatter' : '还没有标签';
  const hint = editing
    ? '正在编辑文档：先保存或取消，回到预览后再调整标签。'
    : !canWrite
      ? '当前知识库只读，标签仅供查看。'
      : source === 'meta'
        ? '当前使用 .kb/meta.json 覆盖原文 tags；可写回原文保持一致。最多 20 个。'
        : source === 'frontmatter'
          ? '当前来自原文 frontmatter；在这里增删会保存为元数据覆盖值，不改原文。最多 20 个。'
          : '还没有标签；添加后会保存到 .kb/meta.json，不改原文。最多 20 个。';

  return (
    <div className="kb-tageditor">
      <div className="kb-taglist">
        {tags.length === 0 && <span className="kb-tag-empty">还没有标签</span>}
        {tags.map(function (tag) {
          return (
            <span key={tag} className="kb-tag kb-tag-edit">#{tag}
              <button type="button" onClick={function () { remove(tag); }} aria-label={'移除标签 ' + tag} disabled={locked}><Icon name="close" size={11} /></button>
            </span>
          );
        })}
      </div>
      <input className="kb-taginput" value={input} onChange={function (e) { setInput(e.target.value); }} disabled={locked} placeholder={editing ? '编辑文档时先不改标签' : (canWrite ? '添加标签，回车确认' : '只读模式')} aria-label="添加标签"
        onKeyDown={function (e) { if (e.isComposing) return; if (e.key === 'Enter' || e.key === ',' || e.key === '，') { e.preventDefault(); addFromInput(); } else if (e.key === 'Backspace' && !input && tags.length) { remove(tags[tags.length - 1]); } }} />
      <div className="kb-tagorigin">
        <span className={'kb-tagsource kb-tagsource-' + source}>{sourceLabel}</span>
        {source === 'meta' && detail.kind === 'markdown' && canWrite && !editing && (
          <button type="button" className="kb-tagwrite" onClick={writeBack} disabled={locked} title="把当前生效的标签写入 Markdown 的 frontmatter tags，并在 .kb 保留历史版本"><Icon name="save" size={12} />{writing ? '正在写回…' : '写回原文 tags'}</button>
        )}
      </div>
      <div className="kb-taghint">{hint}</div>
    </div>
  );
}

/* ---------------------------------------------------------- Info panel ---- */

function InfoPanel({ ctx, detail, editing, canWrite, onOpenDoc, onOpenWiki, onOpenLink, onNewDoc, onTagsChanged, onWroteTags, notify }) {
  const links = detail.links || [];
  const backlinks = detail.backlinks || [];
  const fm = detail.frontmatter || {};
  const meta = kindMeta(detail);
  return (
    <aside className="kb-info" aria-label="文档信息">
      <div className="kb-info-head"><div className="kb-kicker">DOCUMENT NOTES</div><h3>文档信息</h3></div>
      <div className="kb-info-scroll">
        {fm.description && <p className="kb-info-desc">{fm.description}</p>}
        <div className="kb-info-section">
          <div className="kb-info-label"><span>标签</span><em>{detail.tags ? detail.tags.length : 0} / 20</em></div>
          <TagEditor ctx={ctx} detail={detail} onChanged={onTagsChanged} onWrote={onWroteTags} editing={editing} canWrite={canWrite} notify={notify} />
        </div>
        <div className="kb-info-section">
          <div className="kb-info-label"><span>属性</span></div>
          <dl className="kb-meta-list">
            <div><dt>类型</dt><dd><KindBadge doc={detail} size="sm" /> {meta.label}</dd></div>
            <div><dt>所在位置</dt><dd title={detail.dir || '根目录'}>{folderLabel(detail.dir)}{detail.dir && detail.dir.indexOf('/') >= 0 ? ' / …' : ''}</dd></div>
            <div><dt>文件大小</dt><dd>{formatSize(detail.size)}</dd></div>
            <div><dt>修改时间</dt><dd>{formatTime(detail.mtime)}</dd></div>
            {fm.date && <div><dt>记录日期</dt><dd>{fm.date}</dd></div>}
            {detail.backlinks && detail.backlinks.length > 0 && <div><dt>被链接</dt><dd>{backlinks.length} 次</dd></div>}
          </dl>
        </div>
        <div className="kb-info-section">
          <div className="kb-info-label"><span>出链</span><em>{links.length}</em></div>
          {links.length === 0 && <div className="kb-info-empty">这篇文档还没有指向其他笔记的链接。<br />用 [[笔记标题]] 可以建立双向链接。</div>}
          <div className="kb-linklist">
            {links.map(function (link, i) {
              return (
                <button type="button" key={i} className={'kb-infolink' + (link.ghost ? ' is-ghost' : '')} title={link.ghost ? '这篇笔记尚未创建，点击新建' : link.path} onClick={function () { if (link.ghost) { if (onNewDoc) onNewDoc(link.title, detail.dir); } else if (link.wiki) { onOpenWiki(link.raw, link.alias); } else { onOpenDoc(link.path); } }}>
                  <span className="kb-infolink-ico"><Icon name={link.ghost ? 'plus' : 'link'} size={13} /></span>
                  <span className="kb-infolink-title">{link.title}</span>
                  <span className="kb-infolink-kind">{link.ghost ? '待补' : (link.wiki ? '双链' : '链接')}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="kb-info-section">
          <div className="kb-info-label"><span>反向链接</span><em>{backlinks.length}</em></div>
          {backlinks.length === 0 && <div className="kb-info-empty">还没有其他笔记链接到这里。</div>}
          <div className="kb-linklist">
            {backlinks.map(function (b, i) {
              return (
                <button type="button" key={b.path + '-' + i} className="kb-infolink kb-infolink-back" title={b.path} onClick={function () { onOpenDoc(b.path); }}>
                  <span className="kb-infolink-ico"><Icon name="file" size={13} /></span>
                  <span className="kb-infolink-title">{b.title}</span>
                  <span className="kb-infolink-kind">{b.kind === 'wiki' ? '双链' : '链接'}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}

/* ---------------------------------------------------------- Welcome ------- */

function Welcome({ status, treeData, docs, onOpenDoc, onOpenGraph, onNewDoc, onPickLibrary, pickBusy, graphEnabled }) {
  const recent = useMemo(function () {
    return (docs || []).slice().sort(function (a, b) { return (b.mtime || 0) - (a.mtime || 0); }).slice(0, 5);
  }, [docs]);
  const counts = (status && status.counts) || {};
  const stats = [
    { label: '文档', value: counts.docs || 0 },
    { label: '文件夹', value: Math.max(0, (counts.folders || 1) - 1) },
    { label: '标签', value: counts.tags || 0 },
    { label: '文档连接', value: counts.edges || 0 },
  ];
  return (
    <div className="kb-welcome">
      <div className="kb-welcome-inner">
        <div className="kb-kicker">YOUR LOCAL KNOWLEDGE ATLAS</div>
        <h1>在自己的知识里，<br /><em>慢慢走。</em></h1>
        <p className="kb-welcome-lead">这里是你本地的笔记与资料。文件留在原来的文件夹里，知识库只负责让它们更容易被看见、找到与连接。</p>
        <div className="kb-welcome-actions">
          <button type="button" className="kb-btn kb-btn-ink" onClick={onNewDoc}><Icon name="plus" size={16} />新建笔记</button>
          {graphEnabled !== false && <button type="button" className="kb-btn kb-btn-outline" onClick={onOpenGraph}><Icon name="graph" size={16} />看看知识星图</button>}
          {status && !status.libraryRoot && onPickLibrary && <button type="button" className="kb-btn kb-btn-quiet" onClick={onPickLibrary} disabled={!!pickBusy}><Icon name="folderOpen" size={15} />{pickBusy ? '正在打开系统文件夹…' : '选择实际知识库'}</button>}
        </div>
        {status && status.isDemo && (
          <div className="kb-demo-banner">
            <span className="kb-demo-dot" />
            <div><b>正在阅读卷屿的内置指南</b><span>这份指南介绍了浏览、编辑、搜索、星图与分类等全部功能。选择你自己的本地文件夹后，即可在这里管理私人知识库；卷屿不会创建默认目录。</span></div>
          </div>
        )}
        {status && !status.isDemo && (
          <div className="kb-demo-banner">
            <span className="kb-demo-dot" />
            <div><b>「{status.displayName}」里还没有可显示的文档</b><span>这里支持 Markdown、TXT、代码、图片、PDF 与 Office 文档。你可以从左上角「文件操作」新建或导入文件，也可以在实际知识库卡片中切换文件夹。</span></div>
          </div>
        )}
        <div className="kb-welcome-stats">
          {stats.map(function (s) { return <div key={s.label} className="kb-wstat"><b>{s.value}</b><span>{s.label}</span></div>; })}
        </div>
        {recent.length > 0 && (
          <div className="kb-recent">
            <div className="kb-recent-head"><span>最近更新</span>{graphEnabled !== false && <button type="button" className="kb-linkbtn kb-linkbtn-ink" onClick={onOpenGraph}>在星图中打开 <Icon name="chevron" size={12} /></button>}</div>
            <div className="kb-recent-list">
              {recent.map(function (d) {
                return (
                  <button type="button" key={d.path} className="kb-recent-item" onClick={function () { onOpenDoc(d.path); }}>
                    <KindBadge doc={d} size="md" />
                    <span className="kb-recent-main"><b>{d.title || d.name}</b><span>{d.path}</span></span>
                    <span className="kb-recent-time">{formatDate(d.mtime)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="kb-welcome-foot"><span>MD · TXT · 代码 · 图片 · PDF</span><span>多种格式在面板内预览，文档可直接编辑</span></div>
      </div>
      <div className="kb-welcome-art" aria-hidden="true">
        <svg viewBox="0 0 320 320" width="320" height="320">
          <defs>
            <radialGradient id="kbw-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#F4C46A" stopOpacity="0.5" /><stop offset="55%" stopColor="#F4C46A" stopOpacity="0.1" /><stop offset="100%" stopColor="#F4C46A" stopOpacity="0" /></radialGradient>
            <linearGradient id="kbw-line" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#E8B665" /><stop offset="100%" stopColor="#8FA6C8" /></linearGradient>
          </defs>
          <circle cx="160" cy="160" r="150" fill="none" stroke="rgba(240,185,92,0.16)" strokeDasharray="2 7" />
          <circle cx="160" cy="160" r="112" fill="none" stroke="rgba(240,185,92,0.12)" />
          <circle cx="160" cy="160" r="74" fill="none" stroke="rgba(240,185,92,0.1)" />
          <circle cx="160" cy="160" r="150" fill="url(#kbw-glow)" />
          <g stroke="url(#kbw-line)" strokeWidth="1" strokeOpacity="0.55">
            <line x1="160" y1="160" x2="82" y2="96" /><line x1="160" y1="160" x2="246" y2="112" /><line x1="160" y1="160" x2="204" y2="238" />
            <line x1="160" y1="160" x2="92" y2="220" /><line x1="82" y1="96" x2="42" y2="150" /><line x1="246" y1="112" x2="266" y2="62" />
            <line x1="204" y1="238" x2="254" y2="252" /><line x1="92" y1="220" x2="60" y2="272" /><line x1="82" y1="96" x2="246" y2="112" strokeDasharray="3 5" />
          </g>
          <circle cx="160" cy="160" r="17" fill="#F4C46A" /><circle cx="160" cy="160" r="29" fill="none" stroke="rgba(244,196,106,0.35)" />
          <circle cx="82" cy="96" r="8" fill="#8FA6C8" /><circle cx="246" cy="112" r="10" fill="#7FC8A9" /><circle cx="204" cy="238" r="7" fill="#C792EA" />
          <circle cx="92" cy="220" r="9" fill="#E58A8A" /><circle cx="42" cy="150" r="4" fill="#8FA6C8" /><circle cx="266" cy="62" r="4" fill="#8FA6C8" />
          <circle cx="254" cy="252" r="4" fill="#C792EA" /><circle cx="60" cy="272" r="4" fill="#E58A8A" />
          <circle cx="246" cy="112" r="18" fill="none" stroke="rgba(127,200,169,0.28)" />
          <g fill="#F4C46A"><circle cx="296" cy="34" r="1.4" /><circle cx="28" cy="66" r="1.1" /><circle cx="304" cy="196" r="1.2" /><circle cx="24" cy="212" r="1.3" /></g>
        </svg>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- Main App ------ */

export function KnowledgeBaseApp({ ctx }) {
  const [status, setStatus] = useState(null);
  const [bootError, setBootError] = useState(null);
  const [booting, setBooting] = useState(true);
  const [treeData, setTreeData] = useState(null);
  const [view, setView] = useState('doc');
  const [navTab, setNavTab] = useState('files');
  const [expanded, setExpanded] = useState(function () { return new Set(); });
  const [selectedPath, setSelectedPath] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [mode, setMode] = useState('preview');
  const [split, setSplit] = useState(true);
  const [autoSave, setAutoSave] = useState(function () { try { return typeof localStorage !== 'undefined' && localStorage.getItem('kb.autosave') === '1'; } catch (_err) { return false; } });
  const [autoHold, setAutoHold] = useState(false);
  const [content, setContent] = useState('');
  const [base, setBase] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(function () {
    try { return typeof localStorage !== 'undefined' && localStorage.getItem(NAV_COLLAPSED_KEY) === '1'; } catch (_err) { return false; }
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchSeed, setSearchSeed] = useState({ q: '', kind: 'all', tag: null, nonce: 0 });
  const [activeCollectionId, setActiveCollectionId] = useState(null);
  const [collectionDraft, setCollectionDraft] = useState(null);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('features');
  const [libraryPickBusy, setLibraryPickBusy] = useState(false);
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [newDoc, setNewDoc] = useState(null);
  const [newFolder, setNewFolder] = useState(null);
  const [importOpen, setImportOpen] = useState(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [manageNode, setManageNode] = useState(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState(function () { return new Set(); });
  const [batchItems, setBatchItems] = useState(null);
  const [batchMoveOpen, setBatchMoveOpen] = useState(false);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [batchTagOpen, setBatchTagOpen] = useState(false);
  const [batchBasketBusy, setBatchBasketBusy] = useState(false);
  const [dropTarget, setDropTarget] = useState(null);
  const [draggingPath, setDraggingPath] = useState('');
  const [toast, setToast] = useState(null);
  const [draftOpen, setDraftOpen] = useState(false);
  const [drafts, setDrafts] = useState(function () { return {}; });
  const [draftBusyPath, setDraftBusyPath] = useState(null);
  const [tableEdit, setTableEdit] = useState(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [printBusy, setPrintBusy] = useState(false);
  const [externalBusy, setExternalBusy] = useState(false);
  const [aiSource, setAiSource] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [selectionAi, setSelectionAi] = useState(null);
  const [aiBasket, setAiBasket] = useState([]);
  const [basketOpen, setBasketOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  const stateRef = useRef({ dirty: false, path: null });
  const openSeq = useRef(0);
  const contentRef = useRef('');
  const toastTimer = useRef(0);
  const rootRef = useRef(null);
  const revisionRef = useRef(0);
  const modeRef = useRef('preview');
  const savingRef = useRef(false);
  const dragPathRef = useRef('');
  const editorApiRef = useRef(null);
  const detailRef = useRef(null);
  const baseRef = useRef(null);
  const statusRef = useRef(null);
  const previewPaperRef = useRef(null);
  const exportWrapRef = useRef(null);
  const basketRef = useRef([]);
  basketRef.current = aiBasket;
  detailRef.current = detail;
  baseRef.current = base;
  statusRef.current = status;

  const notify = useCallback(function (message, type) {
    setToast({ id: Date.now(), message: message, type: type || 'info' });
  }, []);
  useEffect(function () {
    if (!toast) return undefined;
    const id = ++toastTimer.current;
    void id;
    const timer = setTimeout(function () { setToast(function (cur) { return cur && cur.id === toast.id ? null : cur; }); }, 3200);
    return function () { clearTimeout(timer); };
  }, [toast]);
  useEffect(function () { stateRef.current.dirty = dirty; }, [dirty]);
  useEffect(function () { contentRef.current = content; }, [content]);
  useEffect(function () { modeRef.current = mode; }, [mode]);
  useEffect(function () { savingRef.current = saving; }, [saving]);
  useEffect(function () { try { localStorage.setItem('kb.autosave', autoSave ? '1' : '0'); } catch (_err) { /* storage unavailable */ } }, [autoSave]);
  const debouncedContent = useDebouncedValue(content, 280);

  const loadTree = useCallback(async function (opts) {
    try {
      const tr = await rpc(ctx, 'tree');
      setTreeData(tr);
      if (tr && typeof tr.revision === 'number') revisionRef.current = tr.revision;
      if (opts && opts.resetExpanded) {
        const all = collectDirs(tr.tree, new Set());
        setExpanded(all);
      }
      return tr;
    } catch (err) {
      if (!opts || !opts.quiet) throw err;
      return null;
    }
  }, [ctx]);

  // 将当前编辑器里的未保存内容落为浏览器本地草稿；写入磁盘成功、取消或放弃后才移除。
  const persistDraftNow = useCallback(function (patch) {
    const rootKey = statusRef.current && statusRef.current.root;
    const d = detailRef.current;
    const path = stateRef.current.path;
    if (!rootKey || !d || !path || !d.editable || d.tooLarge) return null;
    const text = contentRef.current;
    if (text.length > EDIT_LIMIT) return null;
    const nowBase = baseRef.current || { mtime: d.mtime, size: d.size, hash: d.hash || null };
    const existing = readDraftQueue(rootKey)[path];
    let stateName = (patch && patch.state) || 'draft';
    if (!patch && existing && existing.state === 'blocked') stateName = 'blocked';
    const errorText = patch && patch.error != null ? patch.error : (stateName === 'blocked' && existing ? existing.error || '' : '');
    const item = makeDraftItem({
      path: path, title: d.title || d.name, kind: d.kind, ext: d.ext, content: text,
      baseMtime: nowBase.mtime, baseSize: nowBase.size, baseHash: nowBase.hash || d.hash || null,
      state: stateName, error: errorText,
    });
    const res = putDraft(rootKey, item, undefined, { maxBytes: DRAFT_MAX_BYTES, maxItems: DRAFT_MAX_ITEMS });
    if (res && res.ok) setDrafts(readDraftQueue(rootKey));
    else if (res && res.error) notify('本地草稿保存失败：' + res.error, 'error');
    return res;
  }, [notify]);

  const removeLocalDraft = useCallback(function (path) {
    const rootKey = statusRef.current && statusRef.current.root;
    if (!rootKey || !path) return;
    removeDraft(rootKey, path);
    setDrafts(readDraftQueue(rootKey));
  }, []);

  const openDoc = useCallback(async function (path, options) {
    const opts = options || {};
    if (!path) return false;
    if (stateRef.current.dirty) persistDraftNow();
    if (!opts.skipConfirm && stateRef.current.dirty) {
      const message = path === stateRef.current.path ? '当前文档有尚未保存的修改，重新载入会放弃这些修改。仍要继续吗？' : '当前文档有尚未保存的修改，切换后原文档的修改会保留在本地草稿中，稍后可以继续编辑。仍要继续吗？';
      if (typeof window !== 'undefined' && !window.confirm(message)) return false;
    }
    const seq = ++openSeq.current;
    stateRef.current.dirty = false;
    stateRef.current.path = path;
    setDirty(false);
    setAutoHold(false);
    setTableEdit(null);
    setSelectedPath(path);
    setActiveCollectionId(null);
    setView('doc');
    setMode('preview');
    setDetailError(null);
    setDetailLoading(true);
    setDetail(null);
    try {
      const d = await rpc(ctx, 'doc.get', { path: path });
      if (seq !== openSeq.current) return false;
      setDetail(d);
      const rootKey = statusRef.current && statusRef.current.root;
      let nextText = d.content == null ? '' : d.content;
      let nextBase = { mtime: d.mtime, size: d.size, hash: d.hash || null };
      let restored = false;
      if (rootKey && d.editable && !d.tooLarge) {
        const queued = readDraftQueue(rootKey)[path];
        if (queued) {
          if (queued.content === nextText) {
            removeDraft(rootKey, path);
            setDrafts(readDraftQueue(rootKey));
          } else {
            restored = true;
            nextText = queued.content;
            nextBase = { mtime: queued.baseMtime, size: queued.baseSize, hash: queued.baseHash || d.hash || null };
          }
        }
      }
      setContent(nextText);
      contentRef.current = nextText;
      setBase(nextBase);
      setDetailLoading(false);
      if (restored) {
        stateRef.current.dirty = true;
        setDirty(true);
        setSplit(d.kind === 'markdown');
        setInfoOpen(false);
        setMode('edit');
        notify('已恢复「' + (d.title || d.name) + '」上次未保存的本地草稿', 'info');
      } else {
        setMode(opts.edit && d.editable && !d.tooLarge ? 'edit' : 'preview');
      }
      return true;
    } catch (err) {
      if (seq !== openSeq.current) return false;
      setDetail(null);
      setDetailError((err && err.message) || String(err));
      setDetailLoading(false);
      return false;
    }
  }, [ctx, persistDraftNow, notify]);

  const boot = useCallback(async function () {
    setBooting(true);
    setBootError(null);
    try {
      const st = await rpc(ctx, 'status');
      const tr = await rpc(ctx, 'tree');
      setStatus(st);
      statusRef.current = st;
      setDrafts(readDraftQueue(st && st.root ? st.root : ''));
      setTreeData(tr);
      if (tr && typeof tr.revision === 'number') revisionRef.current = tr.revision;
      setExpanded(collectDirs(tr.tree, new Set()));
      const docs = tr.docs || [];
      const first = docs.find(function (d) { return d.path === '开始.md'; }) || docs.find(function (d) { return d.kind === 'markdown'; }) || docs[0];
      if (first) await openDoc(first.path, { skipConfirm: true });
      setBooting(false);
    } catch (err) {
      setBootError((err && err.message) || String(err));
      setBooting(false);
    }
  }, [ctx, openDoc]);

  useEffect(function () { boot(); }, [boot]);

  // 轻量轮询 Host 的 revision：外部程序改了文件也会出现在树、搜索和星图里。
  // 编辑中或有未保存修改时只刷新目录，不触碰编辑器里的内容；干净预览则自动重读。
  useEffect(function () {
    let stopped = false; let polling = false;
    async function tick() {
      if (stopped || polling) return;
      const root = rootRef.current;
      if (!root || !document.body.contains(root) || root.getClientRects().length === 0) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      polling = true;
      try {
        const ev = await rpc(ctx, 'events.since', { revision: revisionRef.current });
        if (stopped || !ev || !ev.changed) return;
        const tr = await rpc(ctx, 'tree');
        if (stopped) return;
        if (tr && typeof tr.revision === 'number') revisionRef.current = tr.revision;
        setTreeData(tr);
        const cur = stateRef.current.path;
        if (!cur || stateRef.current.dirty || savingRef.current || modeRef.current !== 'preview') return;
        const stillThere = (tr.docs || []).some(function (d) { return d.path === cur; });
        if (!stillThere) {
          stateRef.current.path = null; setSelectedPath(null); setDetail(null); setContent(''); contentRef.current = ''; setBase(null); setDetailError('这份文档已不在知识库中，可能被外部程序重命名或删除了。'); return;
        }
        try {
          const d = await rpc(ctx, 'doc.get', { path: cur });
          if (stopped || stateRef.current.path !== cur || stateRef.current.dirty || savingRef.current || modeRef.current !== 'preview') return;
          clearAssetCache();
          setDetail(d); setDetailError(null);
          setContent(d.content == null ? '' : d.content); contentRef.current = d.content == null ? '' : d.content;
          setBase({ mtime: d.mtime, size: d.size, hash: d.hash || null });
        } catch (err) {
          if (!stopped && stateRef.current.path === cur && !stateRef.current.dirty) setDetailError((err && err.message) || String(err));
        }
      } catch (_err) { /* 轮询失败不打扰编辑，下一次再试 */ }
      finally { polling = false; }
    }
    const timer = setInterval(tick, 1500);
    return function () { stopped = true; clearInterval(timer); };
  }, [ctx]);

  const openSearch = useCallback(function (q, kind, tag) {
    setSearchSeed({ q: q || '', kind: kind || 'all', tag: tag || null, nonce: Date.now() });
    setSearchOpen(true);
  }, []);

  const openNew = useCallback(function (initialTitle, dir) {
    setNewDoc({ initialTitle: initialTitle || '', dir: dir || '' });
  }, []);

  function handleSaveCollection(rule) {
    setSearchOpen(false);
    setCollectionDraft({ key: 'new-' + Date.now(), name: '', description: '', rule: rule || { op: 'and', children: [] } });
  }

  const openCollection = useCallback(function (id) {
    if (!id) return;
    if (stateRef.current.dirty && typeof window !== 'undefined' && !window.confirm('当前文档有尚未保存的修改。打开分类会暂时收起编辑器，未保存的修改仍会保留。仍要打开分类吗？')) return;
    setView('doc');
    setActiveCollectionId(id);
  }, []);

  function handleEditCollection(collection) {
    setCollectionDraft({ key: 'edit-' + collection.id + '-' + Date.now(), id: collection.id, name: collection.name || '', description: collection.description || '', rule: collectionRule(collection) });
  }

  async function handleCollectionSaved(res) {
    setCollectionDraft(null);
    await loadTree({ quiet: true });
    setView('doc');
    setActiveCollectionId(res && res.collection ? res.collection.id : null);
    notify('已保存分类「' + ((res && res.collection && res.collection.name) || '') + '」', 'success');
  }

  async function handlePinCollection(collection) {
    try {
      await rpc(ctx, 'collections.pin', { id: collection.id, pinned: !collection.pinned });
      await loadTree({ quiet: true });
      notify(collection.pinned ? '已取消置顶「' + collection.name + '」' : '已置顶「' + collection.name + '」', 'success');
    } catch (err) { notify((err && err.message) || String(err), 'error'); }
  }

  async function handleMoveCollection(collection, delta) {
    const list = collections.map(function (c) { return c.id; });
    const idx = list.indexOf(collection.id);
    const next = idx + delta;
    if (idx < 0 || next < 0 || next >= list.length) return;
    const other = collections[next];
    if (!other || !!other.pinned !== !!collection.pinned) return;
    list[idx] = other.id; list[next] = collection.id;
    try {
      await rpc(ctx, 'collections.reorder', { ids: list });
      await loadTree({ quiet: true });
      notify('已调整分类顺序', 'success');
    } catch (err) { notify((err && err.message) || String(err), 'error'); }
  }

  async function handleDeleteCollection(collection) {
    if (typeof window !== 'undefined' && !window.confirm('删除分类「' + collection.name + '」？\n只会删除这条筛选规则，不会删除、移动或改动任何文档。')) return;
    try {
      await rpc(ctx, 'collections.delete', { id: collection.id });
      if (activeCollectionId === collection.id) setActiveCollectionId(null);
      await loadTree({ quiet: true });
      notify('已删除分类「' + collection.name + '」', 'success');
    } catch (err) { notify((err && err.message) || String(err), 'error'); }
  }

  function handleSearchOpen(path) {
    setSearchOpen(false);
    if (path) openDoc(path);
  }

  function toggleDir(path) {
    setExpanded(function (prev) { const next = new Set(prev); if (next.has(path)) next.delete(path); else next.add(path); return next; });
  }

  function toggleSelectPath(pathOrNode) {
    const node = typeof pathOrNode === 'string' ? nodeMap.get(pathOrNode) : pathOrNode;
    if (!node) return;
    setSelectedPaths(function (prev) { return toggleTreeSelection(prev, node, nodeMap); });
  }

  function toggleNavCollapsed() {
    setNavCollapsed(function (prev) {
      const next = !prev;
      try { if (typeof localStorage !== 'undefined') localStorage.setItem(NAV_COLLAPSED_KEY, next ? '1' : '0'); } catch (_err) { /* private mode */ }
      return next;
    });
  }

  function exitBatchMode() {
    setSelectMode(false); setSelectedPaths(new Set()); setBatchItems(null);
  }

  function openBatch(kind) {
    if (!selectedList.length) return;
    setBatchItems(selectedList.slice());
    if (kind === 'move') setBatchMoveOpen(true);
    else if (kind === 'tags') setBatchTagOpen(true);
    else setBatchDeleteOpen(true);
  }

  function handleWiki(raw, alias) {
    if (!detail) return;
    const link = (detail.links || []).find(function (l) { return l.wiki && (l.raw === raw || l.raw === String(raw).trim()); });
    if (link) {
      if (link.path) openDoc(link.path);
      else openNew(link.title, detail.dir);
    } else {
      notify('没有找到对应「' + (alias || raw) + '」的笔记。', 'info');
    }
  }

  function handleMdLink(href) {
    if (!detail) return;
    const rel = resolveRelative(detail.path, href);
    if (!rel) { notify('这个链接指向知识库外部或格式无法识别。', 'info'); return; }
    openDoc(rel);
  }

  async function refreshAll() {
    if (dirty && typeof window !== 'undefined' && !window.confirm('重新扫描会重新载入当前文档，放弃尚未保存的修改。仍要继续吗？')) return;
    try {
      clearAssetCache();
      const st = await rpc(ctx, 'status');
      const tr = await rpc(ctx, 'tree');
      setStatus(st);
      statusRef.current = st;
      setTreeData(tr);
      if (tr && typeof tr.revision === 'number') revisionRef.current = tr.revision;
      if (!activeCollectionId) {
        if (selectedPath && (tr.docs || []).some(function (d) { return d.path === selectedPath; })) {
          await openDoc(selectedPath, { skipConfirm: true });
        } else if (selectedPath) {
          setSelectedPath(null); setDetail(null); setDetailError(null); setMode('preview'); setDirty(false); stateRef.current.path = null; stateRef.current.dirty = false;
        } else if ((tr.docs || []).length) {
          const first = (tr.docs || []).find(function (d) { return d.path === '开始.md'; }) || (tr.docs || []).find(function (d) { return d.kind === 'markdown'; }) || tr.docs[0];
          if (first && !detail) await openDoc(first.path, { skipConfirm: true });
        }
      }
      notify('已重新扫描知识库', 'success');
    } catch (err) { notify((err && err.message) || String(err), 'error'); }
  }

  async function handleCreateApplied(nextStatus) {
    setSettingsOpen(false);
    setStatus(nextStatus);
    statusRef.current = nextStatus;
    setDrafts(readDraftQueue(nextStatus && nextStatus.root ? nextStatus.root : ''));
    setDraftOpen(false); setTableEdit(null); setDraftBusyPath(null);
    setDetail(null); setDetailError(null); setSelectedPath(null); setMode('preview'); setDirty(false); setConflict(false);
    setActiveCollectionId(null); setCollectionDraft(null); setTagManagerOpen(false);
    setSelectMode(false); setSelectedPaths(new Set()); setBatchItems(null); setBatchMoveOpen(false); setBatchDeleteOpen(false);
    dragPathRef.current = ''; setDraggingPath(''); setDropTarget(null);
    stateRef.current.path = null; stateRef.current.dirty = false;
    ++openSeq.current;
    setView('doc'); setNavTab('files');
    try {
      const tr = await loadTree({ resetExpanded: true });
      if (nextStatus.persisted === false) notify('已切换到「' + nextStatus.displayName + '」，但目录设置保存失败：' + (nextStatus.saveError || '未知原因'), 'info');
      else notify('已切换到「' + nextStatus.displayName + '」，并记住这个选择', 'success');
      const docs = (tr && tr.docs) || [];
      const first = docs.find(function (d) { return d.path === '开始.md'; }) || docs.find(function (d) { return d.kind === 'markdown'; }) || docs[0];
      if (first) await openDoc(first.path, { skipConfirm: true });
    } catch (err) { notify((err && err.message) || String(err), 'error'); }
  }

  function openSettings(tab) {
    setSettingsTab(tab === 'library' || tab === 'synonyms' ? tab : 'features');
    setSettingsOpen(true);
  }

  async function pickLibraryFolder() {
    if (libraryPickBusy || !status) return;
    const ui = ctx && ctx.uiWorkspace;
    if (!ui || typeof ui.pickDirectory !== 'function') {
      notify('当前 DSH 版本无法打开系统文件夹选择器，请在设置页中选择实际知识库。', 'info');
      openSettings('library');
      return;
    }
    setLibraryPickBusy(true);
    try {
      const picked = await ui.pickDirectory();
      if (!picked) return;
      const next = await rpc(ctx, 'root.set', { root: picked, asLibrary: true });
      await handleCreateApplied(next);
    } catch (err) {
      notify((err && err.message) || String(err), 'error');
    } finally {
      setLibraryPickBusy(false);
    }
  }

  function handleFeaturesChanged(nextFeatures) {
    setStatus(function (prev) { return prev ? Object.assign({}, prev, { features: nextFeatures }) : prev; });
  }

  async function handleCreated(res) {
    setNewDoc(null);
    setExpanded(function (prev) { const next = new Set(prev); parentDirs(res.path).forEach(function (d) { next.add(d); }); return next; });
    await loadTree({ quiet: true });
    notify('已创建「' + res.title + '」', 'success');
    await openDoc(res.path, { edit: true, skipConfirm: true });
  }

  async function handleFolderCreated(res, parent) {
    setNewFolder(null);
    setExpanded(function (prev) { const next = new Set(prev); parentDirs(res.path).forEach(function (d) { next.add(d); }); if (res.path) next.add(res.path); return next; });
    await loadTree({ quiet: true });
    notify('已创建文件夹「' + res.name + '」', 'success');
  }

  async function handleImported(list, dir) {
    clearAssetCache();
    setExpanded(function (prev) { const next = new Set(prev); parentDirs(dir + '/x').forEach(function (d) { next.add(d); }); return next; });
    await loadTree({ quiet: true });
    notify('已导入 ' + list.length + ' 个文件到知识库', 'success');
    if (list[0] && !stateRef.current.dirty && !savingRef.current) await openDoc(list[0].path, { skipConfirm: true });
  }

  async function handleTrashRestored(item, res) {
    setExpanded(function (prev) { const next = new Set(prev); parentDirs(res.path).forEach(function (d) { next.add(d); }); return next; });
    await loadTree({ quiet: true });
  }

  async function handleEntryChanged(kind, res) {
    const node = manageNode;
    if (!node) return;
    setManageNode(null);
    if (kind === 'delete') {
      const removed = node.path;
      await loadTree({ quiet: true });
      notify('已把「' + node.name + '」移入回收站', 'success');
      const cur = stateRef.current.path;
      if (cur && (cur === removed || (node.type === 'dir' && cur.startsWith(removed + '/')))) {
        if (stateRef.current.dirty) { notify('当前文档有未保存的内容，编辑器暂时保留；可以先复制内容，再打开别的文档', 'info'); return; }
        const tr = await loadTree({ quiet: true });
        const docs = (tr && tr.docs) || [];
        const first = docs.find(function (d) { return d.path === '开始.md'; }) || docs.find(function (d) { return d.kind === 'markdown'; }) || docs[0];
        if (first) await openDoc(first.path, { skipConfirm: true });
        else { stateRef.current.path = null; setSelectedPath(null); setDetail(null); setDetailError(null); setMode('preview'); setContent(''); contentRef.current = ''; setBase(null); }
      }
      return;
    }
    if (kind === 'rename' || kind === 'move') {
      const oldPath = res.oldPath || node.path;
      const newPath = res.path;
      setExpanded(function (prev) { const next = new Set(prev); parentDirs(newPath).forEach(function (d) { next.add(d); }); return next; });
      await loadTree({ quiet: true });
      notify(kind === 'rename' ? '已重命名为「' + basename(newPath) + '」' : '已移动到「' + newPath + '」', 'success');
      const cur = stateRef.current.path;
      const covers = cur && (cur === oldPath || (node.type === 'dir' && cur.startsWith(oldPath + '/')));
      if (!covers) return;
      const target = cur === oldPath ? newPath : newPath + cur.slice(oldPath.length);
      if (stateRef.current.dirty) {
        setDetail(function (prev) { return prev ? { ...prev, path: target, dir: dirname(target), name: basename(target) } : prev; });
        stateRef.current.path = target; setSelectedPath(target);
        notify('当前文档位置已更新；未保存的修改仍在编辑器里，保存会写入新位置', 'info');
        return;
      }
      await openDoc(target, { skipConfirm: true });
      return;
    }
    if (kind === 'restore') {
      clearAssetCache();
      await loadTree({ quiet: true });
      notify('已恢复历史版本', 'success');
      if (stateRef.current.path === node.path && stateRef.current.dirty) { notify('当前文档有未保存的修改，恢复后的磁盘内容会在重新加载后显示', 'info'); return; }
      if (!stateRef.current.dirty) await openDoc(node.path, { skipConfirm: true });
    }
  }

  async function openFirstAvailable(tr) {
    const docs = (tr && tr.docs) || [];
    const first = docs.find(function (d) { return d.path === '开始.md'; }) || docs.find(function (d) { return d.kind === 'markdown'; }) || docs[0];
    if (first) { await openDoc(first.path, { skipConfirm: true }); return; }
    ++openSeq.current;
    stateRef.current.path = null; stateRef.current.dirty = false;
    setSelectedPath(null); setDetail(null); setDetailError(null); setDetailLoading(false);
    setMode('preview'); setAutoHold(false); setContent(''); contentRef.current = '';
    setBase(null); setDirty(false);
  }

  async function finishMoved(moved, successMessage) {
    if (!moved || !moved.length) return;
    clearAssetCache();
    setExpanded(function (prev) {
      const next = new Set(prev);
      moved.forEach(function (m) { parentDirs(m.to).forEach(function (d) { next.add(d); }); });
      return next;
    });
    await loadTree({ quiet: true });
    if (successMessage) notify(successMessage, 'success');
    const cur = stateRef.current.path;
    if (!cur) return;
    const hit = moved.find(function (m) { return cur === m.from || cur.startsWith(m.from + '/'); });
    if (!hit) return;
    const target = cur === hit.from ? hit.to : hit.to + cur.slice(hit.from.length);
    if (stateRef.current.dirty) {
      setDetail(function (prev) { return prev ? { ...prev, path: target, dir: dirname(target), name: basename(target) } : prev; });
      stateRef.current.path = target; setSelectedPath(target);
      notify('当前文档位置已更新；未保存的修改仍在编辑器里，保存会写入新位置', 'info');
      return;
    }
    await openDoc(target, { skipConfirm: true });
  }

  async function handleBatchMoved(result) {
    if (result && result.moved && result.moved.length) {
      const count = result.moved.length;
      await finishMoved(result.moved, count === 1 ? '已移动到「' + result.moved[0].to + '」' : '已移动 ' + count + ' 个项目');
    }
  }

  async function handleBatchDeleted(result) {
    if (!result || !result.removed || !result.removed.length) return;
    clearAssetCache();
    const tr = await loadTree({ quiet: true });
    const count = result.removed.length;
    notify(count === 1 ? '已把「' + result.removed[0].name + '」移入回收站' : '已把 ' + count + ' 个项目移入回收站', 'success');
    const cur = stateRef.current.path;
    if (!cur) return;
    const removedNow = result.removed.some(function (i) { return cur === i.path || cur.startsWith(i.path + '/'); });
    if (!removedNow) return;
    if (stateRef.current.dirty) { notify('当前文档有未保存的内容，编辑器暂时保留；可以先复制内容，再打开别的文档', 'info'); return; }
    await openFirstAvailable(tr);
  }

  function dragHasPayload(e) {
    if (dragPathRef.current) return true;
    const dt = e && e.dataTransfer;
    if (!dt) return false;
    if (dt.files && dt.files.length) return true;
    try { return Array.from(dt.types || []).indexOf('Files') >= 0; } catch (_err) { return false; }
  }

  function handleTreeNodeDragStart(e, path) {
    if (!canWrite) { e.preventDefault(); return; }
    dragPathRef.current = path; setDraggingPath(path);
    if (e.dataTransfer) {
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', path); } catch (_err) { /* ignore */ }
    }
  }

  function handleTreeNodeDragEnd() {
    dragPathRef.current = ''; setDraggingPath(''); setDropTarget(null);
  }

  function handleTreeDragOver(e, dir) {
    if (!canWrite || !dragHasPayload(e)) return;
    if (!dragPathRef.current && !featureOn(statusRef.current && statusRef.current.features, 'import')) return;
    e.preventDefault(); e.stopPropagation();
    const target = dir || '';
    setDropTarget(function (cur) { return cur === target ? cur : target; });
    try { e.dataTransfer.dropEffect = dragPathRef.current ? 'move' : 'copy'; } catch (_err) { /* ignore */ }
  }

  function handleTreeDragLeave(e, dir) {
    if (e.currentTarget && e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
    const target = dir || '';
    setDropTarget(function (cur) { return cur === target ? null : cur; });
  }

  async function handleTreeDrop(e, dir) {
    if (!canWrite) return;
    e.preventDefault(); e.stopPropagation();
    const target = dir || '';
    setDropTarget(null);
    const source = dragPathRef.current;
    dragPathRef.current = ''; setDraggingPath('');
    if (source) { await handleDropMove(source, target); return; }
    const list = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    if (list.length) {
      if (!featureOn(statusRef.current && statusRef.current.features, 'import')) { notify('导入功能已在设置中关闭。', 'info'); return; }
      setImportOpen({ dir: target, files: list });
    }
  }

  async function handleDropMove(sourcePath, targetDir) {
    if (dirname(sourcePath) === (targetDir || '')) return;
    if ((targetDir || '') === sourcePath || (targetDir || '').startsWith(sourcePath + '/')) {
      notify('不能把项目移到它自己或它的子文件夹里。', 'error'); return;
    }
    try {
      const res = await rpc(ctx, 'entry.move', { path: sourcePath, dir: targetDir || '' });
      await finishMoved([{ from: sourcePath, to: res.path }], '已移动到「' + res.path + '」');
    } catch (err) { notify((err && err.message) || String(err), 'error'); }
  }

  const startEdit = useCallback(function () {
    if (!detail) return;
    if (!detail.editable) { notify('这种格式目前只读，不能在面板内编辑。', 'info'); return; }
    if (detail.tooLarge) { notify('文件超过 2 MB，为保证流畅暂不提供编辑。', 'info'); return; }
    setSplit(detail.kind === 'markdown');
    setAutoHold(false);
    setInfoOpen(false);
    setMode('edit');
  }, [detail, notify]);

  const cancelEdit = useCallback(function () {
    if (!detail) return;
    if (stateRef.current.dirty && typeof window !== 'undefined' && !window.confirm('放弃尚未保存的修改吗？\n本地草稿也会一并丢弃。')) return;
    setContent(detail.content == null ? '' : detail.content);
    contentRef.current = detail.content == null ? '' : detail.content;
    setDirty(false); stateRef.current.dirty = false;
    setAutoHold(false);
    setTableEdit(null);
    removeLocalDraft(detail.path);
    setMode('preview');
  }, [detail, removeLocalDraft]);

  const saveDoc = useCallback(async function (force, auto) {
    if (!detail || !detail.editable || saving) return;
    if (contentRef.current.length > EDIT_LIMIT) { notify('文档超过 2 MB，无法保存。', 'error'); return; }
    setSaving(true);
    const savedText = contentRef.current;
    const savingPath = detail.path;
    const savingBase = base ? { mtime: base.mtime, size: base.size, hash: base.hash || null } : { mtime: detail.mtime, size: detail.size, hash: detail.hash || null };
    try {
      const res = await rpc(ctx, 'doc.save', { path: savingPath, content: savedText, baseMtime: savingBase.mtime, baseSize: savingBase.size, baseHash: savingBase.hash, force: !!force });
      let fresh = null;
      try { fresh = await rpc(ctx, 'doc.get', { path: savingPath }); } catch (_e) { fresh = null; }
      const samePath = stateRef.current.path === savingPath;
      let stillSameText = false;
      if (samePath) {
        if (fresh) {
          setDetail(fresh);
          setBase({ mtime: fresh.mtime, size: fresh.size, hash: fresh.hash || res.hash || null });
          if (contentRef.current === savedText) {
            const serverText = fresh.content == null ? '' : fresh.content;
            setContent(serverText); contentRef.current = serverText; setDirty(false); stateRef.current.dirty = false; stillSameText = true;
          }
        } else {
          setBase({ mtime: res.mtime, size: res.size, hash: res.hash || null });
          setDetail(function (prev) { return prev ? { ...prev, content: savedText, mtime: res.mtime, size: res.size, hash: res.hash || prev.hash || null } : prev; });
          if (contentRef.current === savedText) { setDirty(false); stateRef.current.dirty = false; stillSameText = true; }
        }
        if (stillSameText) removeLocalDraft(savingPath); else persistDraftNow();
        setConflict(false);
        setAutoHold(false);
      } else {
        const rootKey = statusRef.current && statusRef.current.root;
        const queued = rootKey ? readDraftQueue(rootKey)[savingPath] : null;
        if (rootKey && queued && queued.content === savedText) { removeDraft(rootKey, savingPath); setDrafts(readDraftQueue(rootKey)); stillSameText = true; }
      }
      setSaving(false);
      notify(samePath && !stillSameText ? (auto ? '已自动保存；保存期间的新修改尚未写入' : '已保存；保存期间的新修改尚未写入') : (auto ? '已自动保存到本地文件' : '已保存到本地文件'), 'success');
      await loadTree({ quiet: true });
    } catch (err) {
      setSaving(false);
      const message = (err && err.message) || String(err);
      const isConflict = !!(err && err.code === 'knowledge-base/conflict');
      const samePath = stateRef.current.path === savingPath;
      if (samePath) {
        persistDraftNow({ state: isConflict ? 'blocked' : 'paused', error: message });
        if (isConflict) { setAutoHold(true); setConflict(true); return; }
        if (auto) setAutoHold(true);
      } else {
        const rootKey = statusRef.current && statusRef.current.root;
        if (rootKey) {
          const queued = readDraftQueue(rootKey)[savingPath];
          if (queued) updateDraftState(rootKey, savingPath, isConflict ? 'blocked' : 'paused', message);
          else putDraft(rootKey, makeDraftItem({ path: savingPath, title: detail.title || detail.name, kind: detail.kind, ext: detail.ext, content: savedText, baseMtime: savingBase.mtime, baseSize: savingBase.size, baseHash: savingBase.hash, state: isConflict ? 'blocked' : 'paused', error: message }), undefined, { maxBytes: DRAFT_MAX_BYTES, maxItems: DRAFT_MAX_ITEMS });
          setDrafts(readDraftQueue(rootKey));
        }
      }
      notify(message, 'error');
    }
  }, [ctx, detail, base, saving, loadTree, notify, persistDraftNow, removeLocalDraft]);

  // ---- 单文档导出、打印与外部打开 -------------------------------------------
  const handleDocExport = useCallback(async function (format) {
    if (!detail || exportBusy) return;
    if (!featureOn(statusRef.current && statusRef.current.features, 'export')) { notify('导出功能已在设置中关闭。', 'info'); return; }
    setExportBusy(true);
    try {
      const previewRoot = detail.kind === 'markdown' ? markdownPreviewRoot(previewPaperRef.current) : null;
      const content = docExportContent(detail, format, { previewRoot: previewRoot });
      const res = await rpc(ctx, 'doc.export', { path: detail.path, format: format, content: content });
      setExportMenuOpen(false);
      notify('已导出到 ' + res.path, 'success');
    } catch (err) {
      notify('导出失败：' + ((err && err.message) || String(err)), 'error');
    } finally {
      setExportBusy(false);
    }
  }, [ctx, detail, exportBusy, notify]);

  const handleDocPrint = useCallback(async function () {
    if (!detail || printBusy) return;
    if (!featureOn(statusRef.current && statusRef.current.features, 'print')) { notify('打印功能已在设置中关闭。', 'info'); return; }
    setPrintBusy(true);
    try {
      if (canPrintDoc(detail)) {
        let html;
        if (detail.kind === 'markdown') {
          html = buildMarkdownHtml(detail, markdownPreviewRoot(previewPaperRef.current));
        } else if (detail.kind === 'image') {
          const bytes = await rpc(ctx, 'doc.bytes', { path: detail.path });
          if (!/^image\//i.test(String(bytes.mime || ''))) throw new Error('无法读取图片内容用于打印。');
          html = buildImageHtml(detail, 'data:' + bytes.mime + ';base64,' + bytes.base64);
        } else {
          html = buildTextHtml(detail, detail.content);
        }
        await printHtmlDocument(html);
      } else {
        if (!featureOn(statusRef.current && statusRef.current.features, 'openExternal')) { notify('该格式需要借助系统程序打印，但「外部打开」功能已在设置中关闭。', 'info'); return; }
        await rpc(ctx, 'doc.openExternal', { path: detail.path });
        notify('已用系统默认程序打开；请在外部程序中打印。', 'info');
      }
    } catch (err) {
      notify('无法打印：' + ((err && err.message) || String(err)), 'error');
    } finally {
      setPrintBusy(false);
    }
  }, [ctx, detail, printBusy, notify]);

  const handleOpenExternal = useCallback(async function () {
    if (!detail || externalBusy) return;
    if (!featureOn(statusRef.current && statusRef.current.features, 'openExternal')) { notify('外部打开功能已在设置中关闭。', 'info'); return; }
    setExternalBusy(true);
    try {
      await rpc(ctx, 'doc.openExternal', { path: detail.path });
      notify('已请求系统默认程序打开「' + (detail.title || detail.name) + '」。', 'success');
    } catch (err) {
      notify('无法用外部程序打开：' + ((err && err.message) || String(err)), 'error');
    } finally {
      setExternalBusy(false);
    }
  }, [ctx, detail, externalBusy, notify]);

  useEffect(function () {
    setExportMenuOpen(false);
  }, [view, mode, selectedPath]);

  // 关闭某个功能后，立刻收起对应界面并停止提供入口。
  useEffect(function () {
    const f = (status && status.features) || DEFAULT_FEATURES;
    if (!featureOn(f, 'stats') && view === 'stats') { setView('doc'); notify('统计功能已关闭，已返回文档视图。', 'info'); }
    if (!featureOn(f, 'graph') && view === 'graph') { setView('doc'); notify('星图功能已关闭，已返回文档视图。', 'info'); }
    if (!featureOn(f, 'compare')) setCompareOpen(false);
    if (!featureOn(f, 'export') || !featureOn(f, 'print')) setExportMenuOpen(false);
    if (!featureOn(f, 'import')) setImportOpen(null);
  }, [status && status.features, view, notify]);

  useEffect(function () {
    if (!exportMenuOpen) return undefined;
    function onDown(event) {
      if (exportWrapRef.current && !exportWrapRef.current.contains(event.target)) setExportMenuOpen(false);
    }
    function onKey(event) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setExportMenuOpen(false); }
    }
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return function () {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [exportMenuOpen]);

  useEffect(function () {
    if (!navMenuOpen) return undefined;
    function onDown(event) {
      if (event.target && event.target.closest && event.target.closest('.kb-nav-tools, .kb-nav-menu')) return;
      setNavMenuOpen(false);
    }
    function onKey(event) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setNavMenuOpen(false); }
    }
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return function () {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [navMenuOpen]);

  // ---- 用 AI 分析：选区/整篇文档 → 可编辑提示词 → 填入对话草稿（不发送） ----
  const addBasketSource = useCallback(function (source, options) {
    const silent = !!(options && options.silent);
    if (!source || !source.doc || !source.doc.path) return 'invalid';
    const current = basketRef.current;
    if (current.some(function (it) { return it.source.doc.path === source.doc.path && it.source.scope === source.scope && it.source.text === source.text; })) {
      if (!silent) notify('这份内容已经在资料篮里了。', 'info');
      return 'duplicate';
    }
    if (current.length >= AI_BASKET_LIMIT) {
      if (!silent) notify('资料篮已满（最多 ' + AI_BASKET_LIMIT + ' 份），请先移除一些再添加。', 'info');
      return 'full';
    }
    const item = { id: 'b-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), source: source };
    const next = current.concat([item]);
    basketRef.current = next;
    setAiBasket(next);
    if (!silent) notify('已加入资料篮（' + next.length + '/' + AI_BASKET_LIMIT + '），可点击顶部「资料篮」一起分析。', 'success');
    return 'added';
  }, [notify]);

  const handleAddSelectionToBasket = useCallback(function () {
    if (!selectionAi) return;
    const d = detailRef.current;
    if (!d || selectionAi.path !== d.path) { setSelectionAi(null); return; }
    const added = addBasketSource({
      scope: 'selection', doc: aiDocBrief(d), text: selectionAi.text, partial: false,
      formatLabel: selectionFormatLabel(d, selectionAi),
    });
    if (added === 'added') setSelectionAi(null);
  }, [selectionAi, addBasketSource]);

  const handleAddWholeToBasket = useCallback(async function () {
    if (!detail || aiBusy) return;
    if (!isAiDocumentSupported(detail)) { notify('图片或这种文件格式不含可分析的文本内容。', 'info'); return; }
    const targetPath = detail.path;
    setAiBusy(true);
    try {
      const out = await extractWholeDocument(ctx, detail, { editing: modeRef.current === 'edit', editorText: contentRef.current });
      if (stateRef.current.path !== targetPath || !detailRef.current || detailRef.current.path !== targetPath) return;
      addBasketSource({ scope: 'document', doc: aiDocBrief(detail), text: out.text, partial: !!out.partial, formatLabel: out.formatLabel });
    } catch (err) {
      notify((err && err.message) || String(err), 'error');
    } finally {
      setAiBusy(false);
    }
  }, [ctx, detail, aiBusy, notify, addBasketSource]);

  const handleRemoveBasket = useCallback(function (id) {
    const next = basketRef.current.filter(function (it) { return it.id !== id; });
    basketRef.current = next; setAiBasket(next);
  }, []);
  const handleClearBasket = useCallback(function () {
    basketRef.current = []; setAiBasket([]);
  }, []);
  const handleUseBasket = useCallback(function (sources) {
    if (!Array.isArray(sources) || !sources.length) return;
    if (!aiBridgeAvailable(ctx)) { notify('当前 DSH 版本不支持把提示词填入对话草稿。', 'error'); return; }
    setBasketOpen(false);
    setSelectionAi(null);
    setAiSource({
      id: Date.now(), sources: sources, initialTemplateId: sources.length > 1 ? 'compare' : 'analyze',
    });
  }, [ctx, notify]);

  const handleCompareUsePrompt = useCallback(function (payload) {
    if (!payload || !Array.isArray(payload.sources) || payload.sources.length < 2) return;
    if (!aiBridgeAvailable(ctx)) { notify('当前 DSH 版本不支持把提示词填入对话草稿。', 'error'); return; }
    setCompareOpen(false);
    setSelectionAi(null);
    setAiSource({ id: Date.now(), sources: payload.sources, initialTemplateId: payload.templateId || 'compare' });
  }, [ctx, notify]);

  const handleAskWholeDoc = useCallback(async function () {
    if (!detail || aiBusy) return;
    if (!isAiDocumentSupported(detail)) { notify('图片或这种文件格式不含可分析的文本内容。', 'info'); return; }
    if (!aiBridgeAvailable(ctx)) { notify('当前 DSH 版本不支持把提示词填入对话草稿。', 'error'); return; }
    const targetPath = detail.path;
    setAiBusy(true);
    try {
      const out = await extractWholeDocument(ctx, detail, { editing: modeRef.current === 'edit', editorText: contentRef.current });
      if (stateRef.current.path !== targetPath || !detailRef.current || detailRef.current.path !== targetPath) return;
      setSelectionAi(null);
      setAiSource({ id: Date.now(), scope: 'document', doc: aiDocBrief(detail), text: out.text, partial: !!out.partial, formatLabel: out.formatLabel });
    } catch (err) {
      notify((err && err.message) || String(err), 'error');
    } finally {
      setAiBusy(false);
    }
  }, [ctx, detail, aiBusy, notify]);

  const handleAskSelection = useCallback(function () {
    if (!selectionAi) return;
    const d = detailRef.current;
    if (!d || selectionAi.path !== d.path) { setSelectionAi(null); return; }
    if (!aiBridgeAvailable(ctx)) { notify('当前 DSH 版本不支持把提示词填入对话草稿。', 'error'); return; }
    setSelectionAi(null);
    setAiSource({
      id: Date.now(), scope: 'selection', doc: aiDocBrief(d), text: selectionAi.text, partial: false,
      formatLabel: selectionFormatLabel(d, selectionAi),
    });
  }, [ctx, selectionAi, notify]);

  const handleAiApplied = useCallback(function (result, notice) {
    setAiSource(null);
    setSelectionAi(null);
    notify(notice || '已填入对话草稿，检查后请手动发送。', 'success');
    setTimeout(function () { focusCurrentInput(ctx); }, 260);
  }, [ctx, notify]);

  useEffect(function () {
    const inactive = view !== 'doc' || !!activeCollectionId || !!aiSource || detailLoading;
    if (inactive) { setSelectionAi(null); return undefined; }
    function readSelection() {
      const d = detailRef.current;
      if (!d) return;
      const captured = captureAiSelection(rootRef.current);
      if (!captured) { setSelectionAi(null); return; }
      setSelectionAi({ text: captured.text, rect: captured.rect, source: captured.source, path: d.path });
    }
    function onMouseUp(event) {
      if (event.target && event.target.closest && event.target.closest('.kb-ai-bar')) return;
      readSelection();
    }
    function onKeyUp(event) {
      if (!event.shiftKey && !['Shift', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) return;
      readSelection();
    }
    function clearBar() { setSelectionAi(null); }
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('scroll', clearBar, true);
    window.addEventListener('resize', clearBar);
    return function () {
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('scroll', clearBar, true);
      window.removeEventListener('resize', clearBar);
    };
  }, [view, activeCollectionId, aiSource, selectedPath, mode, detailLoading]);
  // Debounced autosave only writes a dirty draft while the editor is active.
  // A conflict or failed write pauses it until the user saves or reloads.
  useEffect(function () {
    if (!autoSave || autoHold || !dirty || view !== 'doc' || mode !== 'edit' || saving || conflict || !detail || !detail.editable) return undefined;
    if (!(status && status.writable)) return undefined;
    if (content.length > EDIT_LIMIT) return undefined;
    const timer = setTimeout(function () {
      if (!stateRef.current.dirty || savingRef.current) return;
      saveDoc(false, true);
    }, AUTO_SAVE_MS);
    return function () { clearTimeout(timer); };
  }, [autoSave, autoHold, dirty, content, view, mode, saving, conflict, detail, status, saveDoc]);

  // 无论自动保存是否开启，编辑中的未写入修改都会防抖落一份浏览器本地草稿。
  // 这样切换文档、刷新页面或离线写入失败时都不会丢失正在输入的内容。
  useEffect(function () {
    if (!dirty || !detail || !detail.editable || !detail.path || view !== 'doc' || mode !== 'edit' || !status || !status.root) return undefined;
    if (content.length > EDIT_LIMIT) return undefined;
    const timer = setTimeout(function () { persistDraftNow(); }, 380);
    return function () { clearTimeout(timer); };
  }, [content, dirty, detail, view, mode, status, persistDraftNow]);

  // 网络恢复时自动重试当前文档之外处于“写入暂停”的草稿；当前文档交给自动保存或手动保存。
  useEffect(function () {
    let cancelled = false;
    async function retryOnReconnect() {
      const rootKey = statusRef.current && statusRef.current.root;
      if (!rootKey) return;
      const queued = readDraftQueue(rootKey);
      const paused = Object.keys(queued).map(function (k) { return queued[k]; }).filter(function (d) { return d.state === 'paused' && d.path !== stateRef.current.path; });
      const curDraft = queued[stateRef.current.path];
      if (autoSave && stateRef.current.dirty && curDraft && curDraft.state === 'paused') setAutoHold(false);
      for (let i = 0; i < paused.length && !cancelled; i += 1) {
        const d = paused[i];
        try {
          const res = await rpc(ctx, 'doc.save', { path: d.path, content: d.content, baseMtime: d.baseMtime, baseSize: d.baseSize, baseHash: d.baseHash, force: false });
          if (cancelled) break;
          const currentRoot = statusRef.current && statusRef.current.root;
          if (currentRoot !== rootKey) break;
          removeDraft(rootKey, d.path);
          setDrafts(readDraftQueue(rootKey));
          if (stateRef.current.path === d.path && stateRef.current.dirty && contentRef.current === d.content) {
            try {
              const fresh = await rpc(ctx, 'doc.get', { path: d.path });
              if (!cancelled && currentRoot === (statusRef.current && statusRef.current.root) && stateRef.current.path === d.path) {
                setDetail(fresh);
                setBase({ mtime: fresh.mtime, size: fresh.size, hash: fresh.hash || res.hash || null });
                if (contentRef.current === d.content) {
                  const serverText = fresh.content == null ? '' : fresh.content;
                  setContent(serverText); contentRef.current = serverText; setDirty(false); stateRef.current.dirty = false; setConflict(false); setAutoHold(false);
                }
              }
            } catch (_e) { /* 下一次树刷新再处理 */ }
          }
          if (cancelled) break;
          notify('网络已恢复，草稿已写入本地文件：' + (d.title || d.path), 'success');
          await loadTree({ quiet: true });
        } catch (err) {
          if (cancelled) break;
          const message = (err && err.message) || String(err);
          const isConflict = !!(err && err.code === 'knowledge-base/conflict');
          if (statusRef.current && statusRef.current.root === rootKey) {
            updateDraftState(rootKey, d.path, isConflict ? 'blocked' : 'paused', message);
            setDrafts(readDraftQueue(rootKey));
          }
        }
      }
    }
    function onOnline() { retryOnReconnect(); }
    window.addEventListener('online', onOnline);
    return function () { cancelled = true; window.removeEventListener('online', onOnline); };
  }, [ctx, autoSave, loadTree, notify]);

  // 用窗口捕获阶段监听并避开 DSH 全局占用的 Ctrl+K（搜索会话），
  // 面板可见时响应 Ctrl+Shift+K；面板卸载或隐藏后立即不再拦截。
  useEffect(function () {
    function onKey(event) {
      const root = rootRef.current;
      if (!root || !document.body.contains(root) || root.getClientRects().length === 0) return;
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.shiftKey && !event.altKey && event.key && event.key.toLowerCase() === 'k' && !settingsOpen && !newDoc && !newFolder && !importOpen && !trashOpen && !manageNode && !collectionDraft && !tagManagerOpen && !conflict && !draftOpen && !tableEdit) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openSearch('', 'all', null);
      } else if (mod && event.key && event.key.toLowerCase() === 's' && view === 'doc' && mode === 'edit' && detail) {
        event.preventDefault();
        event.stopImmediatePropagation();
        saveDoc(false);
      }
    }
    window.addEventListener('keydown', onKey, true);
    return function () { window.removeEventListener('keydown', onKey, true); };
  }, [view, mode, detail, saveDoc, openSearch, settingsOpen, newDoc, newFolder, importOpen, trashOpen, manageNode, collectionDraft, tagManagerOpen, conflict, draftOpen, tableEdit]);

  function handleTagsChanged(tags, extra) {
    setDetail(function (prev) { return prev ? { ...prev, tags: tags, ...(extra || {}) } : prev; });
    loadTree({ quiet: true });
  }

  async function refreshCurrentDoc(path) {
    if (!path || stateRef.current.dirty || savingRef.current) return;
    try {
      const d = await rpc(ctx, 'doc.get', { path: path });
      if (stateRef.current.path !== path || stateRef.current.dirty || savingRef.current) return;
      clearAssetCache();
      setDetail(d);
      const text = d.content == null ? '' : d.content;
      setContent(text); contentRef.current = text;
      setBase({ mtime: d.mtime, size: d.size, hash: d.hash || null });
      setDirty(false); stateRef.current.dirty = false;
    } catch (_err) { /* 文档可能已被移除；下一次树刷新会处理 */ }
  }

  async function handleWroteTags(res) {
    clearAssetCache();
    if (res && res.mtime) setBase({ mtime: res.mtime, size: res.size });
    await loadTree({ quiet: true });
    if (res && res.path) await refreshCurrentDoc(res.path);
  }

  async function handleTagsBulkChanged(res) {
    clearAssetCache();
    await loadTree({ quiet: true });
    const cur = stateRef.current.path;
    if (cur) await refreshCurrentDoc(cur);
  }

  function onConflictReload() {
    setConflict(false);
    if (detail) { const path = detail.path; stateRef.current.dirty = false; setDirty(false); removeLocalDraft(path); openDoc(path, { skipConfirm: true }); }
  }
  function onConflictOverwrite() { setConflict(false); saveDoc(true); }
  function onConflictCancel() { setConflict(false); }

  function handleEditorChange(next) {
    setContent(next);
    contentRef.current = next;
    const changed = !detail || next !== (detail.content == null ? '' : detail.content);
    setDirty(changed);
    stateRef.current.dirty = changed;
    if (!changed && detail) removeLocalDraft(detail.path);
  }

  function openTableEditor() {
    const api = editorApiRef.current;
    if (!api) return;
    const found = api.tableAtCursor();
    if (found) setTableEdit({ initial: { rows: found.rows, aligns: found.aligns }, from: found.start, to: found.end });
    else { const sel = api.getSelection(); setTableEdit({ initial: blankTableModel(), from: sel.from, to: sel.to }); }
  }

  function applyTableEdit(table) {
    const api = editorApiRef.current;
    if (api && tableEdit) api.replaceTable(tableEdit.from, tableEdit.to, table.rows, table.aligns);
    setTableEdit(null);
  }

  function handleDraftOpen(item) {
    setDraftOpen(false);
    if (!item) return;
    if (stateRef.current.path === item.path && stateRef.current.dirty) { setView('doc'); setMode('edit'); return; }
    openDoc(item.path, {});
  }

  async function handleDraftRetry(item) {
    if (!item) return;
    if (!(statusRef.current && statusRef.current.writable)) { notify('当前知识库只读，无法写入本地草稿。', 'info'); return; }
    if (draftBusyPath) return;
    const rootKey = statusRef.current.root;
    setDraftBusyPath(item.path);
    try {
      const res = await rpc(ctx, 'doc.save', { path: item.path, content: item.content, baseMtime: item.baseMtime, baseSize: item.baseSize, baseHash: item.baseHash, force: false });
      if (statusRef.current && statusRef.current.root === rootKey) { removeDraft(rootKey, item.path); setDrafts(readDraftQueue(rootKey)); }
      if (stateRef.current.path === item.path) {
        if (contentRef.current === item.content) {
          try {
            const fresh = await rpc(ctx, 'doc.get', { path: item.path });
            if (stateRef.current.path === item.path) {
              const nextBase = { mtime: fresh.mtime, size: fresh.size, hash: fresh.hash || res.hash || null };
              setDetail(fresh); setBase(nextBase); baseRef.current = nextBase; detailRef.current = fresh;
              if (contentRef.current === item.content) {
                const serverText = fresh.content == null ? '' : fresh.content;
                setContent(serverText); contentRef.current = serverText; setDirty(false); stateRef.current.dirty = false; setConflict(false); setAutoHold(false);
              } else { persistDraftNow(); }
            }
          } catch (_e) { /* 树刷新会处理 */ }
        } else {
          const nextBase = { mtime: res.mtime, size: res.size, hash: res.hash || null };
          baseRef.current = nextBase; setBase(nextBase);
          persistDraftNow();
        }
      }
      notify('草稿已写入本地文件：' + (item.title || item.path), 'success');
      await loadTree({ quiet: true });
    } catch (err) {
      const message = (err && err.message) || String(err);
      const isConflict = !!(err && err.code === 'knowledge-base/conflict');
      if (statusRef.current && statusRef.current.root === rootKey) {
        updateDraftState(rootKey, item.path, isConflict ? 'blocked' : 'paused', message);
        setDrafts(readDraftQueue(rootKey));
      }
      if (isConflict && stateRef.current.path === item.path && stateRef.current.dirty) setConflict(true);
      notify(message, 'error');
    } finally { setDraftBusyPath(null); }
  }

  function handleDraftRemove(item) {
    if (!item) return;
    if (stateRef.current.path === item.path && stateRef.current.dirty) { notify('这份草稿正在编辑器中，请先保存或取消编辑。', 'info'); return; }
    if (typeof window !== 'undefined' && !window.confirm('丢弃「' + (item.title || item.path) + '」的本地草稿吗？此操作不会改动磁盘文件。')) return;
    removeLocalDraft(item.path);
    notify('已丢弃本地草稿：' + (item.title || item.path), 'info');
  }

  function handleDraftClear() {
    const rootKey = statusRef.current && statusRef.current.root;
    if (!rootKey) return;
    if (stateRef.current.dirty) { notify('当前文档还有未保存的修改，请先保存或取消编辑，再清空草稿。', 'info'); return; }
    if (typeof window !== 'undefined' && !window.confirm('清空这个知识库的全部本地草稿吗？磁盘上的文件不会受影响。')) return;
    clearDraftQueue(rootKey);
    setDrafts(readDraftQueue(rootKey));
    notify('已清空全部本地草稿', 'info');
  }

  const overview = (status && status.counts) || {};
  const docs = (treeData && treeData.docs) || [];
  const tags = (treeData && treeData.tags) || [];
  const folders = (treeData && (treeData.directories || treeData.folders)) || [];
  const collections = (treeData && treeData.collections) || [];
  const activeCollection = activeCollectionId ? (collections.find(function (c) { return c.id === activeCollectionId; }) || null) : null;
  const canWrite = !!(status && status.writable);
  const writeTargetPaths = useMemo(function () {
    return new Set(docs.filter(function (d) { return d.kind === 'markdown' && d.tagSource === 'meta' && d.size <= EDIT_LIMIT; }).map(function (d) { return d.path; }));
  }, [docs]);
  const skipWritePaths = useMemo(function () {
    return new Set(docs.filter(function (d) { return !writeTargetPaths.has(d.path); }).map(function (d) { return d.path; }));
  }, [docs, writeTargetPaths]);
  const canEdit = !!(detail && detail.editable && !detail.tooLarge);
  const draftCount = Object.keys(drafts || {}).length;
  const currentTitle = activeCollection ? activeCollection.name : detail ? (detail.title || detail.name) : '知识库';

  const nodeMap = useMemo(function () { return flattenTree(treeData && treeData.tree, new Map()); }, [treeData]);
  const partialSelection = useMemo(function () { return computeIndeterminatePaths(selectedPaths, nodeMap); }, [selectedPaths, nodeMap]);
  const selectedList = useMemo(function () {
    return prunePaths(Array.from(selectedPaths)).map(function (p) {
      return { path: p, name: basename(p), type: (nodeMap.get(p) || {}).type || 'file' };
    });
  }, [selectedPaths, nodeMap]);

  async function handleBatchAddToBasket() {
    if (batchBasketBusy || !selectedList.length) return;
    if (basketRef.current.length >= AI_BASKET_LIMIT) {
      notify('资料篮已满（最多 ' + AI_BASKET_LIMIT + ' 份），请先移除一些再添加。', 'info');
      return;
    }
    const targets = [];
    const seen = new Set();
    let skippedUnsupported = 0;
    selectedList.forEach(function (item) {
      const picked = item.type === 'dir'
        ? docs.filter(function (d) { return d.path.indexOf(item.path + '/') === 0; })
        : docs.filter(function (d) { return d.path === item.path; });
      picked.forEach(function (d) {
        if (seen.has(d.path)) return;
        seen.add(d.path);
        if (isAiDocumentSupported(d)) targets.push(d); else skippedUnsupported += 1;
      });
    });
    if (!targets.length) {
      notify('所选项目里没有可加入资料篮的文本类文档（支持 Markdown、文本、代码、PDF、Office）。', 'info');
      return;
    }
    setBatchBasketBusy(true);
    let added = 0;
    let duplicated = 0;
    let deferred = 0;
    let hitFull = false;
    const failed = [];
    try {
      for (let i = 0; i < targets.length; i += 1) {
        if (basketRef.current.length >= AI_BASKET_LIMIT) { hitFull = true; deferred = targets.length - i; break; }
        const target = targets[i];
        try {
          const full = await rpc(ctx, 'doc.get', { path: target.path });
          const out = await extractWholeDocument(ctx, full, { editing: false });
          const result = addBasketSource({
            scope: 'document', doc: aiDocBrief(full), text: out.text, partial: !!out.partial, formatLabel: out.formatLabel,
          }, { silent: true });
          if (result === 'added') added += 1;
          else if (result === 'duplicate') duplicated += 1;
          else if (result === 'full') { hitFull = true; deferred = targets.length - i; break; }
        } catch (err) {
          failed.push({ path: target.path, message: (err && err.message) || String(err) });
        }
      }
      const parts = [added
        ? '已把 ' + added + ' 篇文档加入资料篮（' + basketRef.current.length + '/' + AI_BASKET_LIMIT + '）'
        : '没有新增资料'];
      if (duplicated) parts.push(duplicated + ' 篇已在资料篮中');
      if (skippedUnsupported) parts.push('跳过 ' + skippedUnsupported + ' 个非文本文件');
      if (failed.length) parts.push(failed.length + ' 篇读取失败（' + failed[0].message + '）');
      if (hitFull && deferred) parts.push('资料篮已满，还有 ' + deferred + ' 篇未读取');
      notify(parts.join('；'), added ? 'success' : 'info');
      if (added) exitBatchMode();
    } finally {
      setBatchBasketBusy(false);
    }
  }
  const treeApi = {
    selectMode: selectMode,
    selectedPaths: selectedPaths,
    indeterminatePaths: partialSelection,
    onSelectToggle: toggleSelectPath,
    canWrite: canWrite,
    draggingPath: draggingPath,
    dropTarget: dropTarget,
    onDragNodeStart: handleTreeNodeDragStart,
    onDragNodeEnd: handleTreeNodeDragEnd,
    onDragNodeOver: handleTreeDragOver,
    onDragNodeLeave: handleTreeDragLeave,
    onDropNode: handleTreeDrop,
  };

  useEffect(function () {
    setSelectedPaths(function (prev) {
      if (!prev.size) return prev;
      const next = reconcileTreeSelection(prev, nodeMap);
      if (next.size === prev.size && Array.from(next).every(function (p) { return prev.has(p); })) return prev;
      return next;
    });
  }, [nodeMap]);

  useEffect(function () {
    if (navTab !== 'files' && selectMode) { setSelectMode(false); setSelectedPaths(new Set()); }
  }, [navTab, selectMode]);

  useEffect(function () {
    if (!activeCollectionId || !treeData) return;
    const list = treeData.collections || [];
    if (!list.some(function (c) { return c.id === activeCollectionId; })) setActiveCollectionId(null);
  }, [treeData, activeCollectionId]);

  const features = (status && status.features) || DEFAULT_FEATURES;
  let mainContent = null;
  if (activeCollection) {
    mainContent = <CollectionView ctx={ctx} collection={activeCollection} refreshKey={treeData} onOpenDoc={function (path) { openDoc(path); }} onEdit={handleEditCollection} onDelete={handleDeleteCollection} canWrite={canWrite} canExport={featureOn(features, 'export')} notify={notify} />;
  } else if (detailLoading) {
    mainContent = <div className="kb-statebox"><div className="kb-spinner kb-spinner-ink" /><div className="kb-state-title">正在打开文档…</div><div className="kb-state-sub">从本地文件夹读取内容</div></div>;
  } else if (detailError) {
    mainContent = (
      <div className="kb-statebox kb-statebox-error kb-statebox-paper">
        <div className="kb-state-icon"><Icon name="alert" size={28} /></div>
        <div className="kb-state-title">无法打开这份文档</div>
        <div className="kb-state-sub">{detailError}</div>
        <div className="kb-state-actions">
          <button type="button" className="kb-btn kb-btn-ink" onClick={function () { if (selectedPath) openDoc(selectedPath, { skipConfirm: true }); }}>重试</button>
          <button type="button" className="kb-btn kb-btn-outline" onClick={function () { setSelectedPath(null); setDetailError(null); stateRef.current.path = null; }}>回到首页</button>
        </div>
      </div>
    );
  } else if (detail) {
    const crumbParts = detail.path.split('/');
    mainContent = (
      <div className="kb-doc">
        <div className="kb-docbar">
          <div className="kb-doc-id">
            <KindBadge doc={detail} size="lg" />
            <div className="kb-doc-idtext">
              <h2>{detail.title || detail.name}</h2>
              <div className="kb-crumb"><span>知识库</span>{crumbParts.map(function (p, i) { return <React.Fragment key={i}><i>/</i><span>{p}</span></React.Fragment>; })}</div>
            </div>
          </div>
          <div className="kb-doc-actions">
            {mode === 'preview' && canEdit && <button type="button" className="kb-docbtn kb-docbtn-gold" onClick={startEdit}><Icon name="edit" size={15} />编辑</button>}
            {mode === 'edit' && <button type="button" className="kb-docbtn" onClick={cancelEdit} disabled={saving}>取消</button>}
            {mode === 'edit' && <button type="button" className="kb-docbtn kb-docbtn-gold" onClick={function () { saveDoc(false); }} disabled={saving || !dirty}><Icon name="save" size={15} />{saving ? '保存中…' : '保存'}</button>}
            {isAiDocumentSupported(detail) && (
              <button type="button" className="kb-docbtn kb-doc-ai kb-doc-iconlabel" title={aiBusy ? '正在读取文档文字…' : (mode === 'edit' ? '用 AI 分析整篇文档（包含当前未保存的编辑内容；只填入草稿，不自动发送）' : '用 AI 分析整篇文档（只填入对话草稿，不自动发送）')} aria-label="用 AI 分析整篇文档" disabled={aiBusy} onClick={handleAskWholeDoc}>
                <Icon name="sparkles" size={15} /><span>{aiBusy ? '读取中…' : '问 AI'}</span>
              </button>
            )}
            {isAiDocumentSupported(detail) && (
              <button type="button" className="kb-docbtn kb-doc-ai kb-doc-ai-add" title={mode === 'edit' ? '把整篇文档（包含当前未保存的编辑内容）加入资料篮，稍后与其他资料一起分析' : '把整篇文档加入资料篮，稍后与其他资料一起分析'} aria-label="把整篇文档加入资料篮" disabled={aiBusy} onClick={handleAddWholeToBasket}>
                <Icon name="plus" size={14} /><span>加入资料</span>
              </button>
            )}
            {mode === 'preview' && featureOn(features, 'export') && canExportDoc(detail) && (
              <div className={'kb-export-wrap' + (exportMenuOpen ? ' is-open' : '')} ref={exportWrapRef}>
                <button type="button" className="kb-docbtn kb-export-trigger" title={'导出文档（' + exportKindLabel(detail) + '）'} aria-label="导出文档" aria-haspopup="menu" aria-expanded={exportMenuOpen} disabled={exportBusy} onClick={function () { setExportMenuOpen(function (v) { return !v; }); }}>
                  <Icon name="download" size={15} /><span>{exportBusy ? '导出中…' : '导出'}</span><Icon name="chevron" size={11} className="kb-export-caret" />
                </button>
                {exportMenuOpen && (
                  <div className="kb-export-menu" role="menu" aria-label="导出格式">
                    {detail.kind === 'markdown' && (
                      <button type="button" role="menuitem" className="kb-export-item" disabled={exportBusy} onClick={function () { handleDocExport('md'); }}>
                        <span className="kb-export-item-main"><b>Markdown 源文</b><small>保留 Frontmatter 与原始 Markdown</small></span><span className="kb-export-ext">.md</span>
                      </button>
                    )}
                    <button type="button" role="menuitem" className="kb-export-item" disabled={exportBusy} onClick={function () { handleDocExport('txt'); }}>
                      <span className="kb-export-item-main"><b>纯文本</b><small>{detail.kind === 'markdown' ? '去掉 Markdown 标记，便于粘贴到别处' : '逐字导出当前文本内容'}</small></span><span className="kb-export-ext">.txt</span>
                    </button>
                    <button type="button" role="menuitem" className="kb-export-item" disabled={exportBusy} onClick={function () { handleDocExport('html'); }}>
                      <span className="kb-export-item-main"><b>独立 HTML</b><small>{detail.kind === 'markdown' ? '内嵌样式、本地图片与已渲染图表' : '带排版样式的独立网页文件'}</small></span><span className="kb-export-ext">.html</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            {mode === 'preview' && featureOn(features, 'print') && (
              <button type="button" className="kb-docbtn kb-doc-iconlabel" title={canPrintDoc(detail) ? '只打印当前文档内容，不含工作台界面' : '用系统默认程序打开，再在外部程序中打印'} disabled={printBusy} onClick={handleDocPrint}>
                <Icon name="printer" size={15} /><span>{printBusy ? '打印中…' : '打印'}</span>
              </button>
            )}
            {mode === 'preview' && featureOn(features, 'openExternal') && (
              <button type="button" className="kb-docbtn kb-doc-iconlabel" title="用系统默认程序打开本地原文件" disabled={externalBusy} onClick={handleOpenExternal}>
                <Icon name="external" size={15} /><span>{externalBusy ? '打开中…' : '外部打开'}</span>
              </button>
            )}
            {mode === 'preview' && <button type="button" className="kb-docbtn kb-icon-only" title="重新载入本地文件" aria-label="重新载入本地文件" onClick={function () { openDoc(detail.path, {}); }}><Icon name="refresh" size={15} /></button>}
            <button type="button" className={'kb-docbtn kb-icon-only' + (infoOpen ? ' is-on' : '')} title={infoOpen ? '隐藏文档信息' : '显示文档信息'} aria-label={infoOpen ? '隐藏文档信息' : '显示文档信息'} aria-pressed={infoOpen} onClick={function () { setInfoOpen(function (v) { return !v; }); }}><Icon name="info" size={16} /></button>
          </div>
        </div>
        {mode === 'edit' ? (
          <div className="kb-editorwrap">
            <div className="kb-editbar">
              <div className="kb-editstate" role="status" aria-live="polite"><span className={'kb-dirtydot' + (dirty ? ' is-dirty' : '')} />{saving ? '正在保存…' : dirty ? (autoSave && autoHold ? '有未保存的修改 · 自动保存已暂停' : autoSave ? '有未保存的修改 · 停笔后自动保存' : '有未保存的修改') : '已与本地文件同步'}</div>
              <div className="kb-editsettings">
                {detail.kind === 'markdown' && (
                  <div className="kb-editeseg" role="group" aria-label="Markdown 编辑视图">
                    <button type="button" className={split ? '' : 'is-on'} aria-pressed={!split} onClick={function () { setSplit(false); }} title="只显示 Markdown 源码"><Icon name="edit" size={13} />源码</button>
                    <button type="button" className={split ? 'is-on' : ''} aria-pressed={split} onClick={function () { setSplit(true); }} title="左侧书写，右侧实时渲染"><Icon name="book" size={13} />分屏预览</button>
                  </div>
                )}
                <button type="button" role="switch" aria-checked={autoSave} aria-label="自动保存" className={'kb-autosave' + (autoSave ? ' is-on' : '') + (autoSave && autoHold ? ' is-paused' : '')} onClick={function () { setAutoSave(function (v) { return !v; }); setAutoHold(false); }} disabled={!canWrite} title={!canWrite ? '当前知识库只读，不能自动保存' : autoSave ? (autoHold ? '自动保存已暂停：请先手动保存或重新载入处理冲突' : '已开启：停笔约 1.6 秒后写入本地文件') : '已关闭：按 Ctrl+S 或点击保存'}><span className="kb-autosave-track" aria-hidden="true"><span className="kb-autosave-thumb" /></span><span>自动保存</span></button>
                <span className="kb-edithint">{detail.kind === 'markdown' ? 'Markdown' : editorLanguageLabel(detail.ext)} · {(content || '').split('\n').length} 行 · Ctrl+S 保存 · {formatSize((content || '').length)} / 2 MB</span>
              </div>
            </div>
            {detail.kind === 'markdown' && <MarkdownToolbar apiRef={editorApiRef} disabled={saving} onTable={openTableEditor} />}
            <div className={'kb-editor-split' + (detail.kind === 'markdown' && split ? ' is-split' : '')}>
              <div className="kb-editor-pane">
                <EditorPane key={detail.path} value={content} ext={detail.ext} ariaLabel="编辑文档内容" apiRef={editorApiRef} onChange={handleEditorChange} onSave={function () { saveDoc(false); }} />
              </div>
              {detail.kind === 'markdown' && split && (
                <div className="kb-split-preview" role="region" aria-label="Markdown 实时预览">
                  <div className="kb-paper kb-split-paper">
                    <div className="kb-split-head"><span><Icon name="book" size={13} />实时预览</span><em>{debouncedContent !== content ? '正在更新…' : '已同步到草稿'}</em></div>
                    <MarkdownView ctx={ctx} detail={detail} content={debouncedContent} onOpenWiki={handleWiki} onOpenLink={handleMdLink} />
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="kb-docbody">
            {detail.tooLarge ? (
              <LargeFileView ctx={ctx} detail={detail} />
            ) : detail.kind === 'markdown' ? (
              <div className="kb-paper" ref={previewPaperRef}><MarkdownView ctx={ctx} detail={detail} content={detail.content == null ? '' : detail.content} onOpenWiki={handleWiki} onOpenLink={handleMdLink} /></div>
            ) : isHtmlDoc(detail) ? (
              <HtmlView ctx={ctx} detail={detail} content={detail.content == null ? '' : detail.content} />
            ) : detail.kind === 'text' || detail.kind === 'code' ? (
              <div className="kb-paper kb-paper-code"><CodePreview text={detail.content == null ? '' : detail.content} lang={normalizeLang(detail.ext)} plain={detail.kind === 'text'} /></div>
            ) : detail.kind === 'image' ? (
              <ImageView ctx={ctx} detail={detail} />
            ) : detail.kind === 'pdf' ? (
              <PdfView ctx={ctx} detail={detail} />
            ) : detail.kind === 'office' ? (
              <OfficeView ctx={ctx} detail={detail} />
            ) : (
              <div className="kb-statebox kb-statebox-paper"><div className="kb-state-title">暂不支持在面板内预览这种格式</div><div className="kb-state-sub">目前支持 Markdown、TXT、常见代码与数据文件、HTML、图片、PDF 以及 DOCX / XLSX / PPTX。</div></div>
            )}
          </div>
        )}
      </div>
    );
  } else {
    mainContent = <Welcome status={status} treeData={treeData} docs={docs} onOpenDoc={openDoc} onOpenGraph={function () { setView('graph'); }} onNewDoc={function () { openNew('', ''); }} onPickLibrary={pickLibraryFolder} pickBusy={libraryPickBusy} graphEnabled={featureOn(features, 'graph')} />;
  }

  if (booting) {
    return (
      <div className="kb-root"><style>{CSS}</style>
        <div className="kb-boot"><div className="kb-boot-mark"><Icon name="book" size={30} /></div><div className="kb-boot-title">卷屿</div><div className="kb-spinner kb-spinner-gold" /><div className="kb-boot-sub">正在整理你的星图…</div></div>
      </div>
    );
  }
  if (bootError && !status) {
    return (
      <div className="kb-root"><style>{CSS}</style>
        <div className="kb-boot kb-boot-error"><div className="kb-boot-mark"><Icon name="alert" size={28} /></div><div className="kb-boot-title">卷屿引擎暂时没有回应</div><div className="kb-boot-sub">{bootError}</div><button type="button" className="kb-btn kb-btn-gold" onClick={boot}>重新连接</button></div>
      </div>
    );
  }

  return (
    <div className="kb-root" data-view={view} ref={rootRef}>
      <style>{CSS}</style>
      <div className="kb-shell">
        <header className="kb-header">
          <button type="button" className="kb-brand" onClick={function () { setView('doc'); setActiveCollectionId(null); }} title="卷屿">
            <span className="kb-brand-mark"><Icon name="book" size={19} /></span>
            <span className="kb-brand-name">卷屿</span>
          </button>
          {status && (
            <button type="button" className={'kb-rootpill' + (status.isDemo ? ' is-demo' : '') + (!status.writable ? ' is-readonly' : '')} onClick={function () { openSettings('library'); }} title={'当前文件夹：' + status.root + '（点击切换）'}>
              <span className="kb-rootdot" />{status.displayName}{status.isDemo ? ' · 示例' : ''}{!status.writable ? ' · 只读' : ''}
            </button>
          )}
          <div className="kb-seg" role="tablist" aria-label="视图切换">
            <button type="button" role="tab" aria-selected={view === 'doc'} className={view === 'doc' ? 'is-on' : ''} onClick={function () { setView('doc'); setActiveCollectionId(null); }}><Icon name="book" size={15} />文档</button>
            {featureOn(features, 'graph') && <button type="button" role="tab" aria-selected={view === 'graph'} className={view === 'graph' ? 'is-on' : ''} onClick={function () { setView('graph'); }}><Icon name="graph" size={15} />星图</button>}
          </div>
          <button type="button" className="kb-searchbtn" onClick={function () { openSearch('', 'all', null); }} title="搜索知识库 (Ctrl+Shift+K)">
            <Icon name="search" size={16} /><span className="kb-searchbtn-text">搜索文档、标签与内容…</span><kbd>Ctrl ⇧ K</kbd>
          </button>
          <div className="kb-head-actions">
            <button type="button" className={'kb-headbtn kb-headbtn-basket' + (aiBasket.length ? ' has-items' : '') + (basketOpen ? ' is-active' : '')} onClick={function () { setBasketOpen(true); }} title="AI 资料篮：收集多篇文档或多段选区，一起生成分析提示词" aria-label={'AI 资料篮' + (aiBasket.length ? '，' + aiBasket.length + ' 份资料' : '，空')} aria-pressed={basketOpen}><Icon name="book" size={16} /><span>资料篮{aiBasket.length ? ' ' + aiBasket.length : ''}</span></button>
            {featureOn(features, 'compare') && <button type="button" className={'kb-headbtn kb-headbtn-compare' + (compareOpen ? ' is-active' : '')} onClick={function () { setCompareOpen(true); }} title="两篇文档并排对比，并生成对比分析提示词" aria-label="对比两篇文档" aria-pressed={compareOpen}><Icon name="split" size={16} /><span>对比</span></button>}
            <button type="button" className={'kb-headbtn kb-headbtn-drafts' + (draftCount ? ' has-drafts' : '') + (draftOpen ? ' is-active' : '')} onClick={function () { setDraftOpen(true); }} title="本地草稿队列" aria-label={'本地草稿队列' + (draftCount ? '，' + draftCount + ' 份' : '')} aria-pressed={draftOpen}><Icon name="save" size={16} /><span>草稿{draftCount ? ' ' + draftCount : ''}</span></button>
            {featureOn(features, 'stats') && <button type="button" className={'kb-headbtn kb-headbtn-stats' + (view === 'stats' ? ' is-active' : '')} onClick={function () { setView('stats'); }} title="知识库统计" aria-label="知识库统计" aria-pressed={view === 'stats'}><Icon name="chart" size={16} /><span>统计</span></button>}
            <button type="button" className="kb-headbtn kb-headbtn-new" onClick={function () { openNew('', ''); }} title="新建 Markdown 笔记"><Icon name="plus" size={16} /><span>新建</span></button>
            <button type="button" className="kb-headbtn kb-headbtn-ico" onClick={refreshAll} title="重新扫描知识库" aria-label="重新扫描知识库"><Icon name="refresh" size={17} /></button>
            <button type="button" className="kb-headbtn kb-headbtn-ico" onClick={function () { openSettings('features'); }} title="卷屿设置" aria-label="卷屿设置"><Icon name="settings" size={17} /></button>
          </div>
        </header>

        {status && !status.libraryRoot && (
          <div className="kb-library-banner" role="status">
            <span className="kb-library-banner-ico"><Icon name="folderOpen" size={16} /></span>
            <span className="kb-library-banner-text"><b>实际知识库尚未配置</b><span>{status.isDemo ? '当前显示内置指南。' : '当前打开的文件夹尚未保存为实际知识库。'}选择本地文件夹后，卷屿只读写这里，不会创建默认路径。</span></span>
            <button type="button" className="kb-library-banner-btn" onClick={pickLibraryFolder} disabled={libraryPickBusy}><Icon name="folderOpen" size={14} /><span>{libraryPickBusy ? '正在打开系统文件夹…' : '选择本地文件夹'}</span></button>
          </div>
        )}

        {view === 'graph' && featureOn(features, 'graph') ? (
          <div className="kb-graph-wrap">
            <GraphView ctx={ctx} refreshKey={overview && overview.docs !== undefined ? treeData : null} onOpenDoc={openDoc} onTagClick={function (tag) { setView('doc'); openSearch('', 'all', tag); }} root={status.root} />
          </div>
        ) : view === 'stats' && featureOn(features, 'stats') ? (
          <StatsView ctx={ctx} refreshKey={treeData} onOpenDoc={openDoc} onOpenGraph={function () { setView('graph'); }} canOpenGraph={featureOn(features, 'graph')} onTagClick={function (tag) { setView('doc'); openSearch('', 'all', tag); }} />
        ) : (
          <div className="kb-columns">
            <nav className={'kb-nav' + (navCollapsed ? ' is-collapsed' : '')} aria-label="知识库导航">
              {navCollapsed ? (
                <div className="kb-nav-rail">
                  <button type="button" className="kb-nav-expand" aria-label="展开侧栏" title="展开侧栏" onClick={toggleNavCollapsed}><Icon name="chevron" size={17} /></button>
                  <span className="kb-nav-rail-label" aria-hidden="true">卷屿</span>
                </div>
              ) : (
              <>
              <div className="kb-nav-head">
                <div className="kb-nav-tabs" role="tablist" aria-label="浏览方式">
                  <button type="button" role="tab" aria-selected={navTab === 'files'} className={navTab === 'files' ? 'is-on' : ''} onClick={function () { setNavTab('files'); setNavMenuOpen(false); }}><Icon name="folder" size={15} />文件</button>
                  <button type="button" role="tab" aria-selected={navTab === 'tags'} className={navTab === 'tags' ? 'is-on' : ''} onClick={function () { setNavTab('tags'); setNavMenuOpen(false); }}><Icon name="tag" size={15} />标签</button>
                  <button type="button" role="tab" aria-selected={navTab === 'collections'} className={navTab === 'collections' ? 'is-on' : ''} onClick={function () { setNavTab('collections'); setNavMenuOpen(false); }}><Icon name="chart" size={15} />分类</button>
                </div>
                <div className="kb-nav-tools">
                  <button type="button" className={'kb-nav-tool' + (navMenuOpen ? ' is-open' : '')} aria-label="文件操作" title="文件操作" aria-haspopup="menu" aria-expanded={navMenuOpen} onClick={function () { setNavMenuOpen(function (v) { return !v; }); }}><Icon name="more" size={16} /></button>
                  <button type="button" className="kb-nav-collapse" aria-label="收起侧栏" title="收起侧栏" aria-expanded="true" onClick={function () { toggleNavCollapsed(); setNavMenuOpen(false); }}><Icon name="chevron" size={15} /></button>
                </div>
                {navMenuOpen && (
                  <div className="kb-nav-menu" role="menu" aria-label="文件操作">
                    <button type="button" role="menuitem" className="kb-nav-menu-item" disabled={!canWrite} onClick={function () { setNavMenuOpen(false); setNewFolder({ parent: (detail && detail.dir) || '' }); }} title="在当前文件夹下新建一个文件夹"><Icon name="folder" size={15} /><span>新建文件夹</span></button>
                    {featureOn(features, 'import') && <button type="button" role="menuitem" className="kb-nav-menu-item" disabled={!canWrite} onClick={function () { setNavMenuOpen(false); setImportOpen({ dir: (detail && detail.dir) || '' }); }} title="从本机选择文件导入当前知识库"><Icon name="upload" size={15} /><span>导入文件</span></button>}
                    <button type="button" role="menuitem" className="kb-nav-menu-item" disabled={!(treeData && treeData.tree && treeData.tree.length)} onClick={function () { setNavMenuOpen(false); setSelectMode(true); setSelectedPaths(new Set()); setBatchItems(null); }} title="进入多选模式：批量移动、加标签、移入回收站或加入资料篮"><Icon name="check" size={15} /><span>批量选择</span></button>
                    <button type="button" role="menuitem" className="kb-nav-menu-item" onClick={function () { setNavMenuOpen(false); setTrashOpen(true); }} title="查看、恢复或清理已移入回收站的文件"><Icon name="trash" size={15} /><span>回收站</span></button>
                  </div>
                )}
              </div>
              <div className="kb-nav-body">
                {navTab === 'files' ? (
                  <div className={'kb-tree' + (dropTarget === '' ? ' is-drop-root' : '') + (draggingPath ? ' is-dragging' : '')} onDragOver={function (e) { handleTreeDragOver(e, ''); }} onDragLeave={function (e) { handleTreeDragLeave(e, ''); }} onDrop={function (e) { handleTreeDrop(e, ''); }}>
                    {selectMode && (
                      <div className="kb-batchbar" role="group" aria-label="批量操作">
                        <div className="kb-batchbar-info"><Icon name="check" size={14} /><span>已选 <b>{selectedList.length}</b> 项</span></div>
                        <div className="kb-batchbar-actions">
                          <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { openBatch('move'); }} disabled={!selectedList.length || !canWrite} title="把所选项目一起移动到另一个文件夹">移动…</button>
                          <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { openBatch('tags'); }} disabled={!selectedList.length || !canWrite} title="给所选文档批量添加或移除标签"><Icon name="tag" size={13} />标签…</button>
                          <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={handleBatchAddToBasket} disabled={!selectedList.length || batchBasketBusy} title="将所选目录下的可分析文档加入 AI 资料篮（逐篇读取，最多 12 份）"><Icon name="sparkles" size={13} />{batchBasketBusy ? '读取中…' : '加入资料篮'}</button>
                          <button type="button" className="kb-btn kb-btn-danger kb-btn-sm" onClick={function () { openBatch('delete'); }} disabled={!selectedList.length || !canWrite} title="把所选项目一起移入回收站"><Icon name="trash" size={13} />移入回收站</button>
                          <button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={exitBatchMode}>退出</button>
                        </div>
                      </div>
                    )}
                    {(treeData && treeData.tree && treeData.tree.length) ? (treeData.tree || []).map(function (node) { return <TreeItem key={node.path} node={node} depth={0} expanded={expanded} activePath={selectedPath} onToggle={toggleDir} onOpen={openDoc} onManage={setManageNode} tree={treeApi} />; }) : (
                      <div className="kb-nav-empty"><div className="kb-nav-empty-title">文件夹里还没有内容</div><div>新建一篇 Markdown 笔记，或者把自己的文件放进这个文件夹。</div><button type="button" className="kb-btn kb-btn-gold kb-btn-sm" onClick={function () { openNew('', ''); }}><Icon name="plus" size={14} />新建笔记</button></div>
                    )}
                  </div>
                ) : navTab === 'tags' ? (
                  <div className="kb-tagcloud">
                    <div className="kb-tagcloud-head">
                      <span className="kb-tagcloud-title">全部标签</span>
                      <button type="button" className="kb-tagcloud-manage" onClick={function () { setTagManagerOpen(true); }} disabled={!tags.length} title="重命名或合并标签"><Icon name="settings" size={13} />管理标签</button>
                    </div>
                    {tags.length === 0 && <div className="kb-nav-empty"><div className="kb-nav-empty-title">还没有标签</div><div>打开任意文档，在右侧的「文档信息」里添加标签，它们会出现在这里。</div></div>}
                    {tags.map(function (t) {
                      return <button type="button" key={t.name} className="kb-tagrow" onClick={function () { openSearch('', 'all', t.name); }} title={'搜索带有 #' + t.name + ' 的文档（原文 ' + (t.frontmatterCount || 0) + ' 篇 · 元数据 ' + (t.metaCount || 0) + ' 篇）'}><span><i>#</i>{t.name}</span><em>{t.count}</em></button>;
                    })}
                    {tags.length > 0 && <div className="kb-taghint kb-tagcloud-hint">点击标签查看全部相关文档；可用「管理标签」重命名或合并。</div>}
                  </div>
                ) : (
                  <div className="kb-collections-nav">
                    <button type="button" className="kb-collections-new" onClick={function () { setCollectionDraft({ key: 'new-' + Date.now(), name: '', description: '', rule: { op: 'and', children: [] } }); }}><Icon name="plus" size={14} />新建智能分类</button>
                    {collections.length === 0 ? (
                      <div className="kb-nav-empty"><div className="kb-nav-empty-title">还没有分类</div><div>可以先搜索文档，再点搜索框里的「保存为分类」；也可以在这里直接新建。</div></div>
                    ) : collections.map(function (c, idx) {
                      const prev = idx > 0 ? collections[idx - 1] : null;
                      const next = idx < collections.length - 1 ? collections[idx + 1] : null;
                      const canUp = !!(prev && !!prev.pinned === !!c.pinned);
                      const canDown = !!(next && !!next.pinned === !!c.pinned);
                      return (
                        <div key={c.id} className={'kb-collection-navitem' + (activeCollectionId === c.id ? ' is-active' : '') + (c.pinned ? ' is-pinned' : '')}>
                          <button type="button" className={'kb-collection-row' + (activeCollectionId === c.id ? ' is-active' : '')} onClick={function () { openCollection(c.id); }} title={c.description || c.name}>
                            <span className="kb-collection-rowmain"><b>{c.pinned ? <Icon name="pin" size={12} /> : null}{c.name}</b>{c.description ? <small>{c.description}</small> : null}</span>
                            <em>{c.count}</em>
                          </button>
                          <div className="kb-collection-manage" role="group" aria-label={'管理分类 ' + c.name}>
                            <button type="button" className="kb-collection-mini" aria-label={(c.pinned ? '取消置顶分类 ' : '置顶分类 ') + c.name} title={c.pinned ? '取消置顶' : '置顶'} onClick={function () { handlePinCollection(c); }} disabled={!canWrite}><Icon name="pin" size={12} /></button>
                            <button type="button" className="kb-collection-mini" aria-label={'上移分类 ' + c.name} title="上移" onClick={function () { handleMoveCollection(c, -1); }} disabled={!canWrite || !canUp}><Icon name="arrowUp" size={12} /></button>
                            <button type="button" className="kb-collection-mini" aria-label={'下移分类 ' + c.name} title="下移" onClick={function () { handleMoveCollection(c, 1); }} disabled={!canWrite || !canDown}><Icon name="arrowDown" size={12} /></button>
                          </div>
                        </div>
                      );
                    })}
                    {collections.length > 0 && <div className="kb-taghint kb-collections-hint">分类保存的是搜索与筛选规则，文档仍留在原来的文件夹。</div>}
                  </div>
                )}
              </div>
              <div className="kb-nav-foot">
                <div className="kb-nav-stat"><span><b>{docs.length}</b> 篇文档</span><span><b>{tags.length}</b> 个标签</span><span><b>{collections.length}</b> 个分类</span></div>
                <div className="kb-nav-mode"><span className={'kb-mode-dot' + (status && status.writable ? '' : ' is-ro')} />{status ? (status.writable ? '本地文件夹 · 可写' : '本地文件夹 · 只读') : ''}</div>
              </div>
              </>
              )}
            </nav>

            <main className="kb-main" aria-label={currentTitle}>
              {mainContent}
            </main>

            {detail && infoOpen && !activeCollection && (
              <InfoPanel ctx={ctx} detail={detail} editing={mode === 'edit'} canWrite={canWrite} onOpenDoc={openDoc} onOpenWiki={handleWiki} onOpenLink={handleMdLink} onNewDoc={openNew} onTagsChanged={handleTagsChanged} onWroteTags={handleWroteTags} notify={notify} />
            )}
          </div>
        )}
      </div>

      {selectionAi && view === 'doc' && !activeCollection && !aiSource && (
        <AiSelectionBar selection={selectionAi} onAsk={handleAskSelection} onAdd={handleAddSelectionToBasket} onDismiss={function () { setSelectionAi(null); }} />
      )}
      {aiSource && <AiPromptDialog key={aiSource.id} ctx={ctx} source={aiSource.sources ? undefined : aiSource} sources={aiSource.sources} initialTemplateId={aiSource.initialTemplateId} onClose={function () { setAiSource(null); }} onApplied={handleAiApplied} />}
      {basketOpen && <AiBasketDialog basket={aiBasket} onRemove={handleRemoveBasket} onClear={handleClearBasket} onUse={handleUseBasket} onClose={function () { setBasketOpen(false); }} />}
      {compareOpen && <DocCompareDialog key="compare" ctx={ctx} docs={docs || []} initialLeft={detail && ['markdown', 'text', 'code'].indexOf(detail.kind) >= 0 ? detail.path : undefined} onClose={function () { setCompareOpen(false); }} onUsePrompt={handleCompareUsePrompt} />}
      {searchOpen && <SearchDialog key={searchSeed.nonce} ctx={ctx} initial={searchSeed} onClose={function () { setSearchOpen(false); }} onOpenDoc={handleSearchOpen} onSaveCollection={handleSaveCollection} />}
      {settingsOpen && status && <SettingsDialog ctx={ctx} status={status} initialTab={settingsTab} onClose={function () { setSettingsOpen(false); }} onApplied={handleCreateApplied} onFeaturesChanged={handleFeaturesChanged} />}
      {newDoc && <NewDocDialog ctx={ctx} initial={newDoc} folders={folders} onClose={function () { setNewDoc(null); }} onCreated={handleCreated} />}
      {newFolder && <NewFolderDialog ctx={ctx} directories={folders} initialParent={newFolder.parent} onClose={function () { setNewFolder(null); }} onDone={handleFolderCreated} />}
      {importOpen && <ImportDialog ctx={ctx} directories={folders} initialDir={importOpen.dir} initialFiles={importOpen.files} canWrite={canWrite} onClose={function () { setImportOpen(null); }} onImported={handleImported} notify={notify} />}
      {trashOpen && <TrashDialog ctx={ctx} canWrite={canWrite} onClose={function () { setTrashOpen(false); }} onRestored={handleTrashRestored} notify={notify} />}
      {manageNode && <EntryDialog key={manageNode.path} ctx={ctx} node={manageNode} directories={folders} canWrite={canWrite} onClose={function () { setManageNode(null); }} onChanged={handleEntryChanged} onNewNote={function (dir) { openNew('', dir); }} />}
      {batchMoveOpen && batchItems && <BatchMoveDialog key="batch-move" ctx={ctx} items={batchItems} directories={folders} canWrite={canWrite} onClose={function () { setBatchMoveOpen(false); setBatchItems(null); exitBatchMode(); }} onCompleted={handleBatchMoved} />}
      {batchDeleteOpen && batchItems && <BatchDeleteDialog key="batch-delete" ctx={ctx} items={batchItems} canWrite={canWrite} onClose={function () { setBatchDeleteOpen(false); setBatchItems(null); exitBatchMode(); }} onCompleted={handleBatchDeleted} />}
      {batchTagOpen && batchItems && <BatchTagDialog key="batch-tags" ctx={ctx} items={batchItems} docs={docs} skipWritePaths={skipWritePaths} canWrite={canWrite} onClose={function () { setBatchTagOpen(false); setBatchItems(null); exitBatchMode(); }} onCompleted={handleTagsBulkChanged} notify={notify} />}
      {collectionDraft && <CollectionEditorDialog key={collectionDraft.key} ctx={ctx} initial={collectionDraft} directories={folders} onClose={function () { setCollectionDraft(null); }} onSaved={handleCollectionSaved} />}
      {tagManagerOpen && <TagManagerDialog ctx={ctx} tags={tags} canWrite={canWrite} onClose={function () { setTagManagerOpen(false); }} onChanged={handleTagsBulkChanged} notify={notify} />}
      {tableEdit && <TableEditorDialog key={tableEdit.from + ':' + tableEdit.to} initial={tableEdit.initial} onApply={applyTableEdit} onClose={function () { setTableEdit(null); }} />}
      {draftOpen && <DraftQueueDialog root={status && status.root} drafts={drafts} activePath={detail ? detail.path : selectedPath} activeDirty={!!(dirty && detail && mode === 'edit')} canWrite={canWrite} busyPath={draftBusyPath} onClose={function () { setDraftOpen(false); }} onOpen={handleDraftOpen} onRetry={handleDraftRetry} onRemove={handleDraftRemove} onClearAll={handleDraftClear} />}
      {conflict && <ConflictDialog onReload={onConflictReload} onOverwrite={onConflictOverwrite} onCancel={onConflictCancel} />}
      {toast && (
        <div className={'kb-toast kb-toast-' + (toast.type || 'info')} role="status">
          <span className="kb-toast-ico"><Icon name={toast.type === 'error' ? 'alert' : 'check'} size={15} /></span>{toast.message}
        </div>
      )}
    </div>
  );
}

export default KnowledgeBaseApp;
