import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import {
  EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightSpecialChars,
  drawSelection, dropCursor, rectangularSelection, crosshairCursor, highlightActiveLine,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  syntaxHighlighting, HighlightStyle, bracketMatching, foldGutter, foldKeymap,
  indentOnInput, StreamLanguage,
} from '@codemirror/language';
import {
  closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap,
} from '@codemirror/autocomplete';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { tags as t } from '@lezer/highlight';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { python } from '@codemirror/lang-python';
import { xml } from '@codemirror/lang-xml';
import { yaml } from '@codemirror/lang-yaml';
import { sql } from '@codemirror/lang-sql';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { rust } from '@codemirror/lang-rust';
import { php } from '@codemirror/lang-php';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { powerShell } from '@codemirror/legacy-modes/mode/powershell';
import { go } from '@codemirror/legacy-modes/mode/go';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { swift } from '@codemirror/legacy-modes/mode/swift';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';
import { csharp } from '@codemirror/legacy-modes/mode/clike';
import { normalizeLang } from './markdown-view.jsx';
import { applyMarkdownCommand, serializeMarkdownTable, findMarkdownTable, insertOrReplaceTable } from './markdown-tools.js';

// Warm, low-noise syntax colours for the white-paper reading surface.
const kbHighlight = HighlightStyle.define([
  { tag: t.heading, color: '#24211C', fontWeight: '700' },
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.moduleKeyword, t.definitionKeyword], color: '#8C4A2B', fontWeight: '600' },
  { tag: [t.string, t.docString, t.special(t.string), t.regexp, t.character], color: '#3E7155' },
  { tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom], color: '#9A5C2A' },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: '#8F887C', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.definition(t.variableName)], color: '#3C587A' },
  { tag: [t.typeName, t.className, t.namespace], color: '#76552F' },
  { tag: [t.propertyName, t.attributeName, t.attributeValue], color: '#5B4B78' },
  { tag: [t.tagName], color: '#8C4A2B' },
  { tag: [t.link, t.url], color: '#396D78', textDecoration: 'underline' },
  { tag: t.monospace, fontFamily: 'var(--kb-mono)' },
  { tag: [t.meta, t.processingInstruction, t.annotation], color: '#8A7B67' },
  { tag: t.invalid, color: '#B4472F' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.quote, color: '#6F6659' },
  { tag: t.contentSeparator, color: '#BCA98D', fontWeight: '700' },
  { tag: [t.list, t.labelName], color: '#8C4A2B' },
  { tag: t.escape, color: '#B08A55' },
]);

const kbTheme = EditorView.theme({
  '&': { height: '100%', backgroundColor: '#FFFDF9', color: '#292823', fontSize: '13.5px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--kb-mono)', lineHeight: '1.9', overflow: 'auto' },
  '.cm-content': { padding: '22px 0 80px', caretColor: '#9A7239' },
  '.cm-line': { padding: '0 26px 0 16px' },
  '.cm-gutters': { backgroundColor: '#FAF7F1', color: '#B1AA9E', border: 'none', borderRight: '1px solid #EEE8DD' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 14px 0 12px', minWidth: '46px' },
  '.cm-activeLine': { backgroundColor: 'rgba(154,114,57,.055)' },
  '.cm-activeLineGutter': { backgroundColor: '#F3EEE5', color: '#7A6B53' },
  '.cm-foldGutter .cm-gutterElement': { color: '#B3AAA0', padding: '0 6px', cursor: 'pointer' },
  '.cm-selectionBackground,&.cm-focused .cm-selectionBackground,::selection': { backgroundColor: '#EDE1CB !important' },
  '.cm-cursor,.cm-dropCursor': { borderLeftColor: '#9A7239' },
  '.cm-panels': { backgroundColor: '#F7F4EF', color: '#292823', borderColor: '#E5DFD5' },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid #E5DFD5' },
  '.cm-panels.cm-panels-bottom': { borderTop: '1px solid #E5DFD5' },
  '.cm-panel input,.cm-panel button': { font: 'inherit' },
  '.cm-searchMatch': { backgroundColor: '#F4E3B8', outline: '1px solid #D6B26C' },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: '#EAD38B' },
  '.cm-tooltip': { backgroundColor: '#FFFFFF', border: '1px solid #E5DED2', color: '#26241F', borderRadius: '10px', boxShadow: '0 10px 28px rgba(50,40,20,.12)' },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: '#F4EDE1', color: '#1F1E1B' },
  '.cm-matchingBracket': { backgroundColor: 'rgba(154,114,57,.16)', outline: '1px solid #CDB589' },
  '.cm-nonmatchingBracket': { backgroundColor: 'rgba(180,90,70,.14)' },
  '.cm-foldPlaceholder': { backgroundColor: '#F1ECE3', border: '1px solid #DDD4C5', color: '#6E675E', margin: '0 4px' },
  '.cm-placeholder': { color: '#A69E91' },
}, { dark: false });

const FACTORIES = {
  markdown: function () { return markdown({ base: markdownLanguage, codeLanguages: fenceLanguage }); },
  javascript: function () { return javascript(); },
  typescript: function () { return javascript({ typescript: true }); },
  jsx: function () { return javascript({ jsx: true }); },
  tsx: function () { return javascript({ jsx: true, typescript: true }); },
  json: function () { return json(); },
  html: function () { return html(); },
  css: function () { return css(); },
  python: function () { return python(); },
  xml: function () { return xml(); },
  yaml: function () { return yaml(); },
  sql: function () { return sql(); },
  cpp: function () { return cpp(); },
  c: function () { return cpp(); },
  java: function () { return java(); },
  rust: function () { return rust(); },
  php: function () { return php(); },
  bash: function () { return StreamLanguage.define(shell); },
  toml: function () { return StreamLanguage.define(toml); },
  ini: function () { return StreamLanguage.define(toml); },
  ruby: function () { return StreamLanguage.define(ruby); },
  powershell: function () { return StreamLanguage.define(powerShell); },
  go: function () { return StreamLanguage.define(go); },
  lua: function () { return StreamLanguage.define(lua); },
  swift: function () { return StreamLanguage.define(swift); },
  dockerfile: function () { return StreamLanguage.define(dockerFile); },
  csharp: function () { return StreamLanguage.define(csharp); },
};

