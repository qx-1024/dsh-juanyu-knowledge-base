import React, { useEffect, useMemo, useRef, useState } from 'react';
import { rpc, highlightParts } from './util.js';
import { Icon, KindBadge } from './icons.jsx';
import { ModalShell } from './modal-shell.jsx';
import { RuleBuilder, ruleChips, collectionRule, ruleSummary, countRuleConditions } from './rule-builder.jsx';

const PAGE = 24;
const EXPORT_FORMATS = [
  { value: 'zip', label: 'ZIP', long: '压缩包' },
  { value: 'md', label: 'Markdown', long: 'Markdown 清单' },
  { value: 'json', label: 'JSON', long: 'JSON 数据' },
];

function ruleTerms(node, out) {
  const terms = out || [];
  if (!node) return terms;
  if (Array.isArray(node.children)) {
    node.children.forEach(function (child) { ruleTerms(child, terms); });
  } else if (node.field === 'query') {
    String(node.value || '').toLowerCase().split(/\s+/).filter(Boolean).forEach(function (t) { terms.push(t); });
  }
  return terms;
}

function flatAndQuery(rule) {
  if (!rule || rule.op !== 'and' || !Array.isArray(rule.children)) return '';
  if (!rule.children.every(function (c) { return c && !Array.isArray(c.children); })) return '';
  return rule.children.filter(function (c) { return c.field === 'query'; }).map(function (c) { return c.value; }).join(' ').trim();
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
}

