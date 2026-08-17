# SoraWriter 2.0 验收标准

状态标记：`[x]` 表示已有自动化证据；`[ ]` 表示仍需维护者在目标环境人工确认；`[~]` 表示自动化只覆盖了部分场景，不能替代人工验收。

## 功能场景

- [x] 欢迎页可新建、打开、查看最近文件。
- [x] 系统传入 `.md/.markdown` 时可在已存在窗口中打开。
- [x] 文件关联、命令行路径、单实例复用以及文件管理器双击/拖拽已通过自动化和 Windows 人工验收。
- [x] Source、Live、Split 三种模式可显式切换。
- [x] Source 输入、查找替换、撤销重做、固定快捷键、真实系统剪切/复制/粘贴和中文 IME 组合输入已通过自动化与 Windows 人工验收。
- [x] Live 标题、段落、强调、链接、列表和引用的映射编辑已通过自动化与 Windows 人工验收。
- [x] 数学、Mermaid、围栏代码、复杂表格、嵌套列表和引用在 Live 中以无卡片外壳的投影显示真实结果；连续/嵌套引用和列表不残留源码标记；围栏代码可直接编辑内部代码，数学/Mermaid 选中后在结果上方编辑源码，局部提交可撤销/重做且不显示右上角操作按钮。Front Matter 显示只读元信息，原始 HTML 继续受文档信任与无脚本沙箱约束。
- [x] CommonMark、GFM、Front Matter、KaTeX、Mermaid 和代码高亮通过固定 fixture。
- [x] 大纲支持重复标题，跳转不依赖标题文字唯一性。
- [x] 图片复制到文档旁 `assets/`、相对路径、临时附件迁移和系统文件选择器交互已通过自动化与 Windows 人工验收。
- [x] 附件失败不会提交半完成 source transaction。
- [x] Ctrl/Cmd+S、另存为和原子写入已有核心/UI 冒烟证据。
- [x] 自动快照默认运行，覆盖式自动保存默认关闭。
- [x] 启动时可预览、恢复为新文档或丢弃快照。
- [x] 外部修改在干净文档中可重载，在脏文档中进入冲突流程。
- [x] 冲突流程支持重载、另存为和只读差异视图。
- [x] 可导出安全 HTML。
- [x] 系统/浅色/深色主题、简体中文/英文界面、中文 IME 和无障碍对比度已通过 Windows 人工验收。

## 安全场景

- [x] Renderer 无 Node 权限，`contextIsolation` 开启，`nodeIntegration` 关闭。
- [x] Preload 只暴露类型化窄接口。
- [x] `javascript:`, `data:`, 任意文件协议和未允许外链被拦截。
- [x] 恶意 HTML、图片事件处理器和脚本 fixture 不会触达文件 IPC。
- [x] 原始 HTML 默认关闭；开启后进入受限 sandbox iframe。
- [x] 日志和诊断导出不包含文档全文、API Key、Token、Header 或敏感路径。

## 数据可靠性场景

- [x] 保存中切换文档不会污染另一文档状态。
- [x] 写入失败不会破坏原文件。
- [x] 非法 UTF-8 字节和无法无损编码的 Unicode 输入会被拒绝，不会静默替换 sourceText。
- [x] 快照写入、发现、预览、恢复和丢弃已通过自动化与 Windows 人工验收；空字符串但仍为未保存状态的文档也会落盘恢复快照，真实 OS 级强杀后的恢复流程已人工确认。
- [x] 恢复、外部重载和另存为会建立清晰的撤销历史边界。
- [x] 路径、mtime/inode 和内容哈希不会把同名文件混为一谈。

## 性能场景

- [x] 1 MB/约 10 万行 Markdown 可打开、切换和持续输入。
- [x] 解析、目录、HTML、Mermaid 更新不会阻塞输入主路径。
- [x] 大文档可以延迟或手动刷新高成本预览，源码模式始终可用。

## 发布与工程场景

- [x] 类型检查、lint、core 单测、安全清洗测试全部通过。
- [x] 关键 Electron UI 冒烟测试通过。
- [x] Windows 安装包和便携包可重复构建。
- [x] GitHub Release 更新检查需要用户确认，不静默替换未签名程序。
- [x] 启动时按设置自动检测一次更新，发现新版本时复用现有横幅提醒；无更新或检测失败时静默，不打断用户；设置可关闭该自动检测，关闭后仍可通过菜单手动检查。
- [x] AGPL、LICENSE、NOTICE 和第三方许可证清单齐全。

