# SoraWriter

![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)
![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-green.svg)
![Platform](https://img.shields.io/badge/platform-Windows-lightgrey.svg)
![Electron](https://img.shields.io/badge/Electron-37.3.0-blue.svg)

SoraWriter 是一个面向普通 Markdown 写作者的免费开源编辑器。
SoraWriter 2.0 进行全新重写：Electron + React + TypeScript，Source（CodeMirror 6 源码）、Live（Tiptap 内联编辑）、Split（源码/预览双栏）三种模式并存。

## 功能特性

### 编辑模式
- **Source**：CodeMirror 6 源码编辑，永远可用，适合精确控制 Markdown，支持查找/替换。
- **Live**：Tiptap 内联编辑。标题、段落、强调、删除线、行内代码、链接和列表/引用可直接富文本编辑；数学公式、Mermaid、围栏代码块、复杂表格等复杂区块以无卡片外壳的真实投影显示，围栏代码可直接编辑内部代码，数学/Mermaid 选中后在结果上方展开精确源码，提交即生成一条可撤销的 source transaction。
- **Split**：源码与渲染结果并排显示，按锚点分段双向同步滚动，是复杂内容的可靠兜底。

### 渲染与内容支持
- CommonMark、GFM（表格、任务列表、删除线等）、YAML Front Matter
- KaTeX 数学公式（行内与块级）、Mermaid 图表（随浅色/深色主题重新生成配色）
- 代码块语法高亮（识别 fenced language 并显示语言标签）
- 本地图片（相对路径、`assets/`、Windows 绝对路径）与 HTTP(S) 网络图片
- 原始 HTML 默认经白名单清洗；显式信任当前文档版本后才进入无脚本 sandbox 预览
- 导出安全渲染后的 HTML（不修改 Markdown 源文件）

### 可靠性
- 自动快照与崩溃恢复：启动时可预览、恢复为新文档或丢弃
- 外部文件修改检测：干净文档自动重载，脏文档进入冲突流程（重载/另存为/只读差异视图）
- 原子写入保存，失败不破坏原文件；非法 UTF-8 或无法无损编码的输入会被拒绝，不静默替换源文本
- 未保存文档的图片先进入应用私有临时目录，首次保存成功后再原子迁移到文档旁 `assets/`

### 其他
- 简体中文默认界面，English 备用语言
- 系统/浅色/深色主题跟随
- 本机结构化日志与脱敏诊断导出（不上传文档内容）
- 启动时可选自动检测 GitHub Release 新版本（默认开启，可在设置中关闭），发现更新仅显示横幅提示，安装仍需用户在确认对话框中手动触发

更多细节见[使用指南](docs/USER_GUIDE.md)与[已知限制](docs/LIMITATIONS.md)。

## 安装

前往 [GitHub Releases](https://github.com/sora-yyds/SoraWriter/releases) 下载：

- **安装包**（`SoraWriter-<版本>-Setup.exe`）：向导会询问安装范围，"仅为我安装"安装到 `%LOCALAPPDATA%\Programs\SoraWriter`，"为所有用户安装"安装到 `Program Files\SoraWriter`；升级沿用首次选择的范围。会注册 `.md`/`.markdown` 文件关联，但不会抢占已有的默认程序。
- **便携包**（ZIP）：解压后直接运行，不写入系统安装目录。

## 开发环境

### 系统要求
- Node.js >= 20
- Windows（当前唯一验证平台；`electron-forge` 的 deb/rpm maker 已配置但未在其他平台验证）

### 快速开始
```bash
# 克隆项目
git clone https://github.com/sora-yyds/SoraWriter.git
cd SoraWriter

# 安装依赖
npm install

# 启动开发环境（Electron + Vite HMR）
npm run start
```

### 常用脚本
```bash
npm run typecheck   # TypeScript 类型检查
npm run lint         # ESLint
npm test             # Vitest 单元测试
npm run check:licenses  # 依赖许可证检查（含 Android 依赖）
```

### 冒烟测试
本项目在真实 Electron 进程中运行冒烟测试，运行前需先 `npm run package` 生成最新的 `.vite/build` 产物：
```bash
npm run package
npm run smoke:electron    # 三种模式、恢复/冲突、复杂块渲染等核心流程
npm run smoke:rendering   # KaTeX/Mermaid/代码高亮/图片等渲染细节
npm run smoke:settings    # 设置面板交互与持久化
npm run smoke:recovery    # 两阶段崩溃恢复（非正常退出后校验快照）
```

## 打包与发布

### 打包应用
```bash
npm run package   # 生成 out/SoraWriter-win32-x64/SoraWriter.exe
```

### 生成分发产物
```bash
npm run make             # Electron Forge：生成便携 ZIP 包
npm run make:installer   # 定位系统 ISCC.exe，用 installer/windows/SoraWriter.iss 构建 Inno Setup 安装包
npm run verify:release-artifacts   # 校验安装包/便携包/打包 EXE 是否存在，并输出大小与 SHA-256
```

`make:installer` 需要本机安装 [Inno Setup 6](https://jrsoftware.org/isinfo.php)（GitHub Actions 的 `windows-latest` runner 已预装）。产物路径：

- 安装包：`out/make/inno/x64/SoraWriter-<版本>-Setup.exe`
- 便携包：`out/make/zip/win32/x64/SoraWriter-win32-x64-<版本>.zip`

### 自动发布

推送到 `main` 分支时，`.github/workflows/release.yml` 会读取 `package.json` 的版本号，若对应 tag 尚不存在，则依次执行类型检查、Lint、单测、许可证检查、打包、生成便携包与安装包、校验产物，并调用 `gh release create` 自动发布到 GitHub Releases（同一版本重复推送幂等，不会重复发布）。GUI 冒烟测试（`smoke:electron`/`smoke:rendering`/`smoke:settings`/`smoke:installer`）不在自动化流水线中运行，属于维护者在真实 Windows 桌面执行的人工验收项，详见 [发布候选清单](docs/RELEASE_CHECKLIST.md)。

## 使用方法

- **新建 / 打开 / 保存**：欢迎页可新建、打开或选择最近文件，也可拖拽 `.md`/`.markdown` 文件到窗口或通过命令行传入路径。`Ctrl/Cmd+S` 保存，`Ctrl/Cmd+Shift+S` 另存为。
- **切换模式**：顶部工具栏在 Source / Live / Split 之间切换，不会改变文档身份或静默重排源文本。
- **大纲导航**：点击大纲标题只滚动当前预览区域，支持重复标题。
- **恢复与冲突**：启动时发现快照可预览、恢复为新文档或丢弃；外部修改在脏文档上会进入冲突流程，可重载、另存为或查看只读差异。

完整操作说明见 [使用指南](docs/USER_GUIDE.md)。

## 快捷键

| 快捷键 | 命令 | 说明 |
|---|---|---|
| `Ctrl/Cmd+N` | 新建 | 新建前检查未保存修改 |
| `Ctrl/Cmd+O` | 打开 | 系统文件选择器 |
| `Ctrl/Cmd+S` | 保存 | 未保存文档首次保存时选择路径 |
| `Ctrl/Cmd+Shift+S` | 另存为 | 冲突状态下保护当前版本的安全出口 |
| `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` | 撤销 / 重做 | 以 source transaction 为单位 |
| `Ctrl/Cmd+F` / `Ctrl/Cmd+H` | 查找 / 查找替换 | CodeMirror 源码编辑器 |

快捷键在 2.0 中固定，暂不支持自定义。完整列表见 [SHORTCUTS.md](docs/SHORTCUTS.md)。

## 技术栈

- **Electron** 37 + **Electron Forge**（`@electron-forge/plugin-vite`）：跨进程壳层与打包
- **React** 19 + **TypeScript**：渲染进程 UI
- **CodeMirror 6**：Source 模式源码编辑器
- **Tiptap / ProseMirror**：Live 模式内联编辑器
- **Unified / remark / rehype**：Markdown 解析与安全 HTML 渲染管线（GFM、Front Matter、KaTeX、代码高亮）
- **Mermaid**：图表渲染
- **Vitest**：单元测试
- **Inno Setup**：Windows 安装包构建

## 项目结构

```
SoraWriter/
├── src/
│   ├── core/          # 纯 TypeScript：文档模型、Markdown 管线、source transaction（不依赖 React/Electron/DOM/Node fs）
│   ├── editor/         # CodeMirror Source 编辑器与 Tiptap Live 编辑器
│   ├── renderer/       # React 应用壳、预览渲染、设置界面、i18n
│   ├── platform/       # Electron 主进程适配层：文件 IO、快照、设置、更新检查、日志
│   ├── ui/             # 命令注册表（菜单/工具栏/快捷键共享入口）
│   ├── android/        # Android WebView 技术验证外壳的共享 Web 层
│   ├── main.ts         # Electron 主进程入口
│   └── preload.ts      # 窄类型化 IPC 接口
├── installer/windows/  # Inno Setup 安装脚本与语言文件
├── scripts/            # 打包校验、冒烟测试与许可证检查脚本
├── docs/               # 架构、决策记录、验收标准、使用指南等项目文档
├── android/            # Android 技术验证工程（Gradle）
└── assets/             # 图标与品牌资源
```

## 文档

- [项目规划](docs/PROJECT_PLAN.md)　[架构与数据模型](docs/ARCHITECTURE.md)　[路线图](docs/ROADMAP.md)
- [验收标准](docs/ACCEPTANCE.md)　[决策记录](docs/DECISIONS.md)　[当前实施状态](docs/STATUS.md)
- [Windows 发布候选清单](docs/RELEASE_CHECKLIST.md)　[使用指南](docs/USER_GUIDE.md)
- [固定快捷键](docs/SHORTCUTS.md)　[已知限制](docs/LIMITATIONS.md)
- [第三方依赖许可证清单](docs/THIRD_PARTY_LICENSES.md)
- [Android 技术验证记录](docs/ANDROID_VALIDATION.md)　[Android 外壳构建说明](android/README.md)

## 贡献

欢迎提交 Issue 和 Pull Request。

1. Fork 本项目并创建功能分支
2. 提交前运行 `npm run typecheck`、`npm run lint`、`npm test`
3. 若改动涉及可见的 Electron 交互，尽量补充或运行相应的 `smoke:*` 脚本
4. 提交 Pull Request，说明改动动机与已验证范围

## 许可证

本项目采用 **AGPL-3.0-or-later** 开源，详见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。第三方依赖许可证清单见 [THIRD_PARTY_LICENSES.md](docs/THIRD_PARTY_LICENSES.md)。

---

**SoraWriter** —— 让写作更美好 ✨