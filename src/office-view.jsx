import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { unzipSync, strFromU8 } from 'fflate';
import { rpc, base64ToBytes, escapeHtml, formatSize } from './util.js';
import { Icon } from './icons.jsx';

const IMAGE_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif' };
const MAX_SHEET_ROWS = 500;
const MAX_SHEET_COLS = 60;

function parseXml(bytes) {
  if (!bytes) return null;
  const text = strFromU8(bytes);
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('XML 内容无法解析');
  return doc;
}
function local(el) { return el && (el.localName || String(el.nodeName || '').split(':').pop()); }
function kids(el, name) { return el ? Array.from(el.children || []).filter(function (c) { return local(c) === name; }) : []; }
function firstKid(el, name) { return kids(el, name)[0] || null; }
function descendants(el, name) { return el ? Array.from(el.getElementsByTagName('*')).filter(function (c) { return local(c) === name; }) : []; }
function attr(el, name) {
  if (!el || !el.attributes) return null;
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes[i];
    if (a.localName === name || a.name === name || a.name.endsWith(':' + name)) return a.value;
  }
  return null;
}
function childText(el) { return descendants(el, 't').map(function (t) { return t.textContent || ''; }).join(''); }
function joinZipPath(baseFile, target) {
  let t = String(target || '').replace(/\\/g, '/');
  try { t = decodeURIComponent(t); } catch (_e) { /* keep raw */ }
  const base = t.startsWith('/') ? [] : (baseFile.includes('/') ? baseFile.split('/').slice(0, -1) : []);
  for (const seg of t.replace(/^\/+/, '').split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') base.pop(); else base.push(seg);
  }
  return base.join('/');
}
function readRels(files, sourcePath) {
  const dir = sourcePath.includes('/') ? sourcePath.slice(0, sourcePath.lastIndexOf('/')) : '';
  const name = sourcePath.slice(sourcePath.lastIndexOf('/') + 1);
  const relPath = (dir ? dir + '/' : '') + '_rels/' + name + '.rels';
  const doc = parseXml(files[relPath]);
  const map = new Map();
  if (!doc) return map;
  for (const rel of descendants(doc, 'Relationship')) {
    const id = attr(rel, 'Id'); const target = attr(rel, 'Target');
    if (id && target && attr(rel, 'TargetMode') !== 'External') map.set(id, joinZipPath(sourcePath, target));
  }
  return map;
}
function bytesToBase64(bytes) {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) out += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(out);
}
function makeMedia(files) {
  const cache = new Map();
  return function (path) {
    if (!path) return null;
    if (cache.has(path)) return cache.get(path);
    let url = null;
    const data = files[path];
    const ext = path.split('.').pop().toLowerCase();
    const mime = IMAGE_MIME[ext];
    if (data && mime) url = 'data:' + mime + ';base64,' + bytesToBase64(data);
    cache.set(path, url);
    return url;
  };
}

