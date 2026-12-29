#!/usr/bin/env node
/**
 * Generate small, real OOXML / HTML / PDF fixtures for the format previewers.
 * Usage: node scripts/make-preview-fixtures.mjs <output-vault-dir>
 * The output is a demo vault plus "办公预览/" and "网页/星期实验.html". Nothing is uploaded.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync, strToU8 } from 'fflate';

const here = path.dirname(fileURLToPath(import.meta.url));
const outRoot = path.resolve(process.argv[2] || path.join(here, '..', '..', '.preview-vault'));
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function write(rel, data) {
  const full = path.join(outRoot, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, data);
}
function zip(rel, files) {
  const payload = {};
  for (const [name, content] of Object.entries(files)) payload[name] = typeof content === 'string' ? strToU8(content) : content;
  write(rel, Buffer.from(zipSync(payload, { level: 6 })));
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAA3ElEQVR42mP89vE5Ay0BEwONAc0tYMEUsoxsI9u448urCPiAEtOxameioulYDWGirumYRpEcycvj3g7lZApxPkmeGEw+QHY48Z4YiJyMx/ma4Ush3Osro5fHvY1cJExNH8BNR2NT5AN4WGOaqBm+dDlDNISNxysslGclNC1olmGxAFkFkZaR5gOsOpczRKOF0vWV0VSO5Osro7GyqZNMIxcJL497i2wuMc4fZEUFspOJdP7gK64hDife+fTwASNyy45a1TJy44UJf6uG8qYRE8GWE4UNL8bRxi8hAABll1QdmQCNpAAAAABJRU5ErkJggg==', 'base64');
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFFICE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (items) => XML + '<Relationships xmlns="' + REL_NS + '">' + items.map(i => '<Relationship Id="' + i.id + '" Type="' + i.type + '" Target="' + i.target + '"/>').join('') + '</Relationships>';
const contentTypes = (overrides) => XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' + overrides.map(o => '<Override PartName="' + o.part + '" ContentType="' + o.type + '"/>').join('') + '</Types>';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ------------------------------------------------------------------ DOCX */
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const w = 'xmlns:w="' + W + '" xmlns:r="' + OFFICE_REL + '" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const p = (inner, style, num) => '<w:p><w:pPr>' + (style ? '<w:pStyle w:val="' + style + '"/>' : '') + (num ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : '') + '</w:pPr>' + inner + '</w:p>';
const run = (text, props) => '<w:r>' + (props ? '<w:rPr>' + props + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + esc(text) + '</w:t></w:r>';
const tc = (text) => '<w:tc><w:tcPr><w:tcW w:w="2400" w:type="dxa"/></w:tcPr>' + p(run(text)) + '</w:tc>';
const imgDrawing = '<w:r><w:drawing><wp:inline><wp:extent cx="1270000" cy="1270000"/><wp:docPr id="1" name="星图"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="kb.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1270000" cy="1270000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
const docxBody = '<w:body>' +
  p(run('季度复盘：把知识放回本地'), 'Title') +
  p(run('一、本季度进展'), 'Heading1') +
  p(run('这一季度，我们把常用资料统一收进本地目录，并完成了 ') + run('离线预览', 'w:b') + run('、') + run('内文搜索', 'w:i') + run(' 与 ') + run('可追溯的编辑', 'w:u w:val="single"') + run('。')) +
  p(run('彩色文字用于标注重点', 'w:color w:val="B45309"') + run('，删除线示例：', '') + run('旧流程', 'w:strike')) +
  p(run('Markdown 与 HTML 保持原始文件'), '', true) +
  p(run('DOCX、XLSX、PPTX 在面板内解析'), '', true) +
  p(run('预览图：'), 'Heading2') +
  p(imgDrawing) +
  '<w:tbl><w:tblPr><w:tblW w:w="7200" w:type="dxa"/></w:tblPr><w:tr>' + tc('阶段') + tc('交付内容') + '</w:tr><w:tr>' + tc('基础') + tc('文件树、索引、自动保存') + '</w:tr><w:tr>' + tc('进阶') + tc('星图、分类、格式扩展') + '</w:tr></w:tbl>' +
  '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body>';
zip('办公预览/季度复盘.docx', {
  '[Content_Types].xml': contentTypes([
    { part: '/word/document.xml', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml' },
    { part: '/word/styles.xml', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml' },
  ]),
  '_rels/.rels': rels([{ id: 'rId1', type: OFFICE_REL + '/officeDocument', target: 'word/document.xml' }]),
  'word/document.xml': XML + '<w:document ' + w + '>' + docxBody + '</w:document>',
  'word/styles.xml': XML + '<w:styles ' + w + '><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/></w:style></w:styles>',
  'word/_rels/document.xml.rels': rels([{ id: 'rIdImg1', type: OFFICE_REL + '/image', target: 'media/kb.png' }, { id: 'rIdStyles', type: OFFICE_REL + '/styles', target: 'styles.xml' }]),
  'word/media/kb.png': PNG,
});

/* ------------------------------------------------------------------ XLSX */
const shared = ['项目', '工时', '更新日期', '状态', '桌面端预览', '多格式导入', '本地索引', '正文内容', '合计', '待完成', '已上线'];
const ssXml = XML + '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="' + shared.length + '" uniqueCount="' + shared.length + '">' + shared.map(s => '<si><t>' + esc(s) + '</t></si>').join('') + '</sst>';
const xw = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + OFFICE_REL + '"';
const wbXml = XML + '<workbook ' + xw + '><workbookPr date1904="false"/><sheets><sheet name="概览" sheetId="1" r:id="rId1"/><sheet name="明细" sheetId="2" r:id="rId2"/></sheets><calcPr calcId="191029"/></workbook>';
const sheetWrap = (rowCount, rows) => XML + '<worksheet ' + xw + '><dimension ref="A1:C' + rowCount + '"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetData>' + rows + '</sheetData></worksheet>';
const sheet1 = sheetWrap(6, 
  '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
  '<row r="2"><c r="A2" t="s"><v>4</v></c><c r="B2"><v>12.5</v></c><c r="C2" s="1"><v>46388</v></c></row>' +
  '<row r="3"><c r="A3" t="s"><v>5</v></c><c r="B3"><v>8</v></c><c r="C3" s="1"><v>46389</v></c></row>' +
  '<row r="4"><c r="A4" t="s"><v>6</v></c><c r="B4"><v>6.5</v></c><c r="C4" s="1"><v>46390</v></c></row>' +
  '<row r="5"><c r="A5" t="s"><v>7</v></c><c r="B5"><f>SUM(B2:B4)</f><v>27</v></c><c r="C5" t="b"><v>1</v></c></row>' +
  '<row r="6"><c r="A6" t="inlineStr"><is><t>备注</t></is></c><c r="B6" t="inlineStr"><is><t>仅本地解析，不上传</t></is></c></row>'
);
const sheet2 = sheetWrap(3, 
  '<row r="1"><c r="A1" t="s"><v>3</v></c><c r="B1" t="s"><v>8</v></c><c r="C1" t="s"><v>9</v></c></row>' +
  '<row r="2"><c r="A2" t="s"><v>10</v></c><c r="B2"><v>18</v></c><c r="C2" t="s"><v>11</v></c></row>' +
  '<row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><v>9</v></c><c r="C3" t="inlineStr"><is><t>进行中</t></is></c></row>'
);
zip('办公预览/数据表.xlsx', {
  '[Content_Types].xml': contentTypes([
    { part: '/xl/workbook.xml', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml' },
    { part: '/xl/worksheets/sheet1.xml', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml' },
    { part: '/xl/worksheets/sheet2.xml', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml' },
    { part: '/xl/sharedStrings.xml', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml' },
    { part: '/xl/styles.xml', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml' },
  ]),
  '_rels/.rels': rels([{ id: 'rId1', type: OFFICE_REL + '/officeDocument', target: 'xl/workbook.xml' }]),
  'xl/workbook.xml': wbXml,
  'xl/_rels/workbook.xml.rels': rels([
    { id: 'rId1', type: OFFICE_REL + '/worksheet', target: 'worksheets/sheet1.xml' },
    { id: 'rId2', type: OFFICE_REL + '/worksheet', target: 'worksheets/sheet2.xml' },
    { id: 'rId3', type: OFFICE_REL + '/sharedStrings', target: 'sharedStrings.xml' },
    { id: 'rId4', type: OFFICE_REL + '/styles', target: 'styles.xml' },
  ]),
  'xl/sharedStrings.xml': ssXml,
  'xl/styles.xml': XML + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>',
  'xl/worksheets/sheet1.xml': sheet1,
  'xl/worksheets/sheet2.xml': sheet2,
});

/* ------------------------------------------------------------------ PPTX */
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const pns = 'xmlns:a="' + A + '" xmlns:r="' + OFFICE_REL + '" xmlns:p="' + P + '"';
const tree = (inner) => '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' + inner + '</p:spTree>';
const sp = (id, name, ph, paras) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + esc(name) + '"/><p:cNvSpPr/><p:nvPr>' + (ph ? '<p:ph type="' + ph + '"/>' : '') + '</p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="685800"/><a:ext cx="10000000" cy="1600000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>' + paras.map(t => '<a:p><a:r><a:rPr lang="zh-CN" sz="2400"/><a:t>' + esc(t) + '</a:t></a:r></a:p>').join('') + '</p:txBody></p:sp>';
const slide1 = XML + '<p:sld ' + pns + '><p:cSld>' + tree(sp(2, 'Title', 'title', ['本地知识库路线图']) + sp(3, 'Content', 'body', ['把资料留在自己的磁盘上', '让搜索、星图与编辑在原地发生'])) + '</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
const pptTable = '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="4" name="阶段表"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="685800" y="3200000"/><a:ext cx="10000000" cy="1200000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr/><a:tblGrid><a:gridCol w="5000000"/><a:gridCol w="5000000"/></a:tblGrid><a:tr h="400000"><a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>阶段</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc><a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>状态</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc></a:tr><a:tr h="400000"><a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>格式预览</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc><a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>已完成</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
const pic = '<p:pic><p:nvPicPr><p:cNvPr id="5" name="预览图"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="8500000" y="500000"/><a:ext cx="1200000" cy="1200000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
const slide2 = XML + '<p:sld ' + pns + '><p:cSld>' + tree(sp(2, 'Title', 'title', ['数据与图片也能本地查看']) + pptTable + pic) + '</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
const slideRels = (img) => rels([{ id: 'rId1', type: OFFICE_REL + '/slideLayout', target: '../slideLayouts/slideLayout1.xml' }].concat(img ? [{ id: 'rId2', type: OFFICE_REL + '/image', target: '../media/kb.png' }] : []));
const theme = XML + '<a:theme xmlns:a="' + A + '" name="知识库"><a:themeElements><a:clrScheme name="KB"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="333333"/></a:dk2><a:lt2><a:srgbClr val="F2F2F2"/></a:lt2><a:accent1><a:srgbClr val="9A7239"/></a:accent1><a:accent2><a:srgbClr val="6A645A"/></a:accent2><a:accent3><a:srgbClr val="A8A297"/></a:accent3><a:accent4><a:srgbClr val="B9B2A6"/></a:accent4><a:accent5><a:srgbClr val="7D776C"/></a:accent5><a:accent6><a:srgbClr val="D3CCC0"/></a:accent6><a:hlink><a:srgbClr val="9A7239"/></a:hlink><a:folHlink><a:srgbClr val="6A645A"/></a:folHlink></a:clrScheme><a:fontScheme name="KB"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="KB"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
zip('办公预览/路线图.pptx', {
  '[Content_Types].xml': contentTypes([
    { part: '/ppt/presentation.xml', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml' },
    { part: '/ppt/slides/slide1.xml', type: 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml' },
    { part: '/ppt/slides/slide2.xml', type: 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml' },
    { part: '/ppt/slideMasters/slideMaster1.xml', type: 'application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml' },
    { part: '/ppt/slideLayouts/slideLayout1.xml', type: 'application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml' },
    { part: '/ppt/theme/theme1.xml', type: 'application/vnd.openxmlformats-officedocument.theme+xml' },
  ]),
  '_rels/.rels': rels([{ id: 'rId1', type: OFFICE_REL + '/officeDocument', target: 'ppt/presentation.xml' }]),
  'ppt/presentation.xml': XML + '<p:presentation ' + pns + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId3"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>',
  'ppt/_rels/presentation.xml.rels': rels([
    { id: 'rId1', type: OFFICE_REL + '/slide', target: 'slides/slide1.xml' },
    { id: 'rId2', type: OFFICE_REL + '/slide', target: 'slides/slide2.xml' },
    { id: 'rId3', type: OFFICE_REL + '/slideMaster', target: 'slideMasters/slideMaster1.xml' },
    { id: 'rId4', type: OFFICE_REL + '/theme', target: 'theme/theme1.xml' },
  ]),
  'ppt/slides/slide1.xml': slide1,
  'ppt/slides/slide2.xml': slide2,
  'ppt/slides/_rels/slide1.xml.rels': slideRels(false),
  'ppt/slides/_rels/slide2.xml.rels': slideRels(true),
  'ppt/slideMasters/slideMaster1.xml': XML + '<p:sldMaster ' + pns + '><p:cSld>' + tree('') + '</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="3200"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="2400"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>',
  'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([{ id: 'rId1', type: OFFICE_REL + '/slideLayout', target: '../slideLayouts/slideLayout1.xml' }, { id: 'rId2', type: OFFICE_REL + '/theme', target: '../theme/theme1.xml' }]),
  'ppt/slideLayouts/slideLayout1.xml': XML + '<p:sldLayout ' + pns + ' type="blank" preserve="1"><p:cSld name="Blank">' + tree('') + '</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>',
  'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([{ id: 'rId1', type: OFFICE_REL + '/slideMaster', target: '../slideMasters/slideMaster1.xml' }]),
  'ppt/theme/theme1.xml': theme,
  'ppt/media/kb.png': PNG,
});

/* ------------------------------------------------------ HTML + searchable PDF */
const html = [
  '<!doctype html>',
  '<html lang="zh-CN"><head><meta charset="utf-8"><title>HTML 本地预览</title>',
  '<style>body{font-family:Georgia,"Noto Serif SC",serif;padding:36px;color:#2c2924;line-height:1.8}h1{margin:0 0 8px;font-size:30px}.card{padding:18px 22px;border:1px solid #ddd2be;border-radius:16px;background:#fffaf0;margin:18px 0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}img{max-width:100%;height:auto}</style>',
  '</head><body>',
  '<h1>HTML 沙箱预览</h1>',
  '<p>这份页面保存在本地目录中。脚本不会执行，外部网络请求也会被阻止；本地图片会安全内嵌。</p>',
  '<div class="grid"><div class="card"><h2>本地样式</h2><p>页面自带的 CSS 在隔离的沙箱中渲染。</p></div><div class="card"><img src="../assets/星图示意.svg" alt="星图示意"></div></div>',
  '<img src="https://example.invalid/tracker.png" alt="外部图片应被移除">',
  '<script>document.body.setAttribute("data-script-ran","yes");</script>',
  '</body></html>',
].join('\n');
write('网页/HTML 示例.html', html);

function buildPdf(lines) {
  const content = 'BT\n/F1 22 Tf\n72 760 Td\n' + lines.map((line, i) => (i ? '0 -40 Td\n' : '') + '(' + line.replace(/[()\\]/g, m => '\\' + m) + ') Tj\n').join('') + 'ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(content, 'latin1') + ' >>\nstream\n' + content + 'endstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, i) => { offsets.push(Buffer.byteLength(pdf, 'latin1')); pdf += (i + 1) + ' 0 obj\n' + body + '\nendobj\n'; });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(pdf, 'latin1');
}
write('网页/可搜索手册.pdf', buildPdf(['Knowledge Base Local Manual', 'Search inside PDF with Quantum Garden', 'Offline preview stays on this device']));
console.log('preview fixtures written to ' + outRoot);
