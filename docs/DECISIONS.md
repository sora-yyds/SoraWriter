# SoraWriter 2.0 决策记录

## ADR-036：启动时自动检测更新，默认开启且可关闭，安装仍需用户确认

**状态**：已接受（2026-08-17）

安装器完成人工验证后，更新检测从纯手动（菜单“检查更新”）扩展为启动时自动执行一次。设置新增 `checkUpdatesOnStartup: boolean`（`SETTINGS_SCHEMA_VERSION` 6→7），默认 `true`；旧数据缺失该字段时 `migrateSettings` 视为未设置，同样迁移为 `true`，只有显式 `false` 才关闭——这样已安装用户升级后默认获得新行为，同时保留随时关闭的开关，不违背用户对该功能的明确要求。

自动检测复用既有 `updates:check` IPC 与 `.update-banner` 横幅，不新增系统通知、不新增主进程逻辑：`useDocumentController.ts` 在启动读取设置后，若 `checkUpdatesOnStartup` 为真则调用一次 `window.sora.checkForUpdates()`，成功且有结果时写入 `updateInfo`；无更新或请求失败时静默忽略，不调用 `setOperationError`。这与手动检测的行为特意保持不同——手动路径在无更新或失败时仍弹出 `error.noStableUpdate` 提示，因为用户主动触发的检测理应有反馈，而启动时的静默检测不应用错误打断用户。

本决策只改变*检测*的触发方式，不触碰 ADR-012 确立的“用户确认式更新”：发现新版本后仍只显示横幅，安装仍必须经过 `updates:install` 的现有确认对话框，未做任何自动下载或静默替换。

## ADR-035：推送 main 后按版本门禁自动构建并发布 Release

**状态**：已接受（2026-08-16）

`.github/workflows/release.yml` 在 push 到 `main`（或手动 `workflow_dispatch`）时运行于 `windows-latest`：读取 `package.json` 的 `version`，用 `git ls-remote --tags origin refs/tags/v<version>` 判断该 tag 是否已存在。已存在则跳过其余全部步骤，因此同一版本重复推送不会重复发布；不存在则依次执行 `npm ci`、`typecheck`、`lint`、`test`、`check:licenses`、`package`、`make`、`make:installer`、`verify:release-artifacts`，把产物 SHA-256 写入 step summary，最后由 `gh release create v<version> --target <sha>` 创建 tag 并上传安装器与便携包。版本号是唯一触发条件，不需要手工推 tag；`concurrency` 组保证同时到达的推送不会并行发布。

安装器资产名固定为 `SoraWriter-<version>-Setup.exe`，不含空格。GitHub 会重写上传资产名中的特殊字符（1.1.0 的 `SoraWriter-1.1.0 Setup.exe` 实际变成了 `SoraWriter-1.1.0.Setup.exe`），导致 `src/platform/updater.ts` 按含空格的名字查找官方安装器时恒为空，自动更新一直识别不到安装器。去掉空格后名字在本地构建与 Release 资产之间完全一致，`updater.ts` 其余校验（`digest` 必须是 `sha256:` + 64 位十六进制、下载 URL 必须是 `github.com` 上本仓库的 `releases/download/` 前缀）保持不变。

发布流不运行 GUI 冒烟（`smoke:electron`/`smoke:rendering`/`smoke:settings`/`smoke:installer`）。按 `docs/RELEASE_CHECKLIST.md` 的既有分工，这些属于维护者在真实 Windows 桌面执行的验收项，且 `smoke:installer` 会改动运行环境的 HKCU 与安装目录。

## ADR-034：Windows 安装器改用 Inno Setup，文件关联由安装器写入

**状态**：已接受（2026-08-16）

