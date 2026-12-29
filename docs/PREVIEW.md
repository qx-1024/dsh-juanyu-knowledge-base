# 格式预览增强（0.1.0）

> 本阶段将预览从 Markdown / TXT / 图片 / 简单 PDF 扩展到本地 Office、自制 HTML 预览与 PDF 内文检索。全部仍发生在知识库主面板内，不调用外部程序、Dsh 侧栏或网络服务。

## 1. Office 文档（只读）

支持未加密的标准 OOXML：`.docx`、`.xlsx`、`.pptx`。Host 在扫描时把三种扩展名归入 `office` 类型，`doc.get` 不返回正文，客户端通过 `doc.bytes` 获取原始字节，在浏览器中用 `fflate` 解压并用 `DOMParser` 读取 XML。不执行宏，也不引入 `eval`。顶栏显示文件类型、大小、「本地只读预览」和「复制全部文字」。

- **Word（.docx）**：段落、Heading 1–6、粗体/斜体/下划线/删除线/颜色、有序与无序列表、表格（含横向合并 `gridSpan`）、内嵌图片（解析关系与媒体文件，生成 data URL）；内容控件（sdt）中的正文也可读取。
- **Excel（.xlsx）**：多工作表页签、共享字符串与内联字符串、数字、布尔、日期序列（识别日期样式）、公式缓存值；公式结果带来源提示（如 `=SUM(B2:B4)`）。每表最多显示 500 行、60 列，超出会提示截断。不会重新计算公式。
- **PowerPoint（.pptx）**：按 `sldIdLst` 顺序展示每页卡片，读取标题、正文段落、表格和图片；每页标注序号与页码，整体提示总页数。只读卡片式排版，不还原主题、母版、动画或放映比例。

**边界**：不支持旧版二进制 `.doc` / `.xls` / `.ppt`；不支持加密文件或任意损坏包；不编辑、不保存 Office 文件；复杂版式（分栏、页眉页脚、脚注、图表、SmartArt、批注等）与高级图表/条件格式不会还原。遇到无法解析的包会显示可读错误，不显示下载替代方案。

## 2. HTML 预览与源码

`.html` / `.htm` 在文件树仍为代码类型，可编辑；打开时默认进入渲染模式，可切换「源码」。

- 先用 DOMPurify 清洗：禁止 `script`、`iframe`、`object`、`embed`、表单控件、音视频等标签，禁止 `srcdoc`、`formaction`、`xlink:href` 等属性，不保留 `data-*`。
- 再在 `sandbox=""` 的 iframe 中渲染，`srcDoc` 使用 CSP：`default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:`。脚本、网络请求与外链资源不可执行/加载。
- 仅把页面中的本地相对图片经 Host `doc.bytes` 读取并内嵌为允许的图片 MIME data URL；外链图片移除并显示替代文字，`javascript:` 链接移除。
- 这是受限预览，不是通用网页运行器：需要脚本、表单、外部 CSS/字体或远程图片的页面不会按原样显示。

## 3. PDF 搜索与文字提取

PDF.js 仍按页渲染整份文档，保留缩放、适应宽度与页码。工具栏新增：

- **内文搜索**：匹配全部页的文字层，不区分大小写，最多 2000 处；显示当前序号 / 总数，`Enter` 或「下一处」、`Shift+Enter` 或「上一处」跳转到匹配并滚动到高亮位置；没有匹配时显示 `0 条` 并禁用上下按钮。
- **文字提取**：切换可折叠侧栏，按页展示提取文字，匹配词高亮；支持复制。
- **复制全文**：提取全部文字到剪贴板。
- 对扫描件或没有文字层的 PDF，内文搜索没有结果，渲染仍可查看页面图片；单个文件仍受 24 MB 上限约束。

## 4. 自检与实测

- `node scripts/check.mjs`：**249 passed, 0 failed**（新增 1 项 PNG 样例完整性校验后）。覆盖 Office 类型分类、`doc.get` 只读且不泄漏二进制正文、XLSX MIME 与 ZIP 字节、智能分类 `office` 类型计数、HTML/PDF 路由、静态安全断言以及真实样例生成。
- DSH 实际界面通过 Accessibility Tree 逐项验收：DOCX 标题/样式/表格/图片；XLSX 两个工作表、日期、公式缓存与布尔值；PPTX 两张幻灯片与表格；HTML 渲染模式显示本地 SVG 且 AX 中不存在脚本执行标记；PDF 中搜索 `Quantum` 得到 `1 / 1`、`the` 得到 `0 条`，文字提取侧栏出现三行英文。
- 像素抽样：DOCX 与 PPTX 中嵌入的样例 PNG 区域分别有 138 / 118 种颜色，面积为 57×57 的装饰图在页内实际绘制（不仅是替代文本）。验收过程中发现原样例 PNG 字节损坏并被替换为有效图，`check.mjs` 现会校验 CRC 与解压后的扫描线长度。
- 构建产物 `client.js` 约 12.3 MB（12,343,061 B），`node --check client.js`、`node --check index.js` 通过。

## 5. 样例与开发

生成包含 DOCX / XLSX / PPTX / HTML / PDF 的五份真实样例（只写入指定目录）：

```powershell
node scripts/make-preview-fixtures.mjs <目标目录>
```

验收时可把知识库根目录切到该临时目录。检查脚本在系统临时目录自动生成一套样例，测试后删除，不会改动 `demo-vault`。

实现位置：

- `src/office-view.jsx`：`parseOfficeBytes`、`OfficeView`（解压/XML 解析/图片关系/表格/公式缓存）。
- `src/html-view.jsx`：`isHtmlDoc`、`HtmlView`（DOMPurify + sandbox iframe + 本地图片内嵌）。
- `src/pdf-view.jsx`：`PdfView`（渲染、搜索、提取、复制）；`src/app.jsx` 路由与 `src/theme-light.js` 对应样式。
- `scripts/make-preview-fixtures.mjs`：可由自检复用的真实样例生成器。
