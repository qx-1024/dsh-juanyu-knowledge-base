import React, { useCallback, useEffect, useState } from 'react';
import { rpc, formatSize, formatDate, formatTime, kindMeta } from './util.js';
import { Icon, KindBadge } from './icons.jsx';

const KIND_ORDER = [
  { kind: 'markdown', label: 'Markdown 笔记' },
  { kind: 'text', label: '纯文本' },
  { kind: 'code', label: '代码与数据' },
  { kind: 'image', label: '图片' },
  { kind: 'pdf', label: 'PDF' },
];
const NUMBER = new Intl.NumberFormat('zh-CN');

function pct(value, max) {
  if (!max || !value) return 0;
  return Math.max(1, Math.round((value / max) * 100));
}

function StatRow({ label, value, max, dot, title }) {
  return (
    <div className="kb-stats-row" title={title}>
      <span className="kb-stats-row-label">{dot && <i className="kb-stats-row-dot" style={{ background: dot }} />}{label}</span>
      <span className="kb-stats-bar" aria-hidden="true"><i style={{ '--kb-bar': pct(value, max) + '%' }} /></span>
      <span className="kb-stats-row-value">{NUMBER.format(value)}</span>
    </div>
  );
}

/**
 * Catalogue dashboard: every number comes from the Host's live scan of the
 * selected vault. No client-side sample data and no persisted counters.
 */