## 自动化与人工验证记录（2026-08-11）

- `npm run typecheck`、`npm run lint`、`npm test`（69 项）和 `npm run check:licenses` 通过。
- 性能自动化验证确认 1 MB / 约 10 万行文档进入 deferred 预览策略，避免持续输入时同步执行重渲染；10,000 行代表性文档的实时渲染在 5 秒预算内完成。
- `npm run smoke:electron` 在真实 Electron 主进程中验证标题/品牌、欢迎页、大纲、重启后最近文件打开与 Renderer 授权、恢复列表/只读预览/恢复/丢弃、空源码未保存文档的快照落盘、UTF-8 BOM/CRLF 编辑后仍保持 BOM 和换行样式、固定命令工具栏和快捷键、真实系统剪切/复制/粘贴（含原生剪贴板位图）、组合输入期间快捷键保护、通过原生帮助菜单触发更新检查并显示可校验安装器、Source → Live → Source → Split、Live 源范围映射编辑、Front Matter/数学/Mermaid/表格真实投影、围栏代码直接编辑与高亮、数学/Mermaid 源码位于结果上方、复杂区块无操作按钮、原始 HTML 安全边界、中文/英文切换、当前语言下的关闭保存/放弃提示、CodeMirror 查找/替换、外部冲突差异流程、图片拖放与绝对 Windows 图片路径的受控预览、真实主进程图片复制到 `assets/`、HTML 导出安全结果、非法 UTF-8 拒绝且保留当前文档、1 MB/10 万行文档的延迟预览保护，以及临时 fixture 的单实例打开、源码编辑和 Ctrl+S 写回。
- `npm run smoke:recovery` 通过两阶段 Electron 进程测试：第一阶段在编辑后等待原子快照并以非正常退出结束，第二阶段精确比对磁盘快照、恢复预览和恢复后的源码（包含换行与顺序），并确认快照包含光标偏移和滚动位置。
- `npm run package`、`npm run make`、`npm run make:installer` 通过，生成 Windows Inno Setup 安装器和 ZIP 便携包。
- `npm run smoke:packaged` 直接运行打包后的 `SoraWriter.exe`，验证命令行传入 Markdown、最近文件写入和第二实例复用。
- `npm run smoke:installer` 历史上已在无既有 SoraWriter 安装的 Windows 用户环境中静默安装并卸载安装包，同时检查 `.md/.markdown` 文件关联注册；当前环境中的脚本仍按保护逻辑跳过覆盖，维护者已完成人工安装/卸载与文件关联验收。
- `npm run verify:release-artifacts` 从 `package.json` 动态解析版本，检查安装器、便携包和打包 EXE 存在且输出大小与 SHA-256，避免版本升级后冒烟脚本继续使用旧文件名。
- `npm run validate:android-core` 通过，确认 `src/core` 不依赖 React、Electron、Node 文件系统/进程模块或浏览器 DOM，并通过 core 离线单测。
- `npm run validate:android-shell` 通过，构建 Android 本地 WebView Source/Preview、SAF 文件桥和私有快照，运行 Android Lint 并生成 debug APK；真实设备生命周期不作为 Windows 2.0 发布门槛。
- Electron 冒烟覆盖原始 HTML 默认信任提示，以及明确开启后生成 `sandbox` iframe 的路径。
- Renderer CSP 已收紧为 `connect-src 'none'`；浅色/深色主题的强调色、辅助文字和活动模式按钮通过 WCAG AA 对比度回归测试。
- `settings.json` schema v5 持久化语言选择和桌面窗口状态，默认简体中文并提供 English 备用消息目录；更新器只接受官方 GitHub Release 安装器资产和 SHA-256 digest。
- Windows 维护者人工验收已通过：安装/卸载、`.md/.markdown` 文件关联、文件管理器双击/拖拽、保存后重启打开、图片复制/粘贴/拖放、Source/Live/Split、复杂块源码回退、恢复、冲突、中文 IME、主题、键盘操作和无障碍对比度。
- Android 真实设备验证按当前发布范围延期；共享 core、WebView 外壳、SAF 窄桥、私有快照和 debug APK 自动验证通过，不作为 Windows 2.0 发布阻塞。