Squirrel（`@electron-forge/maker-squirrel`）完全移除。安装器由 `installer/windows/SoraWriter.iss` 定义，`scripts/build-installer.cjs` 定位 `ISCC.exe` 并通过 `/DAppVersion`、`/DSourceDir`、`/DOutputDir` 传入版本与路径，脚本内不硬编码版本；`AppId` 是固定 GUID，卸载键名 `{AppId}_is1` 因此跨版本稳定。Forge 只保留 `MakerZIP` 产出便携包，其打包目录正是 Inno 的源目录。

安装范围由用户选择：`PrivilegesRequired=lowest` 加 `PrivilegesRequiredOverridesAllowed=dialog` 让向导询问“当前用户/所有用户”，同时启用 `/CURRENTUSER`、`/ALLUSERS` 命令行开关供冒烟脚本使用；`UsePreviousPrivileges` 默认生效，升级复用首次选择。`DefaultDirName={autopf}\SoraWriter` 随模式解析为 `%LOCALAPPDATA%\Programs` 或 `Program Files`。

文件关联从应用侧移到 `[Registry]`，`Root: HKA` 按安装范围落 HKCU 或 HKLM。`SoraWriter.Markdown` ProgID 及其 `DefaultIcon`、`shell\open\command` 无条件写入，`.md`/`.markdown` 的 `OpenWithProgids` 项也无条件写入（纯附加，不抢占）；扩展名默认值只在 `[Code]` 的 `ShouldClaimExtension` 判定当前无默认程序或已是自己时才写入。该函数查询 `HKEY_CLASSES_ROOT` 而不是 `HKA`，因为 HKCR 是 shell 实际解析的 HKCU-over-HKLM 合并视图；`Explorer\FileExts\...\UserChoice` 下的用户显式选择从不触碰。所有写入带 `uninsdeletekey`/`uninsdeletevalue`，卸载只回收自己的项。

卸载不删除用户数据：脚本没有 `[UninstallDelete]` 段，`%APPDATA%\SoraWriter` 下的恢复快照、设置和最近文件在卸载与重装之间保留。

`ChineseSimplified.isl` 是官方翻译，但尚未随已发布的 Inno Setup 6.7.x 分发（本地 6.7.3 与 runner 上的 6.7.1 都没有），引用 `compiler:Languages\ChineseSimplified.isl` 会导致编译失败。因此该文件随仓库置于 `installer/windows/Languages/`，来源、许可与更新方式记录在同目录 README 中；这样构建不依赖额外下载步骤，本地与 CI 行为一致。

## ADR-033：含行内公式的段落在 Live 中按整段真实投影显示

**状态**：已接受（2026-08-15）

Live 的富文本编辑只覆盖有对应内联 mark 的语法（强调、删除线、行内代码、链接）。行内公式没有 mark，按普通段落处理会把 `$...$` 当作字面文本显示，与 Split 不一致。因此含行内公式的段落进入既有的整段投影路径：显示与 Split 相同的 KaTeX 结果，点击后编辑该段的精确 Markdown 范围。

判定不使用宽松的 `$...$` 正则，而是复刻 `micromark-extension-math` 的文本记号规则（`$` 序列长度必须配对、未闭合不成立、`\$` 转义不开启公式、行内代码优先切分）。该逻辑放在 `src/core/inline-math.ts`，由单测逐例断言与渲染管线判定一致，因此货币金额、转义和行内代码中的 `$` 仍是可直接编辑的普通段落，Live 与 Split 不会对同一段落给出不同结论。

## ADR-032：Mermaid 主题变化时重新生成图表 SVG

**状态**：已接受（2026-08-15）

Mermaid 把配色写进它生成的 SVG，已渲染的图表无法靠 CSS 变量跟随主题。因此渲染层在图表容器上记录生成时使用的调色板，并监听 `data-theme` 与 `prefers-color-scheme`；主题变化时只对调色板不匹配的图表原地重新生成 SVG，Markdown 不重新解析，`sourceText` 不参与。

