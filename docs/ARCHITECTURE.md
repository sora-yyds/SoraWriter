# SoraWriter 2.0 架构说明

## 分层

### `core`

纯 TypeScript，可在 Node、浏览器测试环境和未来 Android 壳中运行。

职责：

- 文档身份、路径和版本指纹
- `sourceText`、编码和换行信息
- Unified/remark 解析与 Markdown 序列化
- 源位置、标题稳定 ID、不可映射块
- 行内公式记号判定（`inline-math.ts`）：与渲染管线共用同一套 `$` 记号规则，供 Live 判断某段落是否包含行内公式
- Source transaction、撤销/重做
- 文档状态机
- 快照元数据和恢复决策

`core` 不得导入 React、Electron、DOM、Node `fs` 或平台 API。

### `editor`

- `source-editor`：CodeMirror 6 Markdown 编辑器、IME、选择区和滚动位置。
- `inline-editor`：Tiptap/ProseMirror schema、常用块节点和复杂块原子投影；投影复用安全 HTML/KaTeX/Mermaid 管线。普通围栏代码块常驻显示只编辑围栏内部的高亮代码面；数学和 Mermaid 在区块被选中后于渲染结果上方展开源码。局部编辑按精确源范围提交 source transaction，不把渲染 DOM 反序列化为 Markdown。
- `mode-bridge`：把编辑器操作转换为 source transaction；不允许编辑器组件直接互改状态。

### `renderer`

- AST 到 HTML 的派生渲染
- 预览增强任务在离屏容器完成后原子提交，避免图表/图片重建造成布局抖动
- HTML 白名单清洗、URL 协议过滤
- KaTeX 和 Mermaid 的受控后处理；Mermaid 把配色写进 SVG，因此图表记录生成时的调色板，主题变化时按记录重新生成，且所有图表渲染共用一个串行队列
- 大纲生成
- HTML 导出

默认安全 HTML 可直接显示在渲染区域。用户明确开启原始 HTML 时，使用受限 sandbox iframe；iframe 不获得 Node 能力，不允许任意协议和不必要的脚本。

### `platform`

Electron 主进程和 preload 的薄适配层：

Forge Vite 生成的 main/preload bundle 按 CommonJS 运行；根 `package.json` 不声明 `type: module`，Renderer 仍由 Vite 产出浏览器 ESM bundle。

- 打开/保存对话框
- 已授权文件读取
- 原子写入和附件复制/移动
- 系统文件关联、命令行路径、单实例复用
- 最近文件和应用私有配置
- 主窗口首次 70% 居中、多显示器边界校正和用户窗口状态持久化
- 恢复快照
- 本机结构化日志和脱敏导出
- GitHub Release 版本检查和用户确认式更新

Preload 只暴露最小、类型化的业务 API，不提供通用 `readPath/writePath/exec`。

文件关联不由应用进程管理：`SoraWriter.Markdown` ProgID、`.md`/`.markdown` 的 `OpenWithProgids` 以及扩展名默认值都由 Windows 安装器（`installer/windows/SoraWriter.iss`）的 `[Registry]` 段以 `Root: HKA` 写入，按安装范围落 HKCU 或 HKLM，卸载时随 `uninsdelete*` 标记回收。扩展名默认值仅在当前无默认程序或已是 SoraWriter 时写入，用户后来选择的程序不会被覆盖。主进程因此没有 Squirrel 生命周期分支，启动路径只做单实例锁与命令行文件参数处理。

### `ui`

React 应用壳、欢迎页、菜单、设置、状态提示、冲突/恢复界面、主题和国际化。固定文件/编辑命令集中在 `src/ui/commands.ts` 注册表，工具栏和固定快捷键共享同一命令入口；UI 只能通过 command/store 读取和修改状态，不能直接访问文件系统。

## 文档状态

推荐状态集合：

```text
new → dirty → saving → clean
                  ↘ save-failed
clean + 外部修改 → clean（自动重载）
dirty + 外部修改 → external-conflict
启动发现快照 → recovery-available
```

所有界面状态从状态机读取：菜单、标题栏、关闭提示、恢复流程不得维护自己的脏状态副本。

## 持久化布局

```text
userData/
├── settings.json          # schema v5 设置、语言、最近文件和桌面窗口状态
├── recovery/              # 原始 Markdown + 恢复元数据
├── logs/                  # 轮转结构化日志
├── cache/                 # 可删除的渲染/图表缓存
└── temp/                  # 未保存文档和附件临时目录
```

用户文档和 `assets/` 永远位于用户选择的位置，不写入应用安装目录或只读资源目录。

## 本地化

Renderer 使用纯 TypeScript 的消息目录，默认 `zh-CN`，提供 `en-US` 备用语言。语言选择写入带 schema 版本的 `settings.json`；新增语言只需贡献消息目录，不改变文档格式或 core。

## 保存与冲突

保存流程：

1. 在临时文件写入完整内容。
2. 刷新并校验内容。
3. 原子移动替换目标文件。
4. 更新路径指纹和文档状态。

外部修改通过规范化路径、mtime/inode（平台支持时）和内容哈希判断。干净文档可重载；脏文档进入冲突状态，提供重载、另存为和只读差异视图。

## 更新

2.0 只做用户确认式更新：检查 GitHub Release、展示版本和变更、HTTPS 下载、校验资产哈希、用户确认后退出并运行安装器。未签名时不做静默替换；商业签名、回滚和真正自动更新延期。

启动时按设置（`checkUpdatesOnStartup`，默认开启，可在设置面板关闭）自动执行一次检测，复用同一个 `updates:check` IPC 和横幅 UI；失败或没有更新时静默，不影响菜单“检查更新”手动路径在同样情况下的既有报错行为。

## Android 技术验证

Android 不进入 Windows 2.0 的功能依赖。当前第一阶段采用原生 WebView + `WebViewAssetLoader` + Storage Access Framework：复用共享 `core`、系统文件选择器、打开/编辑/保存 Markdown、CommonMark/GFM 渲染和离线工作；系统文件和恢复快照只通过窄桥接接口访问。完整 Live 模式、真实设备生命周期矩阵和发布签名留给后续移动端交付阶段。
