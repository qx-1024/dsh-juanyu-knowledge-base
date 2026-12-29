# 原型验收记录与路线图

> 对应版本：`dsh-juanyu-knowledge-base@0.1.0`（显示名「卷屿 / Juanyu」）。卷屿起初名为「知识库」；以下按阶段保留历史验收记录，其中的旧包名、示例库、默认路径与当时自检数均属历史状态。当前状态以本文件后半部分的「卷屿正式化与无 npm 发布阶段」、已知限制和维护事实为准。验收在 DSH Web 面板中通过 Accessibility Tree 实际交互完成，并用屏幕截图 + Pillow 像素采样核对主题明暗、圆角轮廓与徽标位置；当前会话模型不支持直接读取图像，未做人工目视走查。

## 已在 DSH 中实测通过的路径

- [x] 安装并在侧栏出现「知识库」入口，主面板启动后载入示例库，共 13 篇文档、13 个标签；自动打开 `开始.md`。
- [x] Markdown：frontmatter 不显示；本地 SVG 图片显示为图片；Mermaid 渲染成功（无失败提示）；代码块可高亮并复制；表格与任务列表正常显示。
- [x] PDF：`关于/Knowledge Base Spec.pdf` 在面板内渲染为 1 页，显示 `1 / 1` 与缩放控制；TXT 正常显示。
- [x] 文件树：目录折叠、文件类型徽标；标签页列出标签及计数。
- [x] 搜索：`卡片` 命中 10 条；按类型、标签过滤；从标签云带 `# 项目` 进入搜索；点击结果打开 TXT 并关闭搜索；搜索摘要去除了 Markdown 表格分隔线和水平线噪声。
- [x] 编辑：新建 `验收临时笔记` → 自动进入编辑 → 保存 356 B 富 Markdown → 阅读视图显示任务列表、SVG、Mermaid、表格、链接；`开始.md` 反向链接更新。
- [x] 概述：保存后标签编辑区立即同步（修复了仅 path 变化才刷新本地标签的缺陷）；`tags.set` 写入 `.kb/meta.json`，手动增删标签后立即生效。
- [x] 根目录：`F:\KnowledgeBase` 空目录可被切换（只读状态探测为可写，显示空库欢迎页）；再切回 `demo-vault` 正常恢复。未在用户目录创建任何文件。
- [x] 测试结束已删除临时笔记、临时 `.kb/meta.json` 与 `.kb` 目录；示例库恢复原始 13 个文件。
- [x] 白色主题：暖白顶栏/导航/阅读面/弹窗，实测截图像素以亮色为主、无深色大面积区域；按钮与搜索类型标签为胶囊圆角。
- [x] 搜索：结果文件类型徽标移入标题下方的路径行（像素实测首条结果 MD 徽标位于 x1029–1082、y446–480，屏幕行范围为 y454–667），不再占用右上角；Markdown 类型筛选将 10 条缩到 9 条。
- [x] 导航：文件/标签页签旁加号已移除，仅在顶栏保留「新建」。
- [x] 统计页：顶栏「知识库统计」入口可打开统计视图；展示 13 篇文档、30 条文档连接、4 个待补链接、类型分布（Markdown 9 / 文本 1 / 图片 2 / PDF 1）、标签与连接排行、最近更新；「打开星图」可切换。
- [x] 星图：浅色黑白画布，文档星/待补星均为小圆点；标题使用 `counts` 显示 13 颗文档星 · 30 条连接 · 4 颗待补星，与统计页一致。
- [x] 控件细节回归：基础按钮重置降为 `:where(button)`，避免覆盖主题类；顶栏「统计」「新建」及刷新/设置按钮默认切到白底 `#FFFFFF`、描边 `#E4DED5`、深字 `#37342E`（截图像素核对）。搜索筛选胶囊「全部」宽 93 px，白字左右各留 26 px；结果首行文字距行左缘 37 px，不再贴徽标。上一轮给原生 select 加了同高边框与自定义箭头，但展开层仍是系统样式，本轮改为自绘列表。
- [x] 悬浮态回归：系统指针悬停「Markdown」筛选胶囊时，底色由 `#FFFFFF` 变为 `#F6F3ED`、文字由 `#69645B` 加深为 `#1F1E1B`；悬停「创建并开始书写」时底色由 `#1F1E1B` 变为 `#34322D`，白色文字像素保持不变（952 px），不再出现文字与背景同色。`scripts/check.mjs` 补充 6 项主题断言后为 74 passed, 0 failed。
- [x] 新建笔记目录下拉改为自绘 `FolderSelect`（`<select>` 已完全移除）：触发器与选项支持键盘导航、Escape 与点击外部关闭；展开菜单位于触发器正下方 `[1134,951,744,440]`，包含根目录、读物、方法、关于、项目、assets 六项及篇数。截图像素核对：菜单白底 `#FFFFFF`、选中行 `#F4EDE1`、描边 `#E3DCD1`，不再是系统原生菜单；点击「项目」后触发器更新为「保存到 项目」并收起。
- [x] 弹窗点击隔离：搜索、设置、新建和保存冲突四个弹窗统一使用 `ModalShell`，在遮罩上拦截 pointer/mouse/click/dblclick/contextmenu 冒泡，只有按下与点击都发生在遮罩上才触发关闭；冲突弹窗不提供遮罩关闭。实测展开目录时点击标题只关闭下拉、新建弹窗保留且标题聚焦；点击新建、设置、搜索的遮罩均只关闭当前弹窗，位于点击坐标后方的 `TXT 关于本库.txt` 未被触发，当前文档保持 `开始.md`。
- [x] 冲突弹窗实测：临时文档编辑后由外部改写磁盘，点保存出现「保存冲突」；点击遮罩后弹窗仍保留，选择「重新加载磁盘版本」才关闭并显示磁盘新内容。临时文档与调试截图已删除，示例库恢复 13 个文件且无 `.kb` 残留。最终构建 `client.js` 为 10,291,565 B，自检 **80 passed, 0 failed**（新增自绘下拉、四个 ModalShell、外部点击关闭条件与遮罩防穿透断言）。

## 基础能力阶段（已完成，首轮 138 项自检通过）

- [x] **目录持久化**：切换根目录写入 DSH 插件数据目录；重载插件后恢复所选目录，不可用时按默认路径/示例库回退。
- [x] **安全文件管理**：新建文件夹、导入受支持文件、重命名、同库移动、移入回收站、恢复/永久删除/清空回收站；每次保存前保留最近 10 个旧版本并可恢复。管理入口集中在文件树行的「管理」和文件工具条，不占用页签旁的加号。
- [x] **自动刷新**：Host 递归 `fs.watch` + 300 ms 防抖递增 revision；客户端可见时约每 1.5 秒轮询 `events.since`。实测外部追加标记约 2.8 秒出现在预览，还原后约 3.2 秒消失；编辑中存在未保存内容时不会覆盖编辑区。
- [x] **编辑器基础体验**：textarea 左侧行号随滚动同步；Tab 插入两空格、Shift+Tab 取消行首缩进；保留 Ctrl+S 与未保存离开确认。
- [x] **回归**：构建 `client.js` 成功，`node --check client.js` / `node --check index.js` 退出码 0，`node scripts/check.mjs` 为 **138 passed, 0 failed**。实测结束已清除临时目录与 `.kb`，示例库恢复 13 个文件，`F:\KnowledgeBase` 未写入文档。
- [x] 更细的接口、数据位置与验收记录见 [FOUNDATION.md](FOUNDATION.md)。

## SQLite FTS5 持久全文搜索（已完成，累计 158 项自检通过）

