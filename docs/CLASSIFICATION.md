# 分类工作流：智能分类、标签来源与管理

> 适用版本：`dsh-juanyu-knowledge-base@0.1.0`（卷屿，原「知识库」）。记录智能分类、标签来源显示/写回、标签改名与合并的界面用法、数据语义、RPC、验收与边界。基础能力见 [FOUNDATION.md](FOUNDATION.md)，完整阶段路线见 [ROADMAP.md](ROADMAP.md)。后续加入的嵌套规则、置顶排序、分类导出、批量标签与批量写回见 [COLLECTIONS.md](COLLECTIONS.md)。

## 界面与使用

### 智能分类（保存筛选规则）

- 左侧导航依次为「文件」「标签」「分类」；分类页签空态提供「新建智能分类」，已有分类时可继续新建或在分类视图中编辑、删除。
- 规则字段：分类名称（必填，≤48 字符）、一句话说明（≤160）、关键词（≤200，沿用搜索语法，多个词为同时满足）、文件类型（全部 / Markdown / 文本 / 代码 / 数据 / 图片 / PDF）、标签（可空，输入会去掉 `#`）、限定文件夹（可空，表示全部文件夹）。各条件之间为 AND。
- 编辑规则时以 180 ms 防抖调用搜索接口的 `limit:1` 预览，实时显示「将匹配 N 篇文档」。保存后规则写入知识库的 `.kb/meta.json`，不移动、复制或重命名任何文档。
- 打开某个分类后按每页 24 条加载命中结果，显示当前类型/标签/文件夹条件与搜索索引模式；结果可继续打开文档，支持「编辑分类」「删除分类」。删除分类前使用浏览器原生确认框，只删除规则。
- 搜索弹窗底部的「保存为分类」会把当前关键词、文件类型、标签、文件夹预填进规则编辑器；保存后规则列表与计数刷新。

### 标签来源与写回原文

- 标签页签的标签云显示每个标签的文档数以及「原文 N / 元数据 M」来源拆分。
- 文档信息栏显示标签来源：「原文 frontmatter」「元数据覆盖」或「还没有标签」。
- 在文档信息栏添加/移除标签会调用 `tags.set`，把当前完整标签集合写入 `.kb/meta.json` 的 `docs[路径].tags`，从而覆盖原文 tags；磁盘原文在这一步不变（即使把标签清空也记为元数据来源）。
- 当文档是 Markdown 且当前来源为元数据覆盖时，提供「写回原文 tags」：Host 检查基版本（`baseMtime` + `baseSize`），将当前有效标签写入原文 frontmatter，并移除 meta 中该文档的 `tags` 记录；若 meta 条目因此为空则一并删除。只有原文内容确实发生变化时才备份并原子替换。
- 写回仅支持 Markdown，文档超过 2 MB 会拒绝；原文被外部修改导致基版本过期时返回冲突提示，不覆盖磁盘。写回成功后徽标回到「原文 frontmatter」，该文档之后的标签改名/合并会直接改写原文。`.txt`、代码、PDF、图片等不可写回 frontmatter，可继续使用元数据标签。

### 标签管理（改名与合并）

- 标签页签标题旁提供「管理标签」，打开后可按名称筛选，支持全选当前筛选结果。
- 行内「改名」：输入新名称后回车或点「保存」；Esc 取消。
- 勾选至少一个标签并输入目标标签名后可执行「合并所选」：在所有包含源标签的文档中把源标签替换为目标名并去重；未勾选、未填目标名或没有写权限时按钮禁用。只选一个标签执行合并可视为一次改名。
- 来源处理：原文来源（Markdown 且 `tagSource=frontmatter`）直接重写 frontmatter tags，改写前保留旧版到 `.kb/backups/`，再用临时文件 + rename 原子替换；元数据来源（`tagSource=meta`，或非 Markdown 的元数据记录）只改 `.kb/meta.json`。无变化的文档会被跳过。
- 引用了旧标签名（大小写不敏感匹配）的已保存智能分类规则会同步改为目标标签名；其他文档、标签和任务不受影响。
- 返回的 `updatedDocs`、`files`、`collectionsUpdated` 分别表示更新文档数、实际改写原文的文档路径、跟随改名的分类规则数。界面提示会说明更新文档数与写回原文数。

## 数据与语义

### 标签来源

1. 读取文档 frontmatter 的 `tags` 作为原文标签（数组；兼容 YAML 列表写法与行内列表）。
2. 若 `.kb/meta.json` 的 `docs[路径]` 存在 `tags` 数组（包括空数组），则以该数组作为有效标签，`tagSource` 为 `meta`；同时保留原始 `frontmatterTags`。
3. 否则有效标签等于原文标签；原文有标签时 `tagSource=frontmatter`，没有时为 `none`。
4. `tree`、`doc.get` 与标签聚合都使用有效标签；标签聚合项包含 `name`、`count`、`frontmatterCount`、`metaCount`。