`mermaid.initialize` 是模块级全局配置，所以所有图表渲染共用一个串行队列，避免固定浅色的 HTML sandbox 与跟随主题的预览并发渲染时互相夺取主题。需要固定外观的渲染面（原始 HTML sandbox 自带浅色样式表）显式传入调色板，而不是读取应用主题。

## ADR-031：HTML 使用全局两档安全策略，不执行文档脚本

**状态**：已接受（2026-08-13）

设置页提供应用级“扩展 HTML 控件”开关，默认关闭。关闭时，原始 HTML 与 Markdown 一起经过严格白名单清洗，允许的文本、链接、图片、表格和 `details/summary` 等安全结构直接显示；预览区不再显示逐文档信任提示。开启后，渲染器使用扩展白名单保留常见表单、媒体和状态控件，并把结果放入独立的无脚本 `sandbox` iframe。该设置只保存在应用配置中，不写回 Markdown。

两档模式都必须移除 `script`、事件处理属性、危险 URL、可外发的表单目标、`iframe/object/embed` 等嵌入内容；sandbox 不授予脚本、表单提交、顶层导航、同源、下载、文件、Node 或 IPC 能力。因此，“扩展”表示提高静态 HTML 控件兼容性，不表示信任或执行任意网页代码。HTML 导出使用同一档清洗策略。

## ADR-030：Live 复杂区块采用区块级源码编辑，不反序列化渲染 DOM

**状态**：已接受（2026-08-13）

数学、Mermaid、围栏代码、表格、嵌套列表和引用在 Live 中显示共享管线生成的真实结果。普通围栏代码块常驻显示可直接编辑的代码面，只修改围栏内部并保留围栏、语言标记和换行；数学与 Mermaid 在区块被鼠标或键盘选中后，于渲染结果上方展开对应源码。失焦或 `Ctrl/Cmd+Enter` 提交，`Esc` 取消；界面不提供“编辑此区块”或“完整源码”按钮，全文源码通过顶部 Source 模式进入。应用修改后只替换稳定的 `[startOffset, endOffset)`，按原区块恢复 CRLF/混合换行序列，并建立一条统一 source transaction，因此可撤销/重做。渲染后的 KaTeX、SVG、HTML 或 Tiptap DOM 永远不会被反向序列化为 Markdown，避免格式、空白、围栏、缩进和扩展语法被静默重写。

连续和嵌套的引用、无序列表、有序列表也按完整区块进入这条投影与编辑路径，避免逐行节点残留 `>`、`*` 或数字标记并丢失嵌套结构。

## ADR-029：Live 复杂区块采用视觉透明的只读真实投影

**状态**：已接受（2026-08-12）

Live 中的数学公式、Mermaid、围栏代码块和复杂表格复用与 Split 相同的安全 Markdown、KaTeX、代码高亮和 Mermaid 渲染管线，并在视觉上直接显示实际内容，不绘制“复杂内容”标题、说明、边框或背景。投影在 Tiptap 内部仍是原子节点，用于保存稳定源范围；围栏代码的局部代码面常驻可编辑，数学与 Mermaid 选中后显示位于结果上方的源码面，所有修改仍以 source transaction 提交。Front Matter 不渲染为正文，继续显示元信息；原始 HTML 仅在当前文档版本被明确信任后进入无脚本 sandbox。该方案让 Live 阅读效果接近 Split，同时保持 `sourceText` 为唯一持久化真相，避免 Tiptap 重新序列化复杂 Markdown。

这些决策来自 2026-08-10 的规划确认。改变其中任一项时，应先更新本文件，并同步修改项目规划、架构或验收文档。