- [x] **持久索引**：Host 在 DSH 数据目录的 `knowledge-base/indexes/` 为每个根目录维护一个 SQLite 数据库，使用 FTS5 `trigram` 分词；索引不写入知识库，删除后可自动重建。DSH 设置弹窗实测显示「SQLite FTS5 trigram / 已索引 13 篇文档 / 最近同步 2026/12/28 13:35 / 本次更新 13 · 移除 0」。
- [x] **增量同步**：`fs.watch` 标记缓存待刷新，下一次请求复用未变化文件的内容，只重读变化文件，并在事务中只更新索引签名变化的行；外部新增/改写/删除文件后，FTS5 查询能即时反映新内容并移除旧词。Node 自检覆盖初始同步、外部新增（updated=1/removed=0/unchanged=12）、外部改写后旧词 0 命中新词命中、重开 Host 后无需重建且 updated=0。
- [x] **检索与回退**：3 字及以上走 FTS5 查询，1–2 字中文用 SQLite `instr` 兜底，混合词取交集后保留原有标题/路径/标签加权打分；DSH 搜索实测「三种数据」1 条 · 2 ms、「卡片」10 条 · 1 ms，均显示 SQLite FTS5 徽标。结果分页每页 20 条，自检以 `limit=3` 验证 offset 0/3、`hasMore` 与不重复结果。`node:sqlite` 不可用或查询异常时关闭索引并回退内存扫描，界面显示「内存回退」及错误原因。
- [x] **索引管理**：设置弹窗展示索引引擎、已索引文档数、最近同步、本次更新/移除数与错误信息，并提供「重建搜索索引」；DSH 实测重建成功，仍为 13 篇、更新 13/移除 0，搜索不中断。
- [x] **回归**：最终 `client.js` 构建通过，`node --check client.js`、`node --check index.js` 通过，`node scripts/check.mjs` 为 **158 passed, 0 failed**；`demo-vault` 保持 13 个文件且无 `.kb`，`F:\KnowledgeBase` 未写入文件。

## 分类工作流阶段（已完成，累计 221 项自检通过）

- [x] **智能分类**：左侧导航新增「分类」页签；可新建规则（名称、说明、关键词、类型、标签、限定文件夹），编辑时实时预览命中数（输入防抖），保存后在分类视图中按每页 24 条分页浏览，支持编辑规则与删除分类。DSH 实测：新建 `验收临时分类`，关键词 `卡片` 的预览由 13 篇变为 10 篇，保存后分类计数为 10；打开分类视图显示 10 篇结果与 SQLite FTS5 标记，编辑说明并限定 Markdown 后实时预览 9 篇、保存后计数为 9 且规则标签显示 `Markdown`。
- [x] **搜索保存为分类**：搜索弹窗当前条件可通过「保存为分类」带入规则编辑器。DSH 实测搜索 `验收` 命中 3 篇（SQLite FTS5），点击保存后规则编辑器预填关键词 `验收` 且预览「将匹配 3 篇文档」；保存为 `验收搜索保存分类` 后左侧计数为 3，分类视图可打开结果。
- [x] **标签来源与写回原文**：文档信息栏显示标签来源徽标（原文 frontmatter / 元数据覆盖）。DSH 实测：带 `tags: [验收甲, 验收保留]` 的临时文档初始显示「原文 frontmatter」；在信息栏添加标签 `验收新增` 后立即变为「元数据覆盖」、原文磁盘内容保持不变，`.kb/meta.json` 记录了三条覆盖标签；点击「写回原文 tags」后提示已写回并保留历史版本，原文 frontmatter 更新为 `[验收甲, 验收保留, 验收新增]`，meta 中该文档的覆盖记录清空，`.kb/backups/` 生成旧版备份，徽标恢复为「原文 frontmatter」。
- [x] **标签管理与批量改名/合并**：标签云提供「管理标签」，弹窗支持筛选、勾选、行内改名和多选合并；原文来源直接改写 Markdown，元数据来源只改 `.kb/meta.json`，并同步更新引用旧标签名的分类规则。DSH 实测：在 18 个标签中筛选 `验收合并`，勾选 `验收合并甲`（2 篇）与 `验收合并乙`（1 篇）合并为 `验收合并结果`，提示「更新 2 篇文档，2 篇写回原文」；磁盘上两篇临时文档的标签分别变为 `[验收合并结果, 验收保留]` 与 `[验收合并结果]`。随后行内把 `验收合并结果` 改名为 `验收合并改名`，提示更新 2 篇并写回原文，两篇原文标签同步更名；`.kb/backups/` 中保留了改写前的旧版。Node 自检另覆盖元数据来源的改名、合并去重、YAML 列表转内联、BOM/CRLF 保留、同名 no-op、非法目标、分类规则跟随，以及合并列表含缺失标签时整次拒绝且不改写任何文件。
- [x] **删除分类不改文档**：在分类视图点「删除分类」会弹出原生确认框，确认后只移除规则；实测两处临时分类依次删除后，`.kb/meta.json` 的 `collections` 变为空数组，文档与标签仍保留在磁盘上，界面显示「已删除分类」。
- [x] **清理与回归**：删除三篇临时验收笔记与测试用 `.kb`，面板自动恢复为 **13 篇文档、13 个标签、0 个分类**，示例库仍为 13 个文件且无 `.kb` 残留；`F:\KnowledgeBase` 未写入文档。最终构建 `client.js` 为 10,409,561 B，`node --check client.js`、`node --check index.js` 通过，`node scripts/check.mjs` 为 **221 passed, 0 failed**（新增分类规则、标签改名/合并/写回、备份、冲突与客户端接线断言）。
- [x] 分类工作流的接口、数据语义与维护提示见 [CLASSIFICATION.md](CLASSIFICATION.md)。

## 编辑体验升级阶段（已完成，累计 229 项自检通过）

- [x] **CodeMirror 6 编辑面**：阅读视图的 textarea 换成 CodeMirror 6，接入行号、当前行高亮、按扩展名映射的语法高亮（含 Markdown 围栏代码块）、括号匹配与自动闭合、代码折叠、自动补全、多选区与列选择、自动缩进、撤销历史和查找替换键位；保留 `Tab` / `Shift+Tab` 与 `Ctrl+S`。未逐一实测全部语言和全部辅助键位。
- [x] **Markdown 分屏预览**：Markdown 进入编辑默认显示源码 + 实时预览；DSH 实测临时富 Markdown 的右侧「Markdown 实时预览」能渲染本地 SVG、表格、Mermaid 与 JavaScript 高亮，左侧输入同时反映到草稿和预览。点「源码」后预览区域从辅助功能树消失，点「分屏预览」后恢复；TXT 和代码文件没有分屏开关。
- [x] **编辑区留白**：进入编辑自动收起右侧文档信息栏，实测预览区域宽度由 545 px 增至 795 px；退出编辑后仍可手动展开。截图像素核对编辑区与预览区背景/语法着色/图表渲染正常。
- [x] **手动保存与草稿保护**：自动保存默认关闭；在编辑器开头输入标记后两侧预览更新、状态显示「有未保存的修改」且磁盘未变；`Ctrl+S` 后磁盘含标记、出现「已保存到本地文件」提示、保存按钮禁用。保存期间继续输入时的新改动保留为未保存草稿并提示尚未写入。
- [x] **自动保存**：开关开启后提示停笔约 1.6 秒写入；在文末输入后约 0.7 秒磁盘未变，约 3 秒后磁盘含新文本、提示「已自动保存到本地文件」，预览同步、开关保持开启。偏好存于 `localStorage` 的 `kb.autosave`（默认关闭）；开启重载后仍可自动写入，关闭重载后显示关闭。验证后恢复默认关闭。
- [x] **自动保存冲突与暂停**：外部程序追加内容 `EXTERNAL-CHANGE-03` 后，在编辑器输入 ` AUTO-03` 触发自动保存；磁盘保留外部改动且未写入草稿新文本，出现「保存冲突」弹窗，状态变为「有未保存的修改 · 自动保存已暂停」，开关说明自动保存已暂停。点「重新加载磁盘版本」后弹窗关闭、回到预览并显示外部内容，草稿新文本被丢弃。
- [x] **清理与回归**：验收用的临时笔记、临时 `.kb` 与调试截图已删除；示例库恢复 13 个文件且无 `.kb`，`F:\KnowledgeBase` 未写入文档。最终重建 `client.js` 为 12,277,460 B，`node --check client.js`、`node --check index.js` 退出码 0，`node scripts/check.mjs` 为 **229 passed, 0 failed**（新增进入编辑自动收起信息栏的静态回归）。
- [x] 编辑器的快捷键、自动保存触发条件、实测与边界见 [EDITING.md](EDITING.md)。

## 格式预览增强阶段（已完成，累计 249 项自检通过）

