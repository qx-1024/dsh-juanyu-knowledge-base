import React from 'react';

// Compact formatting toolbar for the Markdown source pane. Commands operate on
// the CodeMirror selection and keep focus in the editor after each action.
const GROUPS = [
  [
    { command: 'h1', label: 'H1', title: '一级标题' },
    { command: 'h2', label: 'H2', title: '二级标题' },
    { command: 'h3', label: 'H3', title: '三级标题' },
  ],
  [
    { command: 'bold', label: 'B', title: '粗体 (Ctrl+B)', className: 'is-strong' },
    { command: 'italic', label: 'I', title: '斜体', className: 'is-em' },
    { command: 'strike', label: 'S', title: '删除线', className: 'is-strike' },
    { command: 'code', label: '</>', title: '行内代码', className: 'is-mono' },
  ],
  [
    { command: 'quote', label: '❝', title: '引用' },
    { command: 'bullet', label: '•', title: '无序列表' },
    { command: 'ordered', label: '1.', title: '有序列表' },
    { command: 'task', label: '☑', title: '任务列表' },
  ],
  [
    { command: 'link', label: '链接', title: '插入 Markdown 链接' },
    { command: 'image', label: '图片', title: '插入本地图片引用' },
    { command: 'codeblock', label: '代码块', title: '插入代码块' },
  ],
];

export function MarkdownToolbar({ apiRef, onTable, disabled }) {
  function run(command) {
    const api = apiRef && apiRef.current;
    if (!api) return;
    api.runCommand(command);
  }
  return (
    <div className="kb-md-toolbar" role="toolbar" aria-label="Markdown 格式工具栏">
      {GROUPS.map(function (group, gi) {
        return (
          <React.Fragment key={gi}>
            {gi > 0 && <span className="kb-md-tool-sep" aria-hidden="true" />}
            {group.map(function (item) {
              return <button key={item.command} type="button" className={'kb-md-tool' + (item.className ? ' ' + item.className : '')} title={item.title} aria-label={item.title} disabled={disabled} onMouseDown={function (e) { e.preventDefault(); }} onClick={function () { run(item.command); }}>{item.label}</button>;
            })}
          </React.Fragment>
        );
      })}
      <span className="kb-md-tool-sep" aria-hidden="true" />
      <button type="button" className="kb-md-tool kb-md-tool-table" title="打开可视化表格编辑器：编辑光标所在的 Markdown 表格，没有表格时在光标处插入" aria-label="可视化表格" disabled={disabled} onMouseDown={function (e) { e.preventDefault(); }} onClick={function () { if (apiRef && apiRef.current) apiRef.current.focus(); if (onTable) onTable(); }}>表格…</button>
    </div>
  );
}
