import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { ModalShell } from './modal-shell.jsx';
import { rpc } from './util.js';
import { FEATURE_DEFS, normalizeFeatures } from './features.js';

const SETTINGS_TABS = [
  { id: 'features', label: '功能开关', icon: 'settings' },
  { id: 'library', label: '知识库', icon: 'book' },
  { id: 'synonyms', label: '同义词', icon: 'tag' },
];

const SYN_MAX_GROUPS = 30;
const SYN_MAX_WORDS = 12;
const SYN_MAX_LENGTH = 32;
const SYN_FORBIDDEN = /[=＝|｜]/;

function samePath(a, b) {
  const norm = function (v) { return String(v || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase(); };
  return !!a && !!b && norm(a) === norm(b);
}

function featureById(key) {
  for (const item of FEATURE_DEFS) if (item.key === key) return item;
  return null;
}

function splitTokens(value) {
  return String(value == null ? '' : value).split(/[,，、\n]+/).map(function (part) { return part.trim().replace(/\s+/g, ' '); }).filter(Boolean);
}

function mergeWords(base, tokens) {
  const words = base.slice();
  const seen = new Set(words.map(function (w) { return w.toLowerCase(); }));
  let error = null;
  for (const raw of tokens) {
    const token = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    if (!token) continue;
    if (token.length > SYN_MAX_LENGTH) { error = error || ('「' + token.slice(0, 16) + '…」太长，单个词请控制在 32 个字符以内。'); continue; }
    if (SYN_FORBIDDEN.test(token)) { error = error || ('「' + token + '」包含 = 或 |，请把它删掉后再添加。'); continue; }
    const lower = token.toLowerCase();
    if (seen.has(lower)) continue;
    if (words.length >= SYN_MAX_WORDS) { error = error || '每一组最多放 12 个词，请把不常用的词移到新组。'; break; }
    seen.add(lower); words.push(token);
  }
  return { words: words, error: error };
}

function validateRows(rows) {
  if (rows.length > SYN_MAX_GROUPS) return '同义词组最多 30 组。';
  for (let i = 0; i < rows.length; i += 1) {
    const words = rows[i].words || [];
    if (!words.length) continue;
    if (words.length < 2) return '第 ' + (i + 1) + ' 组至少需要两个词；只有一组词时，可以先补一个近义词，或删除这一组。';
    if (words.length > SYN_MAX_WORDS) return '第 ' + (i + 1) + ' 组超过了 12 个词，请移到其他组。';
    for (const w of words) {
      if (String(w).length > SYN_MAX_LENGTH) return '第 ' + (i + 1) + ' 组有词语超过 32 个字符。';
      if (SYN_FORBIDDEN.test(w)) return '第 ' + (i + 1) + ' 组有词语包含 = 或 |，请移除后再保存。';
    }
  }
  return null;
}

function rowsToGroups(rows) {
  return rows.map(function (row) { return row.words.slice(); }).filter(function (words) { return words.length > 0; });
}

function groupsSignature(groups) {
  return JSON.stringify((groups || []).map(function (words) { return words.map(function (w) { return String(w).toLowerCase(); }); }));
}

export function SettingsDialog({ ctx, status, initialTab, onClose, onApplied, onFeaturesChanged }) {
  const [tab, setTab] = useState(initialTab === 'library' || initialTab === 'synonyms' ? initialTab : 'features');
  const [features, setFeatures] = useState(function () { return normalizeFeatures(status.features); });
  const [featBusy, setFeatBusy] = useState(null);
  const [featError, setFeatError] = useState(null);
  const [featSaved, setFeatSaved] = useState('');
  const [switchBusy, setSwitchBusy] = useState('');
  const [pickBusy, setPickBusy] = useState(false);
  const [rootError, setRootError] = useState(null);
  const [synRows, setSynRows] = useState([]);
  const [synDefaults, setSynDefaults] = useState([]);
  const [savedSyn, setSavedSyn] = useState('[]');
  const [synLoaded, setSynLoaded] = useState(false);
  const [synBusy, setSynBusy] = useState(false);
  const [synError, setSynError] = useState(null);
  const [synMessage, setSynMessage] = useState(null);
  const synSeq = useRef(0);
  const busy = !!featBusy || !!switchBusy || !!pickBusy || synBusy;

  function makeRows(groups) {
    return (groups || []).map(function (words) { synSeq.current += 1; return { id: 'syn-' + synSeq.current, words: words.slice(), draft: '' }; });
  }

  useEffect(function () {
    let alive = true;
    rpc(ctx, 'search.synonyms.get').then(function (res) {
      if (!alive || !res) return;
      const rows = (res.groups || []).map(function (words) { synSeq.current += 1; return { id: 'syn-' + synSeq.current, words: words.slice(), draft: '' }; });
      setSynRows(rows);
      setSynDefaults(res.defaults || []);
      setSavedSyn(groupsSignature(res.groups || []));
      setSynLoaded(true);
    }).catch(function (err) {
      if (!alive) return;
      setSynLoaded(true);
      setSynError((err && err.message) || String(err));
    });
    return function () { alive = false; };
  }, [ctx]);

  async function toggleFeature(key) {
    if (featBusy || switchBusy || synBusy) return;
    const previous = features;
    const next = Object.assign({}, features, { [key]: !features[key] });
    setFeatures(next); setFeatBusy(key); setFeatError(null); setFeatSaved('');
    try {
      const res = await rpc(ctx, 'features.set', { features: { [key]: next[key] } });
      const saved = normalizeFeatures(res && res.features);
      setFeatures(saved);
      if (onFeaturesChanged) onFeaturesChanged(saved);
      const item = featureById(key);
      setFeatSaved('已保存：「' + (item ? item.label : key) + '」' + (next[key] ? '已开启' : '已关闭'));
    } catch (err) {
      setFeatures(previous);
      setFeatError((err && err.message) || String(err));
    } finally { setFeatBusy(null); }
  }

  async function applyRoot(root, asLibrary) {
    if (switchBusy || !root) return;
    if (!asLibrary && samePath(root, status.root)) return;
    setSwitchBusy(asLibrary ? '__picker__' : root); setRootError(null);
    try {
      const next = await rpc(ctx, 'root.set', asLibrary ? { root: root, asLibrary: true } : { root: root });
      setSwitchBusy('');
      if (onApplied) onApplied(next);
      else onClose();
    } catch (err) {
      setSwitchBusy('');
      setRootError((err && err.message) || String(err));
    }
  }

  async function switchRoot(root) {
    if (switchBusy || featBusy || synBusy || pickBusy || !root) return;
    await applyRoot(root, false);
  }

  async function pickActualLibrary() {
    if (switchBusy || featBusy || synBusy || pickBusy) return;
    const ui = ctx && ctx.uiWorkspace;
    if (!ui || typeof ui.pickDirectory !== 'function') {
      setRootError('当前 DSH 版本无法打开系统文件夹选择器，请更新 DSH 后重试。');
      return;
    }
    setRootError(null);
    setPickBusy(true);
    let picked = null;
    try {
      picked = await ui.pickDirectory();
    } catch (err) {
      setPickBusy(false);
      setRootError('无法打开系统文件夹选择器：' + ((err && err.message) || String(err)));
      return;
    }
    setPickBusy(false);
    if (!picked) return;
    if (samePath(picked, status.demoRoot)) {
      setRootError('内置示例库不能设为实际知识库，请选择其他文件夹。');
      return;
    }
    await applyRoot(picked, true);
  }

  function updateSynRow(groupId, updater) {
    setSynRows(function (prev) { return prev.map(function (row) { return row.id === groupId ? Object.assign({}, row, updater(row)) : row; }); });
  }

  function commitDraft(groupId) {
    const row = synRows.find(function (r) { return r.id === groupId; });
    if (!row) return;
    const tokens = splitTokens(row.draft);
    if (!tokens.length) { return; }
    const merged = mergeWords(row.words, tokens);
    updateSynRow(groupId, function () { return { words: merged.words, draft: '' }; });
    setSynMessage(null);
    setSynError(merged.error);
  }

  function handleSynInput(groupId, value) {
    setSynMessage(null);
    if (/[,，、\n]/.test(value)) {
      const parts = value.split(/[,，、\n]/);
      const endsWithSeparator = /[,，、\n]$/.test(value);
      const tokens = endsWithSeparator ? parts : parts.slice(0, -1);
      const rest = endsWithSeparator ? '' : parts[parts.length - 1];
      const row = synRows.find(function (r) { return r.id === groupId; });
      if (row) {
        const merged = mergeWords(row.words, tokens);
        updateSynRow(groupId, function () { return { words: merged.words, draft: rest }; });
        setSynError(merged.error);
      }
    } else {
      setSynError(null);
      updateSynRow(groupId, function () { return { draft: value }; });
    }
  }

  function removeSynWord(groupId, word) {
    updateSynRow(groupId, function (row) { return { words: row.words.filter(function (w) { return w !== word; }) }; });
    setSynMessage(null); setSynError(null);
  }

  function addSynGroup() {
    if (synRows.length >= SYN_MAX_GROUPS) { setSynError('最多可以添加 30 组同义词，请先合并或删除不常用的词组。'); return; }
    synSeq.current += 1;
    setSynRows(function (prev) { return prev.concat([{ id: 'syn-' + synSeq.current, words: [], draft: '' }]); });
    setSynMessage(null); setSynError(null);
  }

  function removeSynGroup(groupId) {
    setSynRows(function (prev) { return prev.filter(function (row) { return row.id !== groupId; }); });
    setSynMessage(null); setSynError(null);
  }

  function collectForSave() {
    const rows = synRows.map(function (row) {
      const tokens = splitTokens(row.draft);
      const merged = tokens.length ? mergeWords(row.words, tokens) : { words: row.words.slice(), error: null };
      return { id: row.id, words: merged.words, draft: '', error: merged.error };
    });
    let error = null;
    for (const row of rows) { if (!error && row.error) error = row.error; }
    if (!error) error = validateRows(rows);
    return { rows: rows, groups: rowsToGroups(rows), error: error };
  }

  async function persistSynonyms(groups, successMessage) {
    setSynBusy(true); setSynError(null); setSynMessage(null);
    try {
      const res = await rpc(ctx, 'search.synonyms.set', { groups: groups });
      const groupsNext = (res && res.groups) || [];
      setSynRows(groupsNext.map(function (words) { synSeq.current += 1; return { id: 'syn-' + synSeq.current, words: words.slice(), draft: '' }; }));
      setSynDefaults((res && res.defaults) || []);
      setSavedSyn(groupsSignature(groupsNext));
      setSynMessage(successMessage);
    } catch (err) {
      setSynError((err && err.message) || String(err));
    } finally { setSynBusy(false); }
  }

  async function saveSynonyms() {
    if (synBusy) return;
    const collected = collectForSave();
    if (collected.error) { setSynError(collected.error); setSynMessage(null); return; }
    await persistSynonyms(collected.groups, '同义词已保存，下一次搜索立即生效。');
  }

  function resetSynonyms() {
    if (synBusy || !synDefaults.length) return;
    persistSynonyms(synDefaults.map(function (g) { return g.slice(); }), '已恢复系统默认同义词，下一次搜索立即生效。');
  }

  const synDirty = useMemo(function () {
    const groups = synRows.map(function (row) {
      const tokens = splitTokens(row.draft);
      const words = tokens.length ? mergeWords(row.words, tokens).words : row.words;
      return words;
    });
    return groupsSignature(groups.filter(function (words) { return words.length > 0; })) !== savedSyn;
  }, [synRows, savedSyn]);

  const actualRoot = status.libraryRoot || '';
  const actualConfigured = !!actualRoot;
  const actualIsActive = !status.isDemo && actualConfigured && samePath(status.root, actualRoot);
  const activeIsOther = !status.isDemo && !actualIsActive;

  return (
    <ModalShell label="卷屿设置" onDismiss={busy ? null : onClose}>
      <div className="kb-modal kb-modal-settings" onKeyDown={function (e) { if (e.key === 'Escape' && !busy) onClose(); }}>
        <div className="kb-modal-head">
          <div><div className="kb-kicker">SETTINGS</div><h3>卷屿设置</h3></div>
          <button type="button" className="kb-iconbtn kb-iconbtn-dark" onClick={onClose} aria-label="关闭设置" disabled={busy}><Icon name="close" size={17} /></button>
        </div>
        <div className="kb-settings-tabs" role="tablist" aria-label="设置分类">
          {SETTINGS_TABS.map(function (item) {
            const on = tab === item.id;
            return (
              <button type="button" key={item.id} role="tab" aria-selected={on} className={'kb-settings-tab' + (on ? ' is-on' : '')} onClick={function () { setTab(item.id); }} disabled={busy}>
                <Icon name={item.icon} size={15} /><span>{item.label}</span>
              </button>
            );
          })}
        </div>
        <div className="kb-modal-body kb-settings-body">
          {tab === 'features' && (
            <div className="kb-settings-pane" role="tabpanel" aria-label="功能开关">
              <p className="kb-settings-lead">选择要显示的功能。开关会立即保存，对所有知识库生效；关闭后对应入口会隐藏，不会删除或修改任何文件、标签与分类。</p>
              <ul className="kb-feature-list">
                {FEATURE_DEFS.map(function (item) {
                  const on = !!features[item.key];
                  const rowBusy = featBusy === item.key;
                  return (
                    <li key={item.key} className="kb-feature-item">
                      <span className="kb-feature-ico"><Icon name={item.icon} size={17} /></span>
                      <span className="kb-feature-text"><b>{item.label}</b><span>{item.description}</span></span>
                      <button type="button" role="switch" aria-checked={on} aria-label={item.label + (on ? '，已开启' : '，已关闭')} className={'kb-switch' + (on ? ' is-on' : '')} disabled={!!featBusy || !!switchBusy || synBusy} onClick={function () { toggleFeature(item.key); }} title={rowBusy ? '正在保存…' : (on ? '关闭' : '开启') + item.label}>
                        <span className="kb-switch-thumb" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {featError && <div className="kb-form-error" role="alert"><Icon name="alert" size={15} /><span>{featError}</span></div>}
              {featSaved && <div className="kb-synonym-msg" role="status"><Icon name="check" size={14} /><span>{featSaved}</span></div>}
            </div>
          )}
          {tab === 'library' && (
            <div className="kb-settings-pane" role="tabpanel" aria-label="知识库切换">
              <p className="kb-settings-lead">在卷屿指南和自己的知识库之间切换。实际知识库需要你选择一个本地文件夹；卷屿没有默认路径，也不会移动或上传其中的文件。</p>
              <div className="kb-libcards" role="radiogroup" aria-label="选择知识库">
                <button type="button" role="radio" aria-checked={!!status.isDemo} className={'kb-libcard' + (status.isDemo ? ' is-active' : '')} disabled={!!switchBusy} onClick={function () { switchRoot(status.demoRoot); }}>
                  <span className="kb-libcard-top">
                    <span className="kb-libcard-ico"><Icon name="book" size={19} /></span>
                    <span className="kb-libcard-title"><b>内置指南</b><small>一篇文档了解卷屿</small></span>
                    {status.isDemo && <span className="kb-libcard-badge">正在使用</span>}
                  </span>
                  <code className="kb-libcard-path">{status.demoRoot || '插件内置的示例文件夹'}</code>
                  <span className="kb-libcard-desc">一篇完整的使用指南，介绍文件树、预览编辑、搜索、星图、分类与资料篮；切换到这里不会改动你的实际知识库。</span>
                  <span className="kb-libcard-action">{status.isDemo ? '当前所在' : (switchBusy === status.demoRoot ? '正在切换…' : '切换并查看示例')}</span>
                </button>
                <div className={'kb-libcard kb-libcard-actual' + (actualIsActive ? ' is-active' : '') + (actualConfigured ? '' : ' is-missing')}>
                  <button type="button" role="radio" aria-checked={actualIsActive} className="kb-libcard-main" disabled={!!switchBusy || !!pickBusy} onClick={function () { if (actualConfigured) switchRoot(actualRoot); else pickActualLibrary(); }}>
                    <span className="kb-libcard-top">
                      <span className="kb-libcard-ico"><Icon name="folderOpen" size={19} /></span>
                      <span className="kb-libcard-title"><b>实际知识库</b><small>你的日常本地知识库</small></span>
                      {actualIsActive && <span className="kb-libcard-badge">正在使用</span>}
                    </span>
                    <code className={'kb-libcard-path' + (actualConfigured ? '' : ' is-placeholder')}>{actualConfigured ? actualRoot : '尚未配置'}</code>
                    <span className="kb-libcard-desc">{actualConfigured ? '你自己的文档都保存在这个文件夹。卷屿直接读取和编辑这里的本地文件，不会上传到云端。' : '选择本机的一个文件夹作为你的知识库。卷屿只读写这个文件夹，不需要移动原有文档。'}</span>
                    <span className="kb-libcard-action">{!actualConfigured ? (pickBusy ? '正在打开系统文件夹…' : '选择本地文件夹…') : actualIsActive ? '当前所在' : (switchBusy === actualRoot ? '正在切换…' : '切换到这里')}</span>
                  </button>
                  {actualConfigured && <div className="kb-libcard-tools">
                    <button type="button" className="kb-libcard-change" onClick={pickActualLibrary} disabled={!!switchBusy || !!pickBusy || !!featBusy || synBusy} title="从系统文件夹选择器选择实际知识库位置">
                      <Icon name="folderOpen" size={13} /><span>{pickBusy ? '正在打开系统文件夹…' : '更改位置…'}</span>
                    </button>
                  </div>}
                </div>
              </div>
              {!actualConfigured && <div className="kb-settings-other"><Icon name="info" size={14} /><span>还没有配置实际知识库。{!status.isDemo && <span>当前正在查看另一个文件夹 <code>{status.root}</code>。</span>}点「实际知识库」卡片选择本机文件夹即可开始；卷屿不会自动创建或写入任何默认目录。</span></div>}
              {actualConfigured && activeIsOther && <div className="kb-settings-other"><Icon name="info" size={14} /><span>目前正在使用另一个文件夹：<code>{status.root}</code>。可以选择上方任一知识库切换，或在实际知识库卡片中更改位置。</span></div>}
              {rootError && <div className="kb-form-error" role="alert"><Icon name="alert" size={15} /><span>{rootError}</span></div>}
            </div>
          )}
          {tab === 'synonyms' && (
            <div className="kb-settings-pane" role="tabpanel" aria-label="搜索同义词">
              <div className="kb-syn-explain">
                <b>把意思相近的词放在同一组。</b>
                <span>搜索组里的任意一个词，也会同时找到另外几个词。例如同一组放「搜索」「检索」「查找」，搜「查找」也能找到写「搜索」的文档。</span>
              </div>
              {!synLoaded && <div className="kb-syn-loading"><span className="kb-spinner kb-spinner-dark" />正在读取同义词配置…</div>}
              {synLoaded && (
                <div className="kb-syn-groups">
                  {synRows.length === 0 && <div className="kb-syn-empty"><Icon name="tag" size={18} /><div><b>还没有同义词组</b><span>现在搜索只按你输入的原词匹配。可以添加一组，或恢复系统默认。</span></div></div>}
                  {synRows.map(function (row, index) {
                    return (
                      <section key={row.id} className="kb-syn-group" aria-label={'同义词组 ' + (index + 1)}>
                        <div className="kb-syn-group-head">
                          <span className="kb-syn-group-index"><em>{index + 1}</em>同义词组</span>
                          <button type="button" className="kb-syn-group-remove" onClick={function () { removeSynGroup(row.id); }} disabled={synBusy} aria-label={'删除第 ' + (index + 1) + ' 组'} title="删除这一组"><Icon name="close" size={13} /><span>删除这组</span></button>
                        </div>
                        <div className="kb-syn-tokens">
                          {row.words.map(function (word) {
                            return (
                              <span key={word} className="kb-syn-chip">
                                <span>{word}</span>
                                <button type="button" className="kb-syn-chip-remove" onClick={function () { removeSynWord(row.id, word); }} disabled={synBusy} aria-label={'移除 ' + word} title={'移除 ' + word}><Icon name="close" size={11} /></button>
                              </span>
                            );
                          })}
                          <input type="text" className="kb-syn-input" value={row.draft} autoFocus={row.words.length === 0 && row.draft === '' && index === synRows.length - 1} onChange={function (e) { handleSynInput(row.id, e.target.value); }} onKeyDown={function (e) {
                            if (e.key === 'Enter') { e.preventDefault(); if (row.draft.trim()) commitDraft(row.id); }
                            else if (e.key === 'Backspace' && !row.draft && row.words.length) { e.preventDefault(); removeSynWord(row.id, row.words[row.words.length - 1]); }
                            else if (e.key === 'Escape') { e.stopPropagation(); if (row.draft) { updateSynRow(row.id, function () { return { draft: '' }; }); } else { onClose(); } }
                          }} onBlur={function () { if (row.draft.trim()) commitDraft(row.id); }} placeholder={row.words.length ? '再添加一个词，按回车' : '输入一个词，按回车或逗号添加'} aria-label={'向第 ' + (index + 1) + ' 组添加词语'} spellCheck={false} disabled={synBusy} />
                        </div>
                      </section>
                    );
                  })}
                  <button type="button" className="kb-syn-addgroup" onClick={addSynGroup} disabled={synBusy || synRows.length >= SYN_MAX_GROUPS}><Icon name="plus" size={14} /><span>添加一组同义词</span><small>{synRows.length} / {SYN_MAX_GROUPS}</small></button>
                </div>
              )}
              {synError && <div className="kb-form-error" role="alert"><Icon name="alert" size={15} /><span>{synError}</span></div>}
              {synMessage && <div className="kb-synonym-msg" role="status"><Icon name="check" size={14} /><span>{synMessage}</span></div>}
              {synDirty && !synMessage && <div className="kb-syn-dirty" role="status"><span>有尚未保存的修改。</span></div>}
              <div className="kb-syn-foot">
                <button type="button" className="kb-btn kb-btn-outline kb-btn-sm" onClick={resetSynonyms} disabled={synBusy || !synDefaults.length || !synLoaded} title="恢复系统自带的六组同义词"><Icon name="refresh" size={13} />恢复默认</button>
                <button type="button" className="kb-btn kb-btn-gold kb-btn-sm" onClick={saveSynonyms} disabled={synBusy || !synLoaded}>{synBusy ? '正在保存…' : '保存同义词'}</button>
              </div>
            </div>
          )}
        </div>
        <div className="kb-modal-foot kb-settings-foot">
          <span className="kb-settings-footnote">
            {tab === 'features' ? '开关更改会立即保存，无需重启。' : tab === 'library' ? (status.isDemo ? '当前：内置指南' : (status.writable ? '当前：本地文件夹 · 可写' : '当前：本地文件夹 · 只读')) : (synDirty ? '同义词有未保存的修改' : '同义词保存在本机 DSH 设置中。')}
          </span>
          <button type="button" className="kb-btn kb-btn-outline" onClick={onClose} disabled={busy}>完成</button>
        </div>
      </div>
    </ModalShell>
  );
}

export default SettingsDialog;