- [x] **Office 只读预览**：新增 `src/office-view.jsx`，在客户端用 `fflate` 解压并用 `DOMParser` 解析未加密的 `.docx` / `.xlsx` / `.pptx`，不调用外部程序或网络。Host 将这三类识别为 `office`，`doc.get` 不返回二进制正文，`doc.bytes` 提供原始字节；`kind=office` 也已纳入智能分类。
- [x] **Word 实测**：真实样例 `办公预览/季度复盘.docx` 在面板显示标题、一级标题、粗斜体、删除线、列表、3×2 表格、内嵌图片与「Word 文档 · 本地只读预览」。修复了 Word 根目录相对关系解析错误（`joinZipPath(sourcePath, target)`），截图区域核对图片已真实绘制。
- [x] **Excel 实测**：`办公预览/数据表.xlsx` 显示「2 个工作表」、可切换页签；sharedStrings / inlineStr、日期序列（显示为 2027-01-01 等）、布尔 TRUE 与公式缓存均呈现，公式单元格带 `=SUM(B2:B4)` 提示。样例生成器的非法 XML dimension 已修复；每表上限 500 行 × 60 列，不重新计算公式。
- [x] **PowerPoint 实测**：`办公预览/路线图.pptx` 显示「2 张幻灯片」，逐页卡片呈现标题、正文、表格和内嵌图片；不还原母版主题、动画和复杂图形。
- [x] **HTML 沙箱预览**：`.html/.htm` 默认进入 `HtmlView`，先用 DOMPurify 清洗，再在 `sandbox=""` iframe 与严格 CSP 中显示；本地相对图片经 Host 读取并内嵌，外链图片移除，`javascript:` 链接移除。实测标题、样式说明与本地 SVG 显示，Accessibility Tree 中不存在脚本执行后的标记；可切回源码（仍由代码编辑器编辑）。
- [x] **PDF 内文搜索与提取**：`src/pdf-view.jsx` 逐页提取文字层，工具栏可搜索（不区分大小写，最多 2000 处，显示序号/总数，Enter 或 Shift+Enter 上下跳转并滚动高亮）；可展开按页文字侧栏并复制全文。实测 `Quantum` → `1 / 1`、`the` → `0 条` 且按钮禁用；侧栏出现三行英文；扫描件没有文字层时仍只能看图。
- [x] **真实样例与回归**：新增 `scripts/make-preview-fixtures.mjs` 生成五份真实预览文档。验收中发现样例 PNG 字节损坏但界面仍有图片替代文本，已换为有效图片并用屏幕像素确认 DOCX/PPTX 图片区域真实绘制（57×57、138/118 种颜色）；`check.mjs` 新增 PNG 分块 CRC 与解压扫描线断言，最终 **249 passed, 0 failed**。构建产物 `client.js` 为 12,343,061 B，`node --check client.js` 与 `node --check index.js` 通过。
- [x] 格式预览实现、实测与边界详见 [PREVIEW.md](PREVIEW.md)；验收结束把根目录切回示例库，`demo-vault` 保持 13 个文件且无 `.kb`，临时样例与截图已清理。

## 搜索增强阶段（已完成，累计 277 项自检通过）

- [x] **同义词扩展**：支持默认六组与自定义同义词（写进 DSH 插件设置 `searchSynonyms`），FTS5 候选和后续加权评分都按组 OR、组间 AND 处理；空数组保存可停用全部同义词。
- [x] **搜索历史与建议**：按知识库根目录隔离保存最近 12 条历史（`searchHistory`），空查询展示最近搜索、标签和最近文档；关键词无结果时给出标签入口。
- [x] **有界模糊容错与本地相似度**：精确+同义词零结果后才启用，返回 `mode`、`highlightTerms` 与结果上方提示，不改变旧精确命中排序。
- [x] **DSH 实测**：`查找` 触发同义词返回 4 条并提示；`卡片笔记发` 命中 `卡片笔记法` 并提示模糊容错；`知识花园星夜` 触发相似度提示并返回 1 条；打开搜索结果后历史出现，清空并重载后仍为空；设置里改成 `星夜, 星图` 保存成功，再恢复默认六组。
- [x] **自检与文档**：`check.mjs` 增加独立 `search-vault` 测试与界面/接线断言，共 **277 passed, 0 failed**；`client.js` 重建为 12,357,491 B，`--check` 通过。功能、接口、实测与边界记录在 [SEARCH.md](SEARCH.md)。

## 星图增强阶段（已完成，累计 295 项自检通过）

- [x] **标签星与文件夹聚类**：工具条新增「标签星」（默认关，最多 60 个）与「文件夹聚类」（默认关，按顶级文件夹施加向心与软边界，标签归入「标签」）。聚类只影响显示，不移动文件。
- [x] **筛选与分组**：新增「筛选与分组」面板，可按文件类型（含 Office）与顶级文件夹组合筛选，并显示当前可见节点数、总数及标签星数；不存在的保存文件夹自动回退「全部」。顶部统计仍使用服务端 `counts`。
- [x] **布局持久化与大图优化**：显示偏好与按根目录隔离的节点位置/视角保存在浏览器 `localStorage`（`kb.graph.prefs.v1`、`kb.graph.layout.v1:<根>`，350 ms 防抖写入）；「重新布局」清空当前位置与视角。节点多于约 420 进入简化绘制，多于 600 使用空间网格排斥，标签优先显示高计数节点。
- [x] **DSH 实测**：开启标签星后标题为 `13 颗文档星 · 30 条连接 · 4 颗待补星 · 13 颗标签星`；开启聚类出现「文件夹聚类」图例与 `#项目` 聚类标签；筛选 Markdown → 22 / 30 节点，再限定「项目」→ 8 / 30（3 篇文档 + 5 标签星）；Ctrl+R 重载后标签星、聚类与筛选均保留且仍为 8 / 30；验收后恢复全部筛选并关闭标签星/聚类。
- [x] **基准与自检**：`scripts/bench-graph.mjs` 合成 2000 篇文档 + 80 待补 + 60 标签、5658 条边，100 步迭代；普通布局 1100.7 ms（11.01 ms/帧），聚类布局 1091.4 ms（10.91 ms/帧），坐标全部有限。`check.mjs` 新增 16 项星图断言，最终 **295 passed, 0 failed**；`client.js` 重建为 12,394,421 B，`--check` 通过。本轮无 Host 改动。实现、实测与边界见 [GRAPH.md](GRAPH.md)。

## 文件管理增强阶段（已完成，累计 302 项自检通过）

- [x] **树内拖拽移动**：文件或目录可拖到另一个目录行或文件树空白处移动；拒绝移入自身/后代；当前文档跟随新路径，移动后刷新树、索引、星图与反向链接。
- [x] **外部文件拖入导入**：从系统文件管理器把文件拖入文件树，打开导入对话框并预填目标目录和文件列表。
- [x] **批量选择与剪枝**：文件工具条「批量」进入多选模式；选中祖先目录自动吸收后代，避免重复计数与重复操作；离开文件页签自动退出。
- [x] **批量移动与批量移入回收站**：批量移动默认目标为共同父目录，目标列表排除所选目录及后代，跳过已在目标中的项目，部分失败保留剩余项可重试；批量删除二次确认并提示文件夹连同内部内容移入，可从回收站逐项恢复。
- [x] **导入进度与更多类型**：逐个导入并显示当前序号、文件名、大小、进度条、成功/失败数量；失败项可重试；导入接受文本、图片、PDF 与 `.docx/.xlsx/.pptx`，单文件上限 24 MB。
- [x] **DSH 实测（独立临时验收库 `.files-vault`）**：批量选择 2 项后勾选父目录计数从 2 变回 1，验证 `prunePaths`；批量移动 `关于` 与 `批量验收` 到 `项目`，目标下拉排除所选目录及后代，移动后 `项目` 变为 5 个直接子项且磁盘文件位于新路径；批量移入回收站 `项目/批量验收` 与 `根批次.md`，树与 `.kb/trash` 同步更新，回收站弹出两条记录并逐项恢复，恢复后回收站为空且磁盘回到原位。验收后切回示例库并删除临时库。
- [x] **未逐项手测的路径**：系统级拖拽（树内拖动、外部文件拖入）需要真实鼠标拖放，仅完成构建与静态断言覆盖；文件选择器导入与逐项进度条同理。详见 [FILE-MANAGEMENT.md](FILE-MANAGEMENT.md)。
- [x] **构建与自检**：`client.js` 重建为 12,423,168 B，`node --check client.js`、`node --check index.js` 通过；`check.mjs` 新增 7 项断言，最终 **302 passed, 0 failed**。本轮未改 Host。

## 分类管理进阶阶段（已完成，累计 339 项自检通过）

