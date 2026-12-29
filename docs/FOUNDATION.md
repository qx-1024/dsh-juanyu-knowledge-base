# 基础能力实现记录（0.1.0）

> 本阶段目标是让插件从演示界面变成可以承载真实本地目录的日常工具。范围是持久化、安全文件管理、自动刷新、基础编辑体验，以及 SQLite FTS5 持久全文索引。本文件保留基础阶段验收记录，文中旧名「知识库」、默认库路径与示例库数量都属历史状态；编辑器后来已升级为 CodeMirror 6 + Markdown 分屏 + 可选自动保存，见 [EDITING.md](EDITING.md)；后来又加入 Markdown 工具栏、可视化表格、只读流式大文件与本地草稿队列，见 [EDITING-PRO.md](EDITING-PRO.md)。文件管理后续新增了拖拽、批量与导入进度，见 [FILE-MANAGEMENT.md](FILE-MANAGEMENT.md)。后来还加入了 AI 提示词（选区/整篇生成可编辑提示词并填入 DSH 草稿，不自动发送），并深化为 AI 资料篮（多篇/多选区）、可编辑模板库（含系统预设与自定义模板）和两篇文档并排对比；见 [AI-ANALYSIS.md](AI-ANALYSIS.md)。后续设置与交互再整理（七项功能开关、设置页精简、实际库系统文件夹选择器、同义词 chips 与左侧文件操作菜单）见 [ROADMAP.md](ROADMAP.md) 的「设置精简、功能开关与导航整理阶段」。插件后续正式命名为「卷屿 / Juanyu」，移除旧默认库与自动回退逻辑：未配置实际库时显示提醒并经系统选择器配置；当前状态与无 npm 发布流程见 [ROADMAP.md](ROADMAP.md) 的「卷屿正式化与无 npm 发布阶段」和 [RELEASE.md](RELEASE.md)。

## 用户已完成验收的能力

| 能力 | 行为 | 验证 |
| --- | --- | --- |
| 根目录持久化（基础阶段历史实现） | `root.set` 校验并切换到绝对目录，写入设置文件；重载插件后恢复上次目录。基础阶段文件不可用时曾回退到默认路径/示例库；卷屿正式化后改为未配置提醒，不再自动采用默认目录。 | DSH 中切换 `F:\KnowledgeBase` → 禁用再启用插件 → 根目录仍为 KnowledgeBase；再切回示例库。 |
| 文件管理界面 | 左侧「文件」下有文件夹、导入、回收站按钮；每个树行「管理」可操作重命名/移动/删除，目录可在此新建笔记，文件可查看最近 10 份历史版本。 | 实测新建文件夹、重命名、移动到回收站、从回收站恢复；Host 自检覆盖导入、永久删除、清空与历史版本恢复。 |
| 自动刷新 | Host 监听根目录变化并递增 revision；客户端在面板可见时轮询并刷新树、搜索、星图及未编辑的预览。 | 外部追加标记，约 2.8 秒后显示；移除后约 3.2 秒后消失。 |
| SQLite 全文索引 | Host 将可编辑文档同步到 DSH 数据目录的 SQLite FTS5 trigram 索引；文件变化后只重读变化文档并更新签名变化的索引行。基础阶段的设置弹窗曾显示引擎、已索引数量、最近同步与最近更新/移除，并支持手动重建；后来设置页精简为「功能开关 / 知识库 / 同义词」，不再显示索引卡片，当前实现与入口以 [ROADMAP.md](ROADMAP.md) 为准。 | 基础阶段 DSH 设置显示「SQLite FTS5 trigram / 已索引 13 篇文档」，重建后仍为 13、更新 13/移除 0；搜索「三种数据」1 条 · 2 ms，短词「卡片」10 条 · 1 ms，均带 SQLite FTS5 标记；Node 自检覆盖分页、增量同步与重开 Host 后索引复用。 |
| 编辑器基础体验 | 初始阶段为带行号 gutter 的 textarea：行号与滚动同步，Tab/Shift+Tab 调整缩进，保留 Ctrl+S、未保存提示与离开确认。 | 基础阶段 DSH 中插入/取消缩进、恢复原内容、未改动不启用保存。该 textarea 已被后续 CodeMirror 6 替换，详见 [EDITING.md](EDITING.md)。 |
| 自检 | Host RPC、SQLite 索引与客户端静态规则一起回归。 | `node scripts/check.mjs` → **158 passed, 0 failed**；两个 JS 入口 `node --check` 通过。 |

## 数据放在哪里

