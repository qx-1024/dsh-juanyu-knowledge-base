# 卷屿发布说明：无 npm 的 GitHub Release + dsh-market

这份说明对应包 `dsh-juanyu-knowledge-base@0.1.0`。卷屿不通过 npm 分发：预构建 tgz 挂在 GitHub Release，再向 dsh-market 的目录仓库提交一个条目。

- 仓库：<https://github.com/qx-1024/dsh-juanyu-knowledge-base>
- 发布页：<https://github.com/qx-1024/dsh-juanyu-knowledge-base/releases/tag/v0.1.0>
- 依据：[dsh-market：发布插件指南](https://dshmarket.com/zh/guides/publish-a-plugin/)（页面更新于 2026-12-11）、[awesome-dsh-plugin：contributing.md](https://raw.githubusercontent.com/awesome-dsh-plugin/awesome-dsh-plugin/main/contributing.md)、[awesome-dsh-plugin 仓库](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)。

## 1. 已完成的内容

- 2026-12-29 创建公开仓库 `qx-1024/dsh-juanyu-knowledge-base`，将 `plugin/` 作为独立仓库根目录；`main` 包含完整源码、`README.md`、`LICENSE`、`package.json` 与构建后的客户端。仓库主题：`deepseek-harness`、`dsh-plugin`、`knowledge-base`、`local-first`、`markdown`、`notes`。
- 发布 tag `v0.1.0`（提交 `f42d461a627a573308fe63cc4a70c837f6c5937f`）和 GitHub Release「卷屿 v0.1.0」。Release 为公开正式版，非 draft、非 prerelease。
- 上传两个 Release 资产并下载核对：`dsh-juanyu-knowledge-base-0.1.0.tgz` 与 `SHA256SUMS.txt`。压缩包的大小与 SHA-256 以 `releases/SHA256SUMS.txt`、GitHub Release 资产摘要以及本地发布目录的校验文件为准。
- 资产直链（`tarball` 用此固定 tag 地址）：<https://github.com/qx-1024/dsh-juanyu-knowledge-base/releases/download/v0.1.0/dsh-juanyu-knowledge-base-0.1.0.tgz>
- `README.md`（仓库根与 `plugin/` 相同）为纯使用者文档；包内 `docs/` 收录维护说明。发布包包含预构建 `index.js`、`search-index.js`、`client.js` 与运行所需文件，不需要用户安装依赖或构建。
- 清理了品牌与首次使用流程：显示名「卷屿 / Juanyu」，不预置真实知识库、不写默认路径；首次使用通过系统文件夹选择器配置实际库。
- `node --check client.js`、`node --check index.js`、`node --check scripts/check.mjs` 均通过；`node scripts/check.mjs` 为 **488 passed, 0 failed**（`client.js` 12,741,523 字节、`index.js` 132,103 字节，构建时的数值）。
- `package.json` 已声明 `author`、`repository`、`homepage`、`bugs`、`keywords`、`dsh.bundle.patch`、`dsh.client`、`exports`、`engines.dsh: ^0.4.0-rc.1` 与 `files` 白名单；`private: true` 防止误发 npm，不阻止 GitHub Release 的 tgz 分发。

## 2. 上架前确认项

- [x] **真实仓库地址**：`package.json` 已填入 `https://github.com/qx-1024/dsh-juanyu-knowledge-base.git`、主页与 issue 地址；包已重新打包。
- [x] **仓库形态**：`plugin/` 是独立仓库根目录，`package.json` 位于根，目录条目的 `url` 为 `https://github.com/qx-1024/dsh-juanyu-knowledge-base`，文件名 `data/plugins/qx-1024__dsh-juanyu-knowledge-base.yml`。
- [x] **仓库主题与说明**：已添加 `dsh-plugin` 主题与准确描述；仓库公开可读。
- [ ] **仓库创建满 1 天**：GitHub 返回的创建时间为 `2026-12-29T03:31:44Z`，即北京时间 2026-12-29 11:31:44；目录 CI 的 1 天门槛最早到 `2026-12-30T03:31:44Z`（北京时间 2026-12-30 11:31:44）。到此前不要提交目录 PR。
- [ ] **许可证确认**：`LICENSE` 是自定义的 MIT + NO CLAUDE License（MITNC-1.0），带使用方限制，**不是 OSI 标准开源许可**。本机没有改动它。提交目录 PR 前请确认 dsh-market / awesome-dsh-plugin 接受该许可；若必须换成标准 OSI 许可，需要维护者明确决定，并同步更新 `package.json`、`LICENSE`、README 和发布包。
- [ ] **截图（可选）**：未提供 `screenshots.json` 与真实截图；未声明不存在的图片。
- [ ] **目录图标（可选）**：`icon.svg` 用于 DSH 界面。目录条目的 `icon` 只接受 GitHub 托管的 PNG/JPEG/WebP 位图；本版未上传位图，由市场回退头像。
- [x] **描述核对**：目录条目的 `description.en` 为单行、句号结尾、只陈述已实现功能；中文描述见下方 YAML。

## 3. 构建、校验和打包

在 `knowledge-base/plugin/` 目录执行。若刚改版本号或仓库字段，先重新构建，再自检、打包：

```powershell
# 修改了源码或版本后
node scripts/build-client.mjs
node --check client.js
node --check index.js
node scripts/check.mjs

# 不写入全局 npm 缓存；缓存放在当前工作区，随后清理
npm pack --cache .npm-cache --pack-destination ../releases

# 生成/更新校验文件（ASCII 文件名和哈希）
$tgz = "../releases/dsh-juanyu-knowledge-base-0.1.0.tgz"
$hash = (Get-FileHash $tgz -Algorithm SHA256).Hash.ToLower()
"$hash  dsh-juanyu-knowledge-base-0.1.0.tgz" | Set-Content -Encoding ascii ../releases/SHA256SUMS.txt
Remove-Item -Recurse -Force .npm-cache
```

在 Linux/macOS 安装包目录验证：`sha256sum -c SHA256SUMS.txt`。在 Windows 可执行 `Get-FileHash ..\releases\dsh-juanyu-knowledge-base-0.1.0.tgz -Algorithm SHA256`，对照 `SHA256SUMS.txt`。

本地更新版本时，先修改版本号并同步 `package-lock.json`（例如 `npm version 0.2.0 --no-git-tag-version`），再完成上述构建、自检和打包。发布包的文件名会自动使用新版本号。`pack-preview.json`、`.npm-cache` 等只作本地检查，不要提交到仓库或上传。

发布包解压后为 `package/` 下的预构建 JS、文档和内置指南；它不依赖 `node_modules` 运行。不要把本机整个工作区或 `node_modules/` 上传到 GitHub。

## 4. GitHub Release

已完成：提交源码并推送到 `main`；创建 tag `v0.1.0` 与正式 Release「卷屿 v0.1.0」；上传 tgz 与 `SHA256SUMS.txt`。已通过 GitHub Release 资产接口下载核对：压缩包与 `SHA256SUMS.txt` 的 SHA-256 一致，校验文件本身可下载；Release 公开且两项资产状态为 `uploaded`。网页匿名下载因本机对 github.com 的链路间歇重置未能用浏览器完成，以 GitHub 托管端摘要和资产接口下载核对为准。

使用带版本号的资产名时，目录的 `tarball` 固定到该 tag：

```text
https://github.com/<owner>/<repo>/releases/download/v0.1.0/dsh-juanyu-knowledge-base-0.1.0.tgz
```

只有在资产名始终不带版本号时才使用 `.../releases/latest/download/<资产名>`。卷屿使用带版本号的文件名，因此目录使用上面的固定 tag URL。

## 5. 向 dsh-market 提交目录条目

**状态：已准备，尚未创建 PR。** 仓库创建时间尚未满 1 天，所以未提前触发自动检查。已 fork `awesome-dsh-plugin` 到 `qx-1024/awesome-dsh-plugin`，并在分支 `entry/qx-1024-dsh-juanyu-knowledge-base` 提交了单个目录条目文件（提交 `e9b3ad334a222028700620f518d58452d65c2e32`，基线 `2d0bd1636fa9ca71dff1e5b6128cb30778cbc65c`）。满足时间门槛后打开 PR：<https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/compare/main...qx-1024:awesome-dsh-plugin:entry/qx-1024-dsh-juanyu-knowledge-base?expand=1>；若上游之后前进导致冲突，先把上游最新 `main` 合入或 rebase 到该分支，再确认 PR 只新增这个 YAML。

插件代码/发布包不提交到 dsh-market 主仓库。dsh-market 使用 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 目录；给它发一个 PR，添加单个 YAML 条目。

文件 `data/plugins/qx-1024__dsh-juanyu-knowledge-base.yml`：

```yaml
url: https://github.com/qx-1024/dsh-juanyu-knowledge-base
name: qx-1024/dsh-juanyu-knowledge-base
category: docs
description:
  en: A local knowledge base plugin for DeepSeek Harness with a file tree, search, knowledge graph, and in-panel preview and editing.
  zh: 卷屿是 DeepSeek Harness 的本地知识库插件，提供文件树、搜索、知识星图，以及多格式文档的面板内预览与编辑。
tarball: https://github.com/qx-1024/dsh-juanyu-knowledge-base/releases/download/v0.1.0/dsh-juanyu-knowledge-base-0.1.0.tgz
```

- `category` 为 `docs`；`description.en` 一行、句号结尾，只描述已实现能力。
- `tarball` 指向 GitHub Release 的 `.tgz` 直链，已验证可下载；`url` 的 slug 与条目文件名匹配。
- 目录 CI 检查 `dsh.bundle.patch` 与 `cordis.patch.yml`（清单已具备）、仓库创建满 1 天等；维护者会人工阅读仓库。提交 PR 不等于已上架，以合并与目录同步结果为准。

PR 流程：fork `awesome-dsh-plugin` → 新建分支 → 只添加上述 YAML 文件 → 提交 PR。不要向 dsh-market 主仓库提交插件代码，不自动改生成 README。

## 6. 后续升级流程

1. 修改功能与版本号（必要时同步 `package-lock.json`），保留现有 `.kb/meta.json` 与 `settings.json` 的兼容性。
2. 重新执行构建、`node scripts/check.mjs`、`npm pack` 和 SHA-256 校验。
3. 提交并推送代码，打新 tag（如 `v0.2.0`），创建新 GitHub Release，上传对应的新 tgz 和校验文件。
4. 用新的真实下载地址更新 `awesome-dsh-plugin` 中的 `tarball`（以及发生变化的 `url`/`name`/描述），再提一个 PR。保留旧资产，避免旧条目失效。
5. 用户刷新 dsh-market 目录/索引后再更新插件；发布新 Release 不会自动更新已经通过本地目录链接安装的开发版。

## 7. 验证记录与未做事项

- 本机 0.1.0 构建与自检：`client.js` 12,741,523 字节，`node scripts/check.mjs` 488 passed, 0 failed。
- 本机实际界面回归：首次未配置实际库的提示、系统文件夹选择器选取/取消、内置指南与实际库切换、清空实际库配置后提示恢复，均通过。
- 发布验证：仓库 `main`、tag `v0.1.0`、Release 资产（下载内容、资产摘要与 `SHA256SUMS.txt` 一致性）已核对；本地 `main` 与 GitHub 同步。
- 已准备：目录仓库 fork 与单文件分支，等待「仓库创建满 1 天」和许可确认后再打开 PR。
- 未执行：dsh-market / awesome-dsh-plugin 目录 PR（尚未提交，当前不是“已上架”）、发布 npm（本插件不使用 npm 分发）、截图或市场位图图标。
