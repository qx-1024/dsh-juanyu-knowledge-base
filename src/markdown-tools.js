// Pure Markdown editing helpers shared by the toolbar and the visual table editor.
// All positions are UTF-16 offsets, matching CodeMirror selections.

export const TABLE_TEMPLATE = '| 列 1 | 列 2 | 列 3 |\n| --- | --- | --- |\n|  |  |  |';

function clamp(value, min, max) {
  const n = Number.isFinite(value) ? value : min;
  return Math.max(min, Math.min(max, n));
}

function wrapRange(text, from, to, before, after, placeholder) {
  const selected = text.slice(from, to);
  if (selected) {
    if (text.slice(Math.max(0, from - before.length), from) === before && text.slice(to, to + after.length) === after) {
      return { text: text.slice(0, from - before.length) + selected + text.slice(to + after.length), from: from - before.length, to: from - before.length + selected.length };
    }
    return { text: text.slice(0, from) + before + selected + after + text.slice(to), from: from + before.length, to: to + before.length };
  }
  const insert = before + placeholder + after;
  return { text: text.slice(0, from) + insert + text.slice(to), from: from + before.length, to: from + before.length + placeholder.length };
}

function lineRange(text, from, to) {
  const start = text.lastIndexOf('\n', Math.max(0, from - 1)) + 1;
  const endIdx = text.indexOf('\n', to);
  const end = endIdx < 0 ? text.length : endIdx;
  return { start: start, end: end };
}

