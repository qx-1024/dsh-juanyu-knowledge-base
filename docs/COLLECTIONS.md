# 分类管理进阶：嵌套规则、置顶排序、导出与批量标签

> 适用版本：`dsh-juanyu-knowledge-base@0.1.0`（卷屿，原「知识库」）。本文记录智能分类的嵌套规则、置顶与排序、分类导出、批量标签与批量写回原文的界面用法、数据语义、RPC、验收与边界。基础分类与标签工作流见 [CLASSIFICATION.md](CLASSIFICATION.md)，完整阶段路线见 [ROADMAP.md](ROADMAP.md)。

## 界面与使用

### 嵌套 AND/OR 规则

- 左侧「分类」页签的新建/编辑弹窗使用规则构建器。名称、说明、关键词等基础信息之外，可将规则切换为「全部满足（AND）」或「任一满足（OR）」，添加条件或「添加子分组（OR）」形成嵌套并再次选择组内逻辑。
- 条件字段：关键词（空格分词）、文件类型（全部 / Markdown / 文本 / 代码·数据 / 图片 / PDF / Office）、标签、限制文件夹（自绘目录选择器，含「不限」根选项）。
- 限制：规则树最多 4 层、最多 24 个条件；缺少字段、未知字段、非法类型、已不存在的文件夹会被 Host 拒绝并给出中文错误。空条件组视为不限，不匹配过滤。
- 新建或编辑时输入防抖 180 ms，调用 `collections.preview` 实时显示「将匹配 N 篇文档」；分类视图与侧栏计数仍按当前索引实时计算。
- 关键词条件复用搜索同义词配置（`searchSynonyms`），组内变体 OR、同义词组之间以及各条件之间按规则树逻辑计算；标签不区分大小写、去 `#`；文件夹匹配该目录及其后代。
- 旧版 `query/kind/tag/folder` 顶层字段继续保存并可由 `rule` 推导；`collections.save` 对带 `rule` 的请求生成兼容顶层字段，旧客户端/旧数据仍可用。

### 置顶与排序

- 分类侧栏项在悬停时显示置顶、上移、下移按钮（触屏/键盘请用辅助功能标签）。置顶项永远排在未置顶项之前；上移/下移只在同为置顶或同为未置顶的分类之间交换，不跨组移动。
- 顺序与 `pinned` 存于 `<库>/.kb/meta.json` 的 `collections` 数组；`listCollections` 先按 `pinned` 稳定排序，再保持数组顺序。修改后客户端刷新侧栏和当前分类视图。
- 重排使用当前可见分类 ID 列表整体提交；如果列表中包含已删除或未知 ID，Host 会拒绝并提示列表已过期，客户端重新拉取。

### 按分类导出

- 分类视图提供「导出 ZIP」「导出 Markdown」「导出 JSON」，按当前分类规则重新计算命中文档后导出；不移动、不复制、不修改原文档。
- 导出写入 `<库>/.kb/exports/<安全分类名>-<UTC 时间戳>.<ext>`；文件名冲突自动追加 `-2`、`-3`…；先写临时文件再原子重命名。导出目录属于 `.kb`，不进入文件树、搜索与星图。
- **ZIP**：store（不压缩）打包命中文件原始字节，并加入 `.kb-export.json` 清单（format/version/exportedAt/collection/rule/count/docs 元数据）；单次最多 5000 篇、合计最多 256 MB，超出或读取失败会整次拒绝。
- **Markdown**：单文件导出清单，含分类名称/说明/导出时间/匹配数/规则摘要，逐篇列出标题、路径、类型/标签，正文为文本时内联；上限 8 MB。
- **JSON**：`format: "knowledge-base-collection-export"`、`version: 1`、`exportedAt`、`collection`、`count`、`docs[]`（path/title/dir/kind/ext/size/mtime/tags/tagSource/content，非文本 content 为 null）；上限 16 MB。
- RPC 返回 `{format, collectionId, collectionName, path, absolutePath, bytes, count}`，其中 `path` 是相对知识库根的 `.kb/exports/...` 路径。导出文件由 Host 写到本地磁盘，当前界面未接入浏览器直接下载。

### 批量标签与批量写回原文

- 文件页签工具条点「批量」进入多选，选择多篇文档后点「标签…」打开「批量管理标签」弹窗；弹窗列出所选文档，提供「添加标签」「移除标签」两个输入（逗号分隔，去除 `#` 与首尾空白，单篇最多 20 个标签）。
- 「应用标签修改」先把标签写入 `<库>/.kb/meta.json` 的 `docs[path].tags`（即元数据覆盖），不改原文；结果提示已更新/未变化/失败数量。添加标签时按去重追加，移除标签不区分大小写匹配。
- 选择中包含目录时只对其中可解析为文档的路径生效；失败项逐条保留错误原因，其余继续。
- 「把标签写回原文」只处理**可编辑 Markdown、标签来源为元数据覆盖、文件不超过 2 MB** 的文档；原文来源、非 Markdown、超过 2 MB 或暂不支持的项计入跳过并给出原因。
- 写回前校验调用方提供的基准 `{mtime,size}`（来自打开时的文档信息），若磁盘已被外部改动则拒绝该篇并报告冲突；通过后将当前生效标签重写进 frontmatter 的 `tags` 行，保留 BOM、换行风格与正文，写前备份到 `.kb/backups/`，再移除该篇的元数据覆盖。内容没有变化时计入未变化、不写盘。
- 「把标签写回原文」按钮在可写回数为 0 时禁用；可写回数量按当前索引中的来源与类型计算。