const FENCE_ALIASES = {
  js: 'javascript', jsx: 'jsx', ts: 'typescript', tsx: 'tsx', jsonc: 'json', json5: 'json',
  py: 'python', python3: 'python', sh: 'bash', zsh: 'bash', shell: 'bash', console: 'bash',
  yml: 'yaml', md: 'markdown', markdown: 'markdown', html5: 'html', htm: 'html', svg: 'xml',
  xml: 'xml', cxx: 'cpp', 'c++': 'cpp', cc: 'cpp', hpp: 'cpp', h: 'cpp', cs: 'csharp',
  'c#': 'csharp', rb: 'ruby', ps1: 'powershell', pwsh: 'powershell', rs: 'rust', kt: 'kotlin',
  dockerfile: 'dockerfile', docker: 'dockerfile', golang: 'go', yaml: 'yaml', ini: 'toml',
};

const supportCache = new Map();
function resolveKey(name) {
  const raw = String(name || '').toLowerCase().replace(/^\./, '');
  const mapped = normalizeLang(raw);
  const key = FENCE_ALIASES[mapped] || FENCE_ALIASES[raw] || mapped;
  return FACTORIES[key] ? key : null;
}
function supportFor(name) {
  const key = resolveKey(name);
  if (!key) return null;
  if (!supportCache.has(key)) supportCache.set(key, FACTORIES[key]());
  return supportCache.get(key);
}
function fenceLanguage(info) {
  const support = supportFor(info);
  return support ? support.language : null;
}

/** Human-readable language label shown in the editor status bar. */
export function editorLanguageLabel(ext) {
  const mapped = normalizeLang(ext);
  return FACTORIES[FENCE_ALIASES[mapped] || mapped] ? mapped : 'text';
}

/**
 * CodeMirror 6 editing surface. The view is created once per mounted document
 * (parents key it by path); external value changes are reconciled without
 * replacing the editor or resetting the cursor when the text already matches.
 */
export function EditorPane({ value, onChange, onSave, ariaLabel, ext, apiRef }) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const applyingRef = useRef(false);
  onChangeRef.current = onChange;
  onSaveRef.current = onSave;

  useEffect(function () {
    const host = hostRef.current;
    if (!host) return undefined;
    const language = supportFor(ext);
    const extensions = [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      autocompletion(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      keymap.of([
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        ...completionKeymap,
        indentWithTab,
        { key: 'Mod-s', preventDefault: true, run: function () { if (onSaveRef.current) onSaveRef.current(); return true; } },
      ]),
      syntaxHighlighting(kbHighlight),
      kbTheme,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': ariaLabel || '编辑文档内容', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
      EditorView.updateListener.of(function (update) {
        if (update.docChanged && !applyingRef.current) onChangeRef.current(update.state.doc.toString());
      }),
    ];
    if (language) extensions.push(language);
    const initial = value == null ? '' : String(value);
    const view = new EditorView({
      state: EditorState.create({ doc: initial, extensions: extensions }),
      parent: host,
    });
    viewRef.current = view;
    if (apiRef) {
      const applyText = function (nextText, selFrom, selTo) {
        const current = view.state.doc.toString();
        const next = nextText == null ? '' : String(nextText);
        if (next === current) return false;
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: next },
          selection: { anchor: Math.max(0, Math.min(next.length, selFrom == null ? 0 : selFrom)), head: Math.max(0, Math.min(next.length, selTo == null ? (selFrom == null ? 0 : selFrom) : selTo)) },
          scrollIntoView: true,
        });
        view.focus();
        return true;
      };
      apiRef.current = {
        runCommand: function (command) {
          const sel = view.state.selection.main;
          const current = view.state.doc.toString();
          const res = applyMarkdownCommand(current, sel.from, sel.to, command);
          return applyText(res.text, res.from, res.to);
        },
        applyText: applyText,
        replaceTable: function (from, to, rows, aligns) {
          const current = view.state.doc.toString();
          const res = insertOrReplaceTable(current, from, to, rows, aligns);
          return applyText(res.text, res.to, res.to);
        },
        tableAtCursor: function () {
          const sel = view.state.selection.main;
          return findMarkdownTable(view.state.doc.toString(), sel.from);
        },
        serializeTable: serializeMarkdownTable,
        getSelection: function () {
          const sel = view.state.selection.main;
          return { from: sel.from, to: sel.to };
        },
        focus: function () { view.focus(); },
        docLength: function () { return view.state.doc.length; },
      };
    }
    view.focus();
    return function () {
      if (apiRef) apiRef.current = null;
      viewRef.current = null;
      view.destroy();
    };
  }, []);

  useEffect(function () {
    const view = viewRef.current;
    if (!view) return;
    const next = value == null ? '' : String(value);
    if (view.state.doc.toString() === next) return;
    applyingRef.current = true;
    try {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
    } finally {
      applyingRef.current = false;
    }
  }, [value]);

  return <div className="kb-cm-host" ref={hostRef} />;
}