- [x] **嵌套规则与预览**：分类规则升级为 AST（`and`/`or` 分组 + 关键词/类型/标签/文件夹条件），最多 4 层嵌套、24 个条件；规则构建器支持切换全部满足/任一满足、添加条件、添加子分组（OR）与移除分组，`collections.preview` 实时返回命中数。DSH 实测新建 `项目验收`（标签 `#项目` 且 Markdown，预览 13 → 3 篇），再建 `星图检索`（关键词 `星图`，同义词扩展后预览 5 篇）并保存成功。
- [x] **置顶与排序**：分类支持置顶/取消置顶和同置顶状态内上移/下移，顺序与 `pinned` 持久化到 `.kb/meta.json`。DSH 实测点击「上移分类 星图检索」后侧栏顺序变为 星图检索、项目验收；置顶后显示「已置顶」标记并切换为「取消置顶」，取消后恢复。
- [x] **编辑规则回填与严重崩溃修复**：验收点击「新建智能分类」时发现规则构建器内嵌 `Group` 引用了未定义的 `isRoot`，导致首次渲染抛 `ReferenceError` 并使整个面板卸载。修复为在 `Group` 开头定义 `const isRoot = nodePath.length === 0;`；`check.mjs` 新增回归断言。Ctrl+R 重载后实测编辑 `星图检索` 时名称、关键词 `星图` 与预览「将匹配 5 篇文档」正确回填，保存修改正常。
- [x] **批量标签与写回原文**：文件页签「批量」多选后点「标签…」打开批量标签弹窗；DSH 实测选择 `方法/卡片笔记法.md` 与 `开始.md`，添加标签 `验收批量`，提示「已更新 2 篇文档的标签」，`.kb/meta.json` 为两篇记录元数据覆盖且原文件未改；随后点「把标签写回原文」提示「已写回 2 篇，跳过 0 篇」，两篇原文 frontmatter 的 tags 均追加 `验收批量`，meta 中对应记录清空，`.kb/backups/` 生成两份旧版备份。
- [x] **分类导出**：分类视图支持按当前规则导出 ZIP / Markdown / JSON 到 `<库>/.kb/exports/`；ZIP 内含原文件与 `.kb-export.json` 清单，导出前校验格式与数量/体积上限，文件名冲突自动追加序号，原子写入。DSH 实测在分类视图导出 ZIP 成功。
- [x] **接口、自检与清理**：Host 新增 `collections.pin`、`collections.reorder`、`collections.preview`、`collections.export`、`tags.batch`、`tags.batchWrite`；`check.mjs` 增补规则归一/嵌套匹配、改名同步、置顶排序、导出的 ZIP CRC 与内容校验、批量标签写回/跳过/冲突/备份及客户端静态断言，共 **339 passed, 0 failed**；`node --check` 通过。验收使用临时库 `.collections-vault`，结束后切回示例库、删除临时库并删除调试截图；重载后恢复 `demo-vault`（13 篇文档），示例库无 `.kb`，`F:\KnowledgeBase` 为空。详细说明见 [COLLECTIONS.md](COLLECTIONS.md)。

## 编辑进阶阶段（已完成，累计 353 项自检通过）

- [x] **Markdown 工具栏**：Markdown 编辑态渲染格式工具栏（H1–H3、粗体、斜体、删除线、行内代码、引用、无序/有序/任务列表、链接、图片、代码块与表格），通过编辑器的 `runCommand` API 在选区/光标处操作 Markdown。纯函数命令与条件由 Node 行为测试覆盖，DSH 中实测工具栏渲染，未逐按钮手点。
- [x] **可视化表格编辑**：工具栏「表格」打开网格弹窗，可编辑表头/单元格、增删行列、切换列对齐；已有表格按光标位置替换，无表格时插入。DSH 实测修改表头与增删行列后写回文档并出现在分屏预览。
- [x] **大文件只读流式预览**：超过 2 MB 的可编辑格式进入只读流式视图，首批约 2 MB，可继续加载 2 MB、加载到末尾并复制已加载内容；Host `doc.chunk` 按字节分块并回退到 UTF-8 字符边界，上限 64 MB。DSH 实测 5.04 MB 与 2.56 MB 临时文档；修复组件类名与主题选择器不一致（`.kb-large-*`）后布局与底部按钮恢复正常。
- [x] **本地草稿队列与恢复**：编辑未保存时停笔约 380 ms 将草稿写入浏览器 `localStorage`，每根目录独立、最多 20 条/约 3 MB；顶栏「草稿 N」打开队列，支持回到编辑器、手动重试、删除与清空（当前文档有未保存修改时受保护）。DSH 实测草稿恢复、重载保留、取消丢弃；队列批量重试与联网自动重试未逐项手测。
- [x] **保存冲突哈希**：`doc.save` 增加 `baseHash`（SHA-256）校验，与 `mtime`/`size` 一起拒绝静默覆盖；响应与 `doc.get` 返回 `hash`。Node 自检覆盖哈希冲突分支；浏览器内此前实测的是 `mtime + size` 冲突路径。
- [x] **回归与文档**：最终 `client.js` 为 **12,535,294 B**，`node --check client.js`、`node --check index.js` 通过，`node scripts/check.mjs` 为 **353 passed, 0 failed**；临时大文件、临时笔记与调试截图已清理，示例库保持 13 个文件且无 `.kb`。实现、实测与边界见 [EDITING-PRO.md](EDITING-PRO.md)。

## 导出、打印与外部打开阶段（已完成，累计 379 项自检通过）

- [x] **单文档导出**：预览工具栏「导出」菜单提供 Markdown 源文（仅 Markdown，保留原始 Frontmatter 与 Markdown 标记）、纯文本和独立 HTML。仅可编辑且不超过 2 MB 的文档可导出；TXT/代码不显示 Markdown 源文项。产物写入 `<库>/.kb/exports/`，名称带 UTC 时间戳，冲突自动追加序号，原子写入且不改原文件。独立 HTML 由当前预览克隆并经 DOMPurify 清洗，去掉复制按钮，将内部链接转为展示节点。
- [x] **打印**：Markdown/文本/代码/图片生成当前文档的独立 HTML（隐藏 iframe + `window.print()`）；Markdown 与图片内嵌资源；PDF/Office/HTML/只读大文件回退为「用系统默认程序打开，再在外部程序中打印」。
- [x] **外部打开**：`doc.openExternal` 仅接受索引内文件，在 Windows/macOS/Linux 分别调用 explorer/open/xdg-open；Host 异步启动系统默认程序，不修改文件。测试用 `KB_OPEN_DRY_RUN=1` 不实际启动。
- [x] **DSH 实测**：`开始.md` 导出 Markdown 1790 B（带 Frontmatter、粗体与图片引用）、纯文本 1527 B（无标记、表格转制表符）、独立 HTML 17312 B（含 `data:image/svg+xml;base64,`、表格、`<!doctype html>`、无 Frontmatter 与复制按钮）；`项目/知识库插件架构.md` 的独立 HTML 13998 B 包含已渲染的 Mermaid SVG。点击「打印」按钮进入禁用的 `打印中…`，约 2.5 秒后系统打印流程仍在，Escape 取消后恢复「打印」；未连接实体打印机，未目视检查打印预览。打开 `关于/关于本库.txt` 点「外部打开」出现成功 toast，CUA 检测到 Sublime Text 以该文件绝对路径为标题，随后关闭了测试窗口。PDF 的「打印」按钮 helpText 确认为「用系统默认程序打开，再在外部程序中打印」。
- [x] **清理与回归**：验收导出产物与 `.kb` 全部删除，示例库恢复 13 个原始文件且无 `.kb`；`F:\KnowledgeBase` 仍为空。最终 `client.js` 为 12,555,823 B，`node --check client.js`、`node --check index.js` 通过；`check.mjs` 增加 26 项（`doc.export` 三种格式/内容/同名序号/源文件不变/非法格式与越界、`doc.openExternal` dry-run、客户端导出菜单与打印/外部打开接线、独立 HTML 安全清洗、主题样式），最终 **379 passed, 0 failed**。
- [x] 接口、格式、实测与边界见 [EXPORT.md](EXPORT.md)。

## 交互细节修正阶段（已完成，累计 393 项自检通过）