function prefixRule(command) {
  if (command === 'h1') return { exact: /^#\s+/, any: /^#{1,6}\s+/, prefix: '# ', family: /^#{1,6}\s+/ };
  if (command === 'h2') return { exact: /^##\s+/, any: /^#{1,6}\s+/, prefix: '## ', family: /^#{1,6}\s+/ };
  if (command === 'h3') return { exact: /^###\s+/, any: /^#{1,6}\s+/, prefix: '### ', family: /^#{1,6}\s+/ };
  if (command === 'bullet') return { exact: /^[-*+]\s+(?!\[)/, any: /^[-*+]\s+(?!\[)/, prefix: '- ', family: /^[-*+]\s+(?!\[)/ };
  if (command === 'task') return { exact: /^[-*+]\s+\[[ xX]\]\s+/, any: /^[-*+]\s+\[[ xX]\]\s+/, prefix: '- [ ] ', family: /^[-*+]\s+\[[ xX]\]\s+/ };
  if (command === 'ordered') return { exact: /^\d+\.\s+/, any: /^\d+\.\s+/, prefix: '1. ', family: /^\d+\.\s+/ };
  if (command === 'quote') return { exact: /^>\s?/, any: /^>\s?/, prefix: '> ', family: /^>\s?/ };
  return null;
}

function applyLinePrefix(text, from, to, rule) {
  const range = lineRange(text, from, to);
  const segment = text.slice(range.start, range.end);
  const lines = segment.split('\n');
  const nonEmpty = lines.filter(function (line) { return line.trim() !== ''; });
  const probes = nonEmpty.length ? nonEmpty : lines;
  const allHave = probes.every(function (line) { return rule.exact.test(line); });
  const onlyBlank = !nonEmpty.length;
  const nextLines = lines.map(function (line) {
    if (!line.trim()) {
      if (allHave) return line.replace(rule.family, '');
      if (onlyBlank) return rule.prefix + line;
      return line;
    }
    if (allHave) return line.replace(rule.family, '');
    return rule.prefix + line.replace(rule.family, '');
  });
  const nextSegment = nextLines.join('\n');
  const next = text.slice(0, range.start) + nextSegment + text.slice(range.end);
  const caret = range.start + nextSegment.length;
  return { text: next, from: from === to ? caret : range.start, to: caret };
}

export function applyMarkdownCommand(text, from, to, command) {
  const source = text == null ? '' : String(text);
  const a = clamp(from, 0, source.length);
  const b = clamp(to, 0, source.length);
  const start = Math.min(a, b);
  const end = Math.max(a, b);
  switch (command) {
    case 'bold': return wrapRange(source, start, end, '**', '**', '粗体文字');
    case 'italic': return wrapRange(source, start, end, '*', '*', '斜体文字');
    case 'strike': return wrapRange(source, start, end, '~~', '~~', '删除线');
    case 'code': return wrapRange(source, start, end, '`', '`', '行内代码');
    case 'link': return wrapRange(source, start, end, '[', '](https://)', '链接文字');
    case 'image': return wrapRange(source, start, end, '![', '](assets/图片.png)', '图片描述');
    case 'codeblock': {
      const selected = source.slice(start, end);
      const body = selected || '代码';
      const lead = start > 0 && source[start - 1] !== '\n' ? '\n' : '';
      const tail = end < source.length && source[end] !== '\n' ? '\n' : '';
      const block = lead + '```\n' + body + '\n```' + tail;
      const next = source.slice(0, start) + block + source.slice(end);
      const contentStart = start + lead.length + 4;
      return { text: next, from: contentStart, to: contentStart + body.length };
    }
    case 'table': {
      const block = TABLE_TEMPLATE;
      const lead = start > 0 && source[start - 1] !== '\n' ? '\n\n' : '';
      const tail = end < source.length && source[end] !== '\n' ? '\n\n' : '';
      const next = source.slice(0, start) + lead + block + tail + source.slice(end);
      const p = start + lead.length + 2;
      return { text: next, from: p, to: p + '列 1'.length };
    }
    default: break;
  }
  const rule = prefixRule(command);
  if (rule) return applyLinePrefix(source, start, end, rule);
  return { text: source, from: start, to: end };
}

export function markdownCommandLabels() {
  return ['bold', 'italic', 'strike', 'code', 'h1', 'h2', 'h3', 'bullet', 'ordered', 'task', 'quote', 'codeblock', 'link', 'image', 'table'];
}

export function escapeTableCell(value) {
  return String(value == null ? '' : value).replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|').trim();
}

export function splitTableRow(line) {
  let s = String(line || '').trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < s.length && (s[i + 1] === '|' || s[i + 1] === '\\')) { cur += s[i + 1]; i += 1; continue; }
    if (ch === '|') { cells.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function separatorAligns(cells) {
  if (!Array.isArray(cells) || !cells.length) return null;
  const aligns = [];
  for (const raw of cells) {
    const cell = String(raw).trim();
    if (!/^:?-{3,}:?$/.test(cell)) return null;
    if (cell.startsWith(':') && cell.endsWith(':')) aligns.push('center');
    else if (cell.startsWith(':')) aligns.push('left');
    else if (cell.endsWith(':')) aligns.push('right');
    else aligns.push('none');
  }
  return aligns;
}

export function serializeMarkdownTable(rows, aligns) {
  const source = Array.isArray(rows) && rows.length ? rows : [['列 1', '列 2', '列 3']];
  const cols = source.reduce(function (max, row) { return Math.max(max, Array.isArray(row) ? row.length : 0); }, 0) || 1;
  const matrix = source.map(function (row) {
    const out = (Array.isArray(row) ? row : []).slice(0, cols).map(escapeTableCell);
    while (out.length < cols) out.push('');
    return out;
  });
  const lines = [];
  lines.push('| ' + matrix[0].join(' | ') + ' |');
  const sep = [];
  for (let i = 0; i < cols; i += 1) {
    const a = aligns && aligns[i] || 'none';
    sep.push(a === 'left' ? ':---' : a === 'center' ? ':---:' : a === 'right' ? '---:' : '---');
  }
  lines.push('| ' + sep.join(' | ') + ' |');
  for (let r = 1; r < matrix.length; r += 1) lines.push('| ' + matrix[r].join(' | ') + ' |');
  return lines.join('\n');
}

export function copyTableModel(table) {
  const rows = (table && table.rows) ? table.rows.map(function (row) { return row.slice(); }) : [['列 1', '列 2', '列 3'], ['', '', ''], ['', '', '']];
  const aligns = (table && table.aligns) ? table.aligns.slice() : [];
  return { rows: rows, aligns: aligns };
}

export function blankTableModel() {
  return { rows: [['列 1', '列 2', '列 3'], ['', '', ''], ['', '', '']], aligns: ['none', 'none', 'none'] };
}

export function findMarkdownTable(text, pos) {
  const source = text == null ? '' : String(text);
  const target = clamp(pos, 0, source.length);
  const lines = [];
  let offset = 0;
  for (const raw of source.split('\n')) { lines.push({ text: raw, start: offset, end: offset + raw.length }); offset += raw.length + 1; }
  let lineIndex = lines.findIndex(function (l) { return target >= l.start && target <= l.end; });
  if (lineIndex < 0) lineIndex = lines.length - 1;
  if (!lines[lineIndex] || !lines[lineIndex].text.includes('|')) return null;
  let top = lineIndex; while (top > 0 && lines[top - 1].text.trim() && lines[top - 1].text.includes('|')) top -= 1;
  let bottom = lineIndex; while (bottom + 1 < lines.length && lines[bottom + 1].text.trim() && lines[bottom + 1].text.includes('|')) bottom += 1;
  let sepIdx = -1; let aligns = null;
  for (let i = top + 1; i <= bottom; i += 1) {
    const al = separatorAligns(splitTableRow(lines[i].text));
    if (al) { sepIdx = i; aligns = al; break; }
  }
  if (sepIdx < 1) return null;
  const rows = [splitTableRow(lines[sepIdx - 1].text)];
  for (let i = sepIdx + 1; i <= bottom; i += 1) rows.push(splitTableRow(lines[i].text));
  const cols = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
  rows.forEach(function (r) { while (r.length < cols) r.push(''); });
  while (aligns.length < cols) aligns.push('none');
  return { start: lines[sepIdx - 1].start, end: lines[bottom].end, rows: rows, aligns: aligns.slice(0, cols) };
}

export function insertOrReplaceTable(text, from, to, rows, aligns) {
  const source = text == null ? '' : String(text);
  const table = serializeMarkdownTable(rows, aligns);
  const hasRange = Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to <= source.length;
  const start = hasRange ? Math.min(from, to) : source.length;
  const end = hasRange ? Math.max(from, to) : source.length;
  if (hasRange) {
    const lead = start > 0 && source[start - 1] !== '\n' ? '\n' : '';
    const tail = end < source.length && source[end] !== '\n' ? '\n' : '';
    return { text: source.slice(0, start) + lead + table + tail + source.slice(end), from: start + lead.length, to: start + lead.length + table.length };
  }
  const lead = source && !source.endsWith('\n') ? '\n\n' : '';
  const at = source.length;
  return { text: source + lead + table + '\n', from: at + lead.length, to: at + lead.length + table.length };
}
