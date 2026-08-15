# SoraWriter 2.0 路线图

目标时间盒：8–12 周完成 Windows 可分发纵切。每个阶段必须保留可运行状态，不先堆积孤立功能。

## M0：归档与工程骨架（第 1 周）

- 保留 `legacy-v1.1.0` 标签
- 从干净提交开始建立 2.0 目录
- Electron Forge + Vite + TypeScript + React
- `contextIsolation=true`、`nodeIntegration=false`、严格 CSP
- `core/editor/renderer/platform/ui` 模块边界
- 类型检查、lint、Vitest、Playwright、Windows CI 冒烟

出口：空应用可启动、可打包，core 测试可以脱离 Electron 运行。

## M1：核心文档纵切（第 2–3 周）

- `SourceDocument` 和文档状态机
- Source transaction、撤销/重做
- CodeMirror 6 源码编辑
- 新建、打开、保存、另存为
- 原子保存和基本错误回传

出口：可以安全编辑普通 Markdown 并保存，切换文件不会污染状态。

## M2：解析、渲染与大纲（第 4–5 周）

- Unified/remark AST 管线
- CommonMark、GFM、Front Matter
- KaTeX、Mermaid、代码高亮
- HTML 清洗和 URL 协议过滤
- 目录生成和稳定标题 ID
- HTML 导出

出口：恶意 HTML fixture 不越权，渲染和导出都不执行任意文档脚本。

## M3：文件可靠性与编辑体验（第 6 周）

- 图片复制到相邻 `assets/`
- 最近文件、拖拽打开、文件关联、命令行打开
- 单实例和外部修改检测
- 快照、恢复列表和关闭保护
- 系统/浅色/深色主题、中文界面

出口：崩溃、外部修改和附件失败均有可恢复路径。

## M4：Live/Split 模式（第 7–8 周）

- Tiptap 常用语法 schema
- Markdown bridge 和 source range 映射
- 复杂块只读渲染卡片与精确源码回退
- Source/Live/Split 显式切换
- 共用 source transaction 和撤销历史

出口：常用语法可内联编辑，复杂语法不会被静默重排或丢失。

## M5：诊断、更新与性能（第 9–10 周）

- 本机轮转日志
- 一键脱敏诊断导出
- GitHub Release 检查、官方安装器 SHA-256 校验和用户确认式安装器接管
- 解析/渲染防抖、可取消任务和重任务降级
- 1 MB/10 万行性能基线

出口：Windows 安装包和便携包可构建，更新不静默替换，诊断包不含秘密。

## M6：发布候选（第 11–12 周）

- 核心、清洗、存储和恢复测试完整
- 关键 UI 冒烟测试完整
- AGPL、LICENSE、NOTICE、依赖清单
- 用户文档、快捷键文档、已知限制
- Windows 发布候选版

出口：通过 [`ACCEPTANCE.md`](ACCEPTANCE.md) 的 2.0 门槛。

## Current execution note

M5 收尾实现已覆盖许可证治理、1 MB/10 万行性能策略、可取消/延迟预览、Live 常用 inline mark、列表/引用源标记保留、复杂块源码回退、未保存附件临时迁移、关闭保存握手和 Windows CI。M6 已完成自动检查、真实 Electron UI 冒烟（包含 CodeMirror 查找/替换、固定快捷键和更新检查 UI）、官方安装器 SHA-256 校验逻辑、安装器/ZIP 产物生成（安装器自 2026-08-16 起由 Inno Setup 构建），以及用户指南、固定快捷键和已知限制文档；共享 core、原生 WebView Android 外壳、Storage Access Framework 文件桥、私有快照和 debug APK 自动验证也已通过。Windows 维护者人工验收已通过，正式 2.0.0 产物已生成；Android 真实设备生命周期验证按发布范围延期。

## 延后路线

- Android 系统文件访问、基础编辑和真实设备生命周期验证
- Android 完整 Live 模式
- AI Provider、BYOK、diff 审阅
- SQLite 工作区、标签页、文件夹树
- PDF/Word/图片导出
- 主题/插件市场、商店发布、商业签名、静默更新