- [x] **文档信息默认收起**：`infoOpen` 初始为 `false`，预览工具栏的信息按钮以 `aria-pressed` 反映状态，点击按需展开/隐藏；进入编辑自动收起的逻辑保留。DSH 实测初始 `显示文档信息 = false`，信息栏内容不在辅助功能树中。
- [x] **搜索建议区高度**：空查询的「最近搜索 / 标签 / 最近文档」托盘改为固有高度上限并按需区内滚动，不再固定 190px 截断。DSH 实测输入并打开结果后重新打开空查询，三组同时可见；辅助功能树中建议区 bounds 为 `[809,447,1366,293]`，最末「最近文档」行到 y=716、托盘底 y=740；截图像素核对区域背景连续、暖色标签与深色文字存在。
- [x] **树的多选级联**：新增 `src/tree-selection.js` 纯函数（`toggleTreeSelection`、`indeterminatePaths`、`reconcileTreeSelection` 等）。勾选文件夹会级联选中全部后代，全部子项选中时自动回选父目录；仅部分子项选中时显示半选而非全选；树变化（新增子项、外部删除）后清理失效选择并降级不再完整的祖先。DSH 实测勾选「项目」后目录与 3 篇子文档同时选中，批量标签弹窗显示「已选 1 项，共 3 篇文档」并列出全部子文档；取消一个子文档后目录复选框出现半选横杠，其余选择保持。
- [x] **左侧导航可收起**：导航头新增收起按钮，收起后显示带展开按钮的窄条；状态保存在 `localStorage` 的 `kb.nav.collapsed.v1`。DSH 实测导航宽度由 445 px 收为 95 px 且展开按钮可见，点击恢复。
- [x] **批量标签弹窗布局**：补齐 `.kb-modal.kb-modal-wide` 容器，头部、正文与底部从原先在遮罩层横向并排改为纵向弹窗。DSH 实测「批量管理标签」窗口内标题、正文列表与底部「关闭」按钮按纵向排布，内容未溢出窗口。
- [x] **构建与自检**：本轮仅改客户端，无 Host 变更与新增端点。`client.js` 最终为 **12,562,863 B**，`node --check client.js`、`node --check index.js` 通过，`node scripts/check.mjs` 为 **393 passed, 0 failed**（含级联/半选/祖先提升、子项降级与消失路径回收等纯函数断言）。验收截图与临时脚本已删除，示例库保持 13 个文件且无 `.kb`，`F:\KnowledgeBase` 为空。

## AI 提示词阶段（已完成，累计 427 项自检通过）

- [x] **选区与整篇入口**：文档正文/编辑器中选中文字后出现「问 AI」浮条；文档工具栏提供整篇「问 AI」。支持 Markdown 阅读态渲染文字与源码选区、TXT/代码、HTML 源码，以及 Markdown/TXT/代码/PDF/DOCX/XLSX/PPTX 的整篇提取。PDF 主画布不可 DOM 选区，HTML 渲染 iframe 内选区不可读取（需切源码），图片不支持。
- [x] **提示词预览与编辑**：弹窗显示来源、路径、格式、范围、字符数；提供综合分析、精简摘要、找问题、行动清单四种预设，提示词可在 textarea 自由编辑。资料上限 24,000 Unicode 码点，超长截断并提示；提示词声明分隔线之间仅为资料。格式覆盖与截断见 [AI-ANALYSIS.md](AI-ANALYSIS.md)。
- [x] **草稿桥接**：通过 DSH 官方 `conversation.input.requestDraftInitialization(binding, options)` 写入草稿；当前对话/新对话可选，已有草稿默认追加，显式选择才替换；打开弹窗时读取草稿长度、对话阶段与忙碌状态并阻止冲突目标。新对话优先走 `uiWorkspace.openWorkspace` 并在 `beforeOpen` 中初始化草稿，必要时回退 `startSession`；写入后切回对话视图。从未调用 `submit()` 或发送接口。
- [x] **DSH 实测**：整篇 `开始.md`（787 字）弹窗正常；当前对话追加后输入框保留提示词，再次打开显示草稿约 980 字并提供替换选项；替换后为 999 字且仅一个提示词标题。新对话生成「新会话」并带 999 字草稿。Markdown 渲染区拖选「欢迎回来」4 字出现浮条，格式、范围、长度正确；切换「找问题」预设后分析要求更新，填入当前对话为 202 字。TXT 483 字、PDF 2,049 字、DOCX 174 字、XLSX 123 字、PPTX 84 字、HTML 源码 801 字均正确显示；手动编辑提示词读回一致。测试期间输入框出现提示词但无用户消息气泡，草稿均已清空，未自动发送。
- [x] **清理与回归**：临时 `.ai-fixtures` 已删除，根目录恢复为 `demo-vault`（13 文件、无 `.kb`），`F:\KnowledgeBase` 为空。最终 `client.js` 为 **12,613,090 B**；`node --check client.js`、`node --check index.js`、`node --check scripts/check.mjs` 通过；`check.mjs` 为 **427 passed, 0 failed**（新增提示词纯函数、桥接假 ctx 的当前/新会话与错误路径、不调用 submit、静态接线与样式断言）。详见 [AI-ANALYSIS.md](AI-ANALYSIS.md)。

## AI 分析深化阶段（已完成，累计 451 项自检通过）

- [x] **AI 资料篮（多篇 / 多选区）**：顶部「AI 资料篮」收集最多 12 份整篇或选区快照，同路径、范围和文本不重复加入，可移除或清空；文件树「批量」还可勾选多篇或文件夹后点「加入资料篮」一次读取整个子树（逐篇汇总跳过/重复/已满/失败），只读库也可用；DSH 实测对「方法」文件夹批量加入 4 篇、对「项目」文件夹加入 3 篇，顶部计数依次为 4 与 7，完成提示后退出批量模式，随后清空；点「用这 N 份资料问 AI」生成包含编号来源清单、公平分配 24,000 字预算、逐份分隔并标注截断的提示词。DSH 实测先后加入 `开始.md` 整篇（787 字）和选区「欢迎回来」7 字，2 份资料提示词弹窗正确显示原文合计与实际纳入 1,405 字；测试后已清空。资料篮只存在于当前面板会话，不落盘。
- [x] **可编辑模板库**：5 个系统预设（综合分析、精简摘要、找问题、行动清单、对比分析）均可编辑并单独/全部恢复默认；支持最多 20 个自定义模板（新建、编辑、确认删除）与 10 个变量如 `{{title}}`、`{{titleList}}`、`{{sourceList}}`、`{{path}}`。模板保存在浏览器 `localStorage` 键 `kb.aiTemplates.v1`，不写入知识库。DSH 实测修改「综合分析」后保存、单独恢复默认，以及新建并删除自定义模板「验收模板」，测试数据已清理。
- [x] **对比两篇文档**：顶部「对比两篇文档」支持选择两篇 Markdown / TXT / 代码文件，本地行级 LCS 并排显示相同、增加、删除及统计；点「用 AI 对比两篇」把两篇全文作为两份来源交给对比提示词弹窗。DSH 实测默认《开始》与《深度工作》：A 35 行、B 30 行，增加 18、删除 23、相同 12；对比提示词弹窗显示 2 份来源与 1,405 字、自动选中对比分析模板；取消后未写入草稿。
- [x] **AI 回复收录已移除**：按用户决定不实现把模型回复保存为新笔记或追加原文。已删除 `src/ai-reply.js`、`src/ai-reply-dialog.jsx`、相关按钮/弹窗/样式与 `uiConversation` 注入；`check.mjs` 增加了移除守卫断言，界面复核确认文档栏不再有「收录 AI 回复」。
- [x] **不扩展选区入口**：本轮不实现 PDF 页面文字层拖选、HTML 渲染 iframe 内选区、图片 OCR 或整页选择；复用原有 Markdown/TXT/代码、Office/PDF 整篇提取、HTML 源码与 DOM 选区入口。
- [x] **构建、自检与文档**：本轮仅改客户端，无 Host 变更与新增端点。`client.js` 重建为 **12,700,688 B**；`node --check client.js`、`node --check index.js`、`node --check scripts/check.mjs` 通过；`node scripts/check.mjs` 为 **451 passed, 0 failed**。功能、模板变量、实测与边界更新在 [AI-ANALYSIS.md](AI-ANALYSIS.md)。

## 设置精简、功能开关与导航整理阶段（历史记录：当时记录 490 项自检通过）