改名/合并后的 frontmatter 写入会把 `tags` 统一成内联列表 `tags: [a, b]`；读取时保留 BOM、原始换行风格（LF/CRLF）、其他行与正文。无 frontmatter 的 Markdown 在写回或改名时会创建 frontmatter 块。

### `.kb/meta.json` 中的结构（相关片段）

```json
{
  "docs": {
    "项目/设计系统随想.md": { "tags": ["项目", "摘录"] }
  },
  "collections": [
    {
      "id": "col-<时间base36>-<随机hex>",
      "name": "项目摘录",
      "description": "项目相关的设计与摘录",
      "query": "设计",
      "kind": "markdown",
      "tag": "摘录",
      "folder": "项目",
      "createdAt": "2026-12-28T05:30:00.000Z",
      "updatedAt": "2026-12-28T05:30:00.000Z"
    }
  ]
}
```

- 实际 `.kb/meta.json` 还可能包含内部版本字段；上面只列与分类工作流相关的字段。`createdAt`/`updatedAt` 为 ISO 时间字符串。
- `kind` 取值仅 `all`、`markdown`、`text`、`code`、`image`、`pdf`；`folder` 为空表示不限，规范化后必须是当前索引中的真实文件夹；`tag` 去除前缀 `#` 且最多 32 字符。
- 分类名称在去除首尾空白后不能为空、不能仅大小写不同而重名；名称、说明、关键词分别受上文字数限制。保存已有 `id` 时保留原 `createdAt`、更新 `updatedAt`；未知 `id` 创建新规则。`id` 仅接受 4–48 位字母数字与连字符。
- `collections.list`、保存后的 `collections` 以及 `tree.collections` 中每一项都带实时 `count`（通过当前索引执行规则并取命中总数）；分类视图结果本身通过既有 `search` 接口分页读取。
- 分类规则与标签覆盖随知识库保存在 `.kb/`，不进入文件树、搜索或星图；根目录切换后按新库读取。索引仍是 DSH 数据目录中的可重建缓存。

## RPC（`/knowledge-base`）

| 端点 | 请求要点 | 成功响应要点 |
| --- | --- | --- |
| `tags.set` | `{ path, tags: string[] }` | 现有响应追加 `tagSource: 'meta'`、`frontmatterTags`；同步更新 meta 覆盖。 |
| `tags.rename` | `{ from, to }` | `{ from, to, updatedDocs, files, collectionsUpdated, revision }`；源标签必须存在；目标名按 `cleanTagName` 规整（去空白与 `#`、≤32 字符、不能含逗号/换行）。同名且无需变化时是 no-op。 |
| `tags.merge` | `{ from: string[], to }` | 响应字段同改名（`from` 为去重后的源标签数组）。空源列表、缺失任一源标签或目标名非法会拒绝整个操作。 |
| `tags.writeFrontmatter` | `{ path, baseMtime, baseSize }` | `{ path, tags, tagSource: 'frontmatter', frontmatterTags, mtime, size, revision }`；仅 Markdown，≤2 MB；基版本过期返回 `knowledge-base/conflict` 且不改文件；会备份旧版。 |
| `collections.list` | `{}` | `{ collections, revision }`，每项含 `count`。 |
| `collections.save` | `{ id?, name, description?, query?, kind?, tag?, folder? }` | `{ collection, collections, revision }`；`collection` 为本条已保存规则（不带 `count`），`collections` 带实时 `count`。 |
| `collections.delete` | `{ id }` | `{ id, revision }`；不存在返回 `knowledge-base/not-found`。 |

所有写端点要求当前根目录可写（否则 `knowledge-base/read-only`）；路径通过既有安全守卫限制在知识库根目录内。错误统一由 RPC 失败结构返回：`bad-request`、`not-found`、`exists`、`conflict`、`too-large`、`read-only` 等。

相关客户端源码：`src/app.jsx`（接线与标签编辑器/信息栏）、`src/collections.jsx`（分类视图与规则弹窗）、`src/tag-manager.jsx`（标签管理）、`src/folder-select.jsx`（目录选择器）、`src/theme-light.js`（主题样式）。Host 实现在 `index.js`。

## 验证记录

### 自动化自检

在 `knowledge-base/plugin` 下执行：

```powershell
node scripts/build-client.mjs
node --check client.js
node --check index.js
node scripts/check.mjs
```

最终结果：`client.js` 构建成功（10,409,561 B），两个 `node --check` 退出码 0，`node scripts/check.mjs` 为 **221 passed, 0 failed**。分类/标签相关新增覆盖：

