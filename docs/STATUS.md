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

- Live 模式的粗体/斜体/链接等 inline mark 编辑
- 1 MB/10 万行性能基线和高成本渲染降级
- AGPL LICENSE/NOTICE、依赖许可证清单和最终 Windows 发布文档
- 完整 CI、发布候选文档和 Android 技术验证

## 下一步

进入路线图 M5 收尾：实现 1 MB/10 万行性能验证、渲染任务降级、许可证文件、发布文档和最终 Windows Release Candidate。