/* ------------------------------- DOCX ------------------------------- */
function docxParagraph(p, rels, media, stats) {
  const pPr = firstKid(p, 'pPr');
  const styleEl = descendants(pPr, 'pStyle')[0];
  const style = styleEl ? String(attr(styleEl, 'val') || '') : '';
  const heading = style.match(/^(?:Heading|heading)\s*([1-6])$/);
  const titleStyle = /^(Title|title)$/.test(style);
  const isList = descendants(pPr, 'numPr').length > 0;
  let inner = '';
  const runs = descendants(p, 'r');
  for (const run of runs) {
    const rPr = firstKid(run, 'rPr');
    const bold = !!(firstKid(rPr, 'b') && attr(firstKid(rPr, 'b'), 'val') !== '0' && attr(firstKid(rPr, 'b'), 'val') !== 'false');
    const italic = !!(firstKid(rPr, 'i') && attr(firstKid(rPr, 'i'), 'val') !== '0' && attr(firstKid(rPr, 'i'), 'val') !== 'false');
    const underline = firstKid(rPr, 'u') && attr(firstKid(rPr, 'u'), 'val') !== 'none';
    const strike = !!(firstKid(rPr, 'strike') || firstKid(rPr, 'dstrike'));
    const colorEl = firstKid(rPr, 'color');
    const color = colorEl && /^[0-9a-fA-F]{6}$/.test(String(attr(colorEl, 'val') || '')) ? '#' + attr(colorEl, 'val') : '';
    let chunk = '';
    for (const node of Array.from(run.getElementsByTagName('*'))) {
      const n = local(node);
      if (n === 't') chunk += escapeHtml(node.textContent || '');
      else if (n === 'tab') chunk += '&emsp;';
      else if (n === 'br' || n === 'cr') chunk += '<br>';
      else if (n === 'blip') {
        const rid = attr(node, 'embed');
        const target = rid ? rels.get(rid) : null;
        const url = target ? media(target) : null;
        if (url) chunk += '<img class="kb-office-img" src="' + url + '" alt="文档图片">';
        else if (target) chunk += '<span class="kb-office-imgmissing">[图片格式暂不支持]</span>';
      }
    }
    if (chunk) {
      const css = [];
      if (bold) css.push('font-weight:700'); if (italic) css.push('font-style:italic');
      if (underline || strike) css.push('text-decoration:' + [underline ? 'underline' : '', strike ? 'line-through' : ''].join(' ').trim());
      if (color) css.push('color:' + color);
      inner += css.length ? '<span style="' + css.join(';') + '">' + chunk + '</span>' : chunk;
    }
  }
  const text = descendants(p, 't').map(function (t) { return t.textContent || ''; }).join('');
  if (text.trim()) stats.texts.push(text);
  let tag = 'p'; let cls = 'kb-office-p';
  if (heading) { tag = 'h' + heading[1]; cls = 'kb-office-h'; }
  else if (titleStyle) { tag = 'h1'; cls = 'kb-office-title'; }
  if (isList) cls += ' kb-office-li';
  const prefix = isList ? '<span class="kb-office-bullet" aria-hidden="true">•</span>' : '';
  return '<' + tag + ' class="' + cls + '">' + prefix + (inner || '&nbsp;') + '</' + tag + '>';
}
function docxTable(tbl, rels, media, stats) {
  const rows = [];
  for (const tr of kids(tbl, 'tr')) {
    const cells = [];
    for (const tc of kids(tr, 'tc')) {
      const parts = [];
      for (const p of descendants(tc, 'p')) parts.push(docxParagraph(p, rels, media, stats));
      const span = attr(descendants(tc, 'gridSpan')[0], 'val');
      const spanAttr = span && Number(span) > 1 ? ' colspan="' + Number(span) + '"' : '';
      cells.push('<td' + spanAttr + '>' + parts.join('') + '</td>');
    }
    rows.push('<tr>' + cells.join('') + '</tr>');
  }
  if (!rows.length) return '';
  return '<div class="kb-office-tablewrap"><table class="kb-office-table"><tbody>' + rows.join('') + '</tbody></table></div>';
}
function docxBlocks(container, rels, media, stats, out) {
  for (const child of Array.from(container.children || [])) {
    const n = local(child);
    if (n === 'p') out.push(docxParagraph(child, rels, media, stats));
    else if (n === 'tbl') out.push(docxTable(child, rels, media, stats));
    else if (n === 'sdt') { const content = firstKid(child, 'sdtContent'); if (content) docxBlocks(content, rels, media, stats, out); }
  }
}
function parseDocx(files) {
  const doc = parseXml(files['word/document.xml']);
  if (!doc) throw new Error('文档缺少 word/document.xml');
  const rels = readRels(files, 'word/document.xml');
  const media = makeMedia(files);
  const body = descendants(doc, 'body')[0];
  if (!body) throw new Error('文档正文为空');
  const stats = { texts: [] };
  const out = [];
  docxBlocks(body, rels, media, stats, out);
  return { kind: 'docx', html: out.join(''), text: stats.texts.join('\n'), countLabel: 'Word 文档' };
}