| ID | 决策 | 理由 | 状态 |
|---|---|---|---|
| ADR-001 | 以 Windows 为 2.0 主目标，Android 后置验证 | 8–12 周时间盒内降低跨平台风险 | 已确认 |
| ADR-002 | Electron Forge + Vite + TypeScript | 沿用成熟打包模型，避免旧 Webpack 单体 | 已确认 |
| ADR-003 | React UI，纯 TypeScript core | UI 与文档核心解耦，利于 Android 后续复用 | 已确认 |
| ADR-004 | CodeMirror 6 + Tiptap + 独立 HTML renderer | 同时覆盖源码、内联和双栏模式 | 已确认 |
| ADR-005 | `sourceText` 是唯一持久化真相 | 防止 AST/DOM 重新序列化破坏用户 Markdown | 已确认 |
| ADR-006 | Unified/remark 显式插件管线 | 支持 CommonMark/GFM/Front Matter/数学和未来扩展 | 已确认 |
| ADR-007 | 复杂块不进入 Tiptap 可编辑序列化，并回退源码 | 保持源文保真，控制内联编辑风险；显示方式由 ADR-029 扩展为视觉透明的只读真实投影 | 已由 ADR-029 扩展 |
| ADR-008 | 默认本地优先、无账号云服务 | 隐私和可靠性优先；AI 以后可选联网 | 已确认 |
| ADR-009 | AGPL + NOTICE + 依赖许可证检查 | 确保开源分发和第三方依赖可追溯 | 已确认 |
| ADR-010 | 快照独立于原文件保存，显式保存默认保护原文件 | 防止崩溃、误覆盖和异步保存竞态 | 已确认 |
| ADR-011 | 严格 CSP、HTML 清洗、窄 IPC、无 Node renderer | 修复旧项目的 XSS 和任意文件能力风险 | 已确认 |
| ADR-012 | GitHub Release 用户确认式更新 | 2.0 尚无 Windows 商业签名，避免静默替换风险 | 已由 ADR-036 扩展 |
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
| ADR-029 | Live 复杂区块采用无卡片外壳的真实投影，编辑仍基于精确源码范围 | 让 Live 视觉接近 Split，同时避免 Tiptap 重排或丢失复杂 Markdown | 已由 ADR-030 扩展 |
| ADR-030 | Live 围栏代码常驻直接编辑内部代码；数学/Mermaid 选中后在结果上方编辑源码；不显示区块操作按钮 | 不强迫用户离开 Live，同时禁止从渲染 DOM 反序列化导致源文损坏 | 已实现 |
| ADR-032 | 主题变化时按记录的调色板重新生成 Mermaid SVG，并串行化全部图表渲染 | Mermaid 把配色写进 SVG，无法靠 CSS 跟随主题；串行化避免固定浅色 sandbox 与跟随主题的预览争抢全局配置 | 已实现 |
| ADR-033 | 含行内公式的段落在 Live 中按整段真实投影显示，判定复刻渲染管线的 `$` 记号规则 | 行内公式没有内联 mark，按段落处理会显示字面 `$...$`；共用记号规则可保证 Live 与 Split 判定一致，货币和转义仍可直接编辑 | 已实现 |
| ADR-034 | Windows 安装器改用 Inno Setup，安装范围由用户选择，文件关联由 `[Registry] Root: HKA` 写入，卸载保留 `%APPDATA%\SoraWriter` | 单一安装器同时支持 per-user 与 per-machine 且不强制 UAC；关联随安装范围落到正确的注册表根，卸载只回收自己的项，用户快照与设置不被删除 | 已实现 |
| ADR-035 | push 到 `main` 后按 `package.json` 版本与远端 tag 比对自动构建并发布 Release，安装器资产名不含空格 | 版本号即发布信号，重复推送幂等；GitHub 会重写含特殊字符的资产名，去掉空格才能让自动更新识别官方安装器 | 已实现 |

## 尚未决定但不阻塞 2.0

- Android 完整编辑器外壳和发布渠道（当前技术验证使用原生 WebView + Storage Access Framework）。
- AI 的具体 Provider 和本地模型支持。
- 完整工作区、标签页和 SQLite 索引。
- Windows 商业签名、商店发布、静默更新和回滚。
- PDF/Word/图片导出、插件市场、主题市场。
