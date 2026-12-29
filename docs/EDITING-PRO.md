# 编辑进阶：工具栏、可视化表格、大文件与本地草稿

> 对应版本 `dsh-juanyu-knowledge-base@0.1.0`（卷屿，原「知识库」；下列数量和自检结果为该阶段历史记录）。本阶段在 CodeMirror 6 编辑面、Markdown 分屏与自动保存之上，补齐路线图里的编辑能力。当时自检 **353 passed, 0 failed**，`client.js` 为 **12,535,294 B**。

## 本阶段新增能力

| 能力 | 使用方式 | 状态 |
| --- | --- | --- |
| Markdown 格式工具栏 | Markdown 编辑态顶部出现格式工具栏：H1/H2/H3、粗体、斜体、删除线、行内代码、引用、无序/有序/任务列表、链接、图片、代码块与表格 | 已实测工具栏渲染与表格入口；其余按钮由 `markdown-tools` 行为测试与静态断言覆盖，未逐个在 DSH 中手点 |
| 可视化表格编辑 | 工具栏「表格」打开表格编辑弹窗：在已有 Markdown 表格内可编辑单元格、表头、增删行列、切换列对齐；无现成表格时插入默认 3×3 表格；「应用到文档」替换光标所在表格或插入光标处 | 已实测新增行列、修改表头并写回文档；解析与序列化由 Node 测试覆盖 |
| 大文件流式只读预览 | 可编辑格式中超过 2 MB 的文本不再只给一句提示：只读流式读取首批约 2 MB，可继续「再加载 2 MB」「加载到末尾」，复制已加载内容；显示已加载/文件总大小与末尾状态 | 已实测超过 2 MB 的临时样例首批显示 2.00 MB / 2.56 MB，再加载后到达文件末尾 |
| 本地草稿与恢复 | 只要编辑中有未保存修改，停笔约 380 ms 自动把草稿保存在浏览器 `localStorage`（不依赖自动保存开关，不写原文件）；切换文档、刷新/重载后重新打开该文档会恢复草稿与编辑态；取消编辑或重新加载会丢弃草稿；顶栏「草稿 N」打开草稿队列，可回到编辑器、重试写入、单条删除或清空 | 已实测草稿恢复、重载后保留与取消丢弃；队列的批量重试/自动联网重试未在 DSH 中逐项手测 |
| 保存冲突哈希校验 | `doc.save` 在原有 `mtime + size` 外接收 `baseHash`（SHA-256）；若磁盘内容哈希与打开/上次保存时不同，拒绝静默覆盖并返回冲突，弹窗仍提供重新加载、仍然保存或取消 | 已接入客户端，Node 自检覆盖 `baseHash` 冲突与返回值；浏览器内旧版 mtime/size 冲突路径此前已实测 |

## 实现说明

### Markdown 工具栏与纯函数

- 组件在 `src/markdown-toolbar.jsx`（`MarkdownToolbar({ apiRef, onTable, disabled })`），仅 Markdown 编辑态渲染；按钮调用编辑器的 `apiRef.current.runCommand(command)`，表格入口交给 `app.jsx` 的 `openTableEditor()`。
- 纯逻辑在 `src/markdown-tools.js`：`applyMarkdownCommand(text, from, to, command)` 返回新的选区；`findMarkdownTable(text, pos)`、`serializeMarkdownTable(rows, aligns)`、`insertOrReplaceTable(text, from, to, rows, aligns)` 负责表格定位与写回；`blankTableModel()`、`copyTableModel(table)` 用于弹窗模型。全部是纯函数，无 DOM 依赖，`scripts/check.mjs` 可直接导入断言。
- 编辑面仍为 CodeMirror 6；工具栏是在选区/光标处插入 Markdown 或包裹选区，不是所见即所得。

### 可视化表格编辑

- 组件在 `src/table-editor.jsx`（`TableEditorDialog`），使用统一的 `ModalShell`；弹窗内直接编辑表格网格、表头行、增删行列、切换对齐，应用后写回 Markdown 源码。
- 行/列增删与序列化会补齐短行、转义单元格中的竖线；写回位置由光标所在表格范围决定，没有表格时插入在光标处。表格仍是文档中的 Markdown 文本，可由撤销恢复。

### 大文件流式只读预览

- 超过 `EDITABLE_LIMIT`（2 MB）的 Markdown/文本/代码由 `src/large-file-view.jsx` 的 `LargeFileView` 打开；调用 Host `doc.chunk` 按字节读取并回退到 UTF-8 字符边界，避免截断多字节字符。
- 客户端每次请求 128 KB、首批累计约 2 MB（`CHUNK_SIZE = 128 * 1024`，`BATCH_BYTES = 2 * 1024 * 1024`）；上半部显示「大文件 · 只读流式预览」、已加载/总量、加载状态与操作按钮，正文只读，可复制已加载内容。
- Host `doc.chunk` 只允许 markdown/text/code，单文件流式上限 64 MB，超过返回 `knowledge-base/too-large`；大文件仍不可编辑、不写盘。

