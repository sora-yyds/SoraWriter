# SoraWriter Agent Guide

本文件是所有后续 Agent 的项目入口。开始任何实现、重构或评审前，先阅读：

1. [`docs/PROJECT_PLAN.md`](docs/PROJECT_PLAN.md)：产品边界和已确认共识。
2. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)：模块、数据模型、安全边界和平台接口。
3. [`docs/ROADMAP.md`](docs/ROADMAP.md)：8–12 周实施顺序和延期项目。
4. [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md)：测试场景和 2.0 发布门槛。
5. [`docs/DECISIONS.md`](docs/DECISIONS.md)：重要决策及其理由。
6. [`docs/STATUS.md`](docs/STATUS.md)：已完成内容、验证结果和下一步。
7. [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md)、[`docs/SHORTCUTS.md`](docs/SHORTCUTS.md)、[`docs/LIMITATIONS.md`](docs/LIMITATIONS.md)：面向用户的操作、固定快捷键和发布限制。

## 当前状态

- SoraWriter 2.0 重写已获确认，当前分支为 `codex/sorawriter-2.0`。
- 旧版本已在 `legacy-v1.1.0` 标签中保留；不要把旧实现当作新架构基础。
- 工作区中旧项目文件的删除是用户有意进行的重写起点。除非用户明确要求，不要恢复旧文件或使用旧单体 `renderer.js`。
- 当前阶段是 M6 发布候选收尾：Source/Live/Split、安全预览、附件、恢复列表/预览/恢复/丢弃、恢复冲突、HTML 导出、主题、脱敏诊断、版本检查、官方 Release 安装器 SHA-256 校验/显式安装、许可证治理、性能降级、关闭握手、Live inline mark、中文优先/English 备用消息目录、固定应用菜单/命令注册表、CodeMirror 查找/替换 Electron UI smoke、Windows 安装器/便携包、`validate:android-core` 和 `validate:android-shell` 已建立；自动检查、Android WebView debug APK 构建与共享 core 验证已通过，剩余工作是干净 Windows 桌面人工验收，以及真实 Android 设备生命周期验证。
- 最新实施摘要见 [`docs/STATUS.md`](docs/STATUS.md) 和 [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md)。

## 不可违反的产品与工程不变量

- 原始 Markdown `sourceText` 是唯一持久化真相；AST、HTML、目录和内联投影都是派生数据。
- `core` 必须是纯 TypeScript，不依赖 React、Electron 或浏览器 DOM。
- 2.0 以 Windows 为主发布目标；Android 在核心稳定后再做技术验证，不承诺同期完整内联体验。
- 默认本地优先、无账号、无云同步、无协作、无默认遥测；AI 不是 2.0 发布条件。
- 默认保护原文件：自动快照始终运行，覆盖式自动保存必须由用户主动开启。
- settings/recent JSON 的读改写必须串行化，避免 Windows 原子 rename 竞争造成设置丢失或 EPERM。
- 渲染层必须无 Node 权限；使用 `contextIsolation=true`、`nodeIntegration=false`、严格 CSP、窄类型化 IPC 和 HTML/协议白名单。
- 可安全渲染的复杂语法在 Live 中显示无卡片外壳的真实投影。普通围栏代码块常驻显示可编辑代码面；数学和 Mermaid 在选中后于渲染结果上方展开区块源码。不得显示右上角编辑按钮，也不得由渲染 DOM 反序列化或悄悄破坏原始 Markdown。Front Matter、未信任 HTML 和失败状态保留必要提示。
- 依赖许可证、AGPL、NOTICE 和敏感日志脱敏属于发布要求，不是后补工作。

如果代码、旧提交或临时想法与这些文档冲突，以用户最新确认的规划为准；改变不变量前必须先更新 `docs/DECISIONS.md`。
