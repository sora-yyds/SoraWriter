# SoraWriter 2.0 当前状态

更新时间：2026-08-10

## 已完成

- 通过 `legacy-v1.1.0` 标签保留旧项目历史。
- 在 `codex/sorawriter-2.0` 分支建立 2.0 重写起点。
- 创建项目规划、架构、路线图、验收和决策文档。
- 建立 Electron Forge + Vite + TypeScript + React 工程骨架。
- 建立 `core / editor / renderer / platform / ui` 目录边界。
- 建立安全 Electron 基线：`contextIsolation`、`sandbox`、`nodeIntegration=false`、CSP、窄 preload API、外链协议白名单。
- 建立显式文档状态类型和 `createNewDocument` 最小 core 工厂。
- 建立 `DocumentSession`、source transaction、统一撤销/重做和保存状态机。
- 建立 UTF-8/BOM/换行识别、内容哈希和原子文件服务。
- 建立受授权的打开/保存对话框和窄 IPC 文件接口。
- 建立 CodeMirror 6 Source 编辑器、Source/Split/Live 壳和基础新建/打开/保存流程。
- 建立 Unified/remark Markdown 管线、GFM、Front Matter、KaTeX、代码高亮和安全 HTML 清洗。
- 建立 Mermaid 严格渲染、原始 HTML 默认诊断和标题稳定 ID 大纲。
- 建立版本化 settings/recent JSON、恢复快照目录和用户主动恢复/丢弃流程。
- 建立文件外部修改监听、干净文档自动重载和脏文档冲突状态。
- 建立安全图片选择复制到文档旁 `assets/` 的附件服务。
- 建立文件关联、命令行 Markdown 路径和单实例打开请求。
- 建立 Tiptap Live 编辑器：标题/普通段落通过源范围映射修改，复杂块使用源码占位卡片。
- 建立 HTML 导出、系统/浅色/深色主题持久化和 GitHub Release 版本检查。
- 建立本机诊断日志、Renderer 错误入口和敏感信息脱敏导出。
- 建立 Vitest core、文件服务测试。
- 已通过：
  - `npm run typecheck`
  - `npm run lint`
  - `npm test`
  - `npm run package`
  - `npm start` 启动烟测（验证后已结束 Electron 进程）

## 当前未完成

- Windows Release Candidate 的干净环境人工冒烟和安装器/便携包产物校验
- Android 共享 core、系统文件选择器和基础渲染技术验证
- 后续迭代：完整 Live schema、移动端体验、AI Provider 和工作区能力

## 当前阻塞

- 2026-08-10：在当前 Windows 桌面用发布版便携包和开发版分别启动，并使用全新临时用户数据目录，均出现标题为 `Error` 的原生错误窗口，未进入编辑器界面。当前 Computer Use 无法读取该原生错误框正文，因此需要人工查看错误信息或在另一台干净 Windows 环境复现后再继续 RC 验收。

## Latest implementation notes

- M5 追加：依赖许可证检查已接入 `npm run package` 的 prepackage 阶段，并生成 `docs/THIRD_PARTY_LICENSES.md`。
- M5 追加：大文档按 1 MB / 10 万行基线进入延迟预览策略，支持取消过期渲染任务和手动刷新；Source 模式始终可用。
- M5 追加：Electron 关闭流程通过主进程状态和 Renderer 确认握手，覆盖保存、放弃和取消分支。
- M5 追加：Live 模式支持安全映射的粗体、斜体、删除线、行内代码和 HTTP(S)/mailto/相对路径链接。
- Live 追加：简单列表项和单行引用也通过源范围映射编辑；复杂表格等块继续显示占位卡片并回退 Source。
- M5 追加：Windows CI 已覆盖类型检查、Lint、单测、许可证检查和打包冒烟。
- M5 追加：拖拽 Markdown 打开通过 preload 窄接口授权；外部冲突提供重新加载、另存为和只读差异视图。
- M5 追加：Forge Squirrel 元数据已补齐，`npm run make` 已生成 Windows 安装器和 ZIP 便携包。
- Android 阶段：共享 core 的离线验证记录已建立，移动端外壳仍按第二阶段路线推进，见 [`docs/ANDROID_VALIDATION.md`](ANDROID_VALIDATION.md)。
- M5 收尾补强：未保存文档插入图片时写入应用私有临时附件目录，首次保存前以校验后原子迁移到文档旁 `assets/`；恢复草稿沿用临时文档身份，避免附件引用失效。
- M5 收尾补强：Live 占位卡片显示类型、状态与摘要，提供“编辑源码”入口并按稳定源范围切回 Source；列表/引用编辑保留原始 Markdown 标记。
- 安全追加：原始 HTML 默认关闭；用户只能对已保存且未修改的文档版本显式信任，信任键由路径和内容哈希组成，编辑后自动失效。
- 可靠性追加：自动覆盖保存默认关闭；用户开启后仅对已有路径文档执行 1 秒防抖原子写入，外部冲突仍禁止覆盖原文件。
- 可靠性追加：恢复快照支持 0.5–10 秒防抖、每文档 1–50 份和 1–90 天保留策略，界面提供常用周期/份数选择。
- 诊断追加：结构化本机日志按 1 MB、最多 5 份轮转，导出覆盖当前与轮转日志并再次脱敏。
- 发布候选人工清单见 [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md)。

## 下一步

进入发布候选：在干净 Windows 环境执行 [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md)，确认安装器信任提示、文件关联和关键 UI 冒烟，然后开始 Android 共享 core 技术验证。