- [x] **七个功能开关**：新增 `src/features.js`（`FEATURE_DEFS`、`DEFAULT_FEATURES`、`normalizeFeatures`、`featureOn`），覆盖导入、导出、打印、外部打开、统计、对比、星图，默认全开。Host 新增 `features.get` / `features.set` 并写入 DSH 插件设置，`status.features` 返回当前值；非布尔值拒绝。客户端按开关隐藏入口并拦截对应动作（含文件操作菜单、批量栏、分类导出与统计页星图入口）；Host 以 `ensureFeature` 拒绝关闭后的 `graph` / `stats` / `doc.import` / `doc.export` / `collections.export` / `doc.openExternal`，打印与对比只在客户端触发。关闭开关不改动文件、标签、分类或浏览器缓存。
- [x] **设置页精简为三个页签**：`src/settings-dialog.jsx` 提供「功能开关 / 知识库 / 同义词」。功能开关逐项即时保存并提示成功或失败；知识库页只保留「内置示例库」与「实际知识库」两张卡片，不再展示原始路径输入与索引卡片。实际库位置取 `status.libraryRoot || status.defaultRoot`；点「更改位置…」调用 DSH 官方 `ctx.uiWorkspace.pickDirectory()`，取消不改动，选择内置示例库会被拒绝，否则以 `root.set({ root, asLibrary: true })` 同时保存当前根与实际库路径。修复了此前「所选目录已等于当前根」时 `applyRoot` 提前返回、导致 `libraryRoot` 未保存的问题：现在仅非实际库切换才做同路径早退。
- [x] **设置实测**：DSH 中点击「更改位置…」进入系统「Select folder」对话框，选择 `F:\KnowledgeBase` 并确认后设置关闭、`settings.json` 同时记录当前根与实际库路径；取消选择不改变路径。切回示例库后 `libraryRoot` 保留，实际库卡片仍显示该路径并可切回；当前根已是 `F:\KnowledgeBase` 时再次通过选择器选取同一目录也会持久化。七个开关在界面逐项切换并即时保存，最终全部开启；自检另外覆盖全部关闭、关闭后 RPC 拒绝、导入/导出不落盘和恢复开启。
- [x] **同义词 chips 编辑器**：同义词不再用每行一组的文本框，改为按组展示的可移除词语标签（chips）；组末输入框按回车或逗号/顿号追加词语，退格可移除最后一个词，可移除单个词、删除整组、添加新组，保存与恢复默认沿用 `search.synonyms.get/set`。仅大小写不同的词合并，每组保存需 2–12 个词、最多 30 组、单词语最多 32 字；静态断言覆盖 chips 渲染与增删接线，未在 DSH 中逐项手测全部输入路径。
- [x] **左侧文件操作收纳与界面细节**：左侧「文件」工具条原有的新建文件夹、导入、批量、回收站按钮收进「文件操作」菜单，并新增「收起侧栏」窄条；`CollectionView` 导出与 `StatsView` 星图入口受对应开关控制；选区 AI 浮条两按钮补充间距；`src/entry.jsx` 增加 `KbErrorBoundary`，面板渲染异常时显示可读错误页。修复了菜单点击被外部点击监听提前卸载的问题：监听对 `.kb-nav-tools, .kb-nav-menu` 同时豁免，菜单项可正常触发。DSH 实测菜单可展开、点击「批量选择」进入多选，勾选「项目」后其 3 篇后代文档联动选中、批量按钮启用，退出后恢复。
- [x] **自检、构建与清理**：`scripts/check.mjs` 补齐 `!asLibrary && samePath(root, status.root)`、菜单监听选择器与 Host 同路径再次 `asLibrary: true` 仍持久化的断言，`node --check scripts/check.mjs` 与 `node scripts/check.mjs` 为 **490 passed, 0 failed**。最终 `client.js` 为 **12,736,094 B**、`index.js` 为 **131,339 B**，`node --check client.js` 与 `node --check index.js` 通过。Host 变更经插件开关关闭/启用加载，客户端经 `Ctrl+R` 重载。验收后根目录为 `demo-vault`（13 个文件、无 `.kb`），`F:\KnowledgeBase` 保持为空，临时截图与脚本已清理。

## 卷屿正式化与无 npm 发布阶段（已完成，当前基线 488 项自检通过；尚未公开上架）

- [x] **品牌与包标识**：显示名统一为「卷屿 / Juanyu」，包名从 `@local/knowledge-base` 改为 `dsh-juanyu-knowledge-base`，并同步 `cordis.patch.yml`、客户端 ModuleLoader 标识、模块文案、图标与新版设置页面。DSH 中重新安装为新包，旧 `@local/knowledge-base` 已移除；本机开发环境通过本地链接安装。
- [x] **首次使用不预置实际库**：`demo-vault/` 精简为一篇内置指南 `开始.md`；旧版 13 篇示例库不再随包发布。没有保存过实际库路径时，面板显示「实际知识库尚未配置」提醒与「选择本地文件夹」按钮；设置 →「知识库」中的实际库卡片也显示尚未配置，不再用默认路径代替用户选择。
- [x] **实际库由系统文件夹选择器配置**：设置 →「知识库」只有内置指南与实际知识库两张卡片；实际库可通过提醒栏或设置中的「选择本地文件夹 / 更改位置…」调用 `ctx.uiWorkspace.pickDirectory()`。取消不改配置，内置指南目录不能设为实际库；选择后同时保存当前根目录和 `settings.json.libraryRoot`，切回内置指南不覆盖 `libraryRoot`，重载后继续恢复。本机 DSH 实测首次提醒、选择器选取/取消、卡片切换、清空配置重新提示均通过。
- [x] **发布前清理与回归**：设置中移除测试用的 `F:\KnowledgeBase` 实际库路径后，重载仍恢复未配置提醒；`F:\KnowledgeBase` 目录保留为空，未写入文件。构建 `client.js` 12,741,523 B、`index.js` 132,103 B、`search-index.js` 9,780 B；三个入口 `node --check` 通过，`node scripts/check.mjs` 为 **488 passed, 0 failed**。功能开关保留用户已有持久偏好，代码默认仍为全开。
- [x] **无 npm 发布资料**：新增 [RELEASE.md](RELEASE.md)，记录不依赖 npm 的 GitHub Release 预构建 tgz 流程、SHA-256 校验、awesome-dsh-plugin 目录 YAML 模板、dsh-market 校验条件与后续升级步骤；根 README、本文件与基础阶段文档同步更新。实际发布包与校验值位于 `knowledge-base/releases/`，发布包自身不包含开发目录、脚本或依赖缓存。
- [ ] **未执行的公开动作**：尚未创建公开 GitHub 仓库、填写真实 `repository` 字段、上传 GitHub Release、提交 awesome-dsh-plugin / dsh-market PR 或发布 npm。许可证为自定义 MIT + NO CLAUDE（MITNC-1.0），上架接受度仍需确认；截图与市场位图图标尚未提供。

## 已知限制（当前版本）

