# 单文档导出、打印与外部打开

> 适用版本：`dsh-juanyu-knowledge-base@0.1.0`（卷屿，原「知识库」；本文件记录导出打印阶段的实现、DSH 实测与边界）。

## 能做什么

| 能力 | 入口 | 行为 | 状态 |
| --- | --- | --- | --- |
| 单文档导出 | 预览工具栏「导出」菜单 | Markdown 可导出 `.md` 源文、`.txt` 纯文本与独立 `.html`；TXT/代码可导出 `.txt` 与独立 `.html`；最大 2 MB，超过 2 MB 的只读流式文件不提供导出 | 已实测 |
| 导出 Markdown 源文 | 导出菜单「Markdown 源文」 | 保留 Frontmatter、Markdown 标记与资源引用，内容取当前已保存的原文 | 已实测 |
| 导出纯文本 | 导出菜单「纯文本」 | Markdown 取阅读视图可见文字（去除标记和复制按钮，表格转成制表符分隔文本）；其他文本逐字输出 | 已实测 |
| 导出独立 HTML | 导出菜单「独立 HTML」 | 生成带 `<!doctype html>`、标题、A4 打印样式与正文的独立网页；Markdown 内嵌本地图片与已渲染 Mermaid SVG；TXT/代码生成带排版的独立网页 | 已实测 |
| 打印 | 预览工具栏「打印」 | Markdown/文本/代码/图片生成当前文档的独立 HTML，在隐藏 iframe 中调用 `window.print()`，只打印文档内容；PDF/Office/HTML/只读大文件提示在系统默认程序中打印 | 已实测（进入打印中，Esc 取消恢复；未接实体打印机） |
| 外部打开 | 预览工具栏「外部打开」 | 调用系统默认程序打开知识库内已索引的本地文件；不修改原文件 | 已实测（TXT 在 Sublime Text 中打开） |

导出产物都写入 `<库>/.kb/exports/`。`.kb` 不进入文件树、搜索与星图，因此导出文件不会自动出现在面板里。名称由文档原名、UTC 时间戳和格式组成，同名自动追加 `-2` 等序号，不覆盖已有导出、更不改动原文件。

## 接口与实现位置

- **Host `doc.export`**（`index.js`）：参数 `{ path, format, content }`。仅接受索引中存在的 Markdown/文本/代码，且文件不超过 2 MB；`format` 为 `md`、`txt` 或 `html`，`md` 只允许 Markdown；`content` 必须是字符串且 UTF-8 编码后不超过 32 MB。输出到 `.kb/exports`，先写临时文件再原子改名；返回 `{ path, absolutePath, bytes, format }`。
- **Host `doc.openExternal`**（`index.js`）：参数 `{ path }`。只接受知识库内已索引的普通文件；Linux/macOS/Windows 分别用 `xdg-open`、`open`、`explorer.exe` 启动系统默认程序，子进程 `detached` 且不阻塞。测试钩子 `KB_OPEN_DRY_RUN=1` 只返回命令不真正启动。返回 `{ path, opened, command, dryRun }`。
- **客户端 `src/doc-export.js`**：`canExportDoc` / `canPrintDoc`、`docExportContent`、`buildMarkdownHtml` / `buildTextHtml` / `buildImageHtml`、`markdownPreviewRoot`、`markdownPlainText`、`printHtmlDocument`。Markdown 的 HTML 从已经增强渲染的预览 DOM 克隆，去掉复制按钮，将 `wikilink`/相对链接换成纯展示节点；再用 DOMPurify（HTML+SVG profile）清洗并阻止脚本、iframe、表单等。Mermaid 取当前 DOM 中的 SVG；本地图片由预览的 `resolveAsset` 转为 data URL 后进入导出。
- **客户端 `src/app.jsx` / `src/theme-light.js` / `src/icons.jsx`**：预览态工具栏渲染导出菜单、打印与外部打开按钮；导出菜单支持点击外部关闭与 Esc 关闭；Host 写入与成功/失败 toast 在该处接线。

## 实测记录（DSH Web）

- 点击 `开始.md` 的「导出 → Markdown 源文」，toast 显示 `已导出到 .kb/exports/开始-20261228090216.md`；1790 B，开头包含原始 `title: 开始 ... tags: [指导, 知识库]`，保留粗体与图片 Markdown 链接。
- 导出同文档纯文本 1527 B，开头是可见正文 `欢迎回来。这里是你本地知识库的入口…`，不含 Frontmatter 与 Markdown 标记，表格写成制表符分隔文本。
- 打开 `项目/知识库插件架构.md`，Mermaid 图渲染后导出独立 HTML 13998 B：`<!doctype html>`、标题与 A4 样式存在，包含 `<svg` 与 Mermaid 输出文字，无 Frontmatter；导出的临时文件中已无复制按钮。
- 打开 `开始.md`（本地 SVG 图片显示为 `知识星图示意`），导出独立 HTML 17312 B：包含 `data:image/svg+xml;base64,`、`<table>`、`<!doctype html>`，无 Frontmatter、无复制按钮。
- 点击 `开始.md` 的「打印」后按钮变为禁用的 `打印中…`，约 2.5 秒后仍处于该系统打印流程；用 CUA 发送 Escape 后按钮恢复为 `打印`。未连接或输出到实体打印机，也没有通过截图人工检查系统打印对话框（当前模型不能接收图像）。
- 打开 `关于/关于本库.txt`，点击「外部打开」出现 toast `已请求系统默认程序打开「关于本库」。`；CUA 检测到 Sublime Text 窗口标题为该文件的绝对路径，确认后关闭了测试启动的窗口。
- 打开 `关于/Knowledge Base Spec.pdf`，确认「打印」按钮的说明为「用系统默认程序打开，再在外部程序中打印」，与 `canPrintDoc=false` 的分支一致；未实际用外部程序打印 PDF。
- 验收产生的 `.kb/exports` 四个文件已全部清理，**示例库恢复到 13 个原始文件、无 `.kb`**；`F:\KnowledgeBase` 仍为空。

## 边界与后续

- 导出仅限 Markdown/文本/代码且不超过 2 MB；图片、PDF、Office、HTML 的文件格式原样留在库中，目前没有「把任意文档另存为 PDF」的路径。
- HTML 导出反映的是导出瞬间的预览：Mermaid 图表若尚未渲染完成，可能只留下占位/源码；异步入渲染的图表需等预览完成后再导出。导出文件使用系统字体与内联样式，不携带字体文件。
- 纯文本导出是阅读视图的可见文字，不等同于 Markdown 源文；复杂排版（如合并表格）可能重排。
- 打印使用浏览器打印流程：会弹出系统/Chromium 打印对话框，由用户取消或打印；本插件不保存打印预设，也不支持纸张、页边距、分页范围设置。图片打印为单页内嵌图；PDF/Office/HTML 必须由系统默认程序打开后自行打印。
- 外部打开依赖操作系统默认程序与桌面会话；只对已索引文件生效，`.kb` 内的导出文件、回收站与隐藏文件不可通过该动作打开。
- `.kb/exports` 目前没有清理界面或自动过期；需要手动清理，删除 `.kb` 目录也会同时删除导出产物。
- 自检：`node scripts/check.mjs` 为 **379 passed, 0 failed**；Host 测试覆盖三种格式导出、同名序号、源文件不变、非法格式/越界拒绝与 `doc.openExternal` 的 dry-run/拒绝分支；客户端断言覆盖菜单、打印/外部打开接线、HTML 清洗函数与主题。