## Inno Setup 安装器与自动发布验证记录（2026-08-16）

自动验证：

- `npm run typecheck`、`npm run lint`、`npm test`（93 项）通过；`npm run licenses:write` 已随 `@electron-forge/maker-squirrel` 移除重新生成第三方许可证清单。
- `npm run package` → `npm run make` → `npm run make:installer` → `npm run verify:release-artifacts` 通过，产出 `out/make/inno/x64/SoraWriter-2.0.0-Setup.exe`、ZIP 便携包和打包 EXE，并输出各自大小与 SHA-256。
- `npm run smoke:packaged` 通过（命令行打开、最近文件持久化、单实例复用）。
- `npm run smoke:electron`、`npm run smoke:rendering`、`npm run smoke:settings` 通过；Electron 冒烟中更新检查使用的资产名已同步为 `SoraWriter-<version>-Setup.exe`。
- `npm run smoke:installer` 在当前环境按保护逻辑拒绝运行：`%LOCALAPPDATA%\SoraWriter` 下仍存在旧 Squirrel 安装。脚本会同时拒绝已有 Inno 安装、已有卸载注册项和遗留 Squirrel 安装，避免在他人安装状态上做断言。

待人工复核（需要干净的 Windows 桌面环境）：

- 双击安装器出现"当前用户 / 所有用户"范围选择，两种范围各自安装到 `%LOCALAPPDATA%\Programs\SoraWriter` 与 `Program Files\SoraWriter`。
- 升级安装复用首次选择的范围，不重复询问，也不在"应用和功能"中留下重复条目。
- `.md`/`.markdown` 显示 SoraWriter 图标且双击可打开；已有其他默认程序时不被抢占。
- 卸载后 `%APPDATA%\SoraWriter`（恢复快照、设置、最近文件）仍保留。
- 应用内"检查更新"能识别 Release 中的 `SoraWriter-<version>-Setup.exe` 资产及其 `digest`。
- `.github/workflows/release.yml` 的版本门禁需要一次真实推送验证：tag 不存在时完整构建并发布，tag 已存在时跳过全部后续步骤。

## 启动时自动检测更新验证记录（2026-08-17）

- `npm run typecheck`、`npm run lint`、`npm test`（94 项，含 settings.json schema v7 与 `checkUpdatesOnStartup` 持久化/迁移断言）通过。
- `npm run package` 后 `npm run smoke:electron` 通过：默认设置（`checkUpdatesOnStartup: true`）下窗口加载后无需任何手动操作即出现 `.update-banner` 与安装按钮；既有的菜单“检查更新”手动路径断言保持通过。
- `npm run smoke:settings` 通过：设置面板新增“更新”分区的开关可切换、保存后持久化到 `settings.json`、重新加载后对话框正确回显、取消不落盘。
- `npm run smoke:rendering` 通过（`checkUpdatesOnStartup: false` fixture 不影响渲染相关断言）。
- 待人工复核：真机在默认设置下启动，确认 GitHub 上存在更高版本时横幅自动出现；关闭开关后重启确认不再自动出现，但菜单“检查更新”仍可用且行为不变。

## 当前实现状态（2026-08-11）

已落地的可验证底座包括：Source/Live/Split 三模式、统一 source transaction、恢复快照、外部冲突、未保存附件临时迁移、安全 HTML、HTML 导出、主题、脱敏诊断、Release 检查、性能基线与 Windows CI。Live 复杂区块以无卡片外壳的真实投影显示；列表/引用保留嵌套语义，围栏代码可直接编辑内部代码，数学/Mermaid 选中后可在结果上方编辑精确源码范围。Live 源范围映射、复杂渲染、局部编辑撤销/重做、CodeMirror 查找/替换、图片附件和 HTML 导出已纳入 Electron 冒烟。自动化发布门槛已通过；本轮 Live 交互等待 Windows 人工视觉核验，Android 真实设备验证按发布范围延期。

## 明确不作为 2.0 验收项