- **你的文档**：仍保存在所选知识库根目录的原路径，不会被插件迁移到数据库。
- **设置**：`${DSH_HOME || 用户主目录/.dsh}/knowledge-base/settings.json`。测试时可用 `KB_SETTINGS_FILE` 指向临时文件，避免改动真实设置。
- **标签元数据**：`<库>/.kb/meta.json`，只存用户标签覆盖值。
- **历史版本**：`<库>/.kb/backups/<路径哈希>/`，每次保存前复制旧文件，按修改时间每个文件保留最近 10 份。
- **回收站**：`<库>/.kb/trash/`，保留原路径等元数据；恢复时校验原路径仍在库内、目标不与现有条目冲突。清空操作不可恢复。
- `.kb` 不会出现在文件树、搜索与星图中；`.git`、`node_modules`、`.obsidian`、`.trash` 同样跳过。
- **全文索引缓存**：`${DSH_HOME || 用户主目录/.dsh}/knowledge-base/indexes/<根目录路径的 sha1>.sqlite`，可用 `KB_INDEX_DIR` 改目录。每个知识库根目录一个数据库，保存在 DSH 数据目录而不写入知识库，删除后会自动重建；数据库包含可编辑文档的标题、路径、标签与正文副本，请按普通本地数据保护。

## RPC 一览

`ctx.connection.rpc.handle('/knowledge-base', handle)`，仅 owner 可调用。所有路径参数在 Host 内部解析并验证没有越出根目录。

- 读取：`status`、`events.since`、`tree`、`graph`、`stats`、`search`、`index.status`、`doc.get`、`doc.bytes`、`backup.list`、`trash.list`。
- 写入：`doc.save`、`doc.create`、`doc.import`、`folder.create`、`entry.rename`、`entry.move`、`entry.delete`、`trash.restore`、`trash.delete`、`trash.empty`、`backup.restore`、`tags.set`、`root.set`、`index.rebuild`。

文件管理接口的报错使用统一 `{ ok: false, error: { code, message, details } }`：典型情况包括只读根目录、同名冲突、目标不存在、非法名称、越界路径、超过读取上限。UI 在弹窗内展示错误，不静默失败。

## 边界与维护提示

- 文件监听只把内存缓存标记为待刷新并递增 revision；下一次请求才执行增量重建并同步 SQLite FTS5，不是逐事件实时写入索引。
- FTS5 trigram 索引直接服务 3 个字符及以上的词；1–2 字中文用 SQLite `instr` 兜底，混合词取交集后沿用原有加权评分。短词会扫描 SQLite 表，大库可能较慢。
- 若运行时无法加载 `node:sqlite`、数据库打开失败或查询异常，`SearchStore` 会关闭当前连接并回退内存全文扫描；基础阶段的设置卡片曾显示「内存回退」及错误信息，当前设置页已不展示该卡片。已实测当前 DSH Electron Host 中 `node:sqlite` 可用。
- 文件事件监听只在 Host 运行且根目录可访问时有效；网络盘、UNC、大小写不敏感文件系统与海量事件尚未做专项压测，顶栏「重新扫描」保留为手动兜底。
- 导入接受文件树已支持的文本、代码、图片与 PDF 类型，不接受任意二进制；同名时自动追加 `-2`、`-3` 后缀。
- 基础阶段移动仅限同一知识库内，不提供拖拽移动、批量选择或跨盘移动；后续已加入树内拖拽与批量操作（见 [FILE-MANAGEMENT.md](FILE-MANAGEMENT.md) 与 [ROADMAP.md](ROADMAP.md)），当前边界以 ROADMAP 为准。删除先从树中进入回收站，不直接永久丢失。
- 历史版本只包含插件保存前保留的旧版；外部程序直接改写的版本不会被插件备份。恢复历史版本本身也会把当前内容作为保存前备份保留。
- 基础阶段编辑器是无语法高亮的 textarea；后续已升级为 CodeMirror 6，加入语法高亮、Markdown 分屏与可选自动保存，当前实现与边界以 [EDITING.md](EDITING.md) 为准。
- 原型只做最小健壮性测试，不替代版本控制；重要库仍建议配合 Git 或其他备份。

## 测试方法

在 `knowledge-base/plugin` 下执行：

```powershell
node scripts/build-client.mjs
node --check client.js
node --check index.js
node scripts/check.mjs
```

`check.mjs` 通过假 Cordis context 直接调用 Host 的 RPC；所有写操作在示例库的临时副本上运行，设置文件指向临时目录，结束后清理。若修改 Host 代码，需要在 DSH 中重载插件后再做界面验证；只修改客户端时刷新页面即可。

## 后续阶段

分类工作流（智能分类、标签来源与写回原文、标签改名/合并）见 [CLASSIFICATION.md](CLASSIFICATION.md)，编辑器升级（CodeMirror 6、Markdown 实时分屏、自动保存）见 [EDITING.md](EDITING.md)，Office / HTML / PDF 预览增强见 [PREVIEW.md](PREVIEW.md)。本文件记录的 158 项自检是基础能力阶段的历史结果；加入分类工作流、编辑体验与格式预览回归后，最新一次全量自检为 **249 passed, 0 failed**，Client 构建产物约 12.3 MB（12,343,061 B）。