- 客户端静态接线：自绘下拉、无原生 `<select>`、4+1 弹窗复用 `ModalShell`、分类视图/编辑弹窗/标签管理、保存为分类、改名/合并/写回接口调用。
- 标签来源：`tags.set` 后 `tagSource=meta`、原文保留；`tree` 的 `tagSource` 与 `frontmatterCount`/`metaCount` 拆分；`doc.get` 同时给出覆盖标签与原始 frontmatter 标签。
- 分类规则：保存即返回实时计数、重名/空名/过长名称/过长关键词/非法类型/不存在文件夹/非法 `id` 被拒；关键词、类型、标签、限定文件夹同时生效；编辑保留 `createdAt` 并即时刷新计数；规则写入 `.kb/meta.json`；删除只移除规则并保留文档和标签覆盖，重复删除返回 not-found。
- 改名：同时更新元数据来源与原文来源文档；只重写 frontmatter 来源的 Markdown，保留 BOM、CRLF、其他行和正文，并生成备份；跟随更新分类规则与实时计数；同名 no-op；缺失源标签、空目标、逗号目标等被拒。
- 合并：多选（去重、去 `#`）、YAML 列表标签转为内联去重列表、元数据来源只改 meta、分类规则跟随、旧标签消失；`from` 含不存在标签时整个请求失败并保持磁盘文件不变；空来源与非法目标被拒。
- 写回：基版本过期拒绝且不改文件；仅 Markdown；写回后原文 tags 为有效标签、正文/布局保留、meta 覆盖删除但分类保留、`doc.get` 来源变回 frontmatter、保留备份；之后对该标签改名会直接重写原文。
- 所有写入在示例库临时副本上进行，设置文件与索引指向临时目录；结束后清理，不污染 `demo-vault`。

### DSH 界面实测（2026-12-28）

- 先在 `demo-vault` 根写入三篇临时验收笔记，通过分类规则/搜索自动发现新文件后执行以下流程，结束后删除临时笔记与测试 `.kb`；示例库恢复 **13 个文件、13 个标签、0 个分类**，`F:\KnowledgeBase` 未写入。
- 新建规则 `验收临时分类`（关键词 `卡片`）：预览 10 篇（基线 13 篇），保存后分类列表计数 10；打开分类视图显示 10 篇结果与 SQLite FTS5 标记；编辑说明为「临时验收用」并限定 Markdown 后预览 9 篇，保存后计数 9 且显示 Markdown 条件。
- 搜索 `验收` 命中 3 篇（SQLite FTS5）；用「保存为分类」预填关键词并命名为 `验收搜索保存分类`，保存后左侧计数 3。
- 打开 `验收临时-来源写回.md`：初始徽标为「原文 frontmatter」；添加标签 `验收新增` 后变为「元数据覆盖」，原文磁盘仍为 `tags: [验收甲, 验收保留]`，meta 记录三条；点「写回原文 tags」后原文变为 `tags: [验收甲, 验收保留, 验收新增]`、meta 清空、生成 `.bak` 备份、徽标恢复「原文 frontmatter」。
- 管理标签：18 个标签中筛选 `验收合并`，勾选 `验收合并甲`（2 篇）与 `验收合并乙`（1 篇）合并为 `验收合并结果`，提示「已把 2 个标签合并为 #验收合并结果 · 更新 2 篇文档，2 篇写回原文」；磁盘两篇 tags 变为 `[验收合并结果, 验收保留]`、`[验收合并结果]`，备份存在。随后把 `验收合并结果` 行内改名为 `验收合并改名`，两篇原文 tags 同步更新，备份保留。
- 删除两个临时分类均经过原生确认框，提示已删除，`.kb/meta.json` 的 `collections` 最终为空，文档与标签未受影响。

## 已知边界与维护提示

- 智能分类只是保存的筛选规则，不移动/重命名/复制文件，也不固定结果成员；文档变化或标签改名后命中数实时变化。
- 规则条件之间仅 AND；不支持 OR、嵌套分类、分类排序/置顶、按分类导出、批量给多篇文档添加标签。限定文件夹只能从当前已存在的文件夹中选择。
- 标签改名/合并只能通过标签管理执行；没有把全部文档的元数据覆盖一键写回原文的入口，只能逐篇写回。非 Markdown 文档没有原文 tags，继续使用元数据来源。
- 标签编辑区有自身的输入限制与去重规则；批量改名/合并和写回以 Host 校验为准。标签名匹配大小写不敏感，返回的 `from` 使用现有标签的规范拼写。
- 标签改名/合并批量重写多篇原文时逐文件备份并原子替换，没有多文件事务或跨文件回滚；失败时可能已有部分文档被改写，可用 `.kb/backups/` 中的旧版恢复。建议操作前保持 Git 或独立备份。
- 分类与标签计数依赖当前索引，每次保存/读取时实时计算；大库下可能增加查询耗时。搜索索引不可用时沿用内存全文扫描回退，不影响已保存规则读取。
- 界面删除分类仍使用原生 `window.confirm`（统一走浏览器的模态确认），与编辑区使用 `ModalShell` 的自绘弹窗不同。