云同步、账号、协作、完整工作区、PDF/Word/图片导出、AI、Android 完整 Live 模式、命令面板、自定义快捷键、应用商店发布、商业代码签名和静默自动更新。

## 用户回归专项（2026-08-10）

- [x] 重启后从持久化最近文件打开 Markdown；新进程会重新执行路径存在性校验和 Renderer 文件授权。
- [x] 拖放图片、文件型剪贴板图片和无文件路径的系统剪贴板图片均复制到 `assets/` 或未保存文档的私有临时附件目录。
- [x] Windows 绝对图片路径保留在源文本中，并在预览中通过受控内部协议和主进程图片读取接口解析；不允许任意 `file:` URL。
- [x] Live 的 Front Matter 只在文首且有闭合标记时占位；正文水平线、未闭合标记和连续表格不会扩大占位范围。
- [x] 大文档延迟预览等待手动刷新时不显示上一个文档的 HTML。

## 综合渲染回归（2026-08-11）

- [x] 首次打开且不编辑文档时，JavaScript 代码块已有高亮 token 和语言标记，KaTeX 样式已加载。
- [x] 首次打开且不输入空格时，Flowchart、Sequence、Class、State 和 Pie 五类 Mermaid 均替换为 SVG。
- [x] 文档同目录、`assets/`、父目录相对图片和 Windows 绝对路径图片均解析为受控 data URL；相对读取仍只允许白名单图片类型与 10 MB 上限。
- [x] Renderer CSP 允许 HTTP(S) 图片但保持 `connect-src 'none'`，任意 `file:` URL 仍不允许。
- [x] 点击最后一个大纲项只滚动预览容器，根页面与标题栏位置不变。
- [x] Split 中 Source → Preview 与 Preview → Source 的比例滚动均已通过 Electron 冒烟。
- [x] 原始 HTML 默认显示安全过滤提示；显式信任后安全 `details/summary` 保留，脚本和事件属性被移除，结果进入无脚本 sandbox。
- [x] Split 预览任务复选框可点击并只修改对应源码标记，随后可由统一撤销命令恢复。
- [x] KaTeX 指数字号小于基础数学字号，合法三行矩阵产生三行，KaTeX 生成版本与布局 CSS 版本一致。
- [x] 宽图片按预览内容宽度缩放，不引入由图片造成的横向滚动。
- [x] 同一文档更新源码并重新渲染时，预览滚动位置不会因中间帧高度归零而跳回顶部。
- [x] 同一文档更新源码时，图片/Mermaid 增强在离屏完成后一次性提交，预览高度不会出现中间塌缩抖动。
- [x] Split 直接点击处于中部的任务复选框后，Source 与 Preview 的滚动位置保持，不会跳回顶部。
- [x] 含 YAML Front Matter 的文档按首个可渲染块和标题锚点分段同步，Source/Preview 不会因隐藏 Front Matter 逐步错位。

## 图表主题与 Live 行内公式回归（2026-08-15）

- [x] 在 Split 中把主题从浅色切到深色后，已渲染的 Mermaid 图表立即重新生成，图表内部文字颜色随主题变化，不需要重启或切换模式。
- [x] 再切回浅色时图表颜色回到浅色调色板。
- [x] Live 中含行内公式的段落显示真实 KaTeX 结果，不显示 `$...$` 字面源码。
- [x] 货币金额（`$5`）、`\$` 转义和行内代码中的 `$` 在 Live 中仍是可直接编辑的普通段落。
- [x] `hasInlineMath` 的判定与 Markdown 渲染管线在正例和反例上逐条一致。
- [x] Live 中的 5 个 Mermaid 投影在主题切换后全部重新生成，图表内部文字颜色随主题变化。
- [ ] 使用 `test/MarkdownTest.md` 在干净 Windows 桌面人工复核图表主题切换与 Live 行内公式外观。

## 窗口状态回归（2026-08-11）

- [x] 首次启动且没有已保存窗口状态时，主窗口按主屏工作区约 70% 的宽高居中显示。
- [x] 用户移动、缩放或最大化窗口后，普通边界和最大化状态写入 settings schema v5，并在下次启动恢复。
- [x] 已保存显示器不存在、窗口完全离屏或工作区尺寸变化时，窗口会校正到可见区域或回退主屏默认布局。