### 本地草稿队列

- 纯逻辑与存储封装在 `src/draft-queue.js`：每个根目录使用 `localStorage` 键 `kb.drafts.v1:` + 编码后的归一化根目录；每条记录包含路径、标题、类型、内容、基线 `baseMtime/baseSize/baseHash`、更新时间、大小、状态与错误信息。
- 上限：最多 20 条、所有草稿合计约 3 MB；超限时按更新时间淘汰最旧草稿，写入失败时继续丢弃最旧条目以避免无限占满浏览器存储。不同知识库根目录的草稿互相隔离。
- 编辑中有未保存修改且停笔约 380 ms 后持久化草稿（与自动保存是否开启无关）；保存成功移除该文档草稿；保存冲突/失败时将草稿标为 `blocked`/`paused` 并暂停自动保存；浏览器 `online` 事件会自动重试 `paused` 条目，也可在草稿队列手动重试。
- 打开/重新打开文档时，若草稿内容与磁盘不同，会恢复到编辑态并提示「已恢复…上次未保存的本地草稿」；「取消编辑」按确认丢弃草稿；当前有未保存修改的文档禁止在队列中删除/清空。
- 草稿只存在浏览器本地，不会上传或写入知识库；清理浏览器存储或换浏览器/设备不会带上草稿。

### 保存冲突增强

- Host `doc.save` 仍先校验 `mtime`/`size`，并新增 `baseHash` 校验磁盘当前 SHA-256；冲突时返回 `knowledge-base/conflict`『文件在外部被修改过，请重新加载或确认覆盖。』及当前 `{mtime,size,hash}`。
- `doc.get` 与保存响应返回 `hash`；客户端保存时携带基线 `baseHash`，重试/覆盖与重新加载继续沿用已有弹窗交互。

## 实测记录

- **工具栏与表格**：Markdown 进入编辑后出现格式工具栏；点击表格打开「编辑表格」弹窗，修改表头、增删行列后应用到文档，源码与分屏预览出现对应表格；期间修复了表格边界换行问题，现有 Markdown 表格可被正确识别并回填。
- **本地草稿**：编辑未保存内容后标题栏显示草稿数量；通过顶栏「本地草稿队列」可看到草稿并回到编辑器；`Ctrl+R` 重载后重新打开该文档，未保存内容从本地草稿恢复并进入编辑态；取消编辑后草稿被移除。
- **大文件**：临时文本文件先以 5.04 MB 样例验证流式首批约 2 MB；清理后再用 2.56 MB 样例验证首批 `2.00 MB / 2.56 MB`，点击「再加载 2 MB」后加载完全部内容、AX 出现「已到文件末尾」并包含末尾标记 `LARGE-FINAL-END`。
- **大文件样式修复**：`src/large-file-view.jsx` 的类名是 `kb-large-*`，而主题曾误写为 `.kb-largefile-*`，导致只读文本未受高度约束；已统一为 `.kb-large-*` 并在自检中锁定 `.kb-large-bar`、`.kb-large-text`、`.kb-large-foot`。修复后预览容器高度约 1094 px，底部按钮回到视口内。
- **清理与回归**：临时大文件与调试截图已删除，示例库保持 13 个文件且无 `.kb`，`F:\KnowledgeBase` 未写入文件。最终 `node scripts/build-client.mjs` 成功，`node --check client.js`、`node --check index.js` 通过，`node scripts/check.mjs` 为 **353 passed, 0 failed**。

## 已知边界

- 工具栏与表格弹窗不是所见即所得编辑器；未对所有工具栏命令在 DSH 中逐一手点（其纯函数行为与界面接线有自动断言）。
- 草稿队列只保存浏览器本地草稿并支持手动/联网重试，不是后台对多篇文档的自动写盘队列；刷新后需要重新打开对应文档才会恢复草稿；草稿总量 3 MB / 20 条，属于浏览器存储而非知识库文件。
- 自动保存只覆盖当前打开且处于编辑态的文档；大文件超过 2 MB 只读，超过 64 MB 拒绝流式打开；Markdown 表格的可视化编辑限于当前光标所在表格。
- 保存冲突在浏览器内已实测 `mtime + size` 路径；新增 `baseHash` 分支由 Node 自检覆盖。

## 相关文件

- `src/markdown-tools.js`、`src/markdown-toolbar.jsx`：Markdown 命令与表格模型。
- `src/table-editor.jsx`：表格编辑弹窗。
- `src/large-file-view.jsx`：分块只读预览。
- `src/draft-queue.js`、`src/draft-queue-dialog.jsx`：本地草稿持久化与队列弹窗。
- `src/app.jsx`：工具栏、表格、草稿、大文件与保存冲突接线。
- `src/editor.jsx`：CodeMirror 6 与命令/表格 API。
- `index.js`：`doc.chunk`、`doc.save` 的哈希与冲突校验。
- `scripts/check.mjs`：编辑器进阶静态断言、纯函数行为测试与主题回归。