## RPC 与数据模型

- `collections.preview({rule})`：校验归一规则并返回 `{total}`，无 `rule` 报 `bad-request`。
- `collections.pin({id,pinned})`：需可写；切换 `pinned` 并写回 meta，返回 `{id,pinned,collections,revision}`。
- `collections.reorder({ids})`：需可写；校验 ID 无重复且全部存在，按给定顺序重排，未列出的分类保持在末尾；返回 `{ids,revision}`。
- `collections.export({id,format})`：需可写；format 默认 `zip`，可选 `zip/md/json`；重新按分类规则匹配并导出，返回导出信息。
- `tags.batch({paths,add,remove})`：需可写；至少一个 add/remove；按路径逐个解析文档并先移除再添加标签，返回 `{updated,unchanged,failed,added,removed,revision}`。
- `tags.batchWrite({paths,bases})`：需可写；`bases` 可按相对路径提供 `{mtime,size}`；返回 `{written,unchanged,skipped,failed,revision}`，skipped 原因包括 `not-markdown`、`not-meta`、`too-large`。
- 规则 AST 形如 `{op:"and"|"or", children:[{field:"query"|"kind"|"tag"|"folder", value:"..."}|group...]}`；保存在 `.kb/meta.json` 的分类对象中（`rule` 加兼容顶层字段、`pinned` 布尔）。原文件、分类命中与导出都不改变目录结构。

## DSH 实测记录

- 隔离验收：将示例库复制到临时目录 `.collections-vault`，通过设置弹窗切换根目录开始测试，结束后切回 `demo-vault`、删除临时目录并确认示例库 13 个文件、无 `.kb`；`F:\KnowledgeBase` 仍为空。重载后设置恢复指向 `demo-vault`。
- 嵌套规则：新建 `项目验收`（标签 `#项目` 且 Markdown）预览 `13 → 3` 并保存；新建 `星图检索`（关键词 `星图`，默认同义词扩展）预览 5 篇并保存。
- 排序与置顶：点击「上移分类 星图检索」，侧栏顺序变为 星图检索、项目验收；置顶后主视图出现「已置顶」标记、按钮变为「取消置顶分类 星图检索」；`.kb/meta.json` 中 `星图检索` 为 `pinned:true`，`项目验收` 为 `pinned:false`。再置顶后取消置顶，状态一致。
- 规则编辑回填：点击「编辑规则」打开弹窗，名称 `星图检索`、关键词 `星图`、预览「将匹配 5 篇文档」均正确回填；取消关闭弹窗。
- 批量标签：选择 `方法/卡片笔记法.md` 与 `开始.md`，添加 `验收批量`，左侧批量操作显示已选 2 项，弹出「已更新 2 篇文档的标签」；meta 记录两篇的 tags，原文未改。点击「把标签写回原文」显示「已写回 2 篇，跳过 0 篇」；两篇 frontmatter 变为 `[指导, 知识库, 验收批量]` 与 `[方法论, 写作, 验收批量]`，meta 的 `docs` 清空，备份目录存在两份旧版。
- 导出：分类视图实测导出 ZIP 成功（生成于临时库 `.kb/exports/`；验收后随临时库删除）。
- 崩溃修复验证：首次打开「新建智能分类」时规则构建器因 `Group` 未定义 `isRoot` 抛错并卸载整个面板；已修复并在 Ctrl+R 后确认弹窗、嵌套分组、预览与保存正常。

## 自检与边界

- `node scripts/check.mjs`：新增嵌套规则归一/匹配、分类改名同步嵌套规则、置顶/重排、导出 ZIP 的 CRC/条目与清单、批量标签的添加/移除/写回/跳过/冲突/备份，以及客户端静态断言；最终 **339 passed, 0 failed**。`node --check client.js` / `index.js` / 脚本均通过。
- 规则限制：无跨字段任意布尔表达式（仅按树分组 AND/OR）、无嵌套分类、无规则分享/同步；分类计数实时按索引计算，大库可能变慢。
- 导出限制：ZIP 用 store 方式不压缩、单次 5000 篇/256 MB；Markdown/JSON 分别 8/16 MB；导出留在 `.kb/exports/` 不自动清理，当前没有界面直接下载或打开导出文件；`.kb` 目录不进入文件树，可用文件管理器查看。
- 批量限制：仅对文档生效，目录项不参与标签；每篇最多 20 个标签；写回只处理元数据来源的 Markdown（≤2 MB）；冲突检测为 mtime+size，不是内容哈希。
- 已知实现位置：Host `index.js`（规则常量/归一、`ruleMatchesDoc`、`replaceTagsEverywhere`、`listCollections`、导出与批量 RPC）；Client `src/rule-builder.jsx`、`src/collections.jsx`、`src/batch-tags.jsx`、`src/app.jsx`；样式 `src/theme-light.js`；自检 `scripts/check.mjs`。