| 方面 | 当前实现 | 影响 / 后续 |
| --- | --- | --- |
| 根目录设置 | 当前根目录、已选实际库路径（`libraryRoot`）、功能开关与同义词写入 DSH 插件数据目录的 `settings.json`，失败时内存生效并提示；知识库页只有内置指南/实际知识库两张卡片，实际库经系统文件夹选择器「选择本地文件夹 / 更改位置…」配置 | 未配置实际库时打开内置指南并显示提醒，卷屿不会自动采用或创建默认目录；只保存路径、不迁移文件；系统选择器依赖 `uiWorkspace.pickDirectory`；内置指南不能设为实际库；切换内置指南保留实际库路径 |
| 功能开关 | 导入、导出、打印、外部打开、统计、对比、星图七项默认开启，设置后立即保存；关闭后隐藏入口并拒绝对应客户端/Host 动作 | 只隐藏/拦截功能，不删除文档、元数据或浏览器缓存；AI 提示词、搜索、预览、编辑、标签与分类等核心能力没有开关；UI 逐项切换与 Host 拦截由实测或自检覆盖，开关全关后的界面组合未逐项手测 |
| 索引 | 每个知识库根目录一个 SQLite FTS5 trigram 数据库，位于 DSH 数据目录；内存缓存按文件增量重建，事务内同步变化行；不可用时回退内存 | 索引缓存含可编辑文档正文副本，请按普通本地数据保护；未做万级文档的索引耗时/内存压力测试，重建无进度条 |
| 搜索 | FTS5 长词 + SQLite `instr` 短词兜底；标题/路径/标签加权；同义词扩展；精确零结果后启用有界模糊与本地字符 bigram 相似度；空查询显示历史/标签/最近文档；设置页以 chips 编辑同义词；每页 20 条 | 无向量/语义模型；模糊只扫前 3500 字且受长度限制；相似度非语义理解；历史上限 12 条；短词会扫描 SQLite 全表，超大库可能变慢；chips 编辑器未逐项手测全部输入路径 |
| 同步 | `fs.watch(recursive)` + 防抖 + 客户端轮询；顶栏可手动刷新 | 仅面板可见时轮询；移动端或网络文件系统行为可能不同；未做大规模文件事件压测 |
| 文件管理 | 新建文件夹、导入支持的格式、重命名、同库移动、回收站、最近 10 份历史版本；树内拖拽移动、外部文件拖入、批量选择/移动/移入回收站、导入进度与失败重试；新建文件夹/导入/批量/回收站收进左侧「文件操作」菜单，左侧栏可收起为窄条 | 仍不支持跨盘移动或在线重命名冲突合并；清空回收站不可恢复；系统拖拽与文件选择器导入进度未逐项手测（静态断言与 Host 接口测试覆盖）；历史版本 UI 恢复未逐项手测 |
| 导出与打印 | 单文档可导出 Markdown 源文 / 纯文本 / 独立 HTML 到 `<库>/.kb/exports/`；可打印当前 Markdown/文本/代码/图片或调用系统默认程序外部打开 | 仅覆盖不超过 2 MB 的可编辑格式；无 PDF 导出、批量导出、导出管理界面、打印预设或 PDF/Office 的内置打印；外部打开依赖系统默认关联；`.kb/exports/` 不会进入索引与文件树 |
| 分类与标签 | 文件夹 + 标签（原文 frontmatter 或 `.kb/meta.json`）；智能分类支持嵌套 AND/OR 规则（最多 4 层、24 个条件）、实时统计、分页浏览、置顶/排序、导出 ZIP/Markdown/JSON；标签管理支持筛选、改名、多选合并；支持单篇与批量写回原文（批量自动跳过非 Markdown / 原文来源 / 超过 2 MB，带 mtime+size 冲突检测） | 无嵌套分类或任意跨字段布尔表达式；分类导出保存在 `.kb/exports/`，未接浏览器下载；批量标签每篇最多 20 个，导出 ZIP 单次最多 5000 篇/256 MB（store 方式）、Markdown/JSON 清单上限 8/16 MB；标签被信息栏编辑后以 meta 为准；删除分类不改动文档；分类与标签计数按当前索引实时计算 |
| 编辑 | CodeMirror 6：语法高亮、括号匹配、折叠、补全、多选区、撤销/重做与查找；Markdown 源码/实时分屏、格式工具栏与可视化表格弹窗；自动保存默认关闭（停笔约 1.6 秒）；本地草稿约 380 ms 保存（每根目录最多 20 条/3 MB，重开文档恢复，可手动或联网重试）；UTF-8；可编辑上限 2 MB；原子替换；mtime+size+`baseHash` 冲突检查；保存前备份 | 非所见即所得，工具栏未逐按钮手测；自动保存只覆盖当前打开且处于编辑态的一篇文档，不是多文件后台写盘；草稿仅存本机浏览器、不跨设备同步，刷新后需重开文档恢复；队列批量/离线自动重试未逐项手测；>2 MB 只读流式（上限 64 MB）；历史仅保留最近 10 次 |
| 星图 | Canvas 2D 力导向；浅色黑白小圆点；文档节点 + 待补链接幽灵节点 + 可选标签星（最多 60）；可按类型/文件夹筛选、按顶级文件夹聚类；偏好与按根目录布局保存于浏览器 localStorage；大图简化绘制与网格排斥 | 合成 2000 节点约 11 ms/步，但未在目标机器实测真实 2000 节点交互帧率；无服务端图缓存、社区发现或层级下钻；布局不跨设备同步 |
| 预览 | MD/TXT/代码/图片/PDF/Office/HTML 都在面板内；PDF 支持内文搜索与提取；Office 只读解析 OOXML；HTML 受限沙箱渲染 | Office 仅 `.docx/.xlsx/.pptx` 基础结构，无旧版格式、复杂版式/图表/动画、公式重算或编辑；XLSX 每表 500 行 × 60 列；PDF 无 OCR，扫描件不可搜索；HTML 禁脚本/网络/表单；二进制上限 24 MB |
| AI 分析 | 纯客户端：文档选区/整篇提取、资料篮（最多 12 份）与两篇对照生成提示词，写入 DSH 当前或新对话草稿，必须用户手动发送；5 个可编辑/恢复的系统模板与最多 20 个自定义模板保存在浏览器；不调用模型、不上传 | 总资料上限 24,000 码点并按份分配；资料篮仅当前面板会话、刷新清空；模板仅当前浏览器、不同步/不随库迁移；并排对比仅 Markdown/TXT/代码，行级差异、超大差异只显示整段替换或前 2,400 行；HTML 渲染 iframe/PDF 主画布/图片无选区；扫描 PDF 无文字；Office 只提取纯文字；新对话复用 DSH 空白会话逻辑；无 AI 回复收录 |
| 资源 | Client 单文件约 12.7 MB（12,741,523 B），Host `index.js` 132,103 B，索引模块 9,780 B；客户端内联 CodeMirror 6 及语言包、PDF worker、Mermaid、格式预览解析器等 | 首次加载较重；预构建发布包约 3 MB（tgz）；后续可按需拆包或改资源分发 |
| 分发 | 无 npm 发布：预构建 tgz 与校验文件在 `knowledge-base/releases/`；`package.json` 声明 DSH bundle/client 与 `private: true` | 尚未创建公开仓库/Release 或提交市场目录；市场条目与说明中的 GitHub URL 目前是占位模板；本地链接安装不随 Release 自动更新；自定义许可需先确认市场接受度 |
| 安全 | RPC 仅 owner、路径白名单与保留名拦截、跳过符号链接、Markdown HTML 经 DOMPurify 清洗、PDF 禁用 eval | 仍需在长文件名、大小写不敏感重名、并发外部修改等场景补测试 |

## 下一步建议（按价值排序）

1. **编辑体验继续完善**：逐项手测 Markdown 工具栏与草稿队列的重试/离线路径；后续可评估所见即所得编辑、多文件后台写盘、草稿跨设备同步与逐语言高亮/补全核对。
2. **导出与打印继续完善**：当前已支持 Markdown/文本/代码导出为 md/txt/独立 HTML 与打印，后续可评估 PDF 导出、收集/文档批量导出、浏览器下载、打印页边距与页码范围、导出产物清理入口；Office 预览可按需补图表、复杂版式或公式重算，旧版格式需先另存为新格式。
3. **文件管理补测**：在 DSH 中逐项手测系统拖拽、外部文件拖入、文件选择器导入进度和历史版本恢复；按需要增加跨盘移动或重命名冲突处理。
4. **搜索下一步**：在需要时再评估向量/语义检索、重建进度、万级文档性能压测。
5. **AI 分析后续**：按需评估模板导入/导出或同步、更广选区入口（PDF 页面文字层拖选、HTML 渲染区、图片 OCR）与模型选择；当前只负责把可编辑提示词填入草稿，不做 AI 回复收录。
6. **设置与开关后续**：在 DSH 中逐项手测同义词 chips 的添加/移除/删除组/保存/恢复默认路径，并按需要评估是否把 AI 提示词、搜索等核心能力也做成可选开关；当前它们始终开启。
7. **发布与上架后续**：确认许可证可接受后创建公开 GitHub 仓库，在仓库根放插件源码、补充真实 `repository` 字段，重新打包并创建 GitHub Release；随后按 [RELEASE.md](RELEASE.md) 向 awesome-dsh-plugin 提交目录 PR。需要真实截图时再添加 `screenshots.json`，不要声明不存在的文件。

## 给后续维护者的关键实现事实

