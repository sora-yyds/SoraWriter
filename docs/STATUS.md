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
- 建立 Vitest core、文件服务测试。
- 已通过：
  - `npm run typecheck`
  - `npm run lint`
  - `npm test`
  - `npm run package`
  - `npm start` 启动烟测（验证后已结束 Electron 进程）

## 当前未完成

- 恢复快照和冲突检测
- Unified/remark 解析器和 HTML 清洗
- Tiptap 内联编辑器
- 大纲、图片附件、HTML 导出、主题设置
- 诊断日志、更新检查和完整 CI

## 下一步

进入路线图 M1：先实现纯 TypeScript 文档核心、文档状态机、source transaction、撤销/重做接口，再接入 CodeMirror 和最小文件服务。