export function StatsView({ ctx, refreshKey, onOpenDoc, onOpenGraph, onTagClick, canOpenGraph }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(function () {
    let cancelled = false;
    setLoading(true);
    setError(null);
    rpc(ctx, 'stats').then(function (res) {
      if (cancelled) return;
      setData(res);
      setLoading(false);
    }).catch(function (err) {
      if (cancelled) return;
      setError((err && err.message) || String(err));
      setLoading(false);
    });
    return function () { cancelled = true; };
  }, [ctx, refreshKey, tick]);

  const reload = useCallback(function () { setTick(function (v) { return v + 1; }); }, []);

  const totals = (data && data.totals) || {};
  const kinds = (data && data.kinds) || [];
  const tags = (data && data.tags) || [];
  const folders = (data && data.folders) || [];
  const topDocs = (data && data.topDocs) || [];
  const recent = (data && data.recent) || [];
  const kindByKind = {};
  kinds.forEach(function (k) { kindByKind[k.kind] = k; });
  const maxKind = kinds.reduce(function (m, k) { return Math.max(m, k.count); }, 0);
  const maxTag = tags.reduce(function (m, t) { return Math.max(m, t.count); }, 0);
  const maxFolder = folders.reduce(function (m, f) { return Math.max(m, f.count); }, 0);

  const overview = [
    { label: '文档', value: NUMBER.format(totals.docs || 0), hint: (totals.folders || 0) + ' 个一级文件夹' },
    { label: '正文规模', value: NUMBER.format(totals.chars || 0), hint: '非空字符 · 仅文本类' },
    { label: '标签', value: NUMBER.format(totals.tags || 0), hint: '来自 frontmatter 与 .kb 元数据' },
    { label: '文档连接', value: NUMBER.format(totals.links || 0), hint: (totals.ghosts || 0) + ' 个待补链接' },
    { label: '占用空间', value: formatSize(totals.bytes || 0), hint: '含图片、PDF 等全部文件' },
  ];

  return (
    <div className="kb-stats-wrap">
      <div className="kb-stats" aria-label="知识库统计">
        <div className="kb-stats-inner">
          <header className="kb-stats-head">
            <div>
              <div className="kb-kicker">LIBRARY AT A GLANCE</div>
              <h1>知识库统计</h1>
              <p>从文档、标签与连接中，看看这座知识库现在的样子。所有数字都来自对本地文件夹的实时扫描。</p>
            </div>
            <div className="kb-stats-head-actions">
              <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={reload} disabled={loading} title="重新扫描并刷新统计">
                <Icon name="refresh" size={13} />{loading && data ? '刷新中…' : '刷新数据'}
              </button>
              {canOpenGraph !== false && <button type="button" className="kb-btn kb-btn-ink kb-btn-sm" onClick={onOpenGraph}>
                <Icon name="graph" size={14} />打开星图
              </button>}
            </div>
          </header>

          {!data && loading && (
            <div className="kb-stats-loading" role="status"><div className="kb-spinner kb-spinner-dark" />正在清点知识库…</div>
          )}
          {!data && error && (
            <div className="kb-stats-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span><button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={reload}>重试</button></div>
          )}
          {data && (
            <div className="kb-stats-grid">
              <section className="kb-stat-card kb-stats-overview" aria-label="知识库概览">
                {overview.map(function (item) {
                  return (
                    <div className="kb-stat-big" key={item.label}>
                      <div className="kb-stat-number" title={item.value}>{item.value}</div>
                      <span className="kb-stat-label">{item.label}</span>
                      <span className="kb-stat-hint" title={item.hint}>{item.hint}</span>
                    </div>
                  );
                })}
              </section>

              <section className="kb-stat-card kb-stats-kinds" aria-label="文件类型分布">
                <div className="kb-stat-card-title"><h2>内容构成</h2><span>按文件数量</span></div>
                {kinds.length === 0 && <div className="kb-stats-empty">文件夹里还没有可统计的文档。</div>}
                {KIND_ORDER.map(function (meta) {
                  const item = kindByKind[meta.kind];
                  if (!item) return null;
                  const colors = kindMeta({ kind: meta.kind });
                  return <StatRow key={meta.kind} label={meta.label} value={item.count} max={maxKind} dot={colors.color} title={meta.label + ' · ' + NUMBER.format(item.count) + ' 篇 · ' + formatSize(item.bytes || 0)} />;
                })}
              </section>

              <section className="kb-stat-card kb-stats-tags" aria-label="标签使用">
                <div className="kb-stat-card-title"><h2>常用标签</h2><span>点击筛选文档</span></div>
                {tags.length === 0 ? <div className="kb-stats-empty">还没有标签。打开文档，在「文档信息」里为它加上几个关键词。</div> : (
                  <div className="kb-stats-tagcloud">
                    {tags.map(function (t) {
                      return <button type="button" key={t.name} className="kb-stats-tag" onClick={function () { onTagClick(t.name); }} title={'查看带有 #' + t.name + ' 的 ' + t.count + ' 篇文档'}><span>#{t.name}</span><em>{t.count}</em></button>;
                    })}
                  </div>
                )}
                {tags.length > 0 && <div className="kb-stats-foot" style={{ marginTop: '16px' }}><span>展示出现次数最多的标签</span></div>}
              </section>

              <section className="kb-stat-card kb-stats-docs" aria-label="连接最多的文档">
                <div className="kb-stat-card-title"><h2>连接最多的文档</h2><span>按入链 + 出链</span></div>
                {topDocs.length === 0 ? <div className="kb-stats-empty">还没有文档。</div> : (
                  <div className="kb-stats-list">
                    {topDocs.map(function (doc) {
                      return (
                        <button type="button" key={doc.path} className="kb-stats-item" onClick={function () { onOpenDoc(doc.path); }} title={'打开「' + (doc.title || doc.name) + '」'}>
                          <span className="kb-stats-item-main"><b>{doc.title || doc.name}</b><span>{doc.path}</span></span>
                          <span className="kb-stats-item-value" title={'入链 ' + doc.incoming + ' · 出链 ' + doc.outgoing}>{doc.degree} 条连接</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="kb-stat-card kb-stats-folders" aria-label="文件夹分布">
                <div className="kb-stat-card-title"><h2>文件夹分布</h2><span>按一级目录</span></div>
                {folders.length === 0 ? <div className="kb-stats-empty">还没有文件夹。</div> : folders.map(function (f) {
                  return <StatRow key={f.path || '__root__'} label={f.name} value={f.count} max={maxFolder} title={f.path ? '文件夹：' + f.path : '直接放在根目录的文档'} />;
                })}
              </section>

              <section className="kb-stat-card kb-stats-recent" aria-label="最近更新">
                <div className="kb-stat-card-title"><h2>最近更新</h2><span>按本地修改时间</span></div>
                {recent.length === 0 ? <div className="kb-stats-empty">还没有最近更新的文档。</div> : (
                  <div className="kb-stats-list">
                    {recent.map(function (doc) {
                      return (
                        <button type="button" key={doc.path} className="kb-stats-item" onClick={function () { onOpenDoc(doc.path); }} title={'打开「' + (doc.title || doc.name) + '」'}>
                          <KindBadge doc={doc} size="sm" />
                          <span className="kb-stats-item-main"><b>{doc.title || doc.name}</b><span>{doc.path}</span></span>
                          <span className="kb-stats-item-value">{formatDate(doc.mtime)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
          {data && (
            <div className="kb-stats-foot">
              <span>统计生成于 {formatTime(data.generatedAt)} · 共 {NUMBER.format(totals.orphanDocs || 0)} 篇文档还没有任何连接</span>
              <span>只统计当前知识库根目录中的本地文件 · 图片与 PDF 不参与正文字符统计</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default StatsView;
