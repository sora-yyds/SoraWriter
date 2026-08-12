# SoraWriter 2.0 决策记录

## ADR-029：Live 复杂区块采用只读真实渲染卡片

**状态**：已接受（2026-08-12）

Live 中的数学公式、Mermaid、围栏代码块和复杂表格复用与 Split 相同的安全 Markdown、KaTeX、代码高亮和 Mermaid 渲染管线，但卡片内容只读。用户通过“编辑源码”进入精确源范围，任何修改仍以 source transaction 提交。Front Matter 不渲染为正文；原始 HTML 仅在当前文档版本被明确信任后进入无脚本 sandbox。该方案改善 Live 阅读体验，同时保持 `sourceText` 为唯一持久化真相，避免 Tiptap 重新序列化复杂 Markdown。

这些决策来自 2026-08-10 的规划确认。改变其中任一项时，应先更新本文件，并同步修改项目规划、架构或验收文档。

| ID | 决策 | 理由 | 状态 |
|---|---|---|---|
| ADR-001 | 以 Windows 为 2.0 主目标，Android 后置验证 | 8–12 周时间盒内降低跨平台风险 | 已确认 |
| ADR-002 | Electron Forge + Vite + TypeScript | 沿用成熟打包模型，避免旧 Webpack 单体 | 已确认 |
| ADR-003 | React UI，纯 TypeScript core | UI 与文档核心解耦，利于 Android 后续复用 | 已确认 |
| ADR-004 | CodeMirror 6 + Tiptap + 独立 HTML renderer | 同时覆盖源码、内联和双栏模式 | 已确认 |
| ADR-005 | `sourceText` 是唯一持久化真相 | 防止 AST/DOM 重新序列化破坏用户 Markdown | 已确认 |
| ADR-006 | Unified/remark 显式插件管线 | 支持 CommonMark/GFM/Front Matter/数学和未来扩展 | 已确认 |
| ADR-007 | 复杂块不进入 Tiptap 可编辑序列化，并回退源码 | 保持源文保真，控制内联编辑风险；显示方式由 ADR-029 扩展为只读真实渲染卡片 | 已由 ADR-029 扩展 |
| ADR-008 | 默认本地优先、无账号云服务 | 隐私和可靠性优先；AI 以后可选联网 | 已确认 |
| ADR-009 | AGPL + NOTICE + 依赖许可证检查 | 确保开源分发和第三方依赖可追溯 | 已确认 |
| ADR-010 | 快照独立于原文件保存，显式保存默认保护原文件 | 防止崩溃、误覆盖和异步保存竞态 | 已确认 |
| ADR-011 | 严格 CSP、HTML 清洗、窄 IPC、无 Node renderer | 修复旧项目的 XSS 和任意文件能力风险 | 已确认 |
| ADR-012 | GitHub Release 用户确认式更新 | 2.0 尚无 Windows 商业签名，避免静默替换风险 | 已确认 |
| ADR-013 | 默认零遥测，本机日志可脱敏导出 | 兼顾隐私和问题反馈 | 已确认 |
| ADR-014 | 设置和最近文件使用带 schema 的 JSON | 单文件阶段不引入 SQLite 复杂度 | 已确认 |
| ADR-015 | 旧版本保留 `legacy-v1.1.0`，2.0 另起重写 | 保留历史参考，不让旧架构约束新实现 | 已确认 |
| ADR-016 | Electron Forge 的 main/preload 产物按 CommonJS 加载，根 `package.json` 不声明 `type: module` | Forge Vite 默认生成 CommonJS 主进程；声明 ESM 会在 Windows 启动时触发 `require is not defined` | 已确认 |
| ADR-017 | Android 第一阶段采用原生 WebView + Storage Access Framework 技术验证外壳 | 最大化复用纯 TypeScript core，同时让系统文件授权、离线 CSP 和应用私有快照边界可被真实设备验证；不把完整 Live 模式带入 Windows 2.0 | 已确认 |
| ADR-018 | 桌面端 UI 按 `design_handoff/sorawriter-desktop.html` 重构为自定义标题栏、菜单栏、分组工具栏、设置对话框和分组状态栏；标题栏使用 `assets/favicon.png`，Windows 产物使用 `assets/favicon.ico` | 将已验收的文档状态和命令入口映射到一致的桌面交互，同时让品牌资源在窗口和安装包中保持统一；窗口控制通过窄 IPC 暴露，不给 renderer Node 权限 | 已实现 |
| ADR-019 | 桌面端所有可见选择控件统一使用 `src/renderer/SelectDropdown.tsx`，弹出层通过 portal 渲染为主题化 listbox；不可见原生 select 仅作值/事件兼容桥 | Chromium 原生 option popup 无法可靠继承应用主题；统一模块集中处理键盘导航、焦点、外部点击、选中/禁用状态和视口定位，页面只提供选项与变更回调 | 已实现 |
| ADR-020 | 设置对话框以一次 `settings:update` 原子提交全部草稿值，保存期间锁定关闭/重复提交，失败时保留对话框并显示错误 | 避免主题、语言、模式和快照策略分散写入造成部分成功或关闭后无反馈；确保“保存设置”是明确且可验证的提交动作 | 已实现 |
| ADR-021 | Split 模式按可滚动范围比例双向同步 Source 与 Preview；大纲跳转只设置预览滚动容器，不使用 `scrollIntoView` | 在不改写 Markdown、且两侧布局高度不一致时提供稳定的双向跟随；避免浏览器同时滚动预览祖先和应用根页面 | 已由 ADR-027 扩展 |
| ADR-022 | 导入文档的图片按 Markdown 文档位置解析相对路径（含 `../`），新插入图片仍复制到 `assets/`；绝对路径继续走受控图片 IPC，网络图片只放行 HTTP(S) `img-src` | 兼容现有 Markdown 常见的共享父目录资源布局；相对读取仍限制为图片白名单和 10 MB，不接受绝对参数、任意 `file:` URL或非图片类型 | 已实现 |
| ADR-023 | Split 预览任务复选框通过 core 提供的精确 marker offset 修改 `sourceText`，并进入统一 source transaction | 让任务清单可直接操作，同时维持源码唯一真相、无损编辑和跨模式统一撤销；预览 DOM 不独立保存状态 | 已实现 |
| ADR-024 | 直接 KaTeX 依赖与 `rehype-katex` 的渲染版本统一为 0.16.47 | 避免不同大版本的布局 class 与 CSS 规则不匹配，保证指数、分数、根号和矩阵使用同一套排版协议 | 已实现 |
| ADR-025 | 同一文档重新解析时保留上一帧已清洗预览；切换文档、改变原始 HTML 信任状态或等待大型文档手动刷新时清空旧结果 | 避免预览 DOM 高度在每次输入时短暂归零并把滚动位置钳制到顶部，同时防止跨文档或安全边界显示陈旧 HTML | 已实现 |
| ADR-026 | 首次启动窗口在主屏工作区按 70% 尺寸居中；settings schema v5 保存用户调整后的普通边界和最大化状态，并在多屏变化后校正或回退主屏 | 提供稳定的首次启动布局与连续使用体验，同时避免显示器移除、分辨率变化后窗口落在屏幕外 | 已实现 |
| ADR-027 | Split 滚动同步优先使用 Front Matter 后首个可渲染块和稳定标题的源码/预览锚点做分段映射；没有锚点时才回退到比例映射 | 预览不会渲染 YAML Front Matter，不能把隐藏源码行计入与 Preview 相同的高度比例；分段锚点可避免首屏和标题之间逐渐错位 | 已实现 |
| ADR-028 | 同一文档的预览更新先在离屏容器完成图片与 Mermaid 增强，再一次性替换已显示 DOM，并显式恢复滚动位置 | 避免每次源码输入都先显示未增强 HTML、拆除图表和图片后再重建造成明显页面抖动；跨文档仍按安全边界清空旧内容 | 已实现 |
| ADR-029 | Live 复杂区块采用只读真实渲染卡片，编辑仍回精确源码范围 | 改善 Live 阅读体验，同时避免 Tiptap 重排或丢失复杂 Markdown | 已实现 |

## 尚未决定但不阻塞 2.0

- Android 完整编辑器外壳和发布渠道（当前技术验证使用原生 WebView + Storage Access Framework）。
- AI 的具体 Provider 和本地模型支持。
- 完整工作区、标签页和 SQLite 索引。
- Windows 商业签名、商店发布、静默更新和回滚。
- PDF/Word/图片导出、插件市场、主题市场。
