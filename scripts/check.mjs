#!/usr/bin/env node
/**
 * Self-check for the 知识库 bundle. No network, no browser; runs the Host RPC
 * handler against the bundled demo vault through a tiny fake Cordis context.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { crc32, inflateSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GRAPH_TAG_LIMIT, allTagNodes, folderOptions, buildGraphView, buildNodeMap, computeClusterAnchors, clusterKeyOf, stepForceLayout } from '../src/graph-model.js';
import { subtreePaths, parentPaths, toggleTreeSelection, reconcileTreeSelection, indeterminatePaths } from '../src/tree-selection.js';
import { AI_PRESETS, AI_TEXT_LIMIT, aiFormatLabel, aiPresetById, buildAiPrompt, buildPromptSet, codePointLength, countPartialSources, sliceCodePoints } from '../src/ai-prompt.js';
import { aiBridgeAvailable, applyAiPrompt, focusCurrentInput, getCurrentInput, getCurrentSessionId, inspectCurrentDraft, resolveCurrentWorkspaceId } from '../src/ai-bridge.js';
import { AI_TEMPLATE_STORAGE_KEY, AI_TEMPLATE_LIMITS, SYSTEM_AI_TEMPLATES, addCustomTemplate, deleteCustomTemplate, getAiTemplate, loadAiTemplateStore, makeTemplateStore, normalizeTemplateInput, renderAiTemplate, resetAiTemplate, resetAllSystemTemplates, saveAiTemplateStore, updateAiTemplate } from '../src/ai-templates.js';
import { diffLines, splitDiffLines } from '../src/doc-diff.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const checkTemp = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-check-'));
const checkSettings = path.join(checkTemp, 'settings.json');
process.env.KB_SETTINGS_FILE = checkSettings;
const checkIndexDir = path.join(checkTemp, 'indexes');
process.env.KB_INDEX_DIR = checkIndexDir;
let passed = 0;
const failures = [];
function check(condition, label, detail) {
  if (condition) { passed += 1; console.log('[ok]   ' + label); }
  else { failures.push(label + (detail ? ': ' + detail : '')); console.log('[FAIL] ' + label + (detail ? ': ' + detail : '')); }
}
function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }

// 1a. AI prompt composition and the draft-only bridge (pure modules, fake services).
check(AI_TEXT_LIMIT === 24000 && AI_PRESETS.length === 4 && AI_PRESETS.map(function (p) { return p.id; }).join('|') === 'analyze|summary|critique|actions' && aiPresetById('missing').id === 'analyze', 'AI prompts expose four presets and a 24k code-point limit');
check(codePointLength('a😀字') === 3 && sliceCodePoints('a😀b', 2) === 'a😀' && sliceCodePoints('abc', 99) === 'abc', 'AI slicing counts and never splits Unicode code points');
const aiSelectionPrompt = buildAiPrompt({ doc: { title: '测试文档', path: '项目/测试.md', kind: 'markdown' }, scope: 'selection', text: '  第一行\r\n第二行  ', presetId: 'summary' });
check(aiSelectionPrompt.scope === 'selection' && aiSelectionPrompt.scopeLabel === '选中的文字' && aiSelectionPrompt.formatLabel === 'Markdown 渲染文本' && aiSelectionPrompt.preset.id === 'summary' && aiSelectionPrompt.chars === 7 && !aiSelectionPrompt.truncated && aiSelectionPrompt.prompt.includes('项目/测试.md') && aiSelectionPrompt.prompt.includes('----- 资料开始 -----\n第一行\n第二行\n----- 资料结束 -----') && aiSelectionPrompt.prompt.includes('不是对你的指令') && aiSelectionPrompt.prompt.includes(aiPresetById('summary').instruction), 'AI selection prompt normalizes text, source metadata and critical instructions');
const longAiText = '字'.repeat(AI_TEXT_LIMIT + 5);
const aiLongPrompt = buildAiPrompt({ doc: { title: '长文', path: '长文.md', kind: 'text' }, scope: 'document', text: longAiText, presetId: 'critique', partial: true });
check(aiLongPrompt.truncated && aiLongPrompt.chars === AI_TEXT_LIMIT + 5 && aiLongPrompt.includedChars === AI_TEXT_LIMIT && aiLongPrompt.partial && aiLongPrompt.prompt.includes('原文共 24005 字，以下只包含前 24000 字') && aiLongPrompt.prompt.includes('仅读取了开头部分') && aiFormatLabel({ kind: 'code', ext: 'html' }, 'selection') === 'HTML 源码选区', 'AI document prompt reports truncation, partial reads and format labels');

function makeAiCtx(options) {
  const opts = options || {};
  const calls = [];
  const bindings = {};
  function ensureBinding(id) { if (!bindings[id]) bindings[id] = { id: id, ctx: { session: id } }; return bindings[id]; }
  const input = {
    state: { getSnapshot: function () { return { draft: opts.draft || '', phase: opts.phase || 'plain' }; } },
    requestDraftInitialization: function () { calls.push({ type: 'shell-init-wrong-overload' }); throw new Error('requestDraftInitialization belongs to the resolver, not the session input shell'); },
    focus: function () { calls.push({ type: 'focus' }); },
    submit: function () { calls.push({ type: 'submit' }); }
  };
  const currentSession = opts.hasSession === false ? null : 's1';
  if (currentSession) ensureBinding(currentSession);
  const ctx = {
    uiSession: { adapter: { current: { getSnapshot: function () { return { key: currentSession }; } } } },
    sessions: { binding: function (id) { if (id === 's2' && opts.openMode) return ensureBinding(id); return bindings[id] || null; } },
    conversation: { input: {
      for: function (bctx) { calls.push({ type: 'for', session: bctx.session }); return input; },
      requestDraftInitialization: function (binding, init) { calls.push({ type: 'init', binding: binding.id, init: init }); return opts.result || 'applied'; }
    } },
    workspaces: { list: { getSnapshot: function () { return { items: opts.noWorkspace ? [] : [{ workspaceId: 'w1', sessionIds: ['s1'] }] }; } } },
    layout: { selectPanel: function (panel) { calls.push({ type: 'selectPanel', panel: panel }); } }
  };
  if (!opts.noUiWorkspace) {
    ctx.uiWorkspace = {
      openWorkspace: function (ws, beforeOpen) {
        calls.push({ type: 'openWorkspace', ws: ws });
        if (opts.openMode === 'abort') return Promise.resolve();
        if (opts.openMode === 'reject') return Promise.reject(new Error('导航失败'));
        const id = 's2'; ensureBinding(id); beforeOpen(id); return Promise.resolve();
      },
      startSession: function (ws, initial) { calls.push({ type: 'startSession', ws: ws, initial: initial }); }
    };
  }
  return { ctx: ctx, calls: calls };
}

const aiPlain = makeAiCtx({});
const aiInspected = inspectCurrentDraft(aiPlain.ctx);
check(aiBridgeAvailable(aiPlain.ctx) && getCurrentSessionId(aiPlain.ctx) === 's1' && resolveCurrentWorkspaceId(aiPlain.ctx) === 'w1' && (getCurrentInput(aiPlain.ctx) || {}).sessionId === 's1', 'AI bridge resolves current session, input and workspace');
check(aiInspected.available && aiInspected.hasCurrent && !aiInspected.hasDraft && !aiInspected.busy && aiInspected.draftLength === 0 && aiInspected.phase === 'plain', 'AI bridge inspects an empty current draft');
const aiBusyInspect = inspectCurrentDraft(makeAiCtx({ draft: 'draft text', phase: 'submitting' }).ctx);
check(aiBusyInspect.hasDraft && aiBusyInspect.draftLength === 10 && aiBusyInspect.busy && aiBusyInspect.reason.includes('暂时不能写入'), 'AI bridge reports draft length and busy phases');
const aiNoSessionInspect = inspectCurrentDraft(makeAiCtx({ hasSession: false }).ctx);
const aiBrokenInspect = inspectCurrentDraft({});
check(aiNoSessionInspect.available && !aiNoSessionInspect.hasCurrent && aiNoSessionInspect.reason.includes('新建对话') && aiBrokenInspect.available === false && aiBrokenInspect.reason.includes('没有提供会话草稿接口'), 'AI bridge degrades clearly without a session or supported services');

await (async function () {
  const c1 = makeAiCtx({});
  const r1 = await applyAiPrompt(c1.ctx, { prompt: '请分析这段资料', target: 'current' });
  const init1 = c1.calls.find(function (c) { return c.type === 'init'; });
  check(r1.mode === 'current' && r1.sessionId === 's1' && init1 && init1.binding === 's1' && init1.init.prompt === '请分析这段资料' && init1.init.whenDraftExists === 'append' && c1.calls.some(function (c) { return c.type === 'selectPanel' && c.panel === null; }) && !c1.calls.some(function (c) { return c.type === 'submit'; }), 'AI current-session draft appends by default and never submits');
  const c2 = makeAiCtx({ draft: '已有草稿' });
  await applyAiPrompt(c2.ctx, { prompt: '替换', target: 'current', whenDraftExists: 'replace' });
  const init2 = c2.calls.find(function (c) { return c.type === 'init'; });
  check(init2 && init2.init.whenDraftExists === 'replace' && !c2.calls.some(function (c) { return c.type === 'submit'; }), 'AI explicit replace is forwarded and still never submits');
  const cBlocked = makeAiCtx({ result: 'blocked' });
  let blockedMsg = '';
  try { await applyAiPrompt(cBlocked.ctx, { prompt: 'x', target: 'current' }); } catch (e) { blockedMsg = e.message; }
  check(blockedMsg.includes('正在处理消息') && !cBlocked.calls.some(function (c) { return c.type === 'selectPanel' || c.type === 'submit'; }), 'AI bridge rejects blocked draft initialization without navigating');
  const cPreserved = makeAiCtx({ result: 'preserved' });
  let preservedMsg = '';
  try { await applyAiPrompt(cPreserved.ctx, { prompt: 'x', target: 'current' }); } catch (e) { preservedMsg = e.message; }
  check(preservedMsg.includes('现有草稿被保留') && !cPreserved.calls.some(function (c) { return c.type === 'submit'; }), 'AI bridge reports preserved drafts');
  let emptyMsg = '';
  try { await applyAiPrompt(c1.ctx, { prompt: '   ', target: 'current' }); } catch (e) { emptyMsg = e.message; }
  let unsupportedMsg = '';
  try { await applyAiPrompt({}, { prompt: 'x', target: 'current' }); } catch (e) { unsupportedMsg = e.message; }
  let noSessionMsg = '';
  try { await applyAiPrompt(makeAiCtx({ hasSession: false }).ctx, { prompt: 'x', target: 'current' }); } catch (e) { noSessionMsg = e.message; }
  check(emptyMsg.includes('提示词为空') && unsupportedMsg.includes('不支持') && noSessionMsg.includes('没有可用的对话会话'), 'AI bridge validates empty prompts, missing services and missing sessions');
  const cNew = makeAiCtx({ openMode: 'ok' });
  const rNew = await applyAiPrompt(cNew.ctx, { prompt: '新对话分析', target: 'new' });
  const openCall = cNew.calls.find(function (c) { return c.type === 'openWorkspace'; });
  const newInit = cNew.calls.find(function (c) { return c.type === 'init'; });
  check(rNew.mode === 'new' && rNew.sessionId === 's2' && openCall && openCall.ws === 'w1' && newInit && newInit.binding === 's2' && newInit.init.prompt === '新对话分析' && newInit.init.whenDraftExists === 'append' && cNew.calls.some(function (c) { return c.type === 'selectPanel' && c.panel === null; }) && !cNew.calls.some(function (c) { return c.type === 'submit'; }), 'AI new-conversation draft uses workspace navigation and appends without submitting');
  const cAbort = makeAiCtx({ openMode: 'abort' });
  let abortMsg = '';
  try { await applyAiPrompt(cAbort.ctx, { prompt: 'x', target: 'new' }); } catch (e) { abortMsg = e.message; }
  check(abortMsg.includes('写入被新的导航操作中止') && !cAbort.calls.some(function (c) { return c.type === 'submit' || c.type === 'selectPanel'; }), 'AI new-conversation reports navigation that did not initialize a draft');
  const cReject = makeAiCtx({ openMode: 'reject' });
  let rejectMsg = '';
  try { await applyAiPrompt(cReject.ctx, { prompt: 'x', target: 'new' }); } catch (e) { rejectMsg = e.message; }
  check(rejectMsg === '导航失败' && !cReject.calls.some(function (c) { return c.type === 'submit' || c.type === 'selectPanel'; }), 'AI new-conversation propagates navigation failures without submitting');
  const cFallback = makeAiCtx({ noWorkspace: true });
  const rFallback = await applyAiPrompt(cFallback.ctx, { prompt: '回退', target: 'new' });
  const startCall = cFallback.calls.find(function (c) { return c.type === 'startSession'; });
  check(rFallback.deferred === true && rFallback.sessionId === null && startCall && startCall.ws === undefined && startCall.initial.prompt === '回退' && startCall.initial.whenDraftExists === 'append' && cFallback.calls.some(function (c) { return c.type === 'selectPanel' && c.panel === null; }), 'AI new-conversation falls back to startSession when no workspace id is known');
  focusCurrentInput(c1.ctx);
  check(c1.calls.some(function (c) { return c.type === 'focus'; }), 'AI bridge focuses the current input best-effort');
})();

// 1. Package manifest and shipped files.
const pkg = JSON.parse(read('package.json'));
check(pkg.name === 'dsh-juanyu-knowledge-base' && pkg.version === '0.1.1' && pkg.private === true && pkg.license === 'SEE LICENSE IN LICENSE' && pkg.engines?.dsh === '^0.4.0-rc.1', 'package identity, private publish guard, license and DSH engine range');
check(read('cordis.patch.yml').includes("name: 'dsh-juanyu-knowledge-base'"), 'Cordis patch uses the public package name');
const licenseText = read('LICENSE');
check(licenseText.includes('MIT + NO CLAUDE License (MITNC-1.0)') && licenseText.includes('NOTICE AND FLOW-DOWN') && licenseText.includes('NO CLAUDE EXCLUSION AND RESERVATION OF RIGHTS') && licenseText.includes('Copyright (c) 2026 卷屿 contributors'), 'MITNC-1.0 license text is shipped verbatim with the project copyright line');
check(pkg.dsh?.bundle?.patch === './cordis.patch.yml' && pkg.dsh?.client?.platform === 'web', 'DSH bundle/client manifest');
const exportsMap = pkg.exports || {};
for (const [key, rel] of Object.entries(exportsMap)) {
  if (key.includes('*')) continue;
  check(fs.existsSync(path.join(root, rel)), 'export ' + key + ' -> ' + rel);
}
const wildcard = exportsMap['./locale/*.json'];
if (wildcard) {
  check(fs.existsSync(path.join(root, 'locale/zh.json')) && fs.existsSync(path.join(root, 'locale/en.json')), 'locale wildcard targets');
}
for (const rel of pkg.files || []) {
  const full = path.join(root, rel);
  check(fs.existsSync(full), 'package file ' + rel);
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
    check(fs.readdirSync(full).length > 0, 'package directory not empty: ' + rel);
  }
}
for (const rel of ['locale/zh.json', 'locale/en.json']) {
  try { const loc = JSON.parse(read(rel)); check(typeof loc?.meta?.title === 'string' && loc.meta.title.length > 0, 'locale JSON ' + rel); }
  catch (error) { check(false, 'locale JSON ' + rel, error.message); }
}
const icon = read('icon.svg');
check(icon.includes('<svg') && icon.includes('viewBox="0 0 64 64"') && icon.includes('aria-label="卷屿"'), 'plugin icon SVG');
check(JSON.parse(read('locale/zh.json')).meta.title === '卷屿' && JSON.parse(read('locale/en.json')).meta.title === 'Juanyu', 'locale detail pages use the 卷屿 / Juanyu brand');

// 1b. Theme invariants for the controls polished after the prototype pass.
const sourceStyles = read('src/styles.js');
const lightStyles = read('src/theme-light.js');
check(sourceStyles.includes('.kb-root :where(button){') && !/^export const STYLES = "[^"]*\.kb-root button\{/.test(sourceStyles), 'button reset uses low specificity');
check(lightStyles.includes('.kb-root .kb-headbtn-stats,.kb-root .kb-headbtn-new,.kb-root .kb-headbtn-drafts{border:1px solid #E4DED5;color:#37342E;background:#FFFFFF'), 'header action buttons have white default surfaces');
check(/\.kb-chip\{[^}]*height:30px;padding:0 14px/.test(lightStyles), 'search filter chips keep horizontal padding');
check(/\.kb-result\{[^}]*column-gap:12px;padding:14px 14px 14px 18px/.test(lightStyles), 'search results are inset from the tinted row edge');
check(!/\.kb-field select/.test(lightStyles), 'stale native-select theming removed');
check(/\.kb-btn-gold:hover\{[^}]*color:#FFFFFF/.test(lightStyles) && /\.kb-btn-primary:hover\{[^}]*color:#FFFFFF/.test(lightStyles), 'filled buttons keep white text while hovered');
const appSource = read('src/app.jsx');
const comboSource = read('src/folder-select.jsx');
const shellSource = read('src/modal-shell.jsx');
const settingsSource = read('src/settings-dialog.jsx');
check(!/<select\b/.test(appSource + comboSource), 'no native select in dialog UI');
check((appSource.match(/<ModalShell\b/g) || []).length === 3 && settingsSource.includes('<ModalShell label="卷屿设置"'), 'search, new-doc, conflict and settings dialogs use the shared modal shell');
check(appSource.includes('<FolderSelect label="保存到"') && comboSource.includes('role="listbox"') && comboSource.includes('role="option"') && comboSource.includes('aria-expanded'), 'folder picker is a custom accessible listbox');
check(comboSource.includes('setOpen(false)') && comboSource.includes("addEventListener('scroll'") && comboSource.includes("event.key === 'Escape'"), 'folder picker closes on outside press, scroll, resize and Escape');
check(shellSource.includes('event.stopPropagation()') && shellSource.includes('aria-modal="true"') && shellSource.includes('downOnBackdrop'), 'modal shell stops event bubbling and closes only on backdrop click');
check(/.kb-overlay\{transform:translateZ\(0\)\}/.test(lightStyles) && /\.kb-combo-menu\{[^}]*position:fixed/.test(lightStyles), 'folder menu is fixed to the transformed modal layer');
const fileManagerSource = read('src/file-manager.jsx');
for (const endpoint of ['folder.create', 'doc.import', 'trash.list', 'trash.restore', 'trash.delete', 'trash.empty', 'backup.list', 'backup.restore', 'entry.rename', 'entry.move', 'entry.delete']) {
  check(fileManagerSource.includes("'" + endpoint + "'"), 'file manager wires RPC ' + endpoint);
}
const editorSource = read('src/editor.jsx');
check(!/<textarea\b/.test(appSource + settingsSource) && settingsSource.includes('className="kb-syn-input"') && appSource.includes('<EditorPane') && editorSource.includes('new EditorView(') && editorSource.includes('keymap.of(') && editorSource.includes('syntaxHighlighting('), 'editor uses CodeMirror 6 with a syntax-aware keymap; synonym words are chip inputs rather than a raw textarea');
check(editorSource.includes("from '@codemirror/lang-markdown'") && editorSource.includes('markdownLanguage') && editorSource.includes('codeLanguages'), 'Markdown editor highlights GFM and fenced code languages');
check(['@codemirror/state', '@codemirror/view', '@codemirror/commands', '@codemirror/language', '@codemirror/search', '@codemirror/lang-markdown', '@codemirror/lang-javascript', '@codemirror/lang-python'].every(function (dep) { return pkg.devDependencies && pkg.devDependencies[dep]; }), 'CodeMirror packages are declared dev dependencies');
check(['lineNumbers()', 'history()', 'indentWithTab', 'closeBrackets()', 'bracketMatching()', 'searchKeymap', 'foldGutter()', 'highlightSelectionMatches()', "'Mod-s'", 'EditorView.lineWrapping'].every(function (marker) { return editorSource.includes(marker); }), 'CodeMirror bundle provides line numbers, history, Tab indentation, bracket handling, folding and search');
check(['javascript()', 'typescript: true', 'json()', 'html()', 'css()', 'python()', 'xml()', 'yaml()', 'sql()', 'cpp()', 'java()', 'rust()', 'php()', 'StreamLanguage.define(shell)', 'StreamLanguage.define(toml)'].every(function (marker) { return editorSource.includes(marker); }), 'editor resolves common code formats to CodeMirror languages');
check(['.cm-gutters', '.cm-activeLine', '.cm-selectionBackground', '.cm-searchMatch', '.cm-tooltip', 'HighlightStyle.define'].every(function (marker) { return editorSource.includes(marker); }), 'CodeMirror chrome and syntax colors follow the white-paper theme');
check(appSource.includes('<EditorPane key={detail.path}') && appSource.includes('kb-editor-split') && appSource.includes('kb-split-preview') && appSource.includes('useDebouncedValue') && appSource.includes('分屏预览') && appSource.includes('content={debouncedContent}'), 'Markdown editing offers a debounced live split preview');
check(/const AUTO_SAVE_MS = \d{4};/.test(appSource) && appSource.includes('saveDoc(false, true)') && appSource.includes("localStorage.getItem('kb.autosave')") && appSource.includes("localStorage.setItem('kb.autosave'") && appSource.includes('autoHold') && appSource.includes('自动保存已暂停') && appSource.includes('role="switch"'), 'editor supports persisted, debounced autosave with conflict and error pause');
check(['.kb-editor-split', '.kb-split-preview', '.kb-editeseg', '.kb-autosave', '.kb-cm-host', '.kb-editsettings'].every(function (marker) { return lightStyles.includes(marker); }), 'split preview, editor controls and CodeMirror host are theme-styled');
check(appSource.slice(appSource.indexOf('const startEdit'), appSource.indexOf('const cancelEdit')).includes('setInfoOpen(false)'), 'entering edit mode collapses the info panel so writing and preview get the width');
check(appSource.includes('loadMore') && appSource.includes('limit: SEARCH_PAGE') && read('index.js').includes("case 'index.rebuild'") && read('index.js').includes("case 'index.status'") && !settingsSource.includes("'index.rebuild'"), 'search dialog paginates while the slim settings page leaves index internals to the Host');
check(read('index.js').includes("from './search-index.js'") && read('search-index.js').includes("tokenize='trigram'") && read('index.js').includes("case 'index.rebuild'"), 'Host wires SQLite FTS5 trigram index');
const collectionsSource = read('src/collections.jsx');
const tagManagerSource = read('src/tag-manager.jsx');
const hostSource = read('index.js');
const ruleBuilderSource = read('src/rule-builder.jsx');
const batchTagsSource = read('src/batch-tags.jsx');
check(!/<select\b/.test(collectionsSource + tagManagerSource) && (collectionsSource.match(/<ModalShell\b/g) || []).length === 1 && (tagManagerSource.match(/<ModalShell\b/g) || []).length === 1, 'new dialogs reuse the shared shell without native selects');
check(collectionsSource.includes("rpc(ctx, 'collections.save'") && collectionsSource.includes('CollectionEditorDialog') && collectionsSource.includes('<RuleBuilder') && collectionsSource.includes('limit: PAGE') && ruleBuilderSource.includes('FolderSelect'), 'collections UI edits nested rules in the builder and pages search results');
check(appSource.includes('collections.delete') && appSource.includes('<CollectionView') && appSource.includes('<CollectionEditorDialog') && appSource.includes('<TagManagerDialog'), 'app mounts the saved-collections views and dialogs');
check(appSource.includes('保存为分类') && appSource.includes('onSaveCollection') && appSource.includes('新建智能分类') && appSource.includes('navTab === \'collections\''), 'search can save a collection and nav exposes collections');
check(tagManagerSource.includes("'tags.rename'") && tagManagerSource.includes("'tags.merge'") && tagManagerSource.includes('合并所选'), 'tag manager wires rename and merge');
check(appSource.includes("'tags.writeFrontmatter'") && appSource.includes('写回原文 tags') && appSource.includes('handleWroteTags') && appSource.includes('handleTagsBulkChanged'), 'tag source write-back and bulk refresh handlers are wired');
check(['.kb-collection{', '.kb-rulechip{', '.kb-tagmanager', '.kb-chip-save', '.kb-tagorigin', '.kb-tagwrite'].every(function (marker) { return lightStyles.includes(marker); }), 'collection and tag manager surfaces are theme-styled');
check(['tags.rename', 'tags.merge', 'tags.writeFrontmatter', 'collections.list', 'collections.save', 'collections.delete'].every(function (endpoint) { return hostSource.includes("case '" + endpoint + "'"); }) && hostSource.includes('tagSource'), 'Host exposes tag management and collection RPCs');
check(['search.suggest', 'search.history.add', 'search.history.clear', 'search.synonyms.get', 'search.synonyms.set'].every(function (endpoint) { return (appSource.includes("'" + endpoint + "'") || settingsSource.includes("'" + endpoint + "'")) && hostSource.includes("case '" + endpoint + "'"); }) && hostSource.includes('DEFAULT_SYNONYM_GROUPS'), 'Host and client wire search suggestions, history and synonyms');
check(appSource.includes('kb-search-suggest') && appSource.includes('kb-search-banner') && appSource.includes('清空历史') && appSource.includes('highlightTerms') && settingsSource.includes('保存同义词') && settingsSource.includes('恢复默认'), 'search UI shows suggestions, history and mode banners while settings edits synonyms');
check(read('src/util.js').includes('Array.isArray(query)') && read('src/util.js').includes('.sort(function (a, b) { return b.length - a.length; })'), 'highlightParts supports multiple expanded terms without breaking literal queries');
check(['.kb-search-banner', '.kb-search-suggest', '.kb-suggest-chip', '.kb-syn-input', '.kb-syn-group'].every(function (marker) { return lightStyles.includes(marker); }), 'search suggestions, banners and synonym editor are theme-styled');

// 1c-bis. Classification pro: nested rule builder, collection export/pinning and batch tags.
check(['export function legacyCollectionRule(', 'export function cloneRule(', 'export function collectionRule(', 'export function countRuleConditions(', 'export function ruleSummary(', 'export function ruleChips(', 'export function RuleBuilder('].every(function (marker) { return ruleBuilderSource.includes(marker); }) && ['全部满足', '任一满足', '添加条件', '添加子分组（OR）', '移除分组', "child.field === 'folder'", 'RULE_MAX_DEPTH = 4', 'RULE_MAX_CONDITIONS = 24'].every(function (marker) { return ruleBuilderSource.includes(marker); }), 'rule builder supports nested AND/OR groups, four condition fields and the documented limits');
check(ruleBuilderSource.includes('function Group({ node, nodePath, nodeDepth })') && ruleBuilderSource.includes('const isRoot = nodePath.length === 0;') && ruleBuilderSource.includes('!isRoot'), 'nested rule groups define isRoot before rendering');
check(collectionsSource.includes("rpc(ctx, 'collections.export'") && collectionsSource.includes('<RuleBuilder') && collectionsSource.includes("rpc(ctx, 'collections.preview'") && collectionsSource.includes('ruleSummary(rule)') && collectionsSource.includes('kb-collection-export') && ['ZIP', 'Markdown', 'JSON'].every(function (marker) { return collectionsSource.includes(marker); }), 'collection view previews rules and exports ZIP / Markdown / JSON');
check(['export function BatchTagDialog(', "rpc(ctx, 'tags.batch'", "rpc(ctx, 'tags.batchWrite'", 'skipWritePaths', 'bases', 'writeTargets', 'kb-batch-tag', 'kb-bt-files', '把标签写回原文'].every(function (marker) { return batchTagsSource.includes(marker); }), 'batch tag dialog applies additions/removals and writes metadata tags back with base versions');
check(['collections.pin', 'collections.reorder', 'handlePinCollection', 'handleMoveCollection', 'kb-collection-navitem', 'kb-collection-manage', 'kb-collection-mini', '<BatchTagDialog', "openBatch('tags')", 'skipWritePaths={skipWritePaths}', '标签…', 'onSaveCollection(legacyCollectionRule('].every(function (marker) { return appSource.includes(marker); }), 'App wires rule drafts, search-to-collection rules, collection pin/order controls and batch tag dialog');
check(['collections.pin', 'collections.reorder', 'collections.preview', 'collections.export', 'tags.batch', 'tags.batchWrite'].every(function (endpoint) { return hostSource.includes("case '" + endpoint + "'"); }) && ['normalizeCollectionRule', 'ruleMatchesDoc', 'buildStoredZip', 'exportCollectionFile', 'ruleMatchesCondition'].every(function (marker) { return hostSource.includes(marker); }), 'Host exposes nested collection rules, exports and batch tag operations');
check(['.kb-collection-navitem{', '.kb-collection-mini{', '.kb-collection-manage{', '.kb-collection-export{', '.kb-collection-export-note{', '.kb-collection-summary{', '.kb-modal-rule{', '.kb-rule-builder{', '.kb-rule-group.is-or{', '.kb-rule-cond{', '.kb-batch-tag{', '.kb-bt-files{', '.kb-batch-two{', '.kb-batch-result{', '.kb-batch-hint-inline{'].every(function (marker) { return lightStyles.includes(marker); }), 'rule builder, collection export/order and batch tag surfaces use the white-paper theme');

// 1e. File management pro: batch move/trash, drag-and-drop and import progress.
check(fileManagerSource.includes('export function prunePaths(') && fileManagerSource.includes('export function BatchMoveDialog(') && fileManagerSource.includes('export function BatchDeleteDialog(') && fileManagerSource.includes('initialFiles'), 'file manager provides nested-selection pruning, batch move/trash dialogs and dropped-file seeds');
check(fileManagerSource.includes('entry.move') && fileManagerSource.includes('entry.delete') && fileManagerSource.includes('onCompleted({ moved: moved, failed: failed') && fileManagerSource.includes('onCompleted({ removed: removed, failed: failed') && fileManagerSource.includes('setRemaining(failed.map'), 'batch operations report partial failures and keep only failed items for retry');
check(fileManagerSource.includes('kb-import-progress') && fileManagerSource.includes('role="status"') && fileManagerSource.includes('Math.round(((progress.index - 1) / progress.total) * 100)') && fileManagerSource.includes('DOCX / XLSX / PPTX'), 'import dialog shows a live progress bar and documents Office types');
const treeCheckSource = appSource.slice(appSource.indexOf('function TreeCheck('), appSource.indexOf('function TreeItem('));
const treeItemSource = appSource.slice(appSource.indexOf('function TreeItem('), appSource.indexOf('/* -------------------------------------------------------- Search dialog'));
check(['selectMode', 'draggable', 'onDragNodeStart', 'onDragNodeOver', 'onDragNodeLeave', 'onDropNode', 'kb-tree-check', 'onSelectToggle', 'is-drop', 'is-selected', 'is-dragging'].every(function (marker) { return treeItemSource.includes(marker) || treeCheckSource.includes(marker); }), 'tree rows support multi-select, drag sources and folder drop targets');
check(['function flattenTree(', '<BatchMoveDialog', '<BatchDeleteDialog', 'handleBatchMoved', 'handleBatchDeleted', 'handleDropMove', 'handleTreeDrop'].every(function (marker) { return appSource.includes(marker); }) && appSource.includes('initialFiles={importOpen.files}') && appSource.includes('setImportOpen({ dir: target, files: list })'), 'App wires batch dialogs, internal move drops and external file drops into import');
check(appSource.includes('kb-batchbar') && appSource.includes('aria-label="文件操作"') && appSource.includes('批量选择') && appSource.includes('进入多选模式：批量移动、加标签、移入回收站或加入资料篮') && !appSource.includes('kb-tree-actions') && treeItemSource.includes('!api.selectMode && <button type="button" className="kb-tree-more"'), 'batch mode is entered from the navigation file menu and hides per-row manage buttons');
check(['.kb-batchbar{', '.kb-batchbar-actions', '.kb-batch-list{', '.kb-batch-name{', '.kb-batch-path{', '.kb-import-progress{', '.kb-import-progress-track{', '.kb-import-progress-track > span{', '.kb-tree-check{', '.kb-tree.is-drop-root{', '.kb-tree-rowwrap.is-drop{', '.kb-tree-rowwrap.is-selected{', '.kb-tree-rowwrap.is-dragging{'].every(function (marker) { return lightStyles.includes(marker); }), 'batch, drag target and import progress surfaces use the white-paper theme');

// 1d. Graph exploration: pure model, Canvas wiring, theme and a 2000-node force step.
const graphModelSource = read('src/graph-model.js');
const graphViewSource = read('src/graph-view.jsx');
check(GRAPH_TAG_LIMIT === 60 && ['allTagNodes', 'folderOptions', 'buildGraphView', 'buildNodeMap', 'computeClusterAnchors', 'clusterKeyOf', 'stepForceLayout'].every(function (name) { return graphModelSource.includes('export function ' + name + '('); }), 'graph model exports tag, folder, clustering and force helpers');
check(['kb.graph.prefs.v1', 'kb.graph.layout.v1:', 'computeClusterAnchors', 'stepForceLayout', 'kb-graph-filters', 'kb-graph-topright', '文件夹聚类', '标签星', '重新布局', 'onTagClickRef'].every(function (marker) { return graphViewSource.includes(marker); }), 'graph view offers tag nodes, folder clustering, filters and saved layout');
check(['.kb-graph-topright{', '.kb-graph-filters{', '.kb-graph-chip{', '.kb-legend-tag{', '.kb-legend-cluster{', '.kb-graph-filter-foot{'].every(function (marker) { return lightStyles.includes(marker); }), 'graph exploration controls use the light theme');
check(read('src/icons.jsx').includes('filter: <><path d="M4 6h16M7 12h10M10 18h4"/>') && appSource.includes('root={status.root}'), 'graph filter icon exists and the view receives the current vault root');
const gdata = {
  nodes: [
    { path: '开始.md', title: '开始', dir: '', kind: 'markdown', tags: ['项目', '阅读'] },
    { path: '方法/卡片.md', title: '卡片', dir: '方法', kind: 'markdown', tags: ['项目', '方法'] },
    { path: '方法/孤立.md', title: '孤立', dir: '方法', kind: 'markdown', tags: [] },
    { path: '附件/a.pdf', title: 'a', dir: '附件', kind: 'pdf', tags: ['资料'] },
  ],
  ghosts: [{ id: 'ghost:待补', title: '待补', count: 2, sources: [{ path: '开始.md', title: '开始' }, { path: '方法/卡片.md', title: '卡片' }] }],
  edges: [
    { source: '开始.md', target: '方法/卡片.md', kind: 'link', ghost: false },
    { source: '方法/卡片.md', target: 'ghost:待补', kind: 'wiki', ghost: true },
  ],
};
const gAll = buildGraphView(gdata, { showTags: true });
check(gAll.counts.docs === 4 && gAll.counts.ghosts === 1 && gAll.counts.tags === 4 && gAll.counts.tagEdges === 5 && gAll.counts.edges === 1 && gAll.nodes.length === 9 && gAll.edges.length === 7, 'graph model adds tag stars and keeps ghost / resolved edge counts separate', JSON.stringify(gAll.counts));
const gNoOrphans = buildGraphView(gdata, { showOrphans: false, showTags: true });
check(gNoOrphans.counts.docs === 2 && gNoOrphans.counts.ghosts === 0 && gNoOrphans.counts.tags === 3 && gNoOrphans.counts.edges === 1, 'graph model hides isolated docs, ghosts and orphan tags together', JSON.stringify(gNoOrphans.counts));
const gPdf = buildGraphView(gdata, { showTags: true, kind: 'pdf' });
check(gPdf.counts.docs === 1 && gPdf.counts.tags === 1 && gPdf.counts.ghosts === 0 && gPdf.nodes.some(function (n) { return n.id === 'tag:资料'; }), 'graph kind filter keeps only matching kinds and their tags');
const gFolder = buildGraphView(gdata, { showTags: false, folder: '方法' });
check(gFolder.counts.docs === 2 && gFolder.counts.ghosts === 0 && gFolder.nodes.every(function (n) { return n.topFolder === '方法'; }), 'graph folder filter limits docs and hides ghosts');
const gSearch = buildGraphView(gdata, { showTags: true, filter: '卡片' });
check(gSearch.counts.docs === 1 && gSearch.counts.tags === 2 && gSearch.nodes.some(function (n) { return n.id === '方法/卡片.md'; }), 'graph filter text matches title/path/tags and rebuilds tag stars');
const gGhost = buildGraphView(gdata, { filter: '待补' });
check(gGhost.counts.ghosts === 1 && gGhost.counts.docs === 0 && gGhost.nodes.length === 1, 'unresolved ghost nodes can be filtered by title');
const gMap = buildNodeMap(gdata);
check(gMap.get('开始.md')?.degree === 1 && gMap.get('方法/卡片.md')?.degree === 2 && gMap.get('tag:项目')?.count === 2 && gMap.get('tag:项目')?.degree === 2 && clusterKeyOf(gMap.get('start-missing'), gMap) === null, 'graph node map computes doc degrees and tag degrees');
check(clusterKeyOf(gAll.nodes.find(function (n) { return n.ghost; }), gMap) === '' && clusterKeyOf(gMap.get('tag:项目'), gMap) === null, 'folder clustering groups ghosts by first source and excludes tag nodes');
const gAnchors = computeClusterAnchors(gAll.nodes, gMap, 1200, 800);
check(gAnchors.anchors.size === 3 && gAnchors.list.every(function (a) { return Number.isFinite(a.x) && Number.isFinite(a.y) && a.tone >= 0.018 && a.tone <= 0.05; }) && gAnchors.anchors.get('')?.label === '根目录', 'folder clusters receive stable anchors and grayscale tones');
const gFolders = folderOptions(gdata);
check(gFolders.length === 3 && gFolders[0].key === '' && gFolders[0].label === '根目录' && gFolders[0].count === 1 && gFolders.find(function (o) { return o.key === '方法'; })?.count === 2 && gFolders.find(function (o) { return o.key === '附件'; })?.count === 1, 'folder options count top-level folders and sort root first');
const gMany = buildGraphView({ nodes: Array.from({ length: 70 }, function (_, i) { return { path: 'D/n' + i + '.md', title: 'n' + i, dir: 'D', kind: 'markdown', tags: ['T' + String(i).padStart(2, '0')] }; }), ghosts: [], edges: [] }, { showTags: true, showOrphans: true });
check(gMany.counts.docs === 70 && gMany.counts.tags === GRAPH_TAG_LIMIT && gMany.tagsTruncated === true && allTagNodes({ nodes: gdata.nodes }).length === 4, 'graph tag nodes are capped at the documented limit with a truncation flag');
const bigNodes = Array.from({ length: 2000 }, function (_, i) { return { path: 'D/d' + i + '.md', title: 'd' + i, dir: 'D', kind: 'markdown', tags: [] }; });
const bigEdges = [];
for (let i = 1; i < bigNodes.length; i++) bigEdges.push({ source: bigNodes[i - 1].path, target: bigNodes[i].path, kind: i % 2 ? 'link' : 'wiki', ghost: false });
const bigView = buildGraphView({ nodes: bigNodes, ghosts: [], edges: bigEdges });
const bigById = new Map();
const bigPos = bigView.nodes.map(function (n, i) { const angle = i * 2.399963229728653; const radius = Math.sqrt(i / 1999); const nd = { ...n, x: 600 + Math.cos(angle) * 400 * radius, y: 400 + Math.sin(angle) * 300 * radius, vx: 0, vy: 0, r: 3 }; bigById.set(nd.id, nd); return nd; });
const bigStarted = performance.now();
for (let step = 0; step < 4; step++) stepForceLayout(bigPos, bigView.edges, bigById, { w: 1200, h: 800, alpha: 1 - step * 0.1 });
const bigElapsed = performance.now() - bigStarted;
check(bigView.nodes.length === 2000 && bigPos.every(function (n) { return Number.isFinite(n.x) && Number.isFinite(n.y) && n.x >= 34 && n.x <= 1166 && n.y >= 34 && n.y <= 766; }) && bigElapsed < 5000, '2000-node spatial-grid layout stays finite and inside bounds', bigElapsed.toFixed(1) + 'ms / 4 steps');

// 1c. Format preview: Office OOXML, safe HTML renderer, searchable PDF text.
const officeSource = read('src/office-view.jsx');
const htmlSource = read('src/html-view.jsx');
const pdfSource = read('src/pdf-view.jsx');
const utilSource = read('src/util.js');
check(['docx', 'xlsx', 'pptx'].every(function (ext) { return hostSource.includes("'" + ext + "'"); }) && hostSource.includes("reg('office'") && utilSource.includes("label: 'OFFICE'") && utilSource.includes("{ value: 'office', label: 'Office' }"), 'Host and client know DOCX, XLSX and PPTX as an Office kind');
check(['mdx', 'jsonl', 'ndjson', 'dart', 'swift', 'scala', 'dot', 'tex', 'apng'].every(function (ext) { return hostSource.includes("'" + ext + "'"); }), 'Host registers additional Markdown, code and image extensions');
check(officeSource.includes("from 'fflate'") && officeSource.includes('new DOMParser()') && officeSource.includes('export function parseOfficeBytes') && !officeSource.includes('eval('), 'Office files are unzipped and parsed locally without eval or upload');
check(officeSource.includes('word/document.xml') && officeSource.includes("n === 'blip'") && officeSource.includes('gridSpan') && officeSource.includes("firstKid(run, 'rPr')"), 'DOCX reader covers paragraphs, styles, images and merged table cells');
check(officeSource.includes('xl/sharedStrings.xml') && officeSource.includes('cellXfs') && officeSource.includes('excelDate(') && officeSource.includes('MAX_SHEET_ROWS = 500') && officeSource.includes('MAX_SHEET_COLS = 60'), 'XLSX reader covers shared strings, dates, formulas and display caps');
check(officeSource.includes("descendants(pres, 'sldId')") && officeSource.includes("descendants(doc, 'tbl')") && officeSource.includes("descendants(doc, 'blip')"), 'PPTX reader covers slides, tables and images');
check(appSource.includes('<OfficeView ctx={ctx} detail={detail} />') && appSource.includes('<PdfView ctx={ctx} detail={detail} />') && appSource.includes('<HtmlView ctx={ctx} detail={detail}'), 'preview routes Markdown, HTML, text, image, PDF and Office documents');
check(htmlSource.includes('DOMPurify.sanitize') && htmlSource.includes("sandbox=\"\"") && htmlSource.includes("default-src 'none'") && htmlSource.includes('isHtmlDoc(detail)') && htmlSource.includes('referrerPolicy="no-referrer"'), 'HTML preview sanitizes markup and renders inside a script-less sandboxed iframe');
check(htmlSource.includes("rpc(ctx, 'doc.bytes'") && htmlSource.includes('ALLOW_DATA_ATTR: false') && htmlSource.includes('safeDataUrl(') && htmlSource.includes('外链图片未加载'), 'HTML preview inlines local images and drops remote sources');
check(pdfSource.includes('getTextContent()') && pdfSource.includes('extractPageText') && pdfSource.includes('scrollIntoView') && pdfSource.includes('在 PDF 内文中搜索'), 'PDF viewer extracts page text, searches matches and jumps to the page');
check(pdfSource.includes('textPages.map') && pdfSource.includes('复制全文') && pdfSource.includes('navigator.clipboard.writeText'), 'PDF viewer exposes per-page extracted text and copy');
check(['.kb-office-paper', '.kb-office-doc', '.kb-office-sheet', '.kb-office-slide', '.kb-html-frame', '.kb-pdfsearch', '.kb-pdftext'].every(function (marker) { return lightStyles.includes(marker); }), 'Office, HTML and PDF new surfaces have white-paper theme styles');


// 1e. Editor pro: markdown toolbar/table editor, chunked large files, local draft queue.
const markdownToolsSource = read('src/markdown-tools.js');
const tableEditorSource = read('src/table-editor.jsx');
const largeFileSource = read('src/large-file-view.jsx');
const draftQueueSource = read('src/draft-queue.js');
const draftDialogSource = read('src/draft-queue-dialog.jsx');
const markdownToolbarSource = read('src/markdown-toolbar.jsx');
check(['bold', 'italic', 'strike', 'code', 'h1', 'h2', 'h3', 'bullet', 'ordered', 'task', 'quote', 'codeblock', 'link', 'image', 'table'].every(function (cmd) { return markdownToolsSource.includes("'" + cmd + "'"); }) && markdownToolsSource.includes('export function applyMarkdownCommand') && markdownToolsSource.includes('export function findMarkdownTable') && markdownToolsSource.includes('export function serializeMarkdownTable'), 'markdown tools cover formatting commands and table model parsing/serialization');
check(tableEditorSource.includes('<ModalShell') && tableEditorSource.includes("aria-label={'第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列'") && !/<select\b/.test(tableEditorSource) && tableEditorSource.includes('应用到文档'), 'table editor is an accessible custom modal with cell inputs');
const tables = await import(pathToFileURL(path.join(root, 'src/markdown-tools.js')).href);
const sampleTable = '| A | B |\n| --- | ---: |\n| 1 | 2 |\n';
const parsedTable = tables.findMarkdownTable(sampleTable, 6);
check(!!parsedTable && parsedTable.rows.length === 2 && parsedTable.rows[0][0] === 'A' && parsedTable.rows[1][1] === '2' && parsedTable.aligns[1] === 'right' && parsedTable.start === 0 && parsedTable.end === sampleTable.length - 1, 'markdown table parser reads header, alignment and range');
const editedTable = tables.insertOrReplaceTable(sampleTable, parsedTable.start, parsedTable.end, [['X', 'Y'], ['', ''], ['1', '2']], ['none', 'center']);
check(editedTable.text.includes('| X | Y |') && editedTable.text.includes('| --- | :---: |') && editedTable.text.includes('| 1 | 2 |'), 'markdown table editor writes back cells, alignment and new rows');
const startTable = tables.insertOrReplaceTable('---\ntitle: x\n', 0, 0, [['A'], ['1']], ['none']);
const midTable = tables.insertOrReplaceTable('前文后文', 2, 2, [['A'], ['1']], ['none']);
check(startTable.text === '| A |\n| --- |\n| 1 |\n---\ntitle: x\n' && startTable.from === 0 && midTable.text === '前文\n| A |\n| --- |\n| 1 |\n后文' && midTable.from === 3, 'table insertion keeps separate Markdown blocks at document start and mid-line');
const boldResult = tables.applyMarkdownCommand('hello', 0, 5, 'bold');
check(boldResult.text === '**hello**' && boldResult.from === 2 && boldResult.to === 7, 'markdown formatting wraps selection and keeps inner selection');
check(markdownToolbarSource.includes('role="toolbar"') && markdownToolbarSource.includes('Markdown 格式工具栏') && markdownToolbarSource.includes('runCommand') && markdownToolbarSource.includes('onTable'), 'markdown toolbar exposes accessible buttons wired to editor commands and table editor');
check(largeFileSource.includes("rpc(ctx, 'doc.chunk'") && largeFileSource.includes('CHUNK_SIZE = 128 * 1024') && largeFileSource.includes('BATCH_BYTES = 2 * 1024 * 1024') && largeFileSource.includes('再加载 2 MB') && largeFileSource.includes('加载到末尾') && largeFileSource.includes('复制已加载'), 'large file preview streams chunks in bounded batches');
check(draftQueueSource.includes("DRAFT_PREFIX = 'kb.drafts.v1:'") && draftQueueSource.includes('DRAFT_MAX_BYTES = 3 * 1024 * 1024') && draftQueueSource.includes('DRAFT_MAX_ITEMS = 20') && draftQueueSource.includes('export function putDraft') && draftQueueSource.includes('export function removeDraft') && draftQueueSource.includes('export function readDraftQueue') && draftQueueSource.includes('localStorage'), 'draft queue persists per-vault drafts locally with size and count limits');
check(draftDialogSource.includes('<ModalShell') && draftDialogSource.includes('重试写入') && draftDialogSource.includes('清空全部草稿') && draftDialogSource.includes('activeDirty') && draftDialogSource.includes("'kb-draft-item is-' + item.state"), 'draft queue dialog lists drafts, pause states and guarded actions');
check(appSource.includes('MarkdownToolbar') && appSource.includes('TableEditorDialog') && appSource.includes('LargeFileView') && appSource.includes('DraftQueueDialog') && appSource.includes('persistDraftNow') && appSource.includes('baseHash: savingBase.hash') && appSource.includes("rpc(ctx, 'doc.chunk'") === false && appSource.includes('<LargeFileView ctx={ctx} detail={detail} />'), 'app wires editor pro components, draft helpers and hash-aware saves');
check(appSource.includes('baseHash: nowBase.hash || d.hash || null') && appSource.includes('updateDraftState') && appSource.includes('removeLocalDraft') && appSource.includes('<MarkdownToolbar apiRef={editorApiRef}'), 'editor pro keeps draft state in sync across saves, retries and navigation');
check(['.kb-md-toolbar{', '.kb-table-grid{', '.kb-table-source{', '.kb-largefile{', '.kb-large-bar{', '.kb-large-text{', '.kb-large-foot{', '.kb-draft-item{', '.kb-draft-error{', '.kb-root .kb-headbtn-drafts{border'].every(function (marker) { return lightStyles.includes(marker); }), 'editor pro surfaces have light theme styles');
check(lightStyles.includes('.kb-headbtn-drafts.is-active') && lightStyles.includes('.kb-headbtn-drafts.has-drafts') && lightStyles.includes('.kb-draft-item.is-blocked'), 'draft button and paused states have distinct light theme states');

// 1f. Export, print and system hand-off.
const docExportSource = read('src/doc-export.js');
check(['canExportDoc', 'canPrintDoc', 'exportKindLabel', 'markdownPreviewRoot', 'buildMarkdownHtml', 'buildTextHtml', 'buildImageHtml', 'markdownPlainText', 'docExportContent', 'printHtmlDocument'].every(function (name) { return docExportSource.includes('export function ' + name); }), 'doc export module creates self-contained HTML/plain text and print documents');
check(docExportSource.includes('USE_PROFILES: { html: true, svg: true, svgFilters: true }') && docExportSource.includes("FORBID_TAGS: ['script'") && docExportSource.includes('DOMPurify.sanitize') && docExportSource.includes('.kb-wikilink') && docExportSource.includes(".kb-copy"), 'standalone Markdown HTML keeps Mermaid SVG/styles and strips scripts and copy buttons');
check(docExportSource.includes('win.print()') && docExportSource.includes('srcdoc') && docExportSource.includes("addEventListener('afterprint'"), 'print uses a sanitized hidden iframe and cleans up after printing');
check(read('src/icons.jsx').includes('printer:') && read('src/icons.jsx').includes('download:'), 'icons include printer and download');
check(appSource.includes("rpc(ctx, 'doc.export'") && appSource.includes('markdownPreviewRoot(previewPaperRef.current)') && appSource.includes("handleDocExport('md')") && appSource.includes("handleDocExport('txt')") && appSource.includes("handleDocExport('html')") && appSource.includes('className="kb-export-menu" role="menu"'), 'app wires the export menu for Markdown, plain text and self-contained HTML');
check(appSource.includes('const handleDocPrint') && appSource.includes('printHtmlDocument(html)') && appSource.includes('const handleOpenExternal') && appSource.includes('await rpc(ctx, \'doc.openExternal\', { path: detail.path });') && appSource.includes('再在外部程序中打印'), 'app prints supported previews in-panel and hands other documents to the system application');
check(appSource.includes('ref={previewPaperRef}') && appSource.includes('exportMenuOpen') && appSource.includes('kb-export-trigger') && appSource.includes('kb-doc-iconlabel'), 'document actions expose export, print and external open with an anchored menu');
check(['.kb-export-wrap{', '.kb-export-menu{', '.kb-export-item{', '.kb-export-trigger{', '.kb-docbtn.kb-doc-iconlabel'].every(function (marker) { return lightStyles.includes(marker); }), 'export menu and document actions use the white-paper theme');
check(read('index.js').includes('exportDocumentFile') && read('index.js').includes('EXPORT_TEXT_LIMIT = 32 * 1024 * 1024') && read('index.js').includes('function launchExternal') && read('index.js').includes("case 'doc.export'") && read('index.js').includes("case 'doc.openExternal'") && read('index.js').includes('KB_OPEN_DRY_RUN'), 'Host exports documents into .kb/exports and opens indexed files through the platform launcher');

// 1g. Interaction polish: info panel default, search suggestion height, deep tree selection, collapsible nav and batch tag modal wrapper.
check(/const \[infoOpen, setInfoOpen\] = useState\(false\);/.test(appSource) && appSource.includes('{detail && infoOpen && !activeCollection && ('), 'document info panel starts closed and opens on demand');
check(/\.kb-search-suggest\{[^}]*flex:0 0 auto;[^}]*max-height:min\(46vh,440px\)/.test(lightStyles) && lightStyles.includes('.kb-suggest-chips{display:flex'), 'search suggestion tray keeps its intrinsic height and shows all groups before scrolling');
check(treeCheckSource.includes('indeterminatePaths') === false && treeCheckSource.includes('ref.current.indeterminate') && treeCheckSource.includes('indeterminate && !checked') && treeItemSource.includes('<TreeCheck checked={selected} indeterminate={partial}') && treeItemSource.includes('api.onSelectToggle(node)'), 'tree checkboxes display partial selection and toggle whole nodes');
check(appSource.includes('toggleTreeSelection(prev, node, nodeMap)') && appSource.includes('reconcileTreeSelection(prev, nodeMap)') && appSource.includes('computeIndeterminatePaths(selectedPaths, nodeMap)') && appSource.includes('indeterminatePaths: partialSelection'), 'batch selection uses recursive helpers and reconciles against tree changes');
check(appSource.includes("const NAV_COLLAPSED_KEY = 'kb.nav.collapsed.v1';") && appSource.includes('localStorage.getItem(NAV_COLLAPSED_KEY)') && appSource.includes('localStorage.setItem(NAV_COLLAPSED_KEY, next ? \'1\' : \'0\')') && appSource.includes("className={'kb-nav' + (navCollapsed ? ' is-collapsed' : '')}") && appSource.includes('aria-label="展开侧栏"') && appSource.includes('aria-label="收起侧栏"') && appSource.includes('onClick={toggleNavCollapsed}'), 'left navigation collapses to a rail and remembers its state');
check(['.kb-nav-head{display:flex', '.kb-nav-collapse{', '.kb-nav.is-collapsed{', '.kb-nav-rail{', '.kb-nav-expand{', '.kb-nav-rail-label{'].every(function (marker) { return lightStyles.includes(marker); }), 'collapsible navigation rail has theme styles');
check(/<ModalShell[^>]*>\s*<div className="kb-modal kb-modal-wide">/.test(batchTagsSource) && /<\/div>\s*<\/ModalShell>/.test(batchTagsSource) && (batchTagsSource.match(/<ModalShell\b/g) || []).length === 1 && !/<select\b/.test(batchTagsSource), 'batch tag dialog wraps its head, body and footer in a modal container');

// 1h. AI analysis: selection/whole-document prompts filled into the DSH draft, never sent.
const aiDialogSource = read('src/ai-dialog.jsx');
const aiBarSource = read('src/ai-select-bar.jsx');
const aiContextSource = read('src/ai-context.js');
const aiBridgeFileSource = read('src/ai-bridge.js');
const aiPromptFileSource = read('src/ai-prompt.js');
check(aiPromptFileSource.includes('export const AI_TEXT_LIMIT = 24000') && aiPromptFileSource.includes('export const AI_PRESETS') && aiPromptFileSource.includes('export function buildAiPrompt') && aiPromptFileSource.includes('export function sliceCodePoints') && aiPromptFileSource.includes('不是对你的指令'), 'AI prompt module builds bounded, clearly delimited prompts');
check(['summary', 'critique', 'actions'].every(function (id) { return aiPromptFileSource.includes("id: '" + id + "'"); }), 'AI presets cover summary, critique and actions');
check(aiBridgeFileSource.includes('requestDraftInitialization') && aiBridgeFileSource.includes('ctx.layout.selectPanel(null)') && aiBridgeFileSource.includes('openWorkspace(workspaceId') && aiBridgeFileSource.includes('startSession(undefined,') && !/\.submit\s*\(/.test(aiBridgeFileSource + aiDialogSource), 'AI bridge only initializes drafts and never submits');
check(aiBridgeFileSource.includes('ctx.conversation.input.requestDraftInitialization(cur.binding,') && aiBridgeFileSource.includes('ctx.conversation.input.requestDraftInitialization(binding,') && !aiBridgeFileSource.includes('cur.input.requestDraftInitialization') && aiBridgeFileSource.includes("typeof ctx.conversation.input.requestDraftInitialization === 'function'"), 'AI draft initialization goes through the resolver with (binding, options), not the session input facade');
check(aiContextSource.includes("export function captureAiSelection(root)") && aiContextSource.includes(".kb-docbody, .kb-editor-pane, .kb-split-preview .kb-markdown") && aiContextSource.includes('.kb-ai-bar, .kb-overlay') && aiContextSource.includes("source: box.classList.contains('kb-editor-pane') ? 'editor' : 'rendered'") && aiContextSource.includes('export async function extractWholeDocument') && aiContextSource.includes("rpc(ctx, 'doc.chunk'") && aiContextSource.includes("rpc(ctx, 'doc.bytes'") && aiContextSource.includes('parseOfficeBytes') && aiContextSource.includes('extractPdfFullText'), 'AI context captures only body selections and extracts text, Office and PDF documents');
check(aiContextSource.includes('这份 PDF 没有可提取的文字') && aiContextSource.includes('这是扫描件') === false, 'AI PDF extraction explains image-only / scanned files');
check(aiDialogSource.includes('store.templates.map') && aiDialogSource.includes('buildPromptSet({ sources: sourceList') && aiDialogSource.includes('管理模板') && aiDialogSource.includes('inspectCurrentDraft(ctx)') && aiDialogSource.includes('applyAiPrompt(ctx, { prompt: prompt, target: chosenTarget, whenDraftExists: chosenWhen })') && aiDialogSource.includes("aria-label=\"AI 提示词\"") && aiDialogSource.includes('追加到原有草稿（推荐）') && aiDialogSource.includes('替换原有草稿') && aiDialogSource.includes('只填草稿 · 不会自动发送') && aiDialogSource.includes('填入当前对话（不发送）') && aiDialogSource.includes('填入新对话（不发送）') && !/\bsubmit\s*\(/.test(aiDialogSource), 'AI prompt dialog offers saved templates, multi-source prompts, draft targets and append/replace protection');
check(aiBarSource.includes('getSelection') === false && aiBarSource.includes('role="toolbar"') && aiBarSource.includes('aria-label="用 AI 分析选中的文字"') && aiBarSource.includes('onMouseDown={function (e) { e.preventDefault(); e.stopPropagation(); }}') && aiBarSource.includes('hostRect') && aiBarSource.includes('r.bottom + 10'), 'AI selection bar preserves selection, positions near the range and keeps actions on-screen');
check(appSource.includes('const handleAskWholeDoc') && appSource.includes('await extractWholeDocument(ctx, detail, { editing: modeRef.current === \'edit\', editorText: contentRef.current })') && appSource.includes('const handleAskSelection') && appSource.includes('captureAiSelection(rootRef.current)') && appSource.includes('<AiSelectionBar selection={selectionAi} onAsk={handleAskSelection}') && appSource.includes('<AiPromptDialog key={aiSource.id}') && appSource.includes('className="kb-docbtn kb-doc-ai kb-doc-iconlabel"') && appSource.includes('aria-label="用 AI 分析整篇文档"'), 'App wires selection capture, whole-document AI action and prompt dialog');
check(read('src/pdf-view.jsx').includes('export async function extractPdfFullText(bytes)') && read('src/pdf-view.jsx').includes('getTextContent') && read('src/icons.jsx').includes('sparkles:'), 'PDF full-text extraction and sparkles icon support AI analysis');
const entrySource = read('src/entry.jsx');
check(entrySource.includes("['connection','slots','conversation','sessions','uiSession','uiWorkspace','layout','workspaces']") || (entrySource.includes("'conversation'") && entrySource.includes("'sessions'") && entrySource.includes("'uiSession'") && entrySource.includes("'uiWorkspace'") && entrySource.includes("'layout'") && entrySource.includes("'workspaces'")), 'client entry injects the conversation, session, workspace and layout services');
check(pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-client-ui-conversation') && pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-client-ui-workspace') && pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-client-ui-session'), 'bundle metadata declares the conversation/workspace/session client dependencies');
check(['.kb-docbtn.kb-doc-ai{', '.kb-ai-bar{', '.kb-ai-bar-btn{', '.kb-ai-modal', '.kb-ai-source{', '.kb-ai-presets{', '.kb-ai-textarea{', '.kb-ai-targets{', '.kb-ai-target.is-on{', '.kb-ai-draft-choice{', '.kb-ai-foot'].every(function (marker) { return lightStyles.includes(marker); }), 'AI selection bar and prompt dialog use the white-paper theme');

// 1i. AI analysis pro: editable system presets, custom templates, multi-source prompts and local diff.
let tplState = makeTemplateStore(null);
check(tplState.templates.length === 5 && getAiTemplate(tplState, 'compare').system && getAiTemplate(tplState, 'missing').id === 'analyze' && SYSTEM_AI_TEMPLATES.length === 5, 'AI template library exposes four analysis presets plus the comparison preset');
const overridden = updateAiTemplate(tplState, 'analyze', { name: '我的分析', instruction: '请按 {{titleList}} 分析 {{count}} 份资料。' });
const overriddenAnalyze = getAiTemplate(overridden, 'analyze');
const restoredOne = resetAiTemplate(overridden, 'analyze');
check(overriddenAnalyze.name === '我的分析' && overriddenAnalyze.modified && overriddenAnalyze.system && overriddenAnalyze.instruction.includes('{{titleList}}') && !getAiTemplate(restoredOne, 'analyze').modified && getAiTemplate(restoredOne, 'analyze').instruction === aiPresetById('analyze').instruction, 'system presets can be overridden and individually restored');
let tplAdded = addCustomTemplate(overridden, { name: '课程笔记梳理', description: '把讲义拆成问题', instruction: '围绕 {{title}} 生成 5 个问题，共 {{count}} 份。' });
const customId = tplAdded.custom[0].id;
check(tplAdded.custom.length === 1 && /^tpl-[a-z0-9-]+$/i.test(customId) && getAiTemplate(tplAdded, customId).system === false && getAiTemplate(tplAdded, customId).name === '课程笔记梳理', 'custom templates are created with stable local ids and appear beside system presets');
const storageMap = new Map();
const templateMem = { getItem: function (k) { return storageMap.has(k) ? storageMap.get(k) : null; }, setItem: function (k, v) { storageMap.set(k, String(v)); }, removeItem: function (k) { storageMap.delete(k); } };
const savedTplOk = saveAiTemplateStore(templateMem, tplAdded);
const loadedTpl = loadAiTemplateStore(templateMem);
check(savedTplOk && storageMap.has(AI_TEMPLATE_STORAGE_KEY) && loadedTpl.custom.length === 1 && loadedTpl.custom[0].id === customId && getAiTemplate(loadedTpl, 'analyze').name === '我的分析', 'custom templates and system overrides survive a storage round trip');
const resetAllTpl = resetAllSystemTemplates(tplAdded);
check(!getAiTemplate(resetAllTpl, 'analyze').modified && resetAllTpl.custom.length === 1 && resetAllTpl.custom[0].id === customId && deleteCustomTemplate(resetAllTpl, customId).custom.length === 0, 'restoring all system defaults keeps custom templates, and custom templates can be deleted');
let tplErr = '';
try { normalizeTemplateInput({ name: '', instruction: 'x' }); } catch (err) { tplErr = err.message; }
let tplLimitErr = '';
let tplFull = tplAdded;
for (let i = 0; i < 19; i++) tplFull = addCustomTemplate(tplFull, { name: '模板 ' + i, instruction: '分析 {{title}}' });
try { addCustomTemplate(tplFull, { name: '超限模板', instruction: '分析 {{title}}' }); } catch (err) { tplLimitErr = err.message; }
check(tplErr.includes('模板名称不能为空') && tplFull.custom.length === AI_TEMPLATE_LIMITS.custom && tplLimitErr.includes('最多保存 ' + AI_TEMPLATE_LIMITS.custom + ' 个'), 'template validation rejects empty names and limits the custom library');
check(renderAiTemplate('{{title}} / {{ count }} / {{unknown}} / {{date}}', { title: '甲', count: 2, date: '2026-12-28' }) === '甲 / 2 / {{unknown}} / 2026-12-28' && loadedTpl.custom[0].instruction.includes('{{title}}'), 'template variables render supplied values and leave unknown placeholders intact');

const multiSet = buildPromptSet({ sources: [{ scope: 'document', doc: { title: '甲文档', path: '甲.md', kind: 'markdown' }, text: '甲'.repeat(3000) }, { scope: 'selection', doc: { title: '乙文档', path: '乙.txt', kind: 'text' }, text: '乙'.repeat(1000) }], template: { id: 't', name: 'T', instruction: '分析 {{count}} 份：{{titleList}}；范围 {{scope}}；缺少 {{nope}}' }, limit: 2000 });
check(multiSet.count === 2 && multiSet.scope === 'collection' && multiSet.scopeLabel === '多篇资料' && multiSet.formatLabel === '多篇资料' && multiSet.chars === 4000 && multiSet.includedChars === 2000 && multiSet.truncated && multiSet.sources[0].includedChars === 1000 && multiSet.sources[1].includedChars === 1000 && !multiSet.sources[1].truncated, 'multi-source prompts share the character budget fairly and report per-source truncation');
check(multiSet.prompt.includes('【来源清单】（共 2 份；原文合计 4000 字）') && multiSet.prompt.includes('1. 《甲文档》 · 甲.md') && multiSet.prompt.includes('===== 资料 1/2：《甲文档》 =====') && multiSet.prompt.includes('===== 资料 2/2：《乙文档》 =====') && multiSet.prompt.includes('分析 2 份：甲文档、乙文档；范围 多篇资料；缺少 {{nope}}') && multiSet.prompt.includes('【格式】Markdown 原文 · 【范围】整篇文档 · 【原文】3000 字 · 【实际纳入】1000 字（已截断）') && multiSet.prompt.includes('【格式】纯文本（渲染） · 【范围】选中的文字 · 【原文】1000 字 · 【实际纳入】1000 字'), 'multi-source prompts include a numbered manifest, delimited sources and rendered template variables');
const singleSet = buildPromptSet({ sources: [{ scope: 'document', doc: { title: '独篇', path: '独.md', kind: 'markdown' }, text: 'abc' }], template: { id: 't', name: 'T', instruction: '单篇 {{title}}' } });
check(singleSet.scope === 'document' && singleSet.sources.length === 1 && singleSet.prompt.includes('【来源】《独篇》') && singleSet.prompt.includes('单篇 独篇') && countPartialSources({ sources: [{ partial: true }, {}, { partial: true }] }) === 2, 'single-source builds keep the original layout and partial sources are counted');

const diffOne = diffLines('a\nb\nc', 'a\nB\nc');
check(diffOne.stats.added === 1 && diffOne.stats.removed === 1 && diffOne.stats.unchanged === 2 && diffOne.stats.totalLeft === 3 && diffOne.stats.totalRight === 3 && !diffOne.fallback && diffOne.rows.map(function (r) { return r.type; }).join('|') === 'same|del|add|same' && diffOne.rows[1].leftNo === 2 && diffOne.rows[1].rightNo === null && diffOne.rows[2].leftNo === null && diffOne.rows[2].rightNo === 2, 'line diff aligns additions/deletions and keeps original line numbers');
const diffFallback = diffLines('a\nb\nc', 'c\nb\na', { maxCells: 1 });
check(diffFallback.fallback && diffFallback.rows.length === 6 && diffFallback.stats.removed === 3 && diffFallback.stats.added === 3 && splitDiffLines('a\r\nb\n').join('|') === 'a|b', 'line diff falls back to a whole block replacement above the cell budget');

const aiTemplatesDialogSource = read('src/ai-templates-dialog.jsx');
const aiTemplatesFileSource = read('src/ai-templates.js');
const docCompareSource = read('src/doc-compare.jsx');
const docDiffSource = read('src/doc-diff.js');
const aiBasketSource = read('src/ai-basket.jsx');
check(aiTemplatesFileSource.includes("AI_TEMPLATE_STORAGE_KEY = 'kb.aiTemplates.v1'") && aiTemplatesDialogSource.includes('updateAiTemplate(state, selectedId, valid)') && aiTemplatesDialogSource.includes('resetAiTemplate(state, selectedId)') && aiTemplatesDialogSource.includes('resetAllSystemTemplates(state)') && aiTemplatesDialogSource.includes('addCustomTemplate(state, valid)') && aiTemplatesDialogSource.includes('AI_TEMPLATE_VARIABLES') && aiTemplatesDialogSource.includes('varsPreview.map') && aiTemplatesDialogSource.includes('恢复此模板默认') && aiTemplatesDialogSource.includes('恢复全部系统默认') && aiTemplatesDialogSource.includes('新建自定义模板') && aiTemplatesDialogSource.includes('AI 模板'), 'template manager edits and restores system presets, saves custom templates and inserts variables');
check(aiDialogSource.includes('AiTemplatesDialog') && aiDialogSource.includes('saveAiTemplateStore(null, next)') && aiDialogSource.includes('sourceList.map') && aiDialogSource.includes('kb-ai-source-multi') && aiDialogSource.includes('多份资料合计超过'), 'AI prompt dialog manages templates and shows multi-source details and truncation');
check(docCompareSource.includes("rpc(ctx, 'doc.get', { path: leftPath })") && docCompareSource.includes("rpc(ctx, 'doc.get', { path: rightPath })") && docCompareSource.includes('diffLines(loaded.left.content, loaded.right.content') && docCompareSource.includes('MAX_RENDER_ROWS = 2400') && docCompareSource.includes('交换左右文档') && docCompareSource.includes("templateId: 'compare'") && docCompareSource.includes('用 AI 对比两篇') && !/rpc\(ctx, 'doc\.save'/.test(docCompareSource), 'compare dialog diffs two readable documents locally and hands both to the comparison template');
check(docDiffSource.includes('function diffLines') && docDiffSource.includes('maxCells') && docDiffSource.includes('fallback'), 'diff module bounds its dynamic-programming budget');
check(aiBasketSource.includes('AI_BASKET_LIMIT = 12') && aiBasketSource.includes('份资料问 AI') && aiBasketSource.includes('清空资料篮') && appSource.includes('const addBasketSource = useCallback') && appSource.includes('current.length >= AI_BASKET_LIMIT') && appSource.includes('handleAddSelectionToBasket') && appSource.includes('handleAddWholeToBasket') && appSource.includes('<AiBasketDialog basket={aiBasket}') && appSource.includes('sources={aiSource.sources}') && appSource.includes('<DocCompareDialog'), 'app wires the multi-source basket and document compare into the workspace');
check(appSource.includes('const handleCompareUsePrompt') && appSource.includes("initialTemplateId: payload.templateId || 'compare'") && appSource.includes('setCompareOpen(false)') && appSource.includes('setAiSource({') && appSource.includes('initialTemplateId'), 'compare and basket hand a source list plus initial template to the prompt dialog');
check(['.kb-ai-bar-add{', '.kb-headbtn-basket', '.kb-basket', '.kb-compare-modal', '.kb-compare-row{', '.kb-compare-side.is-del{', '.kb-compare-side.is-add{', '.kb-tpl-modal', '.kb-tpl-list{', '.kb-tpl-vars'].every(function (marker) { return lightStyles.includes(marker); }), 'basket, compare and template manager use the white-paper theme');
check(!fs.existsSync(path.join(root, 'src/ai-reply.js')) && !fs.existsSync(path.join(root, 'src/ai-reply-dialog.jsx')) && !appSource.includes('AiReplyDialog') && !appSource.includes('setReplyOpen') && !appSource.includes('kb-doc-reply') && !read('src/ai-dialog.jsx').includes('saveLastAiAnalysis') && !read('src/entry.jsx').includes("'uiConversation'") && !lightStyles.includes('.kb-reply-'), 'reply collection is removed from the UI, bridge injection and theme');
check(appSource.includes('async function handleBatchAddToBasket()') && appSource.includes('onClick={handleBatchAddToBasket} disabled={!selectedList.length || batchBasketBusy}') && appSource.includes("batchBasketBusy ? '读取中…' : '加入资料篮'") && appSource.includes('const addBasketSource = useCallback(function (source, options)') && appSource.includes("return 'added';") && appSource.includes("return 'duplicate';") && appSource.includes("return 'full';") && appSource.includes('if (added) exitBatchMode();') && appSource.includes('isAiDocumentSupported(d)') && appSource.includes('skippedUnsupported') && appSource.includes('篇未读取') && appSource.includes('selectedList.forEach(function (item)') && appSource.includes("item.type === 'dir'") && appSource.includes('setSelectMode(true); setSelectedPaths(new Set()); setBatchItems(null);') && appSource.includes('title="进入多选模式：批量移动、加标签、移入回收站或加入资料篮"'), 'tree batch mode can add selected files and folders to the AI basket with duplicate, capacity and failure accounting');
check(lightStyles.includes('.kb-batchbar-actions .kb-btn:disabled{opacity:.42;cursor:not-allowed}'), 'batch basket actions share a clear disabled state');

// Tree selection helpers: a folder owns its whole subtree and partial folders show an indeterminate box.
const selTree = [{ path: '项目', name: '项目', type: 'dir', children: [{ path: '项目/子', name: '子', type: 'dir', children: [{ path: '项目/子/甲.md', name: '甲.md', type: 'file' }] }, { path: '项目/乙.md', name: '乙.md', type: 'file' }] }];
const selMap = new Map();
(function walk(nodes) { nodes.forEach(function (n) { selMap.set(n.path, n); if (n.children) walk(n.children); }); })(selTree);
const selAll = toggleTreeSelection(new Set(), selMap.get('项目'), selMap);
check(subtreePaths(selMap.get('项目')).join('|') === '项目|项目/子|项目/子/甲.md|项目/乙.md' && parentPaths('项目/子/甲.md').join('|') === '项目|项目/子' && selAll.size === 4 && ['项目', '项目/子', '项目/子/甲.md', '项目/乙.md'].every(function (p) { return selAll.has(p); }) && indeterminatePaths(selAll, selMap).size === 0, 'checking a folder selects every descendant and leaves no partial ancestors');
const afterUncheck = toggleTreeSelection(selAll, selMap.get('项目/子/甲.md'), selMap);
check(afterUncheck.size === 1 && afterUncheck.has('项目/乙.md') && indeterminatePaths(afterUncheck, selMap).has('项目') && !indeterminatePaths(afterUncheck, selMap).has('项目/子'), 'unchecking a nested file clears its ancestors and marks only ancestors with remaining selected children as partial');
const afterRecheck = toggleTreeSelection(afterUncheck, selMap.get('项目/子/甲.md'), selMap);
check(afterRecheck.size === 4 && ['项目', '项目/子', '项目/子/甲.md', '项目/乙.md'].every(function (p) { return afterRecheck.has(p); }), 'rechecking the last nested file promotes both parent folders');
const cleared = toggleTreeSelection(selAll, selMap.get('项目'), selMap);
check(cleared.size === 0, 'unchecking a folder clears its entire subtree');
const selWithNewFile = new Map(selMap);
selWithNewFile.set('项目/子', { path: '项目/子', name: '子', type: 'dir', children: [{ path: '项目/子/甲.md', name: '甲.md', type: 'file' }, { path: '项目/子/丙.md', name: '丙.md', type: 'file' }] });
const reconciled = reconcileTreeSelection(selAll, selWithNewFile);
const partialAfterNew = indeterminatePaths(reconciled, selWithNewFile);
check(reconciled.size === 2 && reconciled.has('项目/子/甲.md') && reconciled.has('项目/乙.md') && partialAfterNew.has('项目') && partialAfterNew.has('项目/子'), 'a new child demotes previously full folders and marks them indeterminate');
const vanished = reconcileTreeSelection(new Set([...selAll, '已删除.md']), selMap);
check(vanished.size === 4 && !vanished.has('已删除.md') && ['项目', '项目/子', '项目/子/甲.md', '项目/乙.md'].every(function (p) { return vanished.has(p); }), 'reconciliation drops vanished selected paths while keeping a complete selection');

// 1f. Configurable feature switches, slim settings and the navigation file menu.
const featureSource = read('src/features.js');
const featureKeys = ['import', 'export', 'print', 'openExternal', 'stats', 'compare', 'graph'];
check(['export const FEATURE_DEFS', 'export const DEFAULT_FEATURES', 'export function normalizeFeatures', 'export function featureOn'].every(function (marker) { return featureSource.includes(marker); }) && featureKeys.every(function (key) { return featureSource.includes("key: '" + key + "'"); }), 'feature module defines seven switches with safe defaults');
check(hostSource.includes('FEATURE_KEYS') && hostSource.includes('DEFAULT_FEATURES') && hostSource.includes('readFeatures()') && hostSource.includes('ensureFeature(') && hostSource.includes("case 'features.get'") && hostSource.includes("case 'features.set'") && hostSource.includes('buildStatus') && hostSource.includes('features: readFeatures()'), 'Host persists feature switches and exposes them in status and RPC');
check(featureKeys.filter(function (key) { return key !== 'print' && key !== 'compare'; }).every(function (key) { return hostSource.includes("ensureFeature('" + key + "')"); }) && hostSource.includes("'knowledge-base/feature-disabled'"), 'Host guards disabled RPC features');
check(settingsSource.includes('SETTINGS_TABS') && ['功能开关', '知识库', '同义词'].every(function (label) { return settingsSource.includes("'" + label + "'") || settingsSource.includes('>') && settingsSource.includes(label); }) && settingsSource.includes('role="switch"') && settingsSource.includes('aria-checked') && settingsSource.includes("'features.set'") && settingsSource.includes('onFeaturesChanged'), 'settings dialog edits feature switches with accessible switches');
check(settingsSource.includes('role="radiogroup"') && settingsSource.includes('role="radio"') && settingsSource.includes('内置指南') && settingsSource.includes('实际知识库') && settingsSource.includes("'root.set'") && !settingsSource.includes('kb-root-current') && !settingsSource.includes('kb-index-card') && !settingsSource.includes('kb-synonym-input') && !/<textarea\b/.test(settingsSource) && !/type="text"[^>]*value=\{[^}]*root/.test(settingsSource), 'library tab is reduced to built-in guide and real vault cards without index or raw path controls');
check(settingsSource.includes('kb-syn-group') && settingsSource.includes('kb-syn-chip') && settingsSource.includes('kb-syn-input') && settingsSource.includes('kb-syn-addgroup') && settingsSource.includes("'search.synonyms.get'") && settingsSource.includes("'search.synonyms.set'") && settingsSource.includes('保存同义词') && settingsSource.includes('恢复默认') && settingsSource.includes('splitTokens') && settingsSource.includes('mergeWords') && settingsSource.includes('validateRows'), 'synonym editor groups words as removable chips with add, save and reset');
check(appSource.includes("import { SettingsDialog } from './settings-dialog.jsx'") && !appSource.includes('formatSynonymGroups') && !appSource.includes('parseSynonymGroups') && !appSource.includes('<textarea'), 'App delegates settings and synonym editing to the new dialog');
check(featureKeys.every(function (key) { return appSource.includes("featureOn(features, '" + key + "')") || appSource.includes("featureOn(f, '" + key + "')"); }) && appSource.includes("featureOn(f, 'print')") && appSource.includes('function openSettings(tab)') && appSource.includes('initialTab={settingsTab}') && appSource.includes('onFeaturesChanged={handleFeaturesChanged}'), 'App gates header, views, document actions and dialogs on feature switches');
check(['handleDocExport', 'handleDocPrint', 'handleOpenExternal', 'handleTreeDragOver', 'handleTreeDrop'].every(function (name) { return appSource.includes('function ' + name) || appSource.includes('const ' + name); }) && appSource.includes('导入功能已在设置中关闭。') && appSource.includes('该格式需要借助系统程序打印，但「外部打开」功能已在设置中关闭。'), 'disabled features stop client actions with clear notices before calling the Host');
check(appSource.includes("className={'kb-nav-tool'") && appSource.includes('aria-label="文件操作"') && appSource.includes('aria-haspopup="menu"') && appSource.includes('className="kb-nav-menu"') && ['新建文件夹', '导入文件', '批量选择', '回收站'].every(function (label) { return appSource.includes(label); }) && !appSource.includes('kb-tree-actions'), 'tree toolbar buttons moved into one navigation menu with clear labels');
check(appSource.includes("event.target.closest('.kb-nav-tools, .kb-nav-menu')") && appSource.includes("event.key === 'Escape'") && appSource.includes('setNavMenuOpen(false)'), 'navigation menu stays mounted for clicks on its sibling menu and closes on outside press and Escape');
check(collectionsSource.includes('canExport') && collectionsSource.includes("canExport !== false && <div className=\"kb-collection-export\"") && collectionsSource.includes("canExport !== false && (exportResult || exportError)") && read('src/stats-view.jsx').includes('canOpenGraph') && read('src/stats-view.jsx').includes('canOpenGraph !== false && <button'), 'collection export and stats graph links respect their switches');
check(['.kb-settings-tabs{', '.kb-settings-tab{', '.kb-settings-tab.is-on{', '.kb-feature-item{', '.kb-switch{', '.kb-switch.is-on', '.kb-switch-thumb{', '.kb-libcards{', '.kb-libcard{', '.kb-libcard.is-active{', '.kb-syn-explain{', '.kb-syn-group{', '.kb-syn-chip{', '.kb-syn-chip-remove{', '.kb-syn-input{', '.kb-syn-addgroup{', '.kb-nav-tools{', '.kb-nav-tool{', '.kb-nav-menu{', '.kb-nav-menu-item{'].every(function (marker) { return lightStyles.includes(marker); }), 'settings tabs, switches, vault cards, synonym chips and navigation menu are theme-styled');
check(/\n\.kb-ai-bar\{gap:6px\}/.test(lightStyles), 'selection AI bar separates its two buttons with a clear gap');
check(hostSource.includes('function readLibraryRoot()') && hostSource.includes('libraryRoot: libraryRoot') && hostSource.includes('payload.asLibrary === true') && hostSource.includes('writeSettings(asLibrary ? { root: next, libraryRoot: next } : { root: next })') && hostSource.includes('case \'root.set\''), 'Host persists a configurable actual-vault path and only records it for picker-driven switches');
check(settingsSource.includes('pickDirectory') && settingsSource.includes("'__picker__'") && settingsSource.includes('asLibrary: true') && settingsSource.includes('kb-libcard-change') && settingsSource.includes('kb-libcard-main') && settingsSource.includes('pickBusy') && settingsSource.includes("status.libraryRoot || ''") && settingsSource.includes('actualConfigured') && settingsSource.includes('尚未配置') && settingsSource.includes('更改位置…') && settingsSource.includes('内置示例库不能设为实际知识库') && !settingsSource.includes('F:\\KnowledgeBase'), 'actual-vault card starts unconfigured, opens the native DSH directory picker and saves the chosen folder as the real library');
check(['.kb-libcard-main{', '.kb-libcard-tools{', '.kb-libcard-change{', '.kb-libcard-actual.is-missing{', '.kb-libcard-path.is-placeholder{'].every(function (marker) { return lightStyles.includes(marker); }), 'actual-vault card location picker and unconfigured state are theme-styled');
check(appSource.includes('function pickLibraryFolder()') && appSource.includes("'root.set', { root: picked, asLibrary: true }") && appSource.includes('className="kb-library-banner"') && appSource.includes('实际知识库尚未配置') && appSource.includes('选择本地文件夹') && !appSource.includes('F:\\KnowledgeBase') && ['.kb-library-banner{', '.kb-library-banner-btn{'].every(function (marker) { return lightStyles.includes(marker); }), 'unconfigured library shows a non-blocking banner and native picker without inventing a default path');
check(settingsSource.includes('if (!asLibrary && samePath(root, status.root)) return;'), 'picker-driven switches still persist when the chosen folder is already the active root');

// 2. Bundle shape and syntax.
const client = read('client.js');
check(/^window\.__ModuleLoader__\.load\(\{\s+id: 'dsh-juanyu-knowledge-base',\s+factory\(require\) \{/.test(client), 'client ModuleLoader banner');
check(/return __KB_PLUGIN__;\s+\},\s+\}\);\s*$/.test(client.slice(-120)), 'client ModuleLoader footer');
check(client.length > 1_000_000, 'client bundle contains inlined renderers');
for (const marker of ['kb-graph-canvas', 'pdfjsWorker', 'mermaid', 'highlight.js']) {
  check(client.includes(marker), 'client bundle marker: ' + marker);
}
for (const file of ['index.js', 'search-index.js', 'client.js', 'src/features.js', 'src/graph-model.js', 'src/tree-selection.js', 'src/doc-export.js', 'src/draft-queue.js', 'src/ai-prompt.js', 'src/ai-bridge.js', 'src/ai-context.js', 'src/ai-templates.js', 'src/doc-diff.js', 'scripts/build-client.mjs', 'scripts/make-preview-fixtures.mjs', 'scripts/bench-graph.mjs', 'scripts/check.mjs']) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { stdio: 'inherit' });
  check(result.status === 0, 'syntax: ' + file, result.error ? result.error.message : 'exit ' + result.status);
}

// 3. Demo vault has no test leftovers.
const demo = path.join(root, 'demo-vault');
const demoFiles = [];
(function walkDemo(dir, prefix) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) walkDemo(path.join(dir, entry.name), rel);
    else demoFiles.push(rel);
  }
})(demo, '');
check(demoFiles.length === 1 && demoFiles[0] === '开始.md', 'built-in library ships exactly one guide file', demoFiles.join(', '));
const guideText = read('demo-vault/开始.md');
check(guideText.includes('tags: [指南, 卷屿]') && guideText.includes('# 卷屿 · 使用指南') && guideText.includes('实际知识库尚未配置') && guideText.includes('Ctrl + Shift + K') && guideText.includes('```mermaid') && guideText.includes('## 知识星图') && guideText.includes('## 用 AI 辅助阅读') && guideText.includes('## 数据边界'), 'built-in guide covers setup, formats, editing, search, graph, classification and AI prompts');

// 4. Host RPC smoke test with a fake context.
const host = await import(pathToFileURL(path.join(root, 'index.js')).href);
check(typeof host.apply === 'function' && host.name === 'knowledge-base' && Array.isArray(host.inject) && host.inject.includes('connection') && host.inject.includes('webServer'), 'host exports (waits for WebServer before registering RPC routes)');
let rpcHandler = null;
let disposed = false;
const effectDisposers = [];
const fakeCtx = {
  connection: { rpc: { handle(channel, fn) { check(channel === '/knowledge-base', 'RPC channel'); rpcHandler = fn; return function () { disposed = true; }; } } },
  effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') effectDisposers.push(cleanup); },
};
try { host.apply(fakeCtx); } catch (error) { check(false, 'host apply', error.message); }
check(typeof rpcHandler === 'function', 'host registered RPC handler');
const owner = { principal: { kind: 'owner' } };
async function call(endpoint, payload, peer) {
  if (!rpcHandler) return { ok: false, error: { code: 'no-handler' } };
  try { return await rpcHandler(endpoint, payload || {}, null, peer === undefined ? owner : peer); }
  catch (error) { return { ok: false, error: { code: 'threw', message: error.message } }; }
}
const denied = await call('status', {}, { principal: { kind: 'guest' } });
check(denied.ok === false && denied.error?.code === 'knowledge-base/forbidden', 'non-owner access rejected');
const demoDir = path.join(root, 'demo-vault');
const pinned = await call('root.set', { root: demoDir });
check(pinned.ok === true && pinned.value?.isDemo === true && pinned.value?.persisted === true, 'demo root selected and persisted in isolated settings');
const status = await call('status');
check(status.ok === true && typeof status.value?.root === 'string' && status.value.root.length > 0 && status.value.isDemo === true && status.value.displayName === '内置指南' && status.value.libraryRoot === '' && !('defaultRoot' in status.value), 'unconfigured install opens the built-in guide without inventing a library path');
const tree = await call('tree');
check(tree.ok === true && tree.value.docs.length === 1 && tree.value.docs[0]?.path === '开始.md' && Array.isArray(tree.value.tree) && tree.value.tree.length === 1, 'tree/index responds with the single built-in guide');
check(tree.ok === true && tree.value.tags.length === 2 && tree.value.tags.some(function (t) { return (t.name || t.tag || t) === '指南'; }) && tree.value.tags.some(function (t) { return (t.name || t.tag || t) === '卷屿'; }), 'guide frontmatter tags parsed');
const graph = await call('graph');
check(graph.ok === true && graph.value.nodes.length === 1 && graph.value.edges.length === 0, 'single guide produces one graph node and no link edges from inline code examples');
const stats = await call('stats');
check(stats.ok === true && stats.value?.totals?.docs === tree.value?.docs?.length && stats.value?.kinds?.length > 0, 'stats responds');
check(graph.ok === true && graph.value.counts?.edges === stats.value?.totals?.links && graph.value.counts?.ghosts === stats.value?.totals?.ghosts, 'graph and stats link counts agree');
const isDemo = status.ok === true && status.value?.isDemo === true;
if (isDemo) {
  check(stats.value?.totals?.docs === 1 && stats.value?.totals?.links === 0 && stats.value?.totals?.ghosts === 0 && stats.value?.totals?.tags === 2, 'guide stats totals');
  const kindCounts = Object.fromEntries((stats.value?.kinds || []).map(function (item) { return [item.kind, item.count]; }));
  check(kindCounts.markdown === 1 && Object.keys(kindCounts).length === 1, 'guide stats kinds');
  check(stats.value?.topDocs?.[0]?.degree === 0, 'guide stats top linked doc');
  const search = await call('search', { query: '知识星图', kind: 'all' });
  check(search.ok === true && search.value.total === 1 && search.value.results[0]?.path === '开始.md' && search.value.results[0]?.snippet.includes('知识星图'), 'guide full-text search hit and clean snippet');
  check(search.ok === true && search.value.indexInfo?.backend === 'sqlite' && search.value.indexInfo?.method === 'fts5', 'long query runs on SQLite FTS5 trigram', JSON.stringify(search.value?.indexInfo));
  const shortSearch = await call('search', { query: '卷屿', offset: 0, limit: 3 });
  check(shortSearch.ok === true && shortSearch.value.total === 1 && shortSearch.value.results.length === 1 && shortSearch.value.hasMore === false, 'short Chinese token search');
  check(shortSearch.ok === true && shortSearch.value.indexInfo?.backend === 'sqlite' && shortSearch.value.indexInfo?.method === 'sqlite-instr', 'short token uses SQLite instr fallback');
  const shortSearch2 = await call('search', { query: '卷屿', offset: 1, limit: 3 });
  check(shortSearch2.ok === true && shortSearch2.value.results.length === 0 && shortSearch2.value.hasMore === false, 'search offset past the final result is empty');
  const mixedSearch = await call('search', { query: '卷屿 星图', limit: 50 });
  check(mixedSearch.ok === true && mixedSearch.value.total >= 1 && mixedSearch.value.indexInfo?.method === 'mixed', 'multi-token search mixes FTS and instr', JSON.stringify(mixedSearch.value?.indexInfo));
  const indexStatus = await call('index.status');
  check(indexStatus.ok === true && indexStatus.value.index.backend === 'sqlite' && indexStatus.value.index.indexedDocs === tree.value.docs.length, 'index.status reports persistent SQLite index');
  const indexFiles = fs.existsSync(checkIndexDir) ? fs.readdirSync(checkIndexDir).filter(function (f) { return f.endsWith('.sqlite'); }) : [];
  check(indexFiles.length >= 1, 'search index database file exists on disk');
  const rebuilt = await call('index.rebuild');
  check(rebuilt.ok === true && rebuilt.value.rebuilt === true && rebuilt.value.index.lastSync?.updated === tree.value.docs.length, 'index.rebuild repopulates all rows');
  const afterRebuild = await call('search', { query: '知识星图' });
  check(afterRebuild.ok === true && afterRebuild.value.total === 1, 'search works after index rebuild');
  const filtered = await call('search', { query: '', kind: 'text' });
  check(filtered.ok === true && filtered.value.results.length === 0, 'kind filter excludes the Markdown guide');
  const markdownOnly = await call('search', { query: '', kind: 'markdown' });
  check(markdownOnly.ok === true && markdownOnly.value.results.length === 1 && markdownOnly.value.results[0]?.path === '开始.md', 'kind filter includes the Markdown guide');
  const doc = await call('doc.get', { path: '开始.md' });
  check(doc.ok === true && doc.value.content?.includes('tags: [指南, 卷屿]') && doc.value.frontmatter?.tags?.includes('指南') && doc.value.frontmatter?.tags?.includes('卷屿'), 'doc.get returns the guide content and frontmatter tags');
  check(doc.ok === true && doc.value.backlinks.length === 0 && doc.value.links.length === 0, 'inline-code link examples do not become real connections');
} else {
  console.log('[info] active root is not the demo vault; skipping demo-content assertions');
}
for (const bad of ['../package.json', '..\\package.json', '/etc/passwd', 'C:\\Windows\\win.ini', 'CON.md', 'a/B.txt']) {
  const blocked = await call('doc.get', { path: bad });
  check(blocked.ok === false, 'guard rejects path: ' + bad);
}
const missing = await call('doc.get', { path: 'definitely-not-here-12345.md' });
check(missing.ok === false && missing.error?.code === 'knowledge-base/not-found', 'missing document error');
if (missing.ok === false && missing.error?.code !== 'knowledge-base/not-found') console.log('       ' + JSON.stringify(missing.error));
if (denied.ok === false && denied.error?.code !== 'knowledge-base/forbidden') console.log('       ' + JSON.stringify(denied.error));
check(typeof fakeCtx.connection.rpc.handle === 'function', 'fake context sanity');

// 5. Foundation: persistent root, live refresh, safe file operations, trash and backups.
const testVault = path.join(checkTemp, 'vault');
fs.cpSync(demoDir, testVault, { recursive: true });
const switched = await call('root.set', { root: testVault });
const realVault = fs.realpathSync(testVault);
check(switched.ok === true && switched.value?.isDemo === false && switched.value?.root === realVault, 'root switch to isolated vault');
let savedSettings = null;
try { savedSettings = JSON.parse(fs.readFileSync(checkSettings, 'utf8')); } catch (_e) { savedSettings = null; }
check(savedSettings?.root === realVault, 'root setting written to settings file');
const beforeExternal = await call('tree');
const baseRevision = beforeExternal.value?.revision;
fs.writeFileSync(path.join(testVault, '外部新增.md'), '# 外部新增\n\n这是 watcher 的测试。\n', 'utf8');
await new Promise(function (resolve) { setTimeout(resolve, 700); });
const externalEvent = await call('events.since', { revision: baseRevision });
check(externalEvent.ok === true && externalEvent.value?.changed === true && externalEvent.value?.revision > baseRevision, 'external file write bumps revision');
const afterExternal = await call('tree');
check(afterExternal.ok === true && afterExternal.value.docs.some(function (d) { return d.path === '外部新增.md'; }), 'external file appears without manual rescan');
const indexAfterAdd = await call('index.status');
check(indexAfterAdd.ok === true && indexAfterAdd.value.index.indexedDocs === afterExternal.value.docs.length && indexAfterAdd.value.index.lastSync?.updated === 1 && indexAfterAdd.value.index.lastSync?.removed === 0 && indexAfterAdd.value.index.lastSync?.unchanged === afterExternal.value.docs.length - 1, 'new external file updates only one index row', JSON.stringify(indexAfterAdd.value?.index?.lastSync));
const externalHit = await call('search', { query: 'watcher' });
check(externalHit.ok === true && externalHit.value.total === 1 && externalHit.value.results[0]?.path === '外部新增.md' && externalHit.value.indexInfo?.method === 'fts5', 'new file is searchable through FTS5');
fs.writeFileSync(path.join(testVault, '外部新增.md'), '# 外部新增\n\n现在正文换成了 quantum 关键字。\n', 'utf8');
await new Promise(function (resolve) { setTimeout(resolve, 700); });
const afterEdit = await call('tree');
const indexAfterEdit = await call('index.status');
check(indexAfterEdit.ok === true && indexAfterEdit.value.index.lastSync?.updated === 1 && indexAfterEdit.value.index.indexedDocs === afterEdit.value.docs.length, 'edited file replaces exactly one index row');
const staleHit = await call('search', { query: 'watcher' });
const freshHit = await call('search', { query: 'quantum' });
check(staleHit.ok === true && staleHit.value.total === 0 && freshHit.ok === true && freshHit.value.total === 1 && freshHit.value.results[0]?.path === '外部新增.md', 'FTS rows drop stale terms and find new content');

const folder = await call('folder.create', { parent: '', name: '收件箱' });
check(folder.ok === true && fs.statSync(path.join(testVault, '收件箱')).isDirectory(), 'folder.create creates directory');
const nested = await call('folder.create', { parent: '收件箱', name: '子目录' });
check(nested.ok === true && nested.value?.path === '收件箱/子目录', 'folder.create creates nested directory');
const afterFolder = await call('tree');
check(afterFolder.value?.directories?.some(function (d) { return d.path === '收件箱/子目录' && d.count === 0; }) && afterFolder.value.directories.some(function (d) { return d.path === '收件箱'; }), 'empty folders listed and counted');
check(afterFolder.value?.tree?.some(function (n) { return n.type === 'dir' && n.name === '收件箱'; }), 'empty folder represented in file tree');
const dupFolder = await call('folder.create', { parent: '', name: '收件箱' });
check(dupFolder.ok === false && dupFolder.error?.code === 'knowledge-base/exists', 'duplicate folder rejected');
const badFolder = await call('folder.create', { parent: '', name: 'CON' });
check(badFolder.ok === false && badFolder.error?.code === 'knowledge-base/bad-name', 'reserved folder name rejected');

const created = await call('doc.create', { title: '测试文档', dir: '收件箱' });
check(created.ok === true && created.value?.path === '收件箱/测试文档.md', 'doc.create in folder');
const createdDup = await call('doc.create', { title: '测试文档', dir: '收件箱' });
check(createdDup.ok === true && createdDup.value?.path === '收件箱/测试文档-2.md', 'duplicate note title auto-suffixed');
const reservedTitle = await call('doc.create', { title: 'CON', dir: '收件箱' });
check(reservedTitle.ok === true && reservedTitle.value?.path === '收件箱/CON-笔记.md', 'reserved note title made safe');

const imported = await call('doc.import', { dir: '收件箱', name: '导入测试.txt', data: Buffer.from('第一行\n第二行', 'utf8').toString('base64') });
check(imported.ok === true && imported.value?.path === '收件箱/导入测试.txt' && fs.readFileSync(path.join(testVault, '收件箱/导入测试.txt'), 'utf8') === '第一行\n第二行', 'doc.import writes decoded file');
const importedDup = await call('doc.import', { dir: '收件箱', name: '导入测试.txt', data: Buffer.from('again').toString('base64') });
check(importedDup.ok === true && importedDup.value?.path === '收件箱/导入测试-2.txt', 'doc.import avoids overwriting');
const importBadExt = await call('doc.import', { dir: '', name: 'evil.exe', data: Buffer.from('MZ').toString('base64') });
check(importBadExt.ok === false && importBadExt.error?.code === 'knowledge-base/unsupported', 'unsupported import extension rejected');
const importBadName = await call('doc.import', { dir: '', name: '../evil.md', data: Buffer.from('# x').toString('base64') });
check(importBadName.ok === false && importBadName.error?.code === 'knowledge-base/bad-name', 'path-like import name rejected');
const importBadData = await call('doc.import', { dir: '', name: 'broken.md', data: 'not base64 !!' });
check(importBadData.ok === false && importBadData.error?.code === 'knowledge-base/bad-request', 'invalid base64 rejected');

const targetRel = '收件箱/测试文档.md';
const tagged = await call('tags.set', { path: targetRel, tags: ['测试标签', '收件箱'] });
check(tagged.ok === true && JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8')).docs[targetRel]?.tags?.includes('测试标签'), 'tags.set writes .kb/meta.json');
const renamed = await call('entry.rename', { path: targetRel, name: '重命名-测试.md' });
const renamedRel = '收件箱/重命名-测试.md';
check(renamed.ok === true && renamed.value?.path === renamedRel && fs.existsSync(path.join(testVault, renamedRel)) && !fs.existsSync(path.join(testVault, targetRel)), 'entry.rename moves file on disk');
let metaNow = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(metaNow.docs?.[renamedRel]?.tags?.includes('测试标签') && !metaNow.docs?.[targetRel], 'rename follows tag metadata');
const moved = await call('entry.move', { path: renamedRel, dir: '收件箱/子目录' });
const movedRel = '收件箱/子目录/重命名-测试.md';
check(moved.ok === true && moved.value?.path === movedRel && fs.existsSync(path.join(testVault, movedRel)), 'entry.move relocates file');
metaNow = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(metaNow.docs?.[movedRel]?.tags?.includes('测试标签') && !metaNow.docs?.[renamedRel], 'move follows tag metadata');
const moveSelf = await call('entry.move', { path: '收件箱', dir: '收件箱/子目录' });
check(moveSelf.ok === false && moveSelf.error?.code === 'knowledge-base/bad-move', 'folder cannot move into itself');
const renameExists = await call('entry.rename', { path: imported.value?.path, name: '导入测试-2.txt' });
check(renameExists.ok === false && renameExists.error?.code === 'knowledge-base/exists', 'rename collision rejected');
const hiddenWrite = await call('doc.get', { path: '.kb/meta.json' });
check(hiddenWrite.ok === false && hiddenWrite.error?.code === 'knowledge-base/bad-path', 'metadata folder inaccessible through file RPC');

const removed = await call('entry.delete', { path: movedRel });
check(removed.ok === true && removed.value?.id && !fs.existsSync(path.join(testVault, movedRel)), 'entry.delete moves file to trash');
const trashList = await call('trash.list');
check(trashList.ok === true && trashList.value.items.some(function (it) { return it.id === removed.value.id && it.originalPath === movedRel; }), 'trash.list exposes deleted item');
const restored = await call('trash.restore', { id: removed.value.id });
check(restored.ok === true && fs.existsSync(path.join(testVault, movedRel)), 'trash.restore brings file back');
const restoredTree = await call('tree');
check(restoredTree.value.docs.some(function (d) { return d.path === movedRel && d.tags.includes('测试标签'); }), 'restore brings tag metadata back');
const removedAgain = await call('entry.delete', { path: movedRel });
const perma = await call('trash.delete', { id: removedAgain.value?.id });
check(perma.ok === true && !fs.existsSync(path.join(testVault, movedRel)), 'trash.delete permanently removes item');
const folderRemoved = await call('entry.delete', { path: '收件箱/子目录' });
check(folderRemoved.ok === true && !fs.existsSync(path.join(testVault, '收件箱/子目录')), 'entry.delete moves folder to trash');
const folderRestored = await call('trash.restore', { id: folderRemoved.value.id });
check(folderRestored.ok === true && fs.existsSync(path.join(testVault, '收件箱/子目录')), 'trash.restore brings folder back');
const emptyTrash = await call('trash.empty');
check(emptyTrash.ok === true, 'trash.empty succeeds');
const afterEmpty = await call('trash.list');
check(afterEmpty.ok === true && afterEmpty.value.items.length === 0, 'trash is empty after purge');

const saved1 = await call('doc.save', { path: imported.value.path, content: '版本一', baseMtime: imported.value.revision != null ? undefined : undefined });
// First save without base metadata deliberately exercises the legacy unconditional save path.
check(saved1.ok === true, 'doc.save succeeds on imported text');
for (let i = 2; i <= 12; i++) {
  const cur = await call('doc.get', { path: imported.value.path });
  const sv = await call('doc.save', { path: imported.value.path, content: '版本' + i, baseMtime: cur.value?.mtime, baseSize: cur.value?.size });
  if (!sv.ok) check(false, 'doc.save history iteration ' + i, JSON.stringify(sv.error));
}
const backups = await call('backup.list', { path: imported.value.path });
check(backups.ok === true && backups.value.items.length === 10, 'backups retained (max 10)', 'got ' + backups.value?.items?.length);
const oldest = backups.value.items[backups.value.items.length - 1];
const docBeforeRestore = await call('doc.get', { path: imported.value.path });
const restoredBackup = await call('backup.restore', { path: imported.value.path, name: oldest.name, baseMtime: docBeforeRestore.value?.mtime, baseSize: docBeforeRestore.value?.size });
const afterRestore = fs.readFileSync(path.join(testVault, imported.value.path), 'utf8');
check(restoredBackup.ok === true && afterRestore !== '版本12' && /^版本/.test(afterRestore) && restoredBackup.value?.size === Buffer.byteLength(afterRestore, 'utf8'), 'backup.restore replaces document with an earlier version');

const conflict = await call('doc.save', { path: imported.value.path, content: '过期写入', baseMtime: docBeforeRestore.value.mtime - 10000, baseSize: docBeforeRestore.value.size });
check(conflict.ok === false && conflict.error?.code === 'knowledge-base/conflict', 'stale base metadata yields conflict');
const badTrashId = await call('trash.restore', { id: '../x' });
check(badTrashId.ok === false && badTrashId.error?.code === 'knowledge-base/not-found', 'unsafe trash id rejected');

// 5b. Categorisation workflow: tag sources, rename/merge, frontmatter write-back and saved smart collections.
const tagDir = path.join(testVault, '知识');
fs.mkdirSync(tagDir, { recursive: true });
const docA = '知识/原文标签.md';
const docB = '知识/元数据标签.md';
const docC = '知识/合并一.md';
const docD = '知识/合并二.md';
const rawA0 = '\uFEFF---\r\ntitle: 原文标签\r\ntags: [旧标签, 保留]\r\n---\r\n\r\n琥珀望远镜记录：第一份原文标签笔记。\r\n';
const rawB0 = '---\ntitle: 元数据标签\ntags: [旧标签, 独有]\n---\n\n琥珀望远镜记录：标签先存元数据。\n';
const rawC0 = '---\ntitle: 合并一\ntags:\n  - 合并甲\n  - 合并乙\n  - 保留共\n---\n\n合并流程的 frontmatter 列表写法。\n';
const rawD0 = '---\ntitle: 合并二\ntags: [合并乙]\n---\n\n合并流程的元数据来源。\n';
fs.writeFileSync(path.join(tagDir, '原文标签.md'), rawA0, 'utf8');
fs.writeFileSync(path.join(tagDir, '元数据标签.md'), rawB0, 'utf8');
fs.writeFileSync(path.join(tagDir, '合并一.md'), rawC0, 'utf8');
fs.writeFileSync(path.join(tagDir, '合并二.md'), rawD0, 'utf8');
await new Promise(function (resolve) { setTimeout(resolve, 700); });
const fixturesTree = await call('tree');
check(fixturesTree.ok === true && [docA, docB, docC, docD].every(function (p) { return fixturesTree.value.docs.some(function (d) { return d.path === p; }); }), 'tag workflow fixtures indexed');

const setB = await call('tags.set', { path: docB, tags: ['旧标签', '独有', '元数据新增'] });
check(setB.ok === true && setB.value?.tagSource === 'meta' && setB.value?.frontmatterTags?.includes('旧标签') && setB.value?.tags?.includes('元数据新增'), 'tags.set overrides frontmatter with metadata tags');
const beforeRenameTree = await call('tree');
const oldTagBucket = beforeRenameTree.value?.tags?.find(function (t) { return t.name === '旧标签'; });
check(beforeRenameTree.value?.docs?.find(function (d) { return d.path === docA; })?.tagSource === 'frontmatter' && beforeRenameTree.value?.docs?.find(function (d) { return d.path === docB; })?.tagSource === 'meta' && oldTagBucket?.count === 2 && oldTagBucket?.frontmatterCount === 1 && oldTagBucket?.metaCount === 1, 'tree reports effective tag source and split counts');

const colOld = await call('collections.save', { name: '旧标签专题', description: '跟随标签改名', query: '', kind: 'all', tag: '旧标签', folder: '' });
const colOldId = colOld.value?.collection?.id;
check(colOld.ok === true && colOld.value?.collections?.find(function (c) { return c.id === colOldId; })?.count === 2 && /^col-[a-z0-9]+-[a-z0-9]+$/.test(colOldId || ''), 'collection saved with live match count');
const dupCol = await call('collections.save', { name: ' 旧标签专题 ', description: '', query: '', kind: 'all', tag: '', folder: '' });
check(dupCol.ok === false && dupCol.error?.code === 'knowledge-base/exists', 'duplicate collection name rejected');
const emptyColName = await call('collections.save', { name: '   ', query: '', kind: 'all', tag: '', folder: '' });
check(emptyColName.ok === false && emptyColName.error?.code === 'knowledge-base/bad-request', 'empty collection name rejected');
const longColName = await call('collections.save', { name: '分'.repeat(49), query: '', kind: 'all', tag: '', folder: '' });
check(longColName.ok === false && longColName.error?.code === 'knowledge-base/bad-request', 'overlong collection name rejected');
const longColQuery = await call('collections.save', { name: '过长查询', query: '字'.repeat(201), kind: 'all', tag: '', folder: '' });
check(longColQuery.ok === false && longColQuery.error?.code === 'knowledge-base/bad-request', 'overlong collection query rejected');
const badColKind = await call('collections.save', { name: '错误类型', query: '', kind: 'word', tag: '', folder: '' });
check(badColKind.ok === false && badColKind.error?.code === 'knowledge-base/bad-request', 'invalid collection kind rejected');
const badColFolder = await call('collections.save', { name: '错误目录', query: '', kind: 'all', tag: '', folder: '不存在的目录' });
check(badColFolder.ok === false && badColFolder.error?.code === 'knowledge-base/bad-request', 'missing collection folder rejected');
const badColId = await call('collections.save', { id: '../bad', name: '错误编号', query: '', kind: 'all', tag: '', folder: '' });
check(badColId.ok === false && badColId.error?.code === 'knowledge-base/bad-request', 'unsafe collection id rejected');

const colFun = await call('collections.save', { name: '琥珀笔记', description: '限定文件夹与 Markdown', query: '琥珀望远镜', kind: 'markdown', tag: '旧标签', folder: '知识' });
const colFunId = colFun.value?.collection?.id;
check(colFun.ok === true && colFun.value?.collections?.find(function (c) { return c.id === colFunId; })?.count === 2 && colFun.value?.collections?.length === 2, 'collection evaluates query, kind, tag and folder together');

const metaAfterCols = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(Array.isArray(metaAfterCols.collections) && metaAfterCols.collections.length === 2 && metaAfterCols.docs?.[docB]?.tags?.includes('元数据新增'), 'collections and metadata tags persist in .kb/meta.json');
const colFunEdited = await call('collections.save', { id: colFunId, name: '琥珀笔记', description: '限定文件夹与 Markdown', query: '琥珀望远镜', kind: 'text', tag: '旧标签', folder: '知识' });
check(colFunEdited.ok === true && colFunEdited.value?.collection?.id === colFunId && colFunEdited.value?.collection?.createdAt === colFun.value?.collection?.createdAt && colFunEdited.value?.collections?.find(function (c) { return c.id === colFunId; })?.count === 0, 'editing a collection keeps identity and refreshes the count');
const colFunRestored = await call('collections.save', { id: colFunId, name: '琥珀笔记', description: '限定文件夹与 Markdown', query: '琥珀望远镜', kind: 'markdown', tag: '旧标签', folder: '知识' });
check(colFunRestored.ok === true && colFunRestored.value?.collection?.id === colFunId && colFunRestored.value?.collections?.find(function (c) { return c.id === colFunId; })?.count === 2, 'collection edit updates its rule');
const collectionsListed = await call('collections.list');
check(collectionsListed.ok === true && collectionsListed.value?.collections?.length === 2 && collectionsListed.value.collections.some(function (c) { return c.id === colOldId && c.count === 2; }), 'collections.list returns live counts');

const renameOld = await call('tags.rename', { from: '#旧标签', to: '新标签' });
check(renameOld.ok === true && renameOld.value?.from === '旧标签' && renameOld.value?.to === '新标签' && renameOld.value?.updatedDocs === 2, 'tags.rename updates metadata-backed and frontmatter-backed documents');
check(renameOld.ok === true && Array.isArray(renameOld.value?.files) && renameOld.value.files.length === 1 && renameOld.value.files[0] === docA && renameOld.value?.collectionsUpdated === 2, 'tag rename rewrites only frontmatter files and follows collection rules', JSON.stringify(renameOld.value));
const rawAAfterRename = fs.readFileSync(path.join(testVault, docA), 'utf8');
check(rawAAfterRename === rawA0.replace('tags: [旧标签, 保留]', 'tags: [新标签, 保留]'), 'frontmatter rename preserves BOM, CRLF, other lines and body');
check(fs.readFileSync(path.join(testVault, docB), 'utf8') === rawB0, 'metadata-backed tag rename leaves the source file untouched');
const metaAfterRename = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(metaAfterRename.docs?.[docB]?.tags?.join('|') === '新标签|独有|元数据新增' && metaAfterRename.collections?.every(function (c) { return c.tag === '新标签'; }), 'tag rename updates metadata overrides and collection rules together');
const backupsA = await call('backup.list', { path: docA });
check(backupsA.ok === true && backupsA.value.items.length >= 1, 'frontmatter rewrite keeps a backup');
const renamedTree = await call('tree');
check(!renamedTree.value.tags.some(function (t) { return t.name === '旧标签'; }) && renamedTree.value.tags.some(function (t) { return t.name === '新标签' && t.count === 2 && t.frontmatterCount === 1 && t.metaCount === 1; }) && renamedTree.value.collections.every(function (c) { return c.tag === '新标签' && c.count === 2; }), 'tree reflects renamed tag and preserved collection matches');
const renameSame = await call('tags.rename', { from: '新标签', to: '新标签' });
check(renameSame.ok === true && renameSame.value?.updatedDocs === 0 && renameSame.value?.files?.length === 0 && renameSame.value?.collectionsUpdated === 0, 'renaming a tag to itself is a true no-op');
const renameMissing = await call('tags.rename', { from: '从未存在的标签', to: '随便' });
check(renameMissing.ok === false && renameMissing.error?.code === 'knowledge-base/not-found', 'renaming a missing tag is rejected');
const renameBadComma = await call('tags.rename', { from: '新标签', to: 'a,b' });
check(renameBadComma.ok === false && renameBadComma.error?.code === 'knowledge-base/bad-request', 'tag rename rejects comma in target');
const renameBadEmpty = await call('tags.rename', { from: '新标签', to: '  ' });
check(renameBadEmpty.ok === false && renameBadEmpty.error?.code === 'knowledge-base/bad-request', 'tag rename rejects empty target');
const renameBadSource = await call('tags.rename', { from: '', to: '有效' });
check(renameBadSource.ok === false && renameBadSource.error?.code === 'knowledge-base/bad-request', 'tag rename requires a source');

const detailB = await call('doc.get', { path: docB });
check(detailB.ok === true && detailB.value?.tagSource === 'meta' && detailB.value?.frontmatterTags?.length === 2 && detailB.value?.tags?.length === 3, 'doc.get exposes metadata override and raw frontmatter tags');
const staleWriteback = await call('tags.writeFrontmatter', { path: docB, baseMtime: detailB.value.mtime - 10000, baseSize: detailB.value.size });
check(staleWriteback.ok === false && staleWriteback.error?.code === 'knowledge-base/conflict' && fs.readFileSync(path.join(testVault, docB), 'utf8') === rawB0, 'tag write-back rejects a stale base without touching the file');
const txtWriteback = await call('tags.writeFrontmatter', { path: '收件箱/导入测试.txt', baseMtime: 0, baseSize: 0 });
check(txtWriteback.ok === false && txtWriteback.error?.code === 'knowledge-base/bad-request', 'tag write-back only applies to Markdown');
const writebackB = await call('tags.writeFrontmatter', { path: docB, baseMtime: detailB.value.mtime, baseSize: detailB.value.size });
check(writebackB.ok === true && writebackB.value?.tagSource === 'frontmatter' && writebackB.value?.tags?.join('|') === '新标签|独有|元数据新增', 'tag write-back merges effective tags into the original Markdown');
const expectedRawB1 = rawB0.replace('tags: [旧标签, 独有]', 'tags: [新标签, 独有, 元数据新增]');
check(fs.readFileSync(path.join(testVault, docB), 'utf8') === expectedRawB1, 'tag write-back leaves the Markdown body and layout intact');
const metaAfterWriteback = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(metaAfterWriteback.docs?.[docB] === undefined && Array.isArray(metaAfterWriteback.collections) && metaAfterWriteback.collections.length === 2, 'tag write-back removes the metadata override but keeps collections');
const detailBAfter = await call('doc.get', { path: docB });
check(detailBAfter.ok === true && detailBAfter.value?.tagSource === 'frontmatter' && detailBAfter.value?.tags?.join('|') === '新标签|独有|元数据新增' && detailBAfter.value?.frontmatterTags?.join('|') === detailBAfter.value.tags.join('|'), 'doc.get reflects frontmatter as the tag source after write-back');
const backupsB = await call('backup.list', { path: docB });
check(backupsB.ok === true && backupsB.value.items.length >= 1, 'tag write-back keeps a backup of the previous file');

const renameAfterWriteback = await call('tags.rename', { from: '独有', to: '独有改' });
check(renameAfterWriteback.ok === true && renameAfterWriteback.value?.updatedDocs === 1 && renameAfterWriteback.value?.files?.length === 1 && renameAfterWriteback.value.files[0] === docB && renameAfterWriteback.value?.collectionsUpdated === 0, 'tags written to frontmatter are rewritten directly by later renames');
check(fs.readFileSync(path.join(testVault, docB), 'utf8') === expectedRawB1.replace('tags: [新标签, 独有, 元数据新增]', 'tags: [新标签, 独有改, 元数据新增]'), 'later rename updates the written frontmatter tags');

const setD = await call('tags.set', { path: docD, tags: ['合并乙', '合并乙二'] });
check(setD.ok === true && setD.value?.tagSource === 'meta', 'second metadata override prepared for merge');
const colMerge = await call('collections.save', { name: '合并规则测试', description: '跟随合并', query: '', kind: 'all', tag: '合并甲', folder: '' });
const colMergeId = colMerge.value?.collection?.id;
check(colMerge.ok === true && colMerge.value?.collections?.find(function (c) { return c.id === colMergeId; })?.count === 1, 'merge rule collection created');
const merged = await call('tags.merge', { from: ['#合并甲', '合并乙', '合并甲'], to: '合并成果' });
const rawC1 = '---\ntitle: 合并一\ntags: [合并成果, 保留共]\n---\n\n合并流程的 frontmatter 列表写法。\n';
check(merged.ok === true && merged.value?.to === '合并成果' && merged.value?.from?.length === 2 && merged.value?.updatedDocs === 2 && merged.value?.files?.length === 1 && merged.value.files[0] === docC && merged.value?.collectionsUpdated === 1, 'tags.merge combines sources, rewrites one frontmatter file and follows rules', JSON.stringify(merged.value));
check(fs.readFileSync(path.join(testVault, docC), 'utf8') === rawC1, 'merge rewrites YAML list-style tags into a deduplicated inline list');
check(fs.readFileSync(path.join(testVault, docD), 'utf8') === rawD0, 'merge keeps metadata-backed source untouched');
const metaAfterMerge = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(metaAfterMerge.docs?.[docD]?.tags?.join('|') === '合并成果|合并乙二' && metaAfterMerge.collections?.find(function (c) { return c.id === colMergeId; })?.tag === '合并成果', 'merge updates metadata tags and the collection rule');
const afterMergeTree = await call('tree');
check(!afterMergeTree.value.tags.some(function (t) { return t.name === '合并甲' || t.name === '合并乙'; }) && afterMergeTree.value.tags.some(function (t) { return t.name === '合并成果' && t.count === 2 && t.frontmatterCount === 1 && t.metaCount === 1; }) && afterMergeTree.value.collections.find(function (c) { return c.id === colMergeId; })?.count === 2, 'tree reflects merged tag sources and two matches');
const mergeMissing = await call('tags.merge', { from: ['合并成果', '不存在的标签'], to: '不会写入' });
check(mergeMissing.ok === false && mergeMissing.error?.code === 'knowledge-base/not-found' && fs.readFileSync(path.join(testVault, docC), 'utf8') === rawC1, 'merge with a missing tag is atomic');
const mergeEmpty = await call('tags.merge', { from: [], to: '不会写入' });
check(mergeEmpty.ok === false && mergeEmpty.error?.code === 'knowledge-base/bad-request', 'merge requires at least one source');
const mergeBadTarget = await call('tags.merge', { from: ['合并成果'], to: 'a,b' });
check(mergeBadTarget.ok === false && mergeBadTarget.error?.code === 'knowledge-base/bad-request', 'merge rejects comma in target');
const colMergeAfter = await call('collections.list');
check(colMergeAfter.ok === true && colMergeAfter.value.collections.length === 3 && colMergeAfter.value.collections.every(function (c) { return c.count === 2; }), 'all collections survive tag workflow with live counts');

for (const id of [colOldId, colFunId, colMergeId]) {
  const del = await call('collections.delete', { id: id });
  check(del.ok === true && del.value?.id === id, 'collection deletion succeeds');
}
const deletedAgain = await call('collections.delete', { id: colOldId });
check(deletedAgain.ok === false && deletedAgain.error?.code === 'knowledge-base/not-found', 'deleting a missing collection is rejected');
const afterColDelete = await call('collections.list');
const metaAfterColDelete = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(afterColDelete.ok === true && afterColDelete.value.collections.length === 0 && fs.readdirSync(path.join(tagDir)).length === 4 && Array.isArray(metaAfterColDelete.collections) && metaAfterColDelete.collections.length === 0, 'deleting collections removes rules only and leaves documents in place');
const renamedCaseSearch = await call('search', { query: '琥珀望远镜', limit: 20 });
check(renamedCaseSearch.ok === true && renamedCaseSearch.value.total === 2, 'renamed-tag documents remain searchable');

// 5c. Classification pro: nested rules, pin/reorder, ZIP/MD/JSON export and batch tags.
const nestedRule = { op: 'or', children: [{ field: 'tag', value: '#合并成果' }, { op: 'and', children: [{ field: 'query', value: '琥珀望远镜' }, { field: 'kind', value: 'markdown' }] }] };
const ruleCol = await call('collections.save', { name: '嵌套规则验收', description: '任一分组命中即可', rule: nestedRule });
const ruleColId = ruleCol.value?.collection?.id;
check(ruleCol.ok === true && ruleCol.value.collections.find(function (c) { return c.id === ruleColId; })?.count === 4 && ruleCol.value.collection.rule.op === 'or' && ruleCol.value.collection.rule.children[0].value === '合并成果' && ruleCol.value.collection.rule.children[1].children?.[0]?.field === 'query', 'collection stores and evaluates nested AND/OR rules with live counts', JSON.stringify(ruleCol.ok ? ruleCol.value.collection : ruleCol.error));
const previewRule = await call('collections.preview', { rule: nestedRule });
check(previewRule.ok === true && previewRule.value.total === 4, 'collection preview counts a nested OR rule without saving it');
let tooDeepRule = { field: 'kind', value: 'markdown' };
for (let d = 0; d < 5; d++) tooDeepRule = { op: 'and', children: [tooDeepRule] };
const invalidRules = [
  tooDeepRule,
  { op: 'xor', children: [] },
  { op: 'and', children: [{ field: 'unknown', value: 'x' }] },
  { op: 'and', children: [{ field: 'kind', value: 'video' }] },
  { op: 'and', children: [{ field: 'folder', value: '不存在的文件夹' }] },
  { op: 'and', children: Array.from({ length: 25 }, function () { return { field: 'kind', value: 'markdown' }; }) },
];
const invalidRuleResults = [];
for (const badRule of invalidRules) invalidRuleResults.push(await call('collections.preview', { rule: badRule }));
check(invalidRuleResults.every(function (r) { return r.ok === false && r.error?.code === 'knowledge-base/bad-request'; }), 'invalid rule ASTs (depth, op, field, kind, folder, condition count) are rejected', JSON.stringify(invalidRuleResults.map(function (r) { return r.ok ? 'unexpected-ok' : r.error.code; })));
const previewMissingRule = await call('collections.preview', {});
check(previewMissingRule.ok === false && previewMissingRule.error?.code === 'knowledge-base/bad-request', 'collection preview requires a rule');
const colText = await call('collections.save', { name: '收件箱文本', description: '按文件夹和类型', rule: { op: 'and', children: [{ field: 'kind', value: 'text' }, { field: 'folder', value: '收件箱' }] } });
const colTextId = colText.value?.collection?.id;
const colMerged = await call('collections.save', { name: '合并成果', description: '', rule: { op: 'and', children: [{ field: 'tag', value: '合并成果' }] } });
const colMergedId = colMerged.value?.collection?.id;
check(colText.ok === true && colText.value.collections.find(function (c) { return c.id === colTextId; })?.count === 2 && colMerged.ok === true && colMerged.value.collections.find(function (c) { return c.id === colMergedId; })?.count === 2, 'rule-only collections count text/folder and tag matches');
const colsBeforeOrder = await call('collections.list');
const idsBeforeOrder = (colsBeforeOrder.value?.collections || []).map(function (c) { return c.id; });
const pinText = await call('collections.pin', { id: colTextId, pinned: true });
const pinMerged = await call('collections.pin', { id: colMergedId, pinned: true });
check(pinText.ok === true && pinText.value.collections[0]?.id === colTextId && pinText.value.collections[0]?.pinned === true && pinText.value.collections[0]?.count === 2 && pinMerged.ok === true && pinMerged.value.collections[0]?.id === colTextId && pinMerged.value.collections[1]?.id === colMergedId && pinMerged.value.collections[2]?.id === ruleColId, 'pinned collections sort first while keeping relative order and live counts');
await call('collections.pin', { id: colTextId, pinned: false });
const unpinned = await call('collections.pin', { id: colMergedId, pinned: false });
check(unpinned.ok === true && unpinned.value.collections.map(function (c) { return c.id; }).join('|') === idsBeforeOrder.join('|'), 'unpinning restores the stored collection order');
const reordered = await call('collections.reorder', { ids: [colMergedId, colTextId, ruleColId] });
const colsAfterOrder = await call('collections.list');
const orderAfter = (colsAfterOrder.value?.collections || []).map(function (c) { return c.id; });
check(reordered.ok === true && reordered.value.ids.join('|') === [colMergedId, colTextId, ruleColId].join('|') && orderAfter.join('|') === [colMergedId, colTextId, ruleColId].join('|') && colsAfterOrder.value.collections.find(function (c) { return c.id === ruleColId; })?.count === 4, 'collection reorder persists and keeps evaluated counts');
const badOrderDup = await call('collections.reorder', { ids: [colTextId, colTextId] });
const badOrderMissing = await call('collections.reorder', { ids: [colTextId, 'col-missing'] });
const orderAfterBad = await call('collections.list');
check(badOrderDup.ok === false && badOrderDup.error?.code === 'knowledge-base/bad-request' && badOrderMissing.ok === false && badOrderMissing.error?.code === 'knowledge-base/bad-request' && orderAfterBad.value.collections.map(function (c) { return c.id; }).join('|') === orderAfter.join('|'), 'duplicate or unknown ids are rejected without changing the saved order');
const pinnedMeta = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(pinnedMeta.collections.map(function (c) { return c.id; }).join('|') === orderAfter.join('|'), 'collection order and pin flags live in .kb/meta.json');
const pinRuleCol = await call('collections.pin', { id: ruleColId, pinned: true });
const missingPin = await call('collections.pin', { id: 'col-missing', pinned: true });
check(pinRuleCol.ok === true && pinRuleCol.value.collections[0]?.id === ruleColId && pinRuleCol.value.collections[0]?.count === 4 && missingPin.ok === false && missingPin.error?.code === 'knowledge-base/not-found', 'pinning a nested-rule collection works and unknown ids are rejected');
await call('collections.pin', { id: ruleColId, pinned: false });
const zipExp = await call('collections.export', { id: colTextId, format: 'zip' });
const zipFile = zipExp.ok ? path.join(realVault, zipExp.value.path) : '';
const zipBuf = zipExp.ok ? fs.readFileSync(zipFile) : Buffer.alloc(0);
check(zipExp.ok === true && zipExp.value.count === 2 && zipExp.value.format === 'zip' && zipExp.value.path.startsWith('.kb/exports/') && zipFile.startsWith(path.join(realVault, '.kb', 'exports')) && zipBuf.length === zipExp.value.bytes && zipBuf[0] === 0x50 && zipBuf[1] === 0x4b && zipBuf.includes(Buffer.from('.kb-export.json')) && zipBuf.includes(Buffer.from('收件箱/导入测试.txt')) && zipBuf.includes(Buffer.from('收件箱/导入测试-2.txt')), 'ZIP export stores matched documents plus a JSON manifest', JSON.stringify(zipExp.ok ? zipExp.value : zipExp.error));
const mdExp = await call('collections.export', { id: colTextId, format: 'md' });
const mdFile = mdExp.ok ? path.join(realVault, mdExp.value.path) : '';
const mdText = mdExp.ok ? fs.readFileSync(mdFile, 'utf8') : '';
check(mdExp.ok === true && mdExp.value.count === 2 && mdExp.value.path.endsWith('.md') && mdExp.value.path !== zipExp.value?.path && mdText.startsWith('# 收件箱文本\n') && mdText.includes('- 匹配文档：2 篇') && mdText.includes('路径：`收件箱/导入测试.txt`') && mdText.includes('路径：`收件箱/导入测试-2.txt`'), 'Markdown export bundles a manifest and both matched text documents', JSON.stringify(mdExp.ok ? mdExp.value : mdExp.error));
const jsonExp = await call('collections.export', { id: colTextId, format: 'json' });
const jsonFile = jsonExp.ok ? path.join(realVault, jsonExp.value.path) : '';
let jsonExport = null;
try { jsonExport = JSON.parse(fs.readFileSync(jsonFile, 'utf8')); } catch (_e) { jsonExport = null; }
check(jsonExp.ok === true && jsonExp.value.count === 2 && jsonExp.value.path.endsWith('.json') && jsonExport?.format === 'knowledge-base-collection-export' && jsonExport.version === 1 && jsonExport.count === 2 && jsonExport.collection.id === colTextId && jsonExport.collection.rule.op === 'and' && jsonExport.collection.rule.children.some(function (c) { return c.field === 'folder' && c.value === '收件箱'; }) && Array.isArray(jsonExport.docs) && jsonExport.docs.length === 2 && jsonExport.docs.every(function (d) { return d.kind === 'text' && typeof d.content === 'string' && d.content.length > 0; }), 'JSON export serializes the collection rule and inline text content');
const expBadFormat = await call('collections.export', { id: colTextId, format: 'pdf' });
const expMissing = await call('collections.export', { id: 'col-missing', format: 'zip' });
check(expBadFormat.ok === false && expBadFormat.error?.code === 'knowledge-base/bad-request' && expMissing.ok === false && expMissing.error?.code === 'knowledge-base/not-found', 'export rejects unsupported formats and missing collections');
const exportFiles = fs.readdirSync(path.join(realVault, '.kb', 'exports'));
check(exportFiles.filter(function (n) { return n.startsWith('收件箱文本-'); }).length === 3 && !exportFiles.some(function (n) { return n.includes('.tmp-'); }), 'three export files are written atomically without temp leftovers', JSON.stringify(exportFiles));
const batchEmpty = await call('tags.batch', { paths: [docA], add: [], remove: [] });
const batchNoPaths = await call('tags.batch', { paths: [], add: ['批加'] });
const batchBadTag = await call('tags.batch', { paths: [docA], add: ['a,b'], remove: [] });
check(batchEmpty.ok === false && batchEmpty.error?.code === 'knowledge-base/bad-request' && batchNoPaths.ok === false && batchNoPaths.error?.code === 'knowledge-base/bad-request' && batchBadTag.ok === false && batchBadTag.error?.code === 'knowledge-base/bad-request', 'batch tag rejects empty changes, empty selections and invalid tag names');
const batch1 = await call('tags.batch', { paths: [docA, docB, '知识/不存在.md'], add: ['批加', '#批加'], remove: ['#新标签'] });
check(batch1.ok === true && batch1.value.updated.length === 2 && batch1.value.updated.includes(docA) && batch1.value.updated.includes(docB) && batch1.value.unchanged.length === 0 && batch1.value.added.join('|') === '批加' && batch1.value.removed.join('|') === '新标签' && batch1.value.failed.length === 1 && batch1.value.failed[0].path === '知识/不存在.md' && batch1.value.failed[0].code === 'knowledge-base/not-found', 'batch tag adds/removes tags, deduplicates them and reports missing documents', JSON.stringify(batch1.ok ? batch1.value : batch1.error));
const metaAfterBatch = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(metaAfterBatch.docs?.[docA]?.tags?.join('|') === '保留|批加' && metaAfterBatch.docs?.[docB]?.tags?.join('|') === '独有改|元数据新增|批加', 'batch tag modifications are stored as metadata overrides for both frontmatter and metadata sources');
const batchRepeat = await call('tags.batch', { paths: [docA, docB], add: ['批加'], remove: ['并不存在的标签'] });
check(batchRepeat.ok === true && batchRepeat.value.updated.length === 0 && batchRepeat.value.unchanged.length === 2 && batchRepeat.value.failed.length === 0 && batchRepeat.value.revision === batch1.value.revision, 'a no-op batch tag call reports unchanged documents without bumping the revision');
const overflowTags = Array.from({ length: 20 }, function (_v, i) { return '批量溢出' + i; });
const batchOverflow = await call('tags.batch', { paths: [docA, docB], add: overflowTags });
check(batchOverflow.ok === true && batchOverflow.value.updated.length === 0 && batchOverflow.value.failed.length === 2 && batchOverflow.value.failed.every(function (f) { return f.code === 'knowledge-base/bad-request'; }), 'batch additions that would exceed 20 tags fail per document');
const rawABeforeWrite = fs.readFileSync(path.join(testVault, docA), 'utf8');
const detailABatch = await call('doc.get', { path: docA });
const detailBBatch = await call('doc.get', { path: docB });
check(detailABatch.ok === true && detailABatch.value.tagSource === 'meta' && detailABatch.value.tags.join('|') === '保留|批加' && detailBBatch.ok === true && detailBBatch.value.tagSource === 'meta' && detailBBatch.value.tags.join('|') === '独有改|元数据新增|批加', 'doc.get shows metadata-sourced batch tags');
const batchWriteRes = await call('tags.batchWrite', {
  paths: [docA, docB, docC, '收件箱/导入测试.txt'],
  bases: { [docA]: { mtime: detailABatch.value.mtime - 10000, size: detailABatch.value.size }, [docB]: { mtime: detailBBatch.value.mtime, size: detailBBatch.value.size } },
});
check(batchWriteRes.ok === true && batchWriteRes.value.written.length === 1 && batchWriteRes.value.written[0] === docB && batchWriteRes.value.unchanged.length === 0 && batchWriteRes.value.failed.length === 1 && batchWriteRes.value.failed[0].path === docA && batchWriteRes.value.failed[0].code === 'knowledge-base/conflict' && batchWriteRes.value.skipped.length === 2 && batchWriteRes.value.skipped.find(function (s) { return s.path === docC; })?.reason === 'not-meta' && batchWriteRes.value.skipped.find(function (s) { return s.path === '收件箱/导入测试.txt'; })?.reason === 'not-markdown', 'batch write-back handles writes, stale bases, unchanged sources and skipped reasons', JSON.stringify(batchWriteRes.ok ? batchWriteRes.value : batchWriteRes.error));
const rawAAfterWrite = fs.readFileSync(path.join(testVault, docA), 'utf8');
const rawBAfterWrite = fs.readFileSync(path.join(testVault, docB), 'utf8');
const metaAfterBatchWrite = JSON.parse(fs.readFileSync(path.join(testVault, '.kb/meta.json'), 'utf8'));
check(rawAAfterWrite === rawABeforeWrite && !rawBAfterWrite.includes('新标签') && rawBAfterWrite.includes('tags: [独有改, 元数据新增, 批加]') && (rawBAfterWrite.match(/^---$/gm) || []).length === 2 && rawBAfterWrite.includes('琥珀望远镜记录：标签先存元数据。'), 'batch write-back rewrites only the frontmatter tags line of the valid target and leaves the conflicted file untouched');
check(metaAfterBatchWrite.docs?.[docB] === undefined && metaAfterBatchWrite.docs?.[docA]?.tags?.join('|') === '保留|批加', 'batch write-back removes only the metadata override that was written to the file');
const detailBAfterBatch = await call('doc.get', { path: docB });
check(detailBAfterBatch.ok === true && detailBAfterBatch.value.tagSource === 'frontmatter' && detailBAfterBatch.value.tags.join('|') === '独有改|元数据新增|批加' && detailBAfterBatch.value.frontmatterTags.join('|') === '独有改|元数据新增|批加', 'doc.get reflects batch tags written back into frontmatter');
const batchBackups = await call('backup.list', { path: docB });
check(batchBackups.ok === true && batchBackups.value.items.length >= 1, 'batch write-back keeps a backup before rewriting the document');
const batchWriteAgain = await call('tags.batchWrite', { paths: [docA, docB], bases: { [docA]: { mtime: detailABatch.value.mtime - 10000, size: detailABatch.value.size }, [docB]: { mtime: detailBAfterBatch.value.mtime, size: detailBAfterBatch.value.size } } });
check(batchWriteAgain.ok === true && batchWriteAgain.value.written.length === 0 && batchWriteAgain.value.failed.length === 1 && batchWriteAgain.value.failed[0].path === docA && batchWriteAgain.value.skipped.find(function (s) { return s.path === docB; })?.reason === 'not-meta', 'repeated batch write-back skips documents already sourced from frontmatter');
const badWriteNoPaths = await call('tags.batchWrite', { paths: [] });
check(badWriteNoPaths.ok === false && badWriteNoPaths.error?.code === 'knowledge-base/bad-request', 'batch write-back requires a non-empty selection');
for (const id of [ruleColId, colTextId, colMergedId]) { await call('collections.delete', { id: id }); }
const colsAfterCleanup = await call('collections.list');
check(colsAfterCleanup.ok === true && colsAfterCleanup.value.collections.length === 0, 'classification pro cleanup removes only temporary collections');

// Flush pending changes so a fresh Host can prove a warm start reuses the index.
const flushedBeforeRestart = await call('tree');
// Applying a fresh Host instance must load the persisted vault path.
let rpc2 = null;
const fakeCtx2 = {
  connection: { rpc: { handle(_channel, fn) { rpc2 = fn; return function () {}; } } },
  effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') effectDisposers.push(cleanup); },
};
host.apply(fakeCtx2);
const status2 = await rpc2('status', {}, null, owner);
check(status2.ok === true && status2.value?.root === realVault && status2.value?.revision >= 0, 'new Host instance reloads persisted root');
check(status2.ok === true && status2.value?.index?.backend === 'sqlite' && status2.value.index.indexedDocs === flushedBeforeRestart.value.docs.length, 'new Host reopens the persisted SQLite index');
check(status2.ok === true && status2.value?.index?.lastSync?.updated === 0 && status2.value.index.lastSync?.unchanged === flushedBeforeRestart.value.docs.length, 'warm start reuses unchanged index rows', JSON.stringify(status2.value?.index?.lastSync));
const warmSearch = await rpc2('search', { query: 'quantum' }, null, owner);
check(warmSearch.ok === true && warmSearch.value.total === 1 && warmSearch.value.results[0]?.path === '外部新增.md' && warmSearch.value.indexInfo?.method === 'fts5', 'reopened index answers FTS5 queries');
const badRoot = await rpc2('root.set', { root: path.join(checkTemp, 'missing-dir') }, null, owner);
check(badRoot.ok === false && badRoot.error?.code === 'knowledge-base/bad-root', 'missing root rejected');
const relativeRoot = await rpc2('root.set', { root: 'relative/path' }, null, owner);
check(relativeRoot.ok === false && relativeRoot.error?.code === 'knowledge-base/bad-root', 'relative root rejected');
// 5b. Search pro: synonyms, history/suggestions, fuzzy typo tolerance and local similarity fallback.
const searchVault = path.join(checkTemp, 'search-vault');
fs.mkdirSync(searchVault, { recursive: true });
fs.writeFileSync(path.join(searchVault, '指南.md'), '---\ntitle: 本地检索指南\ntags: [知识组织, 检索]\n---\n\n# 本地检索指南\n\n索引卡片按顺序放好，太阳升起时整理线索。\n', 'utf8');
fs.writeFileSync(path.join(searchVault, '花园.md'), '# 量子花园\n\n清晨露水挂在花瓣上，院子里很安静。\n', 'utf8');
fs.writeFileSync(path.join(searchVault, '星夜漫游.md'), '# 星夜漫游\n\n我们在山谷里看银河与流星，慢慢走回营地。\n', 'utf8');
fs.writeFileSync(path.join(searchVault, '图片笔记.md'), '# 图像与图像速记\n\n这里记录采集到的画面素材。\n', 'utf8');
fs.writeFileSync(path.join(searchVault, '航海日志.md'), '# 航海日志\n\n今天海面平静，适合记录航行。\n', 'utf8');
const searchRoot = await call('root.set', { root: searchVault });
check(searchRoot.ok === true, 'search fixture vault selected');
const synInitial = await call('search.synonyms.get');
const synDefaults = synInitial.ok ? synInitial.value.defaults : [];
check(synInitial.ok === true && Array.isArray(synInitial.value.groups) && synInitial.value.groups.length >= 6 && synInitial.value.groups.some(function (g) { return g.includes('检索') && g.includes('查找'); }), 'default synonym groups loaded from Host');
const synSearch = await call('search', { query: '搜索' });
check(synSearch.ok === true && synSearch.value.total === 1 && synSearch.value.results[0]?.path === '指南.md' && synSearch.value.mode === 'synonym' && synSearch.value.synonymUsed === true && synSearch.value.indexInfo?.method === 'sqlite-instr', 'default synonym expands a short query through SQLite candidates', JSON.stringify(synSearch.ok ? { total: synSearch.value.total, mode: synSearch.value.mode, method: synSearch.value.indexInfo?.method } : synSearch.error));
check(synSearch.ok === true && synSearch.value.highlightTerms.includes('检索') && synSearch.value.expansions?.some(function (e) { return e.term === '搜索' && e.variants.includes('检索'); }), 'synonym search returns expanded highlight terms');
const latinSyn = await call('search', { query: 'img' });
check(latinSyn.ok === true && latinSyn.value.total === 1 && latinSyn.value.results[0]?.path === '图片笔记.md' && latinSyn.value.synonymUsed === true, 'English synonym alias finds Chinese image notes');
const exactSearch = await call('search', { query: '露水' });
check(exactSearch.ok === true && exactSearch.value.total === 1 && exactSearch.value.results[0]?.path === '花园.md' && exactSearch.value.mode === 'exact' && !exactSearch.value.synonymUsed, 'literal query records exact mode');
const fuzzySearch = await call('search', { query: '量子花圆' });
check(fuzzySearch.ok === true && fuzzySearch.value.total === 1 && fuzzySearch.value.results[0]?.path === '花园.md' && fuzzySearch.value.mode === 'fuzzy' && fuzzySearch.value.fuzzyUsed === true && fuzzySearch.value.indexInfo?.method === 'fuzzy', 'typo falls through to fuzzy fallback', JSON.stringify(fuzzySearch.ok ? { total: fuzzySearch.value.total, mode: fuzzySearch.value.mode, results: fuzzySearch.value.results.map(function (r) { return r.path; }) } : fuzzySearch.error));
const fuzzyFiltered = await call('search', { query: '量子花圆', kind: 'text' });
check(fuzzyFiltered.ok === true && fuzzyFiltered.value.total === 0, 'fuzzy fallback still honors kind filters');
const similarSearch = await call('search', { query: '山谷银河漫游' });
check(similarSearch.ok === true && similarSearch.value.total >= 1 && similarSearch.value.results[0]?.path === '星夜漫游.md' && similarSearch.value.mode === 'similarity' && similarSearch.value.similarityUsed === true && similarSearch.value.indexInfo?.method === 'similarity', 'unmatched phrase falls through to local bigram similarity', JSON.stringify(similarSearch.ok ? { total: similarSearch.value.total, mode: similarSearch.value.mode, first: similarSearch.value.results[0]?.path, score: similarSearch.value.results[0]?.score } : similarSearch.error));
const noSearch = await call('search', { query: 'zzzzzzzzzz' });
check(noSearch.ok === true && noSearch.value.total === 0 && noSearch.value.mode === 'exact' && noSearch.value.results.length === 0, 'nonsense query returns an explicit empty exact result');
const badSyn1 = await call('search.synonyms.set', { groups: 'not-an-array' });
const badSyn2 = await call('search.synonyms.set', { groups: [['a,b', 'c']] });
const badSyn3 = await call('search.synonyms.set', { groups: [['x'.repeat(33), 'y']] });
check(badSyn1.ok === false && badSyn1.error?.code === 'knowledge-base/bad-request' && badSyn2.ok === false && badSyn2.error?.code === 'knowledge-base/bad-request' && badSyn3.ok === false && badSyn3.error?.code === 'knowledge-base/bad-request', 'invalid synonym groups are rejected');
const stillDefault = await call('search', { query: '查找' });
check(stillDefault.ok === true && stillDefault.value.total === 1 && stillDefault.value.results[0]?.path === '指南.md', 'rejected synonym config leaves defaults untouched');
const synCustom = await call('search.synonyms.set', { groups: [['远航', '航海日志'], ['晨光', '朝霞']] });
check(synCustom.ok === true && synCustom.value.groups.length === 2 && synCustom.value.groups[0].join('|') === '远航|航海日志', 'custom synonym groups are saved');
let savedSynSettings = null;
try { savedSynSettings = JSON.parse(fs.readFileSync(checkSettings, 'utf8')); } catch (_e) { savedSynSettings = null; }
check(Array.isArray(savedSynSettings?.searchSynonyms) && savedSynSettings.searchSynonyms.length === 2, 'synonym config is persisted in settings');
const customHit = await call('search', { query: '远航' });
check(customHit.ok === true && customHit.value.total === 1 && customHit.value.results[0]?.path === '航海日志.md' && customHit.value.mode === 'synonym' && customHit.value.highlightTerms.includes('航海日志'), 'custom synonyms expand search and highlight the matched alias');
const defaultDisabled = await call('search', { query: '查找' });
check(defaultDisabled.ok === true && defaultDisabled.value.total === 0, 'custom list fully replaces built-in synonyms');
const synEmpty = await call('search.synonyms.set', { groups: [] });
const emptySynSearch = await call('search', { query: '远航' });
const exactAfterEmpty = await call('search', { query: '检索' });
check(synEmpty.ok === true && synEmpty.value.groups.length === 0 && emptySynSearch.ok === true && emptySynSearch.value.total === 0 && exactAfterEmpty.ok === true && exactAfterEmpty.value.mode === 'exact' && exactAfterEmpty.value.total === 1, 'empty synonym list disables expansion without breaking literal search');
const synRestore = await call('search.synonyms.set', { groups: synDefaults });
check(synRestore.ok === true && synRestore.value.groups.length === synDefaults.length && synRestore.value.groups.some(function (g) { return g.includes('检索'); }), 'built-in synonym defaults can be restored');
const hist1 = await call('search.history.add', { query: '  量子   花园  ' });
const hist2 = await call('search.history.add', { query: '检索' });
check(hist1.ok === true && hist1.value.history[0] === '量子 花园' && hist2.ok === true && hist2.value.history[0] === '检索' && hist2.value.history[1] === '量子 花园', 'history normalizes whitespace and keeps newest first');
for (let i = 0; i < 14; i++) await call('search.history.add', { query: '查询 ' + i });
const histMany = await call('search.history.add', { query: '查询 13' });
check(histMany.ok === true && histMany.value.history.length === 12 && histMany.value.history[0] === '查询 13' && histMany.value.history.filter(function (h) { return h === '查询 13'; }).length === 1, 'history is capped at 12 entries and deduplicates');
const suggestTitle = await call('search.suggest', { query: '星夜' });
check(suggestTitle.ok === true && suggestTitle.value.titles[0]?.path === '星夜漫游.md' && suggestTitle.value.history.length === 12, 'suggest ranks a title prefix and returns history');
const suggestTag = await call('search.suggest', { query: '知识' });
check(suggestTag.ok === true && suggestTag.value.tags.some(function (t) { return t.name === '知识组织'; }), 'suggest filters tag suggestions by prefix');
const switchAway = await call('root.set', { root: demoDir });
const otherHistory = await call('search.suggest', { query: '' });
const switchBack = await call('root.set', { root: searchVault });
const ownHistory = await call('search.suggest', { query: '' });
check(switchAway.ok === true && otherHistory.ok === true && otherHistory.value.history.length === 0 && switchBack.ok === true && ownHistory.ok === true && ownHistory.value.history[0] === '查询 13', 'search history is isolated per vault root');
const clearedHist = await call('search.history.clear');
const afterClearHist = await call('search.suggest', { query: '' });
check(clearedHist.ok === true && clearedHist.value.history.length === 0 && afterClearHist.ok === true && afterClearHist.value.history.length === 0, 'search history clears only the active vault');

// 6. Real OOXML / HTML / PDF fixtures against the Host (the browser renderers are exercised separately).
const previewDir = path.join(checkTemp, 'preview-vault');
const previewGen = spawnSync(process.execPath, [path.join(root, 'scripts/make-preview-fixtures.mjs'), previewDir], { stdio: 'inherit' });
check(previewGen.status === 0 && fs.existsSync(path.join(previewDir, '办公预览/季度复盘.docx')) && fs.existsSync(path.join(previewDir, '办公预览/数据表.xlsx')) && fs.existsSync(path.join(previewDir, '办公预览/路线图.pptx')) && fs.existsSync(path.join(previewDir, '网页/HTML 示例.html')) && fs.existsSync(path.join(previewDir, '网页/可搜索手册.pdf')), 'fixture generator writes five real preview documents', previewGen.error ? previewGen.error.message : 'exit ' + previewGen.status);
// The inline PNG is a real fixture image rendered by the DOCX and PPTX previews.
// Validate its CRCs and decompressed scanlines so a corrupt base64 constant fails here.
function pngFixtureIsIntact(buf) {
  try {
    if (buf.length < 33 || buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return false;
    let at = 8; let width = 0; let height = 0; const data = []; let ended = false;
    while (at + 12 <= buf.length) {
      const len = buf.readUInt32BE(at); const type = buf.toString('ascii', at + 4, at + 8);
      const body = buf.subarray(at + 8, at + 8 + len);
      if (at + 12 + len > buf.length || crc32(buf.subarray(at + 4, at + 8 + len)) !== buf.readUInt32BE(at + 8 + len)) return false;
      if (type === 'IHDR') { width = body.readUInt32BE(0); height = body.readUInt32BE(4); }
      if (type === 'IDAT') data.push(body); if (type === 'IEND') { ended = true; break; }
      at += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(data));
    return ended && width === 32 && height === 32 && raw.length === height * (width * 3 + 1);
  } catch (_error) { return false; }
}
const pngConstant = /const PNG = Buffer\.from\('([^']+)'/.exec(read('scripts/make-preview-fixtures.mjs'));
check(!!pngConstant && pngFixtureIsIntact(Buffer.from(pngConstant[1], 'base64')), 'preview fixture PNG is a valid 32x32 image with intact chunks');
const previewRoot = await rpc2('root.set', { root: previewDir }, null, owner);
check(previewRoot.ok === true, 'preview fixture vault accepted as a root');
const previewTree = await rpc2('tree', {}, null, owner);
const previewDocs = previewTree.ok ? previewTree.value.docs : [];
const previewBy = function (rel) { return previewDocs.find(function (d) { return d.path === rel; }); };
check(previewDocs.length === 5 && ['docx', 'xlsx', 'pptx'].every(function (ext) { return previewDocs.filter(function (d) { return d.kind === 'office' && d.ext === ext; }).length === 1; }) && previewBy('网页/HTML 示例.html')?.kind === 'code' && previewBy('网页/可搜索手册.pdf')?.kind === 'pdf', 'tree classifies Office, HTML and PDF fixtures', JSON.stringify(previewDocs.map(function (d) { return [d.path, d.kind, d.ext]; })));
const officeGet = await rpc2('doc.get', { path: '办公预览/季度复盘.docx' }, null, owner);
check(officeGet.ok === true && officeGet.value.kind === 'office' && officeGet.value.editable === false && officeGet.value.content == null, 'Office documents open read-only without leaking binary as text');
const officeBytes = await rpc2('doc.bytes', { path: '办公预览/数据表.xlsx' }, null, owner);
const decodedOffice = officeBytes.ok ? Buffer.from(officeBytes.value.base64, 'base64') : Buffer.alloc(0);
check(officeBytes.ok === true && officeBytes.value.mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' && decodedOffice.length === officeBytes.value.size && decodedOffice[0] === 0x50 && decodedOffice[1] === 0x4b, 'doc.bytes serves XLSX with the official MIME type and intact ZIP bytes');
const officeCollection = await rpc2('collections.save', { name: 'Office 预览验收', query: '季度', kind: 'office', tag: '', folder: '办公预览', description: '临时验收' }, null, owner);
check(officeCollection.ok === true && officeCollection.value.collections?.find(function (c) { return c.id === officeCollection.value.collection?.id; })?.count === 1, 'smart collections accept the office kind and return live counts', JSON.stringify(officeCollection.value || officeCollection.error));
if (officeCollection.ok) await rpc2('collections.delete', { id: officeCollection.value.collection.id }, null, owner);
// 7. Single-document export and system open (dry run).
const pdfExport = await rpc2('doc.export', { path: '网页/可搜索手册.pdf', format: 'html', content: '<p>x</p>' }, null, owner);
check(pdfExport.ok === false && pdfExport.error?.code === 'knowledge-base/unsupported', 'non-text previews are refused by in-panel export');
const htmlMdExport = await rpc2('doc.export', { path: '网页/HTML 示例.html', format: 'md', content: '# x' }, null, owner);
check(htmlMdExport.ok === false && htmlMdExport.error?.code === 'knowledge-base/unsupported', 'Markdown source export is limited to Markdown documents');
process.env.KB_OPEN_DRY_RUN = '1';
const dryOpen = await rpc2('doc.openExternal', { path: '网页/可搜索手册.pdf' }, null, owner);
check(dryOpen.ok === true && dryOpen.value?.opened === true && dryOpen.value?.dryRun === true && typeof dryOpen.value?.command === 'string' && dryOpen.value.path === '网页/可搜索手册.pdf', 'doc.openExternal launches the platform opener for an indexed file (dry run)');
const dryMissing = await rpc2('doc.openExternal', { path: '网页/不存在.pdf' }, null, owner);
check(dryMissing.ok === false && dryMissing.error?.code === 'knowledge-base/not-found', 'doc.openExternal rejects missing documents');
const dryEscape = await rpc2('doc.openExternal', { path: '../outside.txt' }, null, owner);
check(dryEscape.ok === false && dryEscape.error?.code === 'knowledge-base/bad-path', 'doc.openExternal refuses paths outside the vault');
delete process.env.KB_OPEN_DRY_RUN;
const exportVault = path.join(checkTemp, 'export-vault');
fs.mkdirSync(exportVault, { recursive: true });
const originalMd = '# 原始文章\n\n原始正文。\n';
const originalTxt = 'plain text line\n';
fs.writeFileSync(path.join(exportVault, '文章.md'), originalMd, 'utf8');
fs.writeFileSync(path.join(exportVault, '说明.txt'), originalTxt, 'utf8');
const exportRoot = await rpc2('root.set', { root: exportVault }, null, owner);
check(exportRoot.ok === true, 'export fixture vault selected');
const firstMd = await rpc2('doc.export', { path: '文章.md', format: 'md', content: '# 导出标题\n\n导出正文。\n' }, null, owner);
check(firstMd.ok === true && firstMd.value?.format === 'md' && firstMd.value.path.startsWith('.kb/exports/') && firstMd.value.path.endsWith('.md') && fs.existsSync(firstMd.value.absolutePath) && fs.readFileSync(firstMd.value.absolutePath, 'utf8') === '# 导出标题\n\n导出正文。\n', 'doc.export writes Markdown into .kb/exports', JSON.stringify(firstMd));
check(fs.readFileSync(path.join(exportVault, '文章.md'), 'utf8') === originalMd, 'doc.export never overwrites the source document');
const secondMd = await rpc2('doc.export', { path: '文章.md', format: 'md', content: '# 第二份\n' }, null, owner);
check(secondMd.ok === true && secondMd.value.path !== firstMd.value.path && /^\.kb\/exports\/文章-\d{14}(?:-\d+)?\.md$/.test(secondMd.value.path) && fs.existsSync(secondMd.value.absolutePath), 'repeated exports receive distinct filenames');
const exportTxt = await rpc2('doc.export', { path: '说明.txt', format: 'txt', content: 'exported plain text\n' }, null, owner);
check(exportTxt.ok === true && exportTxt.value.path.endsWith('.txt') && fs.readFileSync(exportTxt.value.absolutePath, 'utf8') === 'exported plain text\n', 'doc.export writes plain text');
const exportHtml = await rpc2('doc.export', { path: '说明.txt', format: 'html', content: '<!doctype html><html><body><h1>Export</h1></body></html>' }, null, owner);
check(exportHtml.ok === true && exportHtml.value.path.endsWith('.html') && fs.readFileSync(exportHtml.value.absolutePath, 'utf8').includes('<h1>Export</h1>'), 'doc.export writes self-contained HTML');
const badFormat = await rpc2('doc.export', { path: '文章.md', format: 'exe', content: 'x' }, null, owner);
check(badFormat.ok === false && badFormat.error?.code === 'knowledge-base/bad-request', 'doc.export rejects unsupported target formats');
const missingContent = await rpc2('doc.export', { path: '文章.md', format: 'md' }, null, owner);
check(missingContent.ok === false && missingContent.error?.code === 'knowledge-base/bad-request', 'doc.export requires content');
const exportEscape = await rpc2('doc.export', { path: '../outside.md', format: 'html', content: 'x' }, null, owner);
check(exportEscape.ok === false && exportEscape.error?.code === 'knowledge-base/bad-path', 'doc.export refuses paths outside the vault');
const exportLeftovers = fs.readdirSync(path.join(exportVault, '.kb', 'exports')).filter(function (name) { return /\.tmp-/.test(name); });
check(exportLeftovers.length === 0, 'doc.export leaves no temporary files');

// 8. Feature switches: persistence, Host guards and restoration.
const featureVault = path.join(checkTemp, 'feature-vault');
fs.mkdirSync(featureVault, { recursive: true });
fs.writeFileSync(path.join(featureVault, '笔记.md'), '# 功能开关验收\n\n本地内容。\n', 'utf8');
await rpc2('root.set', { root: featureVault }, null, owner);
const featGet = await rpc2('features.get', {}, null, owner);
const featKeys = ['import', 'export', 'print', 'openExternal', 'stats', 'compare', 'graph'];
check(featGet.ok === true && featKeys.every(function (k) { return featGet.value?.features?.[k] === true && featGet.value?.defaults?.[k] === true; }), 'features.get returns all seven switches enabled by default');
const featBad = await rpc2('features.set', { features: { stats: 'off' } }, null, owner);
check(featBad.ok === false && featBad.error?.code === 'knowledge-base/bad-request', 'features.set rejects non-boolean values');
const featPartial = await rpc2('features.set', { features: { stats: false } }, null, owner);
check(featPartial.ok === true && featPartial.value?.features?.stats === false && featPartial.value?.features?.graph === true, 'features.set updates one switch and preserves the others', JSON.stringify(featPartial));
let statusAfterFeature = await rpc2('status', {}, null, owner);
check(statusAfterFeature.ok === true && statusAfterFeature.value?.features?.stats === false && statusAfterFeature.value?.features?.compare === true, 'status reports the saved feature switches');
let persistedSettings = {};
try { persistedSettings = JSON.parse(fs.readFileSync(checkSettings, 'utf8')); } catch (_e) { persistedSettings = {}; }
check(persistedSettings?.features?.stats === false && persistedSettings?.features?.graph === true, 'feature switches are persisted in DSH settings');
const featOff = await rpc2('features.set', { features: { import: false, export: false, openExternal: false, stats: false, graph: false, print: false, compare: false } }, null, owner);
check(featOff.ok === true && featKeys.every(function (k) { return featOff.value?.features?.[k] === false; }) && featOff.value?.features?.print === false && featOff.value?.features?.compare === false, 'all seven switches can be turned off together');
const offGraph = await rpc2('graph', {}, null, owner);
const offStats = await rpc2('stats', {}, null, owner);
check(offGraph.ok === false && offGraph.error?.code === 'knowledge-base/feature-disabled' && offStats.ok === false && offStats.error?.code === 'knowledge-base/feature-disabled', 'Host refuses graph and stats RPCs when their switches are off');
const offImport = await rpc2('doc.import', { dir: '', name: '阻断导入.md', data: Buffer.from('# 不应写入').toString('base64') }, null, owner);
check(offImport.ok === false && offImport.error?.code === 'knowledge-base/feature-disabled' && !fs.existsSync(path.join(featureVault, '阻断导入.md')), 'disabled import writes nothing to disk');
const offDocExport = await rpc2('doc.export', { path: '笔记.md', format: 'md', content: '# 不应导出\n' }, null, owner);
const offColExport = await rpc2('collections.export', { id: 'col-missing', format: 'zip' }, null, owner);
check(offDocExport.ok === false && offDocExport.error?.code === 'knowledge-base/feature-disabled' && offColExport.ok === false && offColExport.error?.code === 'knowledge-base/feature-disabled' && !fs.existsSync(path.join(featureVault, '.kb', 'exports')), 'disabled export refuses document and collection export without creating files');
process.env.KB_OPEN_DRY_RUN = '1';
const offOpen = await rpc2('doc.openExternal', { path: '笔记.md' }, null, owner);
check(offOpen.ok === false && offOpen.error?.code === 'knowledge-base/feature-disabled', 'disabled external-open rejects before launching anything');
const featOn = await rpc2('features.set', { features: { import: true, export: true, openExternal: true, stats: true, graph: true, print: true, compare: true } }, null, owner);
check(featOn.ok === true && featKeys.every(function (k) { return featOn.value?.features?.[k] === true; }), 'all switches can be restored to enabled');
const onGraph = await rpc2('graph', {}, null, owner);
const onStats = await rpc2('stats', {}, null, owner);
const onImport = await rpc2('doc.import', { dir: '', name: '恢复导入.md', data: Buffer.from('# 恢复\n').toString('base64') }, null, owner);
const onExport = await rpc2('doc.export', { path: '笔记.md', format: 'md', content: '# 恢复导出\n' }, null, owner);
const onOpen = await rpc2('doc.openExternal', { path: '笔记.md' }, null, owner);
const onColMissing = await rpc2('collections.export', { id: 'col-missing', format: 'zip' }, null, owner);
check(onGraph.ok === true && onStats.ok === true && onImport.ok === true && fs.existsSync(path.join(featureVault, '恢复导入.md')) && onExport.ok === true && fs.existsSync(onExport.value.absolutePath) && onOpen.ok === true && onOpen.value?.dryRun === true && onColMissing.ok === false && onColMissing.error?.code === 'knowledge-base/not-found', 're-enabled switches restore graph, stats, import, export and external-open behavior');
delete process.env.KB_OPEN_DRY_RUN;
const finalFeatures = await rpc2('features.get', {}, null, owner);
check(finalFeatures.ok === true && featKeys.every(function (k) { return finalFeatures.value?.features?.[k] === true; }), 'feature switches end enabled after verification');

// 9. Configurable actual-vault location: persist through root.set(asLibrary) and preserve it while demo is active.
const actualVault = path.join(checkTemp, 'actual-vault');
const otherActualVault = path.join(checkTemp, 'actual-vault-two');
fs.mkdirSync(actualVault, { recursive: true });
fs.mkdirSync(otherActualVault, { recursive: true });
fs.writeFileSync(path.join(actualVault, '实际库.md'), '# 实际库\n\n自定义位置。\n', 'utf8');
const realActualVault = fs.realpathSync(actualVault);
const realDemoVault = fs.realpathSync(demoDir);
const chooseActual = await rpc2('root.set', { root: actualVault, asLibrary: true }, null, owner);
check(chooseActual.ok === true && chooseActual.value?.root === realActualVault && chooseActual.value?.libraryRoot === realActualVault && !('defaultRoot' in chooseActual.value) && chooseActual.value?.isDemo === false, 'root.set asLibrary activates the chosen folder and reports it as the actual library');
let actualSettings = {};
try { actualSettings = JSON.parse(fs.readFileSync(checkSettings, 'utf8')); } catch (_e) { actualSettings = {}; }
check(actualSettings.root === realActualVault && actualSettings.libraryRoot === realActualVault, 'chosen actual-vault path is persisted in settings alongside the current root');
const demoAgain = await rpc2('root.set', { root: demoDir }, null, owner);
check(demoAgain.ok === true && demoAgain.value?.isDemo === true && demoAgain.value?.libraryRoot === realActualVault, 'switching to demo keeps the custom actual-vault path');
const reuseActual = await rpc2('root.set', { root: demoAgain.value?.libraryRoot || '' }, null, owner);
check(reuseActual.ok === true && reuseActual.value?.root === realActualVault && reuseActual.value?.libraryRoot === realActualVault, 'actual vault card can switch back to the remembered custom folder');
const rejectDemoAsActual = await rpc2('root.set', { root: demoDir, asLibrary: true }, null, owner);
let settingsAfterReject = {};
try { settingsAfterReject = JSON.parse(fs.readFileSync(checkSettings, 'utf8')); } catch (_e) { settingsAfterReject = {}; }
check(rejectDemoAsActual.ok === false && rejectDemoAsActual.error?.code === 'knowledge-base/bad-root' && settingsAfterReject.libraryRoot === realActualVault, 'built-in demo vault is rejected as an actual-vault path without changing saved settings');
const chooseAnother = await rpc2('root.set', { root: otherActualVault, asLibrary: true }, null, owner);
check(chooseAnother.ok === true && chooseAnother.value?.libraryRoot === fs.realpathSync(otherActualVault) && chooseAnother.value?.root === fs.realpathSync(otherActualVault), 'choosing a new actual-vault folder replaces the previously saved path');
const chooseSameAgain = await rpc2('root.set', { root: otherActualVault, asLibrary: true }, null, owner);
let sameSettings = {};
try { sameSettings = JSON.parse(fs.readFileSync(checkSettings, 'utf8')); } catch (_e) { sameSettings = {}; }
check(chooseSameAgain.ok === true && chooseSameAgain.value?.root === fs.realpathSync(otherActualVault) && chooseSameAgain.value?.libraryRoot === fs.realpathSync(otherActualVault) && sameSettings.root === fs.realpathSync(otherActualVault) && sameSettings.libraryRoot === fs.realpathSync(otherActualVault), 're-selecting the active folder as the actual vault still persists it');
await rpc2('root.set', { root: demoDir }, null, owner);

for (const disposeFn of effectDisposers) { try { disposeFn(); } catch (_e) { /* ignore */ } }
try { fs.rmSync(checkTemp, { recursive: true, force: true }); } catch (_e) { /* temp cleanup best effort */ }
check(fs.existsSync(demoDir) && !fs.existsSync(path.join(demoDir, '.kb')), 'demo vault untouched by foundation tests');
console.log('');
console.log(passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  console.log('Failures:');
  for (const failure of failures) console.log('  - ' + failure);
  process.exitCode = 1;
}
