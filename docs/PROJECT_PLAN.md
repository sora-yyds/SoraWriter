# SoraWriter 2.0 项目规划

> Current execution status: Windows 2.0 release candidate validation is complete and the formal 2.0.0 Windows artifacts have been generated. Android real-device validation is intentionally deferred; shared core/WebView shell automation remains passing. See `docs/STATUS.md`, `docs/RELEASE_CHECKLIST.md`, and `docs/ANDROID_VALIDATION.md`.

状态：已确认，2026-08-11
阶段：M6 Windows 发布候选完成，Source/Live/Split、可靠性、诊断和 Windows 2.0.0 打包已建立

## 产品定位

SoraWriter 2.0 面向普通 Markdown 写作者，核心承诺是：

> 免费、开源、离线优先，并提供现代的跨平台写作体验。

2.0 以 Windows 为主发布目标，Android 在核心稳定后进行技术验证，后续再交付移动端编辑器。产品不要求账号，不依赖云服务，不包含云同步或协作。

## 编辑体验

应用提供三种显式模式：

- **Source**：CodeMirror 6 源码编辑。
- **Live**：Tiptap 内联编辑，首发只覆盖安全可映射的常用语法。
- **Split**：源码与渲染结果双栏显示，是可靠兜底模式。

默认启动为欢迎页或 Split 模式。用户可在设置中把默认模式改为 Live。模式切换不改变文档身份，也不能静默重排 Markdown。

复杂或无法安全映射的内容不进入 Tiptap 序列化。数学公式、Mermaid、代码块、复杂表格、嵌套列表和引用在 Live 中通过共享渲染管线直接显示实际内容，视觉上不使用占位卡片。普通围栏代码块常驻显示可直接编辑且带语法高亮的代码面，只修改围栏内部并保留语言标记；数学公式和 Mermaid 在鼠标或键盘选中区块后，于真实渲染结果上方展开源码。失焦或 `Ctrl/Cmd+Enter` 提交，`Esc` 取消，提交后仍留在 Live。界面不显示“编辑此区块”或“完整源码”按钮；需要全文源码时使用顶部 Source 模式。局部修改只替换精确源范围并进入统一撤销历史。Front Matter 保留元信息卡片，原始 HTML 仅在文档版本被明确信任后进入无脚本沙箱，渲染失败时显示明确的源码回退提示。

## Markdown 兼容基线

2.0 承诺支持：

- CommonMark
- GFM：表格、任务列表、删除线、脚注、自动链接等
- YAML Front Matter
- KaTeX 数学公式
- Mermaid 图表
- 代码高亮
- HTML 导出

所有扩展都通过显式插件进入统一 AST 管线。Mermaid 和 KaTeX 不得执行文档中的任意脚本。

原始 HTML 默认关闭并进行白名单清洗；用户可以按文档/会话明确开启，开启状态存应用配置，不写回 Markdown。

## 2.0 范围

### 必须完成

- 新建、打开、另存为、保存、拖拽打开
- 系统文件关联、命令行传入路径、单实例复用
- 最近文件
- Source / Live / Split 模式
- 撤销/重做、查找/替换、固定快捷键
- 实时渲染、大纲导航、重复标题正确跳转
- 图片复制到文档旁 `assets/`，使用相对路径
- 自动快照、恢复列表、未保存保护
- 外部修改检测、冲突提示、只读差异视图、另存为安全出口
- 系统/浅色/深色主题、CSS 变量、简体中文界面、英文备用语言
- HTML 导出
- 诊断日志导出和敏感信息脱敏
- Windows 安装包、便携包、打包冒烟测试
- 1 MB/约 10 万行 Markdown 的可编辑性能基线

### 明确延期

- 云同步、账号、协作
- 完整文件夹工作区、标签页和 SQLite 索引
- PDF、Word、图片导出
- 命令面板、自定义快捷键
- 自定义 Markdown 插件语法、插件市场、主题市场
- Android 完整 Live 模式
- 应用商店发布、Windows 商业签名、静默自动更新
- AI Provider 的具体实现

## 数据与状态原则

- `sourceText` 是唯一持久化真相。
- AST、HTML、目录和 Live 投影均可丢弃并重新计算。
- 所有修改经由统一 `source transaction`，跨 Source/Live/Split 共用撤销历史。
- 文档状态必须使用显式状态机，不用散落布尔值拼接。
- 保存使用临时文件、校验、原子移动；失败不得提交半成品。
- 快照保存原始 Markdown、文档身份、光标偏移、源码滚动位置、版本指纹和时间，成功保存后按 TTL 清理。

## 隐私与安全原则

- 默认零遥测，不上传文档全文。
- 本机结构化日志可轮转保存，用户主动点击后导出。
- 导出前展示清单并脱敏文档内容、完整路径、Token、Header、API Key 和密钥模式。
- Electron 使用 `contextIsolation=true`、`nodeIntegration=false`、严格 CSP。
- Preload 只暴露类型化的最小能力：对话框、已授权文件读取、原子写入、附件移动/复制、外链打开、日志导出、版本检查。
- 外链只允许白名单协议；渲染结果必须经过 HTML 和 URL 清洗。

## AI 方向（2.0 之后）

AI 扩写、重写等能力不阻塞 2.0。实现时使用 Provider 适配器，优先支持用户自带 Key 和 OpenAI-compatible 接口，密钥进入操作系统凭据存储。

AI 只对用户明确选中的文本工作，结果先以 diff/预览呈现，用户接受后进入统一 `source transaction`，默认不自动保存。AI 请求、密钥和原文不得进入日志。

## 成功标准

2.0 不是“功能最多”，而是核心用户流程稳定可信：新建/打开/编辑/三模式查看/保存/恢复/冲突处理/图片附件/目录/HTML 导出/安全清洗/Windows 打包全部通过自动化和手工验收。
