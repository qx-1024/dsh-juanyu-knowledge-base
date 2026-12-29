import React, { useState } from 'react';
import { ModalShell } from './modal-shell.jsx';
import { Icon } from './icons.jsx';
import { copyTableModel, serializeMarkdownTable } from './markdown-tools.js';

const ALIGN_LABELS = { none: '默认', left: '左对齐', center: '居中', right: '右对齐' };
const ALIGN_ORDER = ['none', 'left', 'center', 'right'];

export function TableEditorDialog({ initial, onApply, onClose }) {
  const [model, setModel] = useState(function () { return copyTableModel(initial); });
  const rows = model.rows; const cols = Math.max.apply(null, rows.map(function (r) { return r.length; }).concat([1]));
  const aligns = Array.from({ length: cols }, function (_v, i) { return (model.aligns && model.aligns[i]) || 'none'; });

  function setCell(r, c, value) {
    setModel(function (prev) {
      const nextRows = prev.rows.map(function (row) { return row.slice(); });
      while (nextRows[r].length < cols) nextRows[r].push('');
      nextRows[r][c] = value;
      return { rows: nextRows, aligns: prev.aligns.slice() };
    });
  }
  function addRow() {
    setModel(function (prev) {
      const nextRows = prev.rows.map(function (row) { return row.slice(); });
      nextRows.push(Array.from({ length: cols }, function () { return ''; }));
      return { rows: nextRows, aligns: prev.aligns.slice() };
    });
  }
  function removeRow(r) {
    if (r === 0 || rows.length <= 2) return;
    setModel(function (prev) { return { rows: prev.rows.filter(function (_row, i) { return i !== r; }), aligns: prev.aligns.slice() }; });
  }
  function addCol() {
    setModel(function (prev) {
      const nextRows = prev.rows.map(function (row) { return row.concat(['']); });
      const nextAligns = prev.aligns.slice(); nextAligns[cols] = 'none';
      return { rows: nextRows, aligns: nextAligns };
    });
  }
  function removeCol(c) {
    if (cols <= 1) return;
    setModel(function (prev) {
      return {
        rows: prev.rows.map(function (row) { return row.filter(function (_cell, i) { return i !== c; }); }),
        aligns: prev.aligns.filter(function (_a, i) { return i !== c; }),
      };
    });
  }
  function cycleAlign(c) {
    setModel(function (prev) {
      const nextAligns = prev.aligns.slice();
      const cur = nextAligns[c] || 'none';
      nextAligns[c] = ALIGN_ORDER[(ALIGN_ORDER.indexOf(cur) + 1) % ALIGN_ORDER.length];
      return { rows: prev.rows.map(function (row) { return row.slice(); }), aligns: nextAligns };
    });
  }

  return (
    <ModalShell label="编辑表格" className="kb-overlay-table" onDismiss={onClose}>
      <div className="kb-modal kb-modal-table" role="document">
        <div className="kb-modal-head">
          <div><div className="kb-eyebrow">TABLE</div><h2>可视化编辑表格</h2></div>
          <button type="button" className="kb-iconbtn" aria-label="关闭" onClick={onClose}><Icon name="close" size={18} /></button>
        </div>
        <div className="kb-modal-body kb-table-editor">
          <p className="kb-table-hint">第一行是表头。保存后会替换光标所在的 Markdown 表格；如果当前文档里没有表格，则插入到光标处。单元格里的竖线会自动转义，换行会转成 <code>&lt;br&gt;</code>。</p>
          <div className="kb-table-scroll">
            <table className="kb-table-grid">
              <thead>
                <tr>
                  <th className="kb-table-rowhead">行</th>
                  {Array.from({ length: cols }, function (_v, c) {
                    return (
                      <th key={c}>
                        <div className="kb-table-colhead">
                          <span>第 {c + 1} 列</span>
                          <div className="kb-table-coltools">
                            <button type="button" className="kb-table-mini" aria-label={'切换第 ' + (c + 1) + ' 列对齐，当前' + ALIGN_LABELS[aligns[c] || 'none']} title="切换对齐方式" onClick={function () { cycleAlign(c); }}>{ALIGN_LABELS[aligns[c] || 'none']}</button>
                            <button type="button" className="kb-table-mini" aria-label={'删除第 ' + (c + 1) + ' 列'} title="删除列" disabled={cols <= 1} onClick={function () { removeCol(c); }}><Icon name="close" size={12} /></button>
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map(function (row, r) {
                  return (
                    <tr key={r} className={r === 0 ? 'is-header' : ''}>
                      <th className="kb-table-rowhead">
                        <span>{r === 0 ? '表头' : '第 ' + r + ' 行'}</span>
                        {r > 0 && <button type="button" className="kb-table-mini" aria-label={'删除第 ' + (r + 1) + ' 行'} title="删除行" disabled={rows.length <= 2} onClick={function () { removeRow(r); }}><Icon name="close" size={12} /></button>}
                      </th>
                      {Array.from({ length: cols }, function (_v, c) {
                        return (
                          <td key={c}>
                            <input className="kb-table-cell" type="text" value={row[c] == null ? '' : row[c]} aria-label={'第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列' + (r === 0 ? '（表头）' : '')} placeholder={r === 0 ? '列标题' : '内容'} onChange={function (e) { setCell(r, c, e.target.value); }} />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="kb-table-actions">
            <button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={addRow}><Icon name="plus" size={14} /> 添加行</button>
            <button type="button" className="kb-btn kb-btn-quiet kb-btn-sm" onClick={addCol}><Icon name="plus" size={14} /> 添加列</button>
          </div>
          <details className="kb-table-source"><summary>查看将要写入的 Markdown</summary><pre>{serializeMarkdownTable(rows, aligns)}</pre></details>
        </div>
        <div className="kb-modal-foot">
          <button type="button" className="kb-btn kb-btn-quiet" onClick={onClose}>取消</button>
          <button type="button" className="kb-btn kb-btn-gold" onClick={function () { onApply({ rows: rows, aligns: aligns }); }}><Icon name="check" size={15} /> 应用到文档</button>
        </div>
      </div>
    </ModalShell>
  );
}