- Client 入口通过 `ctx.slots.inject('sidebar.panellist')` 与 `ctx.slots.inject('main')` 注册；`main` 的 key 为 `knowledge-base`。
- 所有前后端交互经 `ctx.connection.rpc.call('/knowledge-base', endpoint, payload, signal)` / `ctx.connection.rpc.handle('/knowledge-base', handle)`；响应形如 `{ ok: true, value }` 或 `{ ok: false, error: { code, message, details } }`。
- 现有端点：`status`、`events.since`、`tree`、`graph`、`stats`、`search`、`index.status`、`index.rebuild`、`doc.get`、`doc.bytes`、`doc.chunk`、`doc.save`、`doc.create`、`doc.import`、`doc.export`、`doc.openExternal`、`folder.create`、`entry.rename`、`entry.move`、`entry.delete`、`trash.list`、`trash.restore`、`trash.delete`、`trash.empty`、`backup.list`、`backup.restore`、`tags.set`、`tags.rename`、`tags.merge`、`tags.writeFrontmatter`、`tags.batch`、`tags.batchWrite`、`collections.list`、`collections.save`、`collections.delete`、`collections.pin`、`collections.reorder`、`collections.preview`、`collections.export`、`search.suggest`、`search.history.add`、`search.history.clear`、`search.synonyms.get`、`search.synonyms.set`、`features.get`、`features.set`、`root.set`。
- 打包脚本必须直接调用原生 `@esbuild/win32-x64/esbuild.exe`（沙箱下 Node 捕获管道会 EPERM）；`npm run check` 用假 Cordis context 直接驱动 Host RPC，不依赖浏览器。
- 本机实测：PDF.js worker 通过 `globalThis.pdfjsWorker` 供主线程使用；`node:sqlite` 与 FTS5 trigram 在当前 DSH Electron Host 中实测可用，索引层已切换为 SQLite。若运行时缺少该内建模块，会自动回退内存全文扫描并在设置中显示原因。
- 编辑器在 `src/editor.jsx`（`EditorPane`）：语言包按扩展名走显式 `FACTORIES` 映射并缓存，外部草稿值变化时仅在不一致时替换文档；保存与自动保存共用 Host `doc.save`，没有新增服务端端点；自动保存偏好是客户端 `localStorage` 键 `kb.autosave`，不是 Host 设置。
- 格式预览在 `src/office-view.jsx`、`src/html-view.jsx`、`src/pdf-view.jsx`：前三者及 `fflate` 都随客户端打包，Office 解包/解析与 HTML 清洗在浏览器本地完成；PDF 文字搜索和提取直接读取 PDF.js 文字层。真实样机脚本为 `scripts/make-preview-fixtures.mjs`，`check.mjs` 会生成到系统临时目录并校验 PNG 完整性。
- 搜索增强在 Host `index.js`（`searchIndex`、`suggestSearch`、历史/同义词读写）与 Client `SearchDialog` / `SettingsDialog`：`search-index.js` 的 `candidates` 接受同义词组数组；`mode` 由精确→模糊→相似度逐级决定；历史按归一化根目录键隔离存在 DSH 插件设置，不写原库。`check.mjs` 用独立 `search-vault` 覆盖所有模式与持久化。
- 文件管理增强在 Client `src/file-manager.jsx`（`prunePaths`、批量移动/删除、导入进度）与 `src/app.jsx`（选择模式、拖放处理与路径迁移）；Host 沿用 `entry.move`、`entry.delete`、`doc.import`、`trash.*`。`check.mjs` 覆盖静态接线与 Host 部分失败语义，临时验收过程见 [FILE-MANAGEMENT.md](FILE-MANAGEMENT.md)。
- 星图增强在 Client `src/graph-model.js`（纯函数视图模型、筛选、聚类与 `stepForceLayout`）与 `src/graph-view.jsx`（Canvas 绘制、交互与持久化）。Host `graph` 端点没有变化，仍返回全量节点/边/待补/计数；类型、文件夹、文本、孤立筛选、标签星开关和聚类均在浏览器本地计算。布局/偏好键为 `kb.graph.layout.v1:<归一化根>` 与 `kb.graph.prefs.v1`，都不是 Host 设置，也不写入知识库。`check.mjs` 用模型断言与 2000 节点模拟覆盖，`npm run bench:graph` 输出合成基准。
- 分类管理进阶：Host 在 `index.js` 用规则 AST（`normalizeRuleNode`、`normalizeCollectionRule`、`ruleMatchesDoc` 等）统一 `search`、分类计数、预览与导出；`listCollections` 将置顶项排前，规则与顶层旧字段保持兼容；导出使用自实现 store ZIP（`buildStoredZip`）写入 `.kb/exports/`。Client 新增 `src/rule-builder.jsx` 与 `src/batch-tags.jsx`，`collections.jsx` 和 `app.jsx` 接线；`check.mjs` 覆盖 Host 规则/导出/批量标签与界面静态回归，临时验收见 [COLLECTIONS.md](COLLECTIONS.md)。
- 编辑进阶：`src/markdown-tools.js` 提供无 DOM 的 Markdown 命令与表格模型，`src/markdown-toolbar.jsx` 与 `src/table-editor.jsx` 接入编辑器 API；`src/large-file-view.jsx` 通过 Host `doc.chunk` 分块只读加载（类名为 `kb-large-*`）；`src/draft-queue.js`/`src/draft-queue-dialog.jsx` 用浏览器 `localStorage` 按根目录隔离本地草稿，`app.jsx` 在编辑停笔约 380 ms 持久化并在打开文档时恢复；`doc.save` 增加 SHA-256 `baseHash` 校验。详见 [EDITING-PRO.md](EDITING-PRO.md)。
- 导出、打印与外部打开：`src/doc-export.js` 负责导出内容与独立 HTML/隐藏 iframe 打印，`app.jsx` 在预览工具栏接线；Host `index.js` 的 `doc.export` 写入 `<库>/.kb/exports/`（32 MB 文本上限，原子写），`doc.openExternal` 通过 `launchExternal` 调用系统默认程序（测试钩子 `KB_OPEN_DRY_RUN=1`）。验收与边界见 [EXPORT.md](EXPORT.md)。
- 交互细节修正：`src/tree-selection.js` 提供 `toggleTreeSelection`、`indeterminatePaths`、`reconcileTreeSelection` 等纯函数（`check.mjs` 覆盖级联、半选、祖先提升、子项降级与消失路径回收）；`src/app.jsx` 的 `infoOpen` 默认 `false`，`navCollapsed` 偏好持久在 `localStorage` 键 `kb.nav.collapsed.v1`；`SearchDialog` 建议区由主题 `.kb-search-suggest` 的固有高度与区内滚动承载；`src/batch-tags.jsx` 的弹窗补齐 `.kb-modal.kb-modal-wide` 容器。
- AI 提示词与深化：`src/ai-prompt.js` 负责单篇 `buildAiPrompt`、多份 `buildPromptSet`（公平预算/截断）、码点截断（纯函数）；`src/ai-templates.js` 负责 5 个系统模板、覆盖/恢复、自定义模板与变量渲染，`ai-templates-dialog.jsx` 提供管理弹窗；`src/ai-bridge.js` 通过 `ctx.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists })` 写入草稿并在新对话时使用 `uiWorkspace.openWorkspace` 的 `beforeOpen`；`src/ai-context.js` 负责 DOM 选区与格式提取，`ai-select-bar.jsx`/`ai-basket.jsx`/`ai-dialog.jsx` 提供浮条、资料篮与提示词弹窗；`doc-diff.js`/`doc-compare.jsx` 提供行级 LCS 并排差异与对比提示词；`app.jsx` 在工具栏、顶部与正文区接线。Host 未改、无新 RPC；`check.mjs` 用假 ctx 验证当前/新会话、追加/替换、错误分支与“不发送”，并检查模板/多资料/差异纯函数、资料篮/对比/模板接线、样式与“回复收录已移除”守卫；AI 桥接不调用 `.submit(`。
- 设置精简、功能开关与导航：`src/features.js` 为开关唯一来源，Host `index.js` 的 `features.get/set` 持久化到 DSH 设置并通过 `ensureFeature` 守卫相关 RPC，`root.set asLibrary:true` 同时更新 `root` 与 `libraryRoot` 并拒绝示例库路径；Client `src/settings-dialog.jsx` 实现三页签、两卡知识库页与 chips 同义词编辑，`app.jsx` 按 `featureOn` 渲染入口与拦截动作。左侧文件操作收进 `.kb-nav-tools`/`.kb-nav-menu` 同级菜单，外部点击监听须同时豁免两者；`entry.jsx` 以 `KbErrorBoundary` 包裹面板。
- 卷屿发布：`package.json` 包名为 `dsh-juanyu-knowledge-base`，版本 0.1.0，`private: true` 仅防 npm 误发，不阻止 Release 分发；预构建客户端已内置，消费者无需 Node/构建。首次配置界面以保存的 `libraryRoot` 判断实际库是否已配置，未配置时只显示提醒和系统选择器，不能回退到默认目录；选择器来自 `ctx.uiWorkspace.pickDirectory()`。发布时用 `npm pack --cache .npm-cache --pack-destination ../releases` 避开沙箱外的全局 npm 缓存，产物与 SHA-256 在项目根 `knowledge-base/releases/`；不要把 `.npm-cache` 或开发目录打包。真实 GitHub 仓库尚未创建，`package.json` 暂无 `repository` 字段；上架模板与许可边界见 [RELEASE.md](RELEASE.md)。
