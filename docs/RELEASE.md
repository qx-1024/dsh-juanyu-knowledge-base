# 卷屿发布说明：无 npm 的 GitHub Release + dsh-market

这份说明对应包 `dsh-juanyu-knowledge-base@0.1.0`。卷屿可以不上架 npm：把预构建 tgz 挂在 GitHub Release，再向 dsh-market 的目录仓库提交一个条目即可。本机已经准备好发布包；外部的建仓库、发布 Release、提交 PR 仍需在获得真实仓库地址并得到授权后执行。

依据与入口：

- [dsh-market：发布插件指南](https://dshmarket.com/zh/guides/publish-a-plugin/)（页面更新于 2026-12-11）
- [awesome-dsh-plugin：contributing.md](https://raw.githubusercontent.com/awesome-dsh-plugin/awesome-dsh-plugin/main/contributing.md)
- [awesome-dsh-plugin 仓库](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)

## 1. 本机已经完成的内容

- 构建并校验了可独立运行的 Host `index.js`、SQLite 索引模块 `search-index.js` 和预构建的客户端 `client.js`；用户安装发布包时不需要 Node.js 构建步骤。
- 清理了品牌与首次使用流程：包名 `dsh-juanyu-knowledge-base`，显示名「卷屿 / Juanyu」，不预置真实知识库、不写默认路径；首次使用通过系统文件夹选择器配置实际库。
- `node --check client.js`、`node --check index.js`、`node --check scripts/check.mjs` 均通过；`node scripts/check.mjs` 为 **488 passed, 0 failed**。
- 生成发布包 `../releases/dsh-juanyu-knowledge-base-0.1.0.tgz` 及同目录的 `SHA256SUMS.txt`。tgz 中包含 `LICENSE`、`README.md`、`index.js`、`search-index.js`、`client.js`、`cordis.patch.yml`、`icon.svg`、`locale/`、`demo-vault/`、`docs/`；不包含 `src/`、`scripts/`、`node_modules/` 或测试缓存。
- `package.json` 已声明 `dsh.bundle.patch`、`dsh.client`、`exports`、`engines.dsh: ^0.4.0-rc.1` 与 `files` 白名单；`private: true` 防止误发 npm，不阻止 GitHub Release 的 tgz 分发。

> `../releases/` 是相对 `knowledge-base/plugin/` 的路径，即项目根下的 `knowledge-base/releases/`。

## 2. 上架前需要确认或补齐

- [ ] **真实仓库地址**：目前没有公开 GitHub 仓库，`package.json` 也没有 `repository` 字段。创建仓库后，把真实地址填入 `repository`，重新构建并打包。不要使用虚假或占位的仓库地址提交。
- [ ] **仓库形态**：推荐把 `knowledge-base/plugin/` 作为独立仓库根目录（`package.json` 位于仓库根）。这样目录 `url` 为 `https://github.com/<owner>/<repo>`，条目文件名是 `data/plugins/<owner>__<repo>.yml`。如果必须做 monorepo，按目录指南把 `url` 指向子目录，`name` 用 `owner/repo#<subname>`，并采用对应的条目文件名。
- [ ] **仓库活跃度与主题**：目录 CI 检查仓库公开可用、创建至少 1 天且持续维护；给仓库添加 `dsh-plugin` topic。仓库根 README 应与本插件一致。
- [ ] **许可证确认**：`LICENSE` 是自定义的 MIT + NO CLAUDE License（MITNC-1.0），带使用方限制，**不是 OSI 标准开源许可**。本机没有改动它；提交前请确认 dsh-market 和维护者接受该许可。如果必须换成标准 OSI 许可，需要你明确决定，并同步更新 `package.json` 的 `license`、`LICENSE`、README 和发布包。
- [ ] **截图（可选）**：可以在 `package.json` 同级添加 `screenshots.json`（1–8 项，路径相对、不能越出仓库目录，或 GitHub HTTPS 链接），并在仓库内放真实截图；未提供时市场会尝试从 README 取图。当前没有添加截图或截图清单，不要声明不存在的图片。
- [ ] **目录图标（可选）**：目录条目的 `icon` 只接受 GitHub 托管的位图（PNG/JPEG/WebP）HTTPS 地址，不接受 SVG 或第三方图床。插件自身已有的 `icon.svg` 用于 DSH 界面，不需要因此改成位图；如要展示市场图标，另上传 PNG 并填写其 URL。
- [ ] **描述核对**：市场要求 `description.en` 是一行英文、以句号结尾、只陈述已实现功能；不要加入“最好的”“全能”等营销语，也不要描述未实现的能力。

补齐仓库信息时，在 `package.json` 加入类似字段（替换为实际地址）：

```json
"repository": { "type": "git", "url": "https://github.com/<owner>/<repo>.git" },
"homepage": "https://github.com/<owner>/<repo>#readme"
```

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

已验证发布包不应包含开发目录和依赖缓存：解压后可看到 `package/` 下的预构建 JS、文档和内置指南；它不依赖 `node_modules` 运行。不要把本机整个工作区或 `node_modules/` 上传到 GitHub。

## 4. 创建 GitHub Release

1. 提交源码并推送真实仓库，确认仓库根有 `package.json`、`cordis.patch.yml`、`README.md`、`LICENSE` 与构建后的 `client.js`。仓库需公开，添加 `dsh-plugin` topic，并等待满足“至少创建 1 天”的目录 CI 要求。
2. 创建 tag `v0.1.0` 与同名 GitHub Release。
3. 把 `dsh-juanyu-knowledge-base-0.1.0.tgz` 和 `SHA256SUMS.txt` 作为 Release 资产上传。不要上传整个 `plugin/` 开发目录。
4. 在未登录浏览器的隐身窗口检查资产直链可下载，并且哈希一致。使用带版本号的资产名时，目录的 `tarball` 应固定到该 tag：

```text
https://github.com/<owner>/<repo>/releases/download/v0.1.0/dsh-juanyu-knowledge-base-0.1.0.tgz
```

只有在资产名始终不带版本号（例如 `dsh-juanyu-knowledge-base.tgz`）时才使用 `.../releases/latest/download/<资产名>`；否则下一次发版会返回 404。卷屿当前使用带版本号的文件名，因此推荐上例的固定 tag URL。

## 5. 向 dsh-market 提交目录条目

插件代码/发布包不需要提交到 dsh-market 主仓库。dsh-market 使用 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 目录；给它发一个 PR，添加单个 YAML 条目。目录同时用于 awesome-dsh-plugin.com、dsh-market 和官方 Discover。

在 `<owner>/<repo>` 是独立插件仓库时，创建 `data/plugins/<owner>__<repo>.yml`，内容如下（把占位符换成真实地址；不要写注释，也不要修改生成的总 README）：

```yaml
url: https://github.com/<owner>/<repo>
name: <owner>/<repo>
category: docs
description:
  en: A local knowledge base plugin for DeepSeek Harness with a file tree, search, knowledge graph, and in-panel preview and editing.
  zh: 卷屿是 DeepSeek Harness 的本地知识库插件，提供文件树、搜索、知识星图，以及多格式文档的面板内预览与编辑。
tarball: https://github.com/<owner>/<repo>/releases/download/v0.1.0/dsh-juanyu-knowledge-base-0.1.0.tgz
```

- `category` 使用合法值；卷屿的知识/文档管理属性应选 `docs`。
- `description.en` 必须是一行、句号结尾；上面只描述已实现能力。按实际功能修改时保持同样克制。
- `tarball` 必须指向 GitHub HTTPS 的 `.tgz` 资产，并实际存在。提交前在隐身窗口验证。
- 条目文件名与 `url` 的 GitHub 仓库 slug 必须匹配（monorepo 的命名规则见第 2 节）。
- CI 还会检查 `dsh.bundle.patch` 与 `cordis.patch.yml`（当前清单已具备）、许可证/仓库状态等；维护者会人工阅读仓库。不要把“已提交 PR”当成“已上架”，以合并与目录同步结果为准。

PR 流程：fork `awesome-dsh-plugin` → 新建分支 → 添加一个 YAML 文件 → 提交 PR。不要向 dsh-market 主仓库提交插件代码，不自动改生成 README，也不要在未经授权时创建仓库、Release 或 PR。

## 6. 后续升级流程

1. 修改功能与版本号（必要时同步 `package-lock.json`），保留现有 `.kb/meta.json` 与 `settings.json` 的兼容性。
2. 重新执行构建、`node scripts/check.mjs`、`npm pack` 和 SHA-256 校验。
3. 提交并推送代码，打新 tag（如 `v0.2.0`），创建新 GitHub Release，上传对应的新 tgz 和校验文件。
4. 用新的真实下载地址更新 `awesome-dsh-plugin` 中的 `tarball`（以及发生变化的 `url`/`name`/描述），再提一个 PR。保留旧资产，避免旧条目失效。
5. 用户刷新 dsh-market 目录/索引后再更新插件；发布新 Release 不会自动更新已经通过本地目录链接安装的开发版。

## 7. 验证记录与未做事项

- 本机 0.1.0 的构建与自检：`client.js` 为 12,741,523 字节，`node scripts/check.mjs` 为 488 passed, 0 failed。
- 本机实际界面回归：首次未配置实际库的提示、系统文件夹选择器选取/取消、内置指南与实际库切换、清空实际库配置后提示恢复，均通过。
- 未执行：创建公开 GitHub 仓库、编辑 `package.json` 的 `repository`、上传 Release 资产、提 dsh-market PR、发布 npm、提供截图。这些依赖真实仓库信息和进一步授权；需要在完成后再改一次 `package.json` 并重新生成发布包。