export function CollectionView({ ctx, collection, refreshKey, onOpenDoc, onEdit, onDelete, canWrite, canExport, notify }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [indexInfo, setIndexInfo] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [exporting, setExporting] = useState('');
  const [exportResult, setExportResult] = useState(null);
  const [exportError, setExportError] = useState(null);
  const [copied, setCopied] = useState(false);
  const seq = useRef(0);
  const rule = useMemo(function () { return collectionRule(collection); }, [collection]);
  const ruleKey = collection.id + '\u0000' + JSON.stringify(rule);
  const query = useMemo(function () { return flatAndQuery(rule); }, [rule]);
  const terms = useMemo(function () { return ruleTerms(rule, []); }, [rule]);

  useEffect(function () {
    const id = ++seq.current;
    setLoading(true); setError(null); setLoadingMore(false); setItems([]); setTotal(0); setHasMore(false);
    rpc(ctx, 'search', { rule: rule, query: query, offset: 0, limit: PAGE }).then(function (res) {
      if (id !== seq.current) return;
      setItems(res.results || []); setTotal(res.total || 0); setHasMore(!!res.hasMore); setIndexInfo(res.indexInfo || null); setLoading(false);
    }).catch(function (err) {
      if (id !== seq.current) return;
      setError((err && err.message) || String(err)); setLoading(false);
    });
  }, [ctx, ruleKey, refreshKey, reloadTick]);

  useEffect(function () { setExportResult(null); setExportError(null); setExporting(''); setCopied(false); }, [ruleKey]);

  function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    const id = seq.current;
    setLoadingMore(true);
    rpc(ctx, 'search', { rule: rule, query: query, offset: items.length, limit: PAGE }).then(function (res) {
      if (id !== seq.current) return;
      setItems(function (prev) {
        const seen = new Set(prev.map(function (it) { return it.path; }));
        return prev.concat((res.results || []).filter(function (it) { return !seen.has(it.path); }));
      });
      setTotal(res.total || 0); setHasMore(!!res.hasMore); setLoadingMore(false); setIndexInfo(res.indexInfo || null);
    }).catch(function (err) {
      if (id !== seq.current) return;
      setLoadingMore(false); setError((err && err.message) || String(err));
    });
  }

  async function handleExport(format) {
    if (exporting) return;
    setExporting(format); setExportError(null); setCopied(false);
    try {
      const res = await rpc(ctx, 'collections.export', { id: collection.id, format: format });
      setExportResult(res);
      if (notify) notify('已导出 ' + res.count + ' 篇到 ' + res.path + '（' + formatBytes(res.bytes) + '）', 'success');
    } catch (err) {
      const message = (err && err.message) || String(err);
      setExportError(message);
      if (notify) notify(message, 'error');
    } finally {
      setExporting('');
    }
  }

  async function copyExportPath() {
    if (!exportResult) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(exportResult.absolutePath);
        setCopied(true);
        if (notify) notify('已复制导出文件的完整路径', 'success');
      } else if (notify) {
        notify('当前环境不支持写入剪贴板，路径：' + exportResult.absolutePath, 'info');
      }
    } catch (_err) {
      if (notify) notify('复制失败，导出文件位于：' + exportResult.absolutePath, 'info');
    }
  }

  const chips = useMemo(function () { return ruleChips(collection); }, [collection]);
  const hasRule = chips.length > 0;
  const summary = useMemo(function () { return ruleSummary(rule); }, [rule]);

  return (
    <div className="kb-collection">
      <div className="kb-collection-head">
        <div className="kb-collection-top">
          <div className="kb-collection-title">
            <div className="kb-kicker">SMART COLLECTION</div>
            <h1>{collection.name}</h1>
            {collection.description && <p>{collection.description}</p>}
          </div>
          <div className="kb-collection-actions">
            {canExport !== false && <div className="kb-collection-export" role="group" aria-label="导出分类">
              <span className="kb-collection-export-label"><Icon name="download" size={13} />导出</span>
              {EXPORT_FORMATS.map(function (fmt) {
                return (
                  <button type="button" key={fmt.value} className="kb-btn kb-btn-outline kb-btn-sm" title={'导出为 ' + fmt.long + '（保存到 .kb/exports）'}
                    disabled={!canWrite || !!exporting} onClick={function () { handleExport(fmt.value); }}>
                    {exporting === fmt.value ? '导出中…' : fmt.label}
                  </button>
                );
              })}
            </div>}
            <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { onEdit(collection); }}><Icon name="edit" size={14} />编辑规则</button>
            <button type="button" className="kb-btn kb-btn-outline kb-btn-sm kb-btn-quiet-danger" onClick={function () { onDelete(collection); }}><Icon name="trash" size={14} />删除分类</button>
          </div>
        </div>
        <div className="kb-collection-rules">
          {collection.pinned && <span className="kb-rulechip is-pinned"><Icon name="pin" size={11} />已置顶</span>}
          <span className="kb-collection-count"><b>{loading && !items.length ? '…' : total}</b> 篇文档</span>
          {!hasRule && <span className="kb-rulechip">全部文档 · 按最近修改排序</span>}
          {chips.map(function (c) { return <span key={c.key} className={'kb-rulechip' + (c.group ? ' is-group' : '')} title={c.group ? summary : undefined}><em>{c.label}</em>{c.value}</span>; })}
          <span className="kb-collection-note">按规则实时匹配，不移动原文件</span>
        </div>
        {summary && <div className="kb-collection-summary" title={summary}>规则：{summary}</div>}
        {canExport !== false && (exportResult || exportError) && (
          <div className={'kb-collection-export-note' + (exportError ? ' is-error' : '')} role="status">
            {exportError && <><Icon name="alert" size={13} /><span>{exportError}</span></>}
            {!exportError && exportResult && (
              <>
                <Icon name="check" size={13} />
                <span>已导出 {exportResult.count} 篇 · {formatBytes(exportResult.bytes)} · <code>{exportResult.path}</code></span>
                <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={copyExportPath}>{copied ? '已复制' : '复制路径'}</button>
              </>
            )}
          </div>
        )}
      </div>
      <div className="kb-collection-body">
        {loading && <div className="kb-collection-state"><div className="kb-spinner kb-spinner-dark" /> 正在按规则筛选文档…</div>}
        {error && !loading && (
          <div className="kb-collection-state kb-collection-error"><Icon name="alert" size={18} /><div><b>暂时无法加载分类</b><span>{error}</span></div><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { setError(null); setLoading(true); setReloadTick(function (n) { return n + 1; }); }}>重试</button></div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className="kb-collection-empty">
            <span className="kb-collection-empty-ico"><Icon name="book" size={26} /></span>
            <b>还没有符合条件的文档</b>
            <span>{hasRule ? '可以编辑规则，放宽关键词，或去掉标签、文件夹与类型限制。' : '这个知识库还没有文档。新建或导入文件后，它们会出现在这里。'}</span>
            <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={function () { onEdit(collection); }}><Icon name="edit" size={14} />调整规则</button>
          </div>
        )}
        {!loading && !error && items.length > 0 && (
          <div className="kb-results kb-collection-results">
            {items.map(function (it) {
              return (
                <button type="button" key={it.path} className="kb-result kb-collection-item" onClick={function () { onOpenDoc(it.path); }}>
                  <span className="kb-result-main">
                    <span className="kb-result-title" dangerouslySetInnerHTML={{ __html: highlightParts(it.title || it.name, terms) }} />
                    <span className="kb-result-meta"><span className="kb-result-path" title={it.path}>{it.path}</span><KindBadge doc={it} size="sm" /></span>
                    {it.snippet && terms.length > 0 && <span className="kb-result-snippet" dangerouslySetInnerHTML={{ __html: highlightParts(it.snippet, terms) }} />}
                    {(it.tags || []).length > 0 && <span className="kb-result-tags">{it.tags.slice(0, 5).map(function (t) { return <span key={t} className="kb-tag kb-tag-sm">#{t}</span>; })}</span>}
                  </span>
                  <span className="kb-result-go"><Icon name="chevron" size={14} /></span>
                </button>
              );
            })}
            {hasMore && (
              <div className="kb-search-more"><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={loadMore} disabled={loadingMore}>{loadingMore ? '正在加载更多…' : '加载更多（已显示 ' + items.length + ' / ' + total + ' 条）'}</button></div>
            )}
          </div>
        )}
      </div>
      <div className="kb-collection-foot">
        <span>智能分类只保存筛选规则，原文与标签由你掌控。</span>
        {indexInfo && <span className="kb-collection-engine">{indexInfo.backend === 'sqlite' ? 'SQLite FTS5' : '内存检索'}</span>}
      </div>
    </div>
  );
}

export function CollectionEditorDialog({ ctx, initial, directories, onClose, onSaved }) {
  const base = initial || {};
  const [name, setName] = useState(base.name || '');
  const [description, setDescription] = useState(base.description || '');
  const [rule, setRule] = useState(function () { return collectionRule(base); });
  const [preview, setPreview] = useState({ loading: true, total: 0, error: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const seq = useRef(0);
  useEffect(function () { if (inputRef.current) inputRef.current.focus(); }, []);

  const folderList = useMemo(function () {
    const list = (directories || []).slice();
    if (!list.some(function (f) { return f.path === ''; })) list.unshift({ name: '根目录', path: '', count: 0 });
    return list;
  }, [directories]);
  const ruleJson = JSON.stringify(rule);

  useEffect(function () {
    const id = ++seq.current;
    setPreview(function (prev) { return { ...prev, loading: true, error: null }; });
    const timer = setTimeout(function () {
      rpc(ctx, 'collections.preview', { rule: rule }).then(function (res) {
        if (id !== seq.current) return;
        setPreview({ loading: false, total: res.total || 0, error: null });
      }).catch(function (err) {
        if (id !== seq.current) return;
        setPreview({ loading: false, total: 0, error: (err && err.message) || String(err) });
      });
    }, 180);
    return function () { clearTimeout(timer); };
  }, [ctx, ruleJson]);

  async function submit() {
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) { setError('给这个分类起一个名字吧。'); if (inputRef.current) inputRef.current.focus(); return; }
    setBusy(true); setError(null);
    try {
      const res = await rpc(ctx, 'collections.save', {
        id: base.id || undefined, name: trimmed, description: description.trim(), rule: rule,
      });
      setBusy(false);
      onSaved(res);
    } catch (err) {
      setBusy(false); setError((err && err.message) || String(err));
    }
  }

  const conditionCount = countRuleConditions(rule);

  return (
    <ModalShell label="智能分类规则" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-small kb-modal-collection kb-modal-rule" onKeyDown={function (e) { if (e.key === 'Escape' && !busy) onClose(); }}>
        <div className="kb-modal-head">
          <div><div className="kb-kicker">SMART COLLECTION</div><h3>{base.id ? '编辑分类规则' : '新建智能分类'}</h3></div>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" onClick={onClose} aria-label="关闭" disabled={busy}><Icon name="close" size={17} /></button>
        </div>
        <div className="kb-modal-body">
          <p className="kb-modal-lead">把一组筛选条件保存成分类。条件的组合方式可设为「全部满足」或「任一满足」，也可以嵌套分组；符合规则的文档会自动出现在这个分类里，无需手动归档。</p>
          <label className="kb-field"><span>分类名称</span><input ref={inputRef} value={name} onChange={function (e) { setName(e.target.value); }} placeholder="例如：项目复盘" maxLength={48} spellCheck={false} disabled={busy} onKeyDown={function (e) { if (e.key === 'Enter' && !busy && e.ctrlKey) submit(); }} /></label>
          <label className="kb-field"><span>一句话说明 <em>可选</em></span><input value={description} onChange={function (e) { setDescription(e.target.value); }} placeholder="这个分类想收集什么？" maxLength={160} spellCheck={false} disabled={busy} /></label>
          <div className="kb-collection-divider"><span>筛选规则</span><em>已设置 {conditionCount} 个条件 · AND / OR 可嵌套</em></div>
          <RuleBuilder rule={rule} onChange={setRule} directories={folderList} />
          {error && <div className="kb-form-error" role="alert"><Icon name="alert" size={15} />{error}</div>}
          <div className="kb-settings-note"><b>分类只保存规则</b><span>规则保存在知识库 .kb/meta.json。系统不会移动、复制或重命名任何原文件；标签改名时，引用它的分类规则会一起更新。空条件与空分组暂不限制文档。</span></div>
        </div>
        <div className="kb-modal-foot kb-collection-editor-foot">
          <span className={'kb-collection-preview' + (preview.error ? ' is-error' : '')}>{preview.loading ? '正在计算匹配数…' : preview.error ? preview.error : '将匹配 ' + preview.total + ' 篇文档'}</span>
          <div className="kb-collection-foot-btns">
            <button type="button" className="kb-btn" onClick={onClose} disabled={busy}>取消</button>
            <button type="button" className="kb-btn kb-btn-gold" onClick={submit} disabled={busy}>{busy ? '正在保存…' : (base.id ? '保存修改' : '保存分类')}</button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