/* ------------------------------- XLSX ------------------------------- */
const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
function colName(index) {
  let n = index + 1; let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function colIndex(ref) {
  const m = String(ref || '').match(/^([A-Z]+)/i);
  if (!m) return -1;
  let n = 0; for (const ch of m[1].toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
function excelDate(serial, date1904) {
  const days = Math.floor(serial); const frac = serial - days;
  const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const d = new Date(base + days * 86400000);
  const y = d.getUTCFullYear(); const mo = String(d.getUTCMonth() + 1).padStart(2, '0'); const da = String(d.getUTCDate()).padStart(2, '0');
  let out = y + '-' + mo + '-' + da;
  if (frac > 0.00001) { const mins = Math.round(frac * 1440); out += ' ' + String(Math.floor(mins / 60) % 24).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0'); }
  return out;
}
function parseXlsxStyles(files) {
  const doc = parseXml(files['xl/styles.xml']); const dateStyles = new Set();
  if (!doc) return dateStyles;
  const custom = new Map();
  for (const nf of descendants(doc, 'numFmt')) custom.set(Number(attr(nf, 'numFmtId')), String(attr(nf, 'formatCode') || ''));
  const xfs = kids(descendants(doc, 'cellXfs')[0], 'xf');
  xfs.forEach(function (xf, index) {
    const id = Number(attr(xf, 'numFmtId') || 0);
    let isDate = BUILTIN_DATE_FORMATS.has(id);
    if (!isDate && custom.has(id)) {
      const code = custom.get(id).replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '');
      isDate = /[ymdhs]/i.test(code) && !/[#0]/.test(code.split(';')[0].replace(/[ymdhs]/gi, ''));
    }
    if (isDate) dateStyles.add(index);
  });
  return dateStyles;
}
function parseXlsxSheet(files, sheetDoc, shared, dateStyles, date1904) {
  const rows = []; let maxCol = 0; let truncatedRows = false; let truncatedCols = false;
  const rowEls = descendants(sheetDoc, 'row');
  const textLines = [];
  for (let ri = 0; ri < rowEls.length; ri++) {
    if (ri >= MAX_SHEET_ROWS) { truncatedRows = true; break; }
    const row = [];
    let nextCol = 0;
    for (const c of kids(rowEls[ri], 'c')) {
      const ref = attr(c, 'r'); const ci = ref ? colIndex(ref) : nextCol;
      if (ci < 0) continue; nextCol = ci + 1;
      const t = attr(c, 't') || 'n'; const s = Number(attr(c, 's') || 0);
      const vEl = firstKid(c, 'v'); const raw = vEl ? (vEl.textContent || '') : '';
      const fEl = firstKid(c, 'f'); const formula = fEl ? (fEl.textContent || '') : '';
      let display = '';
      if (t === 's') display = shared[Number(raw)] || '';
      else if (t === 'inlineStr') display = childText(firstKid(c, 'is') || c);
      else if (t === 'b') display = raw === '1' ? 'TRUE' : 'FALSE';
      else if (t === 'e') display = raw;
      else if (raw !== '') {
        if (dateStyles.has(s)) display = excelDate(Number(raw), date1904);
        else display = raw;
      } else if (formula) display = '=' + formula;
      if (display === '' && !formula) continue;
      if (ci >= MAX_SHEET_COLS) { truncatedCols = true; continue; }
      row[ci] = { text: display, formula: formula || null };
      if (display) textLines.push(display);
      if (ci + 1 > maxCol) maxCol = ci + 1;
    }
    rows.push(row);
  }
  const cols = Math.min(maxCol, MAX_SHEET_COLS);
  const head = '<tr><th class="kb-office-corner"></th>' + Array.from({ length: cols }, function (_v, i) { return '<th scope="col">' + colName(i) + '</th>'; }).join('') + '</tr>';
  const body = rows.map(function (row, ri) {
    const tds = Array.from({ length: cols }, function (_v, ci) {
      const cell = row[ci];
      const title = cell && cell.formula ? ' title="公式：=' + escapeHtml(cell.formula) + '"' : '';
      return '<td' + title + '>' + (cell ? escapeHtml(cell.text).replace(/\n/g, '<br>') : '') + '</td>';
    }).join('');
    return '<tr><th scope="row" class="kb-office-rownum">' + (ri + 1) + '</th>' + tds + '</tr>';
  }).join('');
  const notes = [];
  if (truncatedRows) notes.push('仅显示前 ' + MAX_SHEET_ROWS + ' 行');
  if (truncatedCols) notes.push('仅显示前 ' + MAX_SHEET_COLS + ' 列');
  return { html: '<div class="kb-office-tablewrap kb-office-sheetwrap"><table class="kb-office-sheet"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' + (notes.length ? '<p class="kb-office-cut">' + notes.join('，') + '。原始文件未被修改。</p>' : ''), text: textLines.join('\t'), rows: rows.length, cols: cols };
}
function parseXlsx(files) {
  const wb = parseXml(files['xl/workbook.xml']);
  if (!wb) throw new Error('工作簿缺少 xl/workbook.xml');
  const rels = readRels(files, 'xl/workbook.xml');
  const shared = [];
  const ss = parseXml(files['xl/sharedStrings.xml']);
  if (ss) for (const si of descendants(ss, 'si')) shared.push(descendants(si, 't').map(function (t) { return t.textContent || ''; }).join(''));
  const dateStyles = parseXlsxStyles(files);
  const wbPr = descendants(wb, 'workbookPr')[0];
  const date1904 = !!(wbPr && (attr(wbPr, 'date1904') === '1' || attr(wbPr, 'date1904') === 'true'));
  const sheets = [];
  for (const sh of descendants(wb, 'sheet')) {
    const name = attr(sh, 'name') || ('工作表 ' + (sheets.length + 1));
    const rid = attr(sh, 'id');
    let target = rid ? rels.get(rid) : null;
    if (!target) target = 'xl/worksheets/sheet' + (sheets.length + 1) + '.xml';
    const doc = parseXml(files[target]);
    if (!doc) continue;
    const parsed = parseXlsxSheet(files, doc, shared, dateStyles, date1904);
    sheets.push({ name: name, html: parsed.html, text: parsed.text, rows: parsed.rows, cols: parsed.cols });
  }
  if (!sheets.length) throw new Error('工作簿中没有可读取的工作表');
  return { kind: 'xlsx', sheets: sheets, text: sheets.map(function (s) { return s.text; }).join('\n'), countLabel: sheets.length + ' 个工作表' };
}

/* ------------------------------- PPTX ------------------------------- */
function pptParagraph(p) { return descendants(p, 't').map(function (t) { return t.textContent || ''; }).join(''); }
function parsePptx(files) {
  const pres = parseXml(files['ppt/presentation.xml']);
  if (!pres) throw new Error('演示文稿缺少 ppt/presentation.xml');
  const rels = readRels(files, 'ppt/presentation.xml');
  const media = makeMedia(files);
  let slidePaths = [];
  for (const sid of descendants(pres, 'sldId')) {
    const rid = attr(sid, 'id');
    const target = rid ? rels.get(rid) : null;
    if (target && files[target] && !slidePaths.includes(target)) slidePaths.push(target);
  }
  if (!slidePaths.length) {
    slidePaths = Object.keys(files).filter(function (k) { return /^ppt\/slides\/slide\d+\.xml$/.test(k); }).sort(function (a, b) { return Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]); });
  }
  const slides = [];
  for (const spath of slidePaths) {
    const doc = parseXml(files[spath]);
    if (!doc) continue;
    const slideRels = readRels(files, spath);
    let title = ''; const blocks = []; const texts = [];
    for (const sp of descendants(doc, 'sp')) {
      const tx = descendants(sp, 'txBody')[0];
      if (!tx) continue;
      const ph = descendants(sp, 'ph')[0];
      const phType = ph ? String(attr(ph, 'type') || 'body') : '';
      const paras = kids(tx, 'p').map(pptParagraph).filter(function (s) { return s.trim(); });
      if (!paras.length) continue;
      if (phType === 'title' || phType === 'ctrTitle') { if (!title) title = paras.join(' '); else blocks.push({ type: 'p', text: paras.join(' ') }); }
      else blocks.push({ type: 'p', text: paras.join(' ') });
      paras.forEach(function (p) { texts.push(p); });
    }
    const tables = [];
    for (const tbl of descendants(doc, 'tbl')) {
      const rows = [];
      for (const tr of descendants(tbl, 'tr').slice(0, 200)) {
        const cells = [];
        for (const tc of kids(tr, 'tc')) { const txt = descendants(tc, 't').map(function (t) { return t.textContent || ''; }).join(' '); cells.push(txt); if (txt) texts.push(txt); }
        rows.push(cells);
      }
      if (rows.length) tables.push(rows);
    }
    const images = [];
    for (const blip of descendants(doc, 'blip')) {
      const rid = attr(blip, 'embed'); const target = rid ? slideRels.get(rid) : null;
      const url = target ? media(target) : null;
      if (url) images.push(url);
    }
    slides.push({ title: title, blocks: blocks, tables: tables, images: images, texts: texts });
  }
  if (!slides.length) throw new Error('演示文稿中没有可读取的幻灯片');
  const html = ''; // 幻灯片由组件按卡片渲染
  return { kind: 'pptx', slides: slides, html: html, text: slides.map(function (s) { return (s.title ? s.title + '\n' : '') + s.texts.join('\n'); }).join('\n\n'), countLabel: slides.length + ' 张幻灯片' };
}

export function parseOfficeBytes(bytes, ext) {
  const files = unzipSync(bytes);
  if (ext === 'docx') return parseDocx(files);
  if (ext === 'xlsx') return parseXlsx(files);
  if (ext === 'pptx') return parsePptx(files);
  throw new Error('不支持的 Office 类型');
}

export function OfficeView({ ctx, detail }) {
  const [state, setState] = useState({ phase: 'loading', data: null, error: null, bytes: 0 });
  const [sheetIndex, setSheetIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const ext = String(detail.ext || '').toLowerCase();
  useEffect(function () {
    let alive = true;
    setState({ phase: 'loading', data: null, error: null, bytes: 0 });
    setSheetIndex(0);
    (async function () {
      try {
        const res = await rpc(ctx, 'doc.bytes', { path: detail.path });
        if (!alive) return;
        const bytes = base64ToBytes(res.base64);
        const data = parseOfficeBytes(bytes, ext);
        if (!alive) return;
        setState({ phase: 'ready', data: data, error: null, bytes: bytes.length });
      } catch (err) {
        if (alive) setState({ phase: 'error', data: null, error: (err && err.message) || String(err), bytes: 0 });
      }
    })();
    return function () { alive = false; };
  }, [ctx, detail.path, detail.mtime, ext]);
  const copyText = useCallback(async function () {
    if (!state.data) return;
    try { await navigator.clipboard.writeText(state.data.text || ''); setCopied(true); setTimeout(function () { setCopied(false); }, 1800); } catch (_e) { /* clipboard blocked */ }
  }, [state.data]);
  if (state.phase === 'loading') return <div className="kb-office"><div className="kb-statebox"><div className="kb-spinner kb-spinner-ink" /><div className="kb-state-title">正在解析 {String(ext).toUpperCase()}…</div><div className="kb-state-sub">文件只在本机浏览器中解析，不会上传。</div></div></div>;
  if (state.phase === 'error') return (
    <div className="kb-office"><div className="kb-statebox kb-statebox-error"><div className="kb-state-icon"><Icon name="alert" size={28} /></div><div className="kb-state-title">无法预览这份 {String(ext).toUpperCase()} 文件</div><div className="kb-state-sub">{state.error}。Office 预览支持未加密的标准 .docx / .xlsx / .pptx；旧版 .doc/.xls/.ppt 请先另存为新格式。</div></div></div>
  );
  const data = state.data;
  const activeSheet = data.kind === 'xlsx' ? data.sheets[Math.min(sheetIndex, data.sheets.length - 1)] : null;
  return (
    <div className="kb-office">
      <div className="kb-office-bar">
        <div className="kb-office-id"><span className="kb-office-pill">{String(ext).toUpperCase()}</span><span>{data.countLabel} · {formatSize(state.bytes)} · 本地只读预览</span></div>
        <button type="button" className="kb-office-copy" onClick={copyText}><Icon name="copy" size={14} />{copied ? '已复制文字' : '复制全部文字'}</button>
      </div>
      {data.kind === 'xlsx' && (
        <div className="kb-office-tabs" role="tablist" aria-label="工作表">
          {data.sheets.map(function (s, i) { return <button type="button" role="tab" aria-selected={i === sheetIndex} key={i} className={'kb-office-tab' + (i === sheetIndex ? ' is-on' : '')} onClick={function () { setSheetIndex(i); }}>{s.name}</button>; })}
        </div>
      )}
      <div className="kb-office-paper">
        {data.kind === 'docx' && <div className="kb-office-doc" dangerouslySetInnerHTML={{ __html: data.html }} />}
        {data.kind === 'xlsx' && activeSheet && <div dangerouslySetInnerHTML={{ __html: activeSheet.html }} />}
        {data.kind === 'pptx' && (
          <div className="kb-office-slides">
            {data.slides.map(function (s, i) {
              return (
                <section className="kb-office-slide" key={i}>
                  <div className="kb-office-slidehead"><span>{String(i + 1).padStart(2, '0')}</span><em>幻灯片 {i + 1} / {data.slides.length}</em></div>
                  {s.title && <h2>{s.title}</h2>}
                  {s.blocks.map(function (b, bi) { return <p key={bi}>{b.text}</p>; })}
                  {s.tables.map(function (rows, ti) { return <div className="kb-office-tablewrap" key={ti}><table className="kb-office-table"><tbody>{rows.map(function (row, ri) { return <tr key={ri}>{row.map(function (cell, ci) { return <td key={ci}>{cell}</td>; })}</tr>; })}</tbody></table></div>; })}
                  {!!s.images.length && <div className="kb-office-slideimages">{s.images.map(function (url, ii) { return <img key={ii} src={url} alt={'幻灯片图片 ' + (ii + 1)} />; })}</div>}
                  {!s.title && !s.blocks.length && !s.tables.length && !s.images.length && <p className="kb-office-cut">这张幻灯片没有可提取的文字或图片。</p>}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
