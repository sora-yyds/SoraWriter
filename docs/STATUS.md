# SoraWriter 2.0 当前状态

更新时间：2026-08-17

阶段：M6 发布候选完成，Source/Live/Split、可靠性能力和 Windows 2.0 发布产物已确认；发布通道已切换为 Inno Setup 安装器 + GitHub Actions 自动发布；新增启动时自动更新检测

## 2026-08-17 启动时自动检测更新

- 新增设置项 `checkUpdatesOnStartup`（schema v6→v7），默认开启，可在设置面板“更新”分区关闭；旧数据缺失该字段时迁移为开启，仅显式 `false` 才关闭。
- 启动加载设置后，若该项为真则静默调用一次现有的 `updates:check`；发现新版本复用现有 `.update-banner` 横幅展示，无更新或请求失败时不打断用户、不报错。菜单“检查更新”手动路径行为不变，无更新或失败时仍提示 `error.noStableUpdate`。
- 安装流程未改动，仍需经过 `updates:install` 的现有确认对话框；决策记录见 `docs/DECISIONS.md` ADR-036。
- 已通过：`npm run typecheck`、`npm run lint`、`npm test`（94 项）、`npm run package`、`npm run smoke:electron`（含新增启动自动横幅断言）、`npm run smoke:settings`（含新开关持久化断言）、`npm run smoke:rendering`。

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
- 建立 Tiptap Live 编辑器：标题/普通段落通过源范围映射修改；复杂块使用无卡片外壳的真实投影与精确范围局部编辑。
- 建立固定应用菜单和命令注册表：原生中文菜单、工具栏和 Ctrl/Cmd+N/O/S/Shift+S 共用 `src/ui/commands.ts`，并提供显式“另存为”入口。
- 按设计交接原型重构 Windows 桌面壳层：自定义可拖动标题栏、Logo、文件/编辑/帮助菜单、分组工具栏、Source/Live/Split 切换、设置对话框和双区状态栏；窗口最小化/最大化/关闭使用窄 IPC，打包图标使用 `assets/favicon.ico`。
- 统一替换桌面设置页和状态栏的原生下拉框：`SelectDropdown` 提供主题化 portal listbox、选中/悬停/焦点/禁用/滚动条样式、方向键/Home/End/Enter/Space/Escape/Tab 行为、外部点击关闭和自动上下定位；原生 select 仅保留不可见兼容桥。
- 设置对话框的主题、语言、默认模式、自动保存、快照间隔/数量/保留天数已接入真实配置：保存时一次原子提交全部草稿值，保存中禁止重复提交，失败时保留窗口并提示；`smoke:settings` 验证控件显示、修改、持久化、重载生效和取消不落盘。
- 建立 HTML 导出、系统/浅色/深色主题持久化和 GitHub Release 版本检查。
- 建立消息目录和语言设置：简体中文默认、English 备用，语言选择和桌面窗口状态持久化到 schema v5 settings。
- 建立本机诊断日志、Renderer 错误入口和敏感信息脱敏导出。
- 建立使用指南、固定快捷键、已知限制和带自动/人工证据状态的验收清单。
- 建立 Vitest core、文件服务测试。
- 已通过：
  - `npm run typecheck`
  - `npm run lint`
  - `npm test`（84 项）
  - `npm run package`
  - `npm run check:licenses`
  - `npm run validate:android-shell`（Android WebView 资源、Lint 和 debug APK）
  - `npm run smoke:electron`（真实 Electron 主进程，Source/Live/Split、欢迎页和大纲）
  - `npm run smoke:settings`（设置控件交互、JSON 持久化、重载生效和取消语义）
  - `npm run smoke:recovery`（两阶段 Electron 非正常退出、快照精确文本/光标/滚动上下文、预览和恢复）
  - `npm run smoke:packaged`（打包 EXE、命令行打开、最近文件持久化和第二实例复用）
  - `npm run verify:release-artifacts`（动态解析版本并校验安装器、便携包和打包 EXE 的大小与 SHA-256）
  - `npm run make`（ZIP 便携包）
  - `npm run make:installer`（Inno Setup 安装器）

## 当前未完成

- 本轮预览刷新滚动保持与窗口状态恢复已通过自动化，等待维护者完成 Windows 视觉/交互核验。
- Android 真实设备生命周期和 APK 外壳交互验证（按当前发布范围延期；最小 WebView 外壳、SAF 文件桥、私有快照和 debug APK 构建已通过自动化）
- 后续迭代：完整 Live schema、移动端体验、AI Provider 和工作区能力

## 最近解除的阻塞

- 2026-08-10：发布版和开发版启动错误已定位为 Vite 主进程 CommonJS 产物被 `package.json` 的 `type: module` 按 ESM 加载，导致 `require is not defined`。移除根包的 `type: module` 后，发布版在全新用户数据目录下已正常创建主窗口、GPU、Utility 和 Renderer 进程；`npm run smoke:electron` 已复核三模式切换和关键壳层元素。

## Latest implementation notes

- M5 追加：依赖许可证检查已接入 `npm run package` 的 prepackage 阶段，并生成 `docs/THIRD_PARTY_LICENSES.md`。
- M5 追加：大文档按 1 MB / 10 万行基线进入延迟预览策略，支持取消过期渲染任务和手动刷新；Source 模式始终可用。
- M5 追加：Electron 关闭流程通过主进程状态和 Renderer 确认握手，覆盖保存、放弃和取消分支。
- M5 追加：Live 模式支持安全映射的粗体、斜体、删除线、行内代码和 HTTP(S)/mailto/相对路径链接。
- 历史实现曾把简单列表项和单行引用逐行映射；该方案会丢失嵌套语义，已由 2026-08-13 的完整区块投影和 Live 局部源码编辑取代。
- M5 追加：Windows CI 已覆盖类型检查、Lint、单测、许可证检查和打包冒烟。
- M5 追加：拖拽 Markdown 打开通过 preload 窄接口授权；外部冲突提供重新加载、另存为和只读差异视图。
- M5 追加：Windows 安装器与 ZIP 便携包已能由 `npm run make` 生成（当时使用 Forge Squirrel maker；2026-08-16 起安装器改由 `npm run make:installer` 用 Inno Setup 构建）。
- Android 阶段：已选定原生 WebView + Storage Access Framework 技术验证外壳，复用共享 core，`npm run validate:android-shell` 覆盖离线资源构建、Android Lint、debug APK 编译和页面隐藏/原生 `onPause` 时的立即恢复快照兜底；真实设备交互仍待执行，见 [`docs/ANDROID_VALIDATION.md`](ANDROID_VALIDATION.md)。
- M5 收尾补强：未保存文档插入图片时写入应用私有临时附件目录，首次保存前以校验后原子迁移到文档旁 `assets/`；恢复草稿沿用临时文档身份，避免附件引用失效。
- M5 曾使用 Live 占位卡片和 Source 跳转；该交互已由 2026-08-13 的无卡片真实投影取代，随后又移除区块右上角按钮：围栏代码常驻可直接编辑，数学/Mermaid 选中后在结果上方展开源码。
- 发布修复：Electron Forge 的 Vite 主进程/Preload 产物保持 CommonJS，与根包模块解析保持一致，避免 Windows 启动时出现 `require is not defined`。
- 发布候选验证：2026-08-11 已重新通过类型检查、Lint、69 项 Vitest、许可证检查、`npm run validate:android-shell`、`npm run smoke:electron`、`npm run smoke:recovery`、`npm run package`、`npm run smoke:packaged`、`npm run verify:release-artifacts` 和 `npm run make`；Windows 维护者人工验收已确认安装/卸载、文件关联、文件管理器交互、图片流程、三模式、恢复/冲突、中文 IME、主题和无障碍。正式 2.0.0 产物已重新生成并校验，大小与 SHA-256 见 [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md)。Android 真实设备验证延期，不阻塞 Windows 2.0。
- 性能验证：1 MB / 10 万行基线会自动进入 deferred 预览策略，避免输入时阻塞；10,000 行代表性文档的实时 Markdown 渲染仍在 5 秒烟测预算内。
- UI 冒烟：`scripts/electron-smoke.cjs` 在真实 Electron 窗口中验证品牌、欢迎页、大纲、恢复列表/只读预览/恢复/丢弃、空源码未保存文档的快照落盘、UTF-8 BOM/CRLF 编辑后仍保持 BOM 和换行样式、固定命令工具栏/快捷键、真实系统剪切/复制/粘贴、组合输入期间快捷键保护、原生菜单触发更新检查并显示可校验安装器、Source → Live → Source → Split、Live 源范围映射编辑、复杂块真实投影、围栏代码直接编辑和高亮、数学/Mermaid 源码在结果上方、区块无操作按钮、原始 HTML 安全回退、中文/英文切换、当前语言下关闭保存/放弃提示、CodeMirror 查找/替换、1 MB/10 万行文档延迟预览保护、主进程图片复制到 `assets/`、HTML 导出安全结果、非法 UTF-8 拒绝并保留当前文档、外部冲突差异流程，以及临时 fixture 的源码编辑和 Ctrl+S 写回；`scripts/packaged-smoke.cjs` 直接验证打包 EXE 的命令行打开、最近文件持久化和单实例复用；`scripts/installer-smoke.cjs` 负责安装包的静默安装/卸载与文件关联自动检查。
- 可靠性冒烟：`scripts/recovery-crash-smoke.cjs` 以独立 Electron 子进程写入编辑后的原子恢复快照，再以非正常退出结束；第二个进程精确校验快照 JSON、光标偏移、滚动位置、恢复预览和恢复后的源码，确认文本顺序与换行保持不变。
- 无损文本保护：文件服务使用 fatal UTF-8 解码，并在写入前拒绝无法无损编码的 Unicode，避免非法字节或替换字符污染 Markdown 真相。
- Android 无损保护：移动 Web 层和原生 Storage Access Framework 写入层都使用严格 UTF-8 校验，拒绝未配对代理字符，避免文档提供器收到静默替换后的文本。
- 安全预览：显式信任原始 HTML 后，应用先完成清洗、附件解析和 Mermaid 派生，再放入无脚本 `sandbox` iframe；默认仍使用主渲染区的严格清洗 HTML。
- 外链安全：Electron 主窗口导航、重定向、新窗口和 webview 均经过白名单拦截；仅 `http/https/mailto` 交给系统外部打开，其他协议被阻止。
- 可靠性修复：已保存文档的文件路径身份不再被误传给临时附件迁移接口；只有未保存文档首次保存时才迁移临时 `assets/`，避免已保存文档 Ctrl+S 失败。
- 身份修复：文档首次保存后 `documentId` 与 `filePath` 统一，未保存文档才保留 UUID 身份。
- Android 验证：`npm run validate:android-core` 自动检查 core 的平台依赖边界并运行 core 离线单测；`npm run validate:android-shell` 构建本地 WebView Source/Preview、SAF 窄桥、私有原子快照和 debug APK，并通过 Android Lint；真实设备仍需验证文件选择器、进程回收、旋转、返回键和中文输入法。
- 安全追加：原始 HTML 默认关闭；用户只能对已保存且未修改的文档版本显式信任，信任键由路径和内容哈希组成，编辑后自动失效。
- 可靠性追加：自动覆盖保存默认关闭；用户开启后仅对已有路径文档执行 1 秒防抖原子写入，外部冲突仍禁止覆盖原文件。
- 可靠性追加：恢复快照支持 0.5–10 秒防抖、每文档 1–50 份和 1–90 天保留策略，界面提供常用周期/份数选择。
- 诊断追加：结构化本机日志按 1 MB、最多 5 份轮转，导出覆盖当前与轮转日志并再次脱敏。
- 可靠性追加：设置 JSON 的读改写操作按 userData 路径串行化，避免语言/模式等快速连续变更在 Windows 上竞争原子 rename。
- 发布候选人工清单见 [`docs/RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md)。更新器已实现官方 Release 资产识别、SHA-256 校验、显式确认和安装器接管；没有可验证 digest 时仅提供 Release 详情入口。
- 可靠性追加：关闭请求通过最新 controller ref 读取当前语言和状态，Electron 冒烟覆盖 English 下的保存/放弃提示；大型文档在延迟预览期间清除旧文档 HTML，避免显示与当前 sourceText 不一致的陈旧预览。
- Live 追加：原始 HTML 行/块在内联模式中显示“原始 HTML”占位卡片，保留源范围并提供编辑源码入口；HTML 自动链接不会被误判为原始 HTML。
- 可靠性追加：恢复快照不再把空 `sourceText` 误判为无需恢复；已保存文档被清空后，只要仍是未保存状态就会写入包含空字符串、文档身份和版本指纹的快照。
- 发布工程追加：安装器冒烟和产物校验统一从 `package.json` 读取产品名/版本，不再硬编码开发版本；`npm run verify:release-artifacts` 输出可直接用于 Release 说明的正式 2.0.0 产物大小与 SHA-256，并已通过重新生成的 Windows 产物校验。
- 无损编辑追加：SourceEditor 将 CodeMirror 的规范化偏移映射回原始 Markdown 偏移，并在编辑、滚动和源码定位时保持该映射；编辑后恢复原有 CRLF/混合换行序列。core 单测和 Electron 冒烟覆盖 BOM、CRLF 与编辑后保存。
- 大纲稳定性追加：标题 ID 不再绑定标题文本的结束偏移；仅修改标题文本长度时保留起始范围/层级/AST 顺序身份，同时继续更新独立源范围。
- 冲突检测追加：文件监视通过 core 的统一指纹比较同时检查内容哈希、mtime 和 inode；任何可用信号变化都会进入重载或脏文档冲突流程。
- 设置回归追加：设置保存改为单次原子提交，主题/语言/默认模式/自动保存/快照策略在重启后保持；设置冒烟覆盖保存失败提示所需的保留窗口语义，当前 Windows 打包与产物校验已按本轮代码重新生成。

## 2026-08-16 Inno Setup 安装器与自动发布工作流

- Squirrel 完全移除：`@electron-forge/maker-squirrel` devDependency、Forge maker、主进程的 `--squirrel-*` 生命周期分支和 `src/platform/file-associations.ts` 模块一并删除；启动路径恢复为直接获取单实例锁。第三方许可证清单已随依赖移除重新生成。
- 安装器改由 `installer/windows/SoraWriter.iss` 定义，`npm run make:installer`（`scripts/build-installer.cjs`）定位 `ISCC.exe` 并通过 `/DAppVersion`、`/DSourceDir`、`/DOutputDir` 传参，产物路径为 `out/make/inno/x64/SoraWriter-<version>-Setup.exe`。Forge 只保留 ZIP 便携包。
- 安装范围由用户在向导中选择（`PrivilegesRequired=lowest` + `PrivilegesRequiredOverridesAllowed=dialog`），升级复用首次选择；文件关联移到 `[Registry] Root: HKA`，扩展名默认值仅在无其他默认程序时写入，卸载不删除 `%APPDATA%\SoraWriter`。详见 ADR-034。
- 简体中文向导语言使用仓库内置的 `installer/windows/Languages/ChineseSimplified.isl`：该官方翻译尚未随已发布的 Inno Setup 6.7.x 分发，引用 `compiler:` 路径会导致本地与 CI 编译失败。
- 新增 `.github/workflows/release.yml`：push 到 `main` 时比对 `package.json` 版本与远端 tag，tag 不存在才执行检查、构建两个产物、把 SHA-256 写入 job summary 并 `gh release create`。同一版本重复推送幂等；GUI 冒烟仍由维护者本地执行。详见 ADR-035。
- 安装器资产名改为不含空格的 `SoraWriter-<version>-Setup.exe`，同步修正 `src/platform/updater.ts` 的期望名。此前 GitHub 会把含空格的资产名重写为 `SoraWriter-1.1.0.Setup.exe`，导致应用内更新检查始终识别不到官方安装器。
- `scripts/installer-smoke.cjs` 按 Inno 形状重写：静默安装参数、`%LOCALAPPDATA%\Programs\SoraWriter` 安装目录、从 `{AppId}_is1` 卸载键读取 `UninstallString`；除已有 Inno 安装与卸载注册项外，也会拒绝在遗留 Squirrel 安装存在时运行。
- Live 冒烟修正：脚注定义的独立投影此前渲染为空（remark 会丢弃无引用的定义），现在按标签合成引用再渲染并剥离该引用段落；反斜杠转义所在段落（如 `\*literal asterisk*`）改为整段真实投影，避免 Live 显示斜体而 Split 显示字面文本。

## 2026-08-15 图表主题切换与 Live 行内公式修复

- Mermaid 主题回归：图表 SVG 会记录生成时使用的 `light`/`dark` 调色板；渲染层监听 `data-theme` 与 `prefers-color-scheme`，主题变化时对调色板不匹配的图表原地重新生成 SVG。此前已渲染的图表内部文字会保留旧主题颜色，必须重启应用或切换模式才恢复，现在 Split 和 Live 都会立即跟随。
- `mermaid.initialize` 是模块级全局配置，因此所有图表渲染改为串行队列，避免浅色 HTML sandbox 与深色预览并发渲染时互相夺取主题。原始 HTML sandbox 自带固定浅色样式表，显式固定使用浅色图表调色板。
- Live 行内公式回归：含 `$...$` 的段落改为整段真实投影，显示与 Split 相同的 KaTeX 结果，点击后编辑该段精确源范围。新增 `src/core/inline-math.ts`，按 `micromark-extension-math` 的记号规则判定行内公式（`$` 序列长度必须配对、未闭合不成立、`\$` 转义和行内代码中的 `$` 不成立），并用单测断言其判定与渲染管线逐例一致，因此货币金额和转义仍是可直接编辑的普通段落。
- 冒烟追加：`smoke:rendering` 通过状态栏主题选择器切换浅色/深色，断言 5 个图表全部重新生成且标签颜色改变；同时把任务复选框断言收窄到 GFM 任务项，避免清洗器生成的禁用 `<input>` 参与判定，并让设置对话框流程按 React 提交分步等待。`smoke:electron` 的原始 HTML 用例改为按 ADR-031 的应用级开关验证默认内联安全渲染与开启后的无脚本 sandbox。

## 下一步

本轮预览滚动、渲染抖动和 Split 锚点同步回归的自动化已完成，等待维护者进行 Windows 人工核验；Android 真实设备验证按当前发布范围延期，后续再继续移动端技术验证。

## 2026-08-13 Live 复杂区块透明投影

- Live 中可安全渲染的数学公式、Mermaid、围栏代码和复杂表格不再显示蓝色占位卡片、类型标题或状态说明，视觉上直接使用与 Split 相同的实际渲染内容。
- 连续/嵌套引用、无序列表和有序列表改为完整区块投影，不再逐行渲染或通过 CSS 伪元素重画 `>`、`*`、数字标记，因此保留真实 `<blockquote>/<ul>/<ol>` 结构。
- Tiptap 内部仍保留原子节点和精确源范围，不将复杂 Markdown 交给内联序列化。围栏代码常驻显示只编辑内部代码的高亮编辑面；数学与 Mermaid 选中后在真实结果上方展开源码。界面不显示右上角编辑按钮，应用后只替换该源范围并进入统一撤销历史。
- Live 区块源码文本框提交时按原区块恢复 CRLF 或混合换行序列，避免浏览器 textarea 的 LF 规范化改变 Windows 文档的持久化字节结构。
- Front Matter、未信任原始 HTML和渲染失败状态继续保留必要的元信息或安全提示。Electron 冒烟新增无边框、透明背景、无内边距、隐藏说明、操作焦点可见性和真实复杂渲染断言。

## 2026-08-12 表格布局与 Live 复杂区块渲染

- GFM 表格不再把 `<table>` 本身改成 `display:block`；统一 AST 管线为表格增加 `.markdown-table-scroll` 外层，表格保持原生 `display:table`、最小宽度铺满预览区，只有超宽内容由外层横向滚动。Electron 几何冒烟验证容器 628px、表格 626px、最右单元格与边框相差 1px。
- Live 的数学公式、Mermaid、围栏代码和复杂表格改为只读真实渲染投影，复用 Split 的安全 Markdown、KaTeX、高亮、Mermaid 和本地附件增强流程；Front Matter 以只读元信息卡片显示。投影最初使用卡片外壳，已于 2026-08-13 改为直接显示实际内容。
- 复杂区块仍保留精确源范围，不进入 Tiptap 的序列化路径；围栏代码可直接编辑内部代码，数学/Mermaid 选中后编辑源码。原始 HTML 默认不渲染，只有当前文档版本明确信任后才进入无脚本 sandbox。
- 回归覆盖 core 表格包装、CSS table formatting context、Live 四类真实渲染与 Front Matter 卡片，以及真实 Electron 表格宽度几何。

## 2026-08-11 用户回归与人工验收

- 最近文件打开会在新进程中重新校验并授权持久化路径，避免 Renderer 因授权集合为空而无法读取已保存文档。
- 图片拖放、文件型剪贴板粘贴和 Windows 原生剪贴板位图粘贴统一复制到文档旁的 `assets/`；未保存文档继续写入私有临时目录，复制过程使用图片白名单、10 MB 上限、临时文件和原子移动。
- Windows 绝对图片路径在 Markdown 管线中编码为受控内部协议，预览时由主进程授权读取，Markdown 源文档保持不变；不再把盘符路径交给安全清洗器后直接丢失 `src`。
- Live 解析仅在文首且有闭合标记时识别 Front Matter；正文水平线、未闭合标记和连续表格不会吞掉后续段落，复杂块仍按规划显示占位并可回到 Source。
- 大文档延迟预览在等待手动刷新期间隐藏旧文档 HTML，避免显示与当前 sourceText 不一致的陈旧预览。
- 本轮安装器脚本按保护逻辑检测到当前用户已有 `SoraWriter` 安装而未覆盖；维护者已完成人工安装/卸载与文件关联验收，打包版冒烟和产物哈希校验已通过。
- 维护者已确认 Windows 安装/卸载、文件关联、文件管理器双击/拖拽、保存后重启打开、图片复制/粘贴/拖放、Source/Live/Split、复杂块源码回退、恢复、冲突、中文 IME、主题、键盘操作和无障碍对比度均无问题。
- Android 真实设备验证暂不执行，保留自动化 core/WebView/SAF 证据并延期。

## 2026-08-11 综合渲染回归修复

- 大纲定位不再调用会滚动全部祖先的 `scrollIntoView`，而是只计算并设置 `.preview-pane` 内的目标位置；应用根页面、标题栏和状态栏保持固定。
- Split 的 CodeMirror 滚动容器和预览滚动容器按各自可滚动范围比例双向同步，并使用单帧互斥锁避免程序化滚动递归触发。
- 桌面入口加载 KaTeX 布局样式；代码块按 fenced language 生成可见语言标签，并使用浅色/深色主题变量显示 highlight.js token。
- 图片解析支持按 Markdown 语义从文档位置解析 `./同目录图片`、`assets/` 和 `../父目录图片`；接口仍只读取白名单图片类型且限制为 10 MB，拒绝绝对参数和非图片文件。Windows 绝对图片走受控 IPC，HTTP(S) 网络图片仅通过 CSP 的图片协议白名单加载。
- 首次打开的预览增强按文档身份/渲染结果重新提交安全 HTML；本地图片与 Mermaid 独立并行，图片读取失败或延迟不再阻塞五类 Mermaid 图表。
- 原始 HTML 仍默认过滤；显式信任后，`details/summary` 等安全结构可进入经过白名单清洗的无脚本 sandbox，事件属性和脚本继续移除。
- 新增 `npm run smoke:rendering`，在真实 Electron 窗口中覆盖首次打开、代码高亮、KaTeX、五类 Mermaid、三种本地图片、大纲根滚动保护、Split 双向同步和原始 HTML sandbox。
- 已通过 `npm run typecheck`、`npm run lint`、73 项 `npm test`、`npm run package`、`npm run smoke:rendering`、`npm run smoke:electron`、`npm run smoke:settings`、`npm run smoke:recovery` 和 `npm run validate:android-shell`。当前只剩使用维护者测试文档进行 Windows 视觉核验；Android 真实设备仍按既定范围延期。

## 2026-08-11 任务列表、KaTeX 与图片回归修复

- Split 预览中的 GFM 任务复选框可直接点击；core 保存每个任务标记的精确源码偏移，点击只替换 `[ ]` / `[x]` 中的一个字符，并通过统一 source transaction 提交，因此可撤销且不会重排 Markdown。
- KaTeX 依赖统一为 0.16.47，避免 `rehype-katex` 0.16 生成的 `.sizing` 标记与 KaTeX 0.18 CSS 的 `.katex-sizing` 规则不匹配；Electron 实测指数为基础数学字号的 70%，合法 `pmatrix` 为三行。
- 已保存 Markdown 的相对图片按文档位置解析，支持 `../assets/image.png`；读取仍限受支持图片格式与 10 MB。预览图片统一 `max-width: 100%`、`height: auto`，不再撑宽右侧窗口。
- `npm run smoke:rendering` 新增任务点击/撤销、父目录相对大图、图片边界、指数字号和三行矩阵断言；本轮 75 项单测、类型检查、Lint、许可证检查、Windows 打包、渲染冒烟与主 Electron 冒烟已通过，等待维护者使用 `test/MarkdownTest.md` 做最终视觉核验。

## 2026-08-11 预览滚动与窗口状态回归修复

- 同一文档更新源码时，预览管线会在新结果完成前保留上一帧已清洗 HTML，不再因容器高度短暂归零而把滚动位置钳制到顶部；切换文档、改变原始 HTML 信任状态和大型文档等待手动刷新时仍清空旧结果。
- Live 中的代码块、数学、Mermaid 和复杂表格使用真实原子投影，Front Matter 与原始 HTML 使用受控回退；围栏代码常驻可直接编辑内部代码，数学/Mermaid 选中后在结果上方编辑源码。这些内容不进入 Tiptap 序列化路径，属于 2.0 的无损设计边界。Split 仍是全部语法均不可编辑的可靠预览兜底。
- settings schema 升至 v5，保存用户调整后的窗口普通位置、尺寸和最大化状态；首次启动按主屏工作区 70% 居中，多显示器移除或离屏状态会回退主屏安全布局。
- `npm run smoke:rendering` 已覆盖同文档刷新前后滚动位置保持；窗口单测、`smoke:settings` 和 `smoke:electron` 已覆盖首次布局、保存、恢复与显示器回退。本轮类型检查、Lint、84 项单测、Windows 打包和相关 Electron 冒烟均通过，等待维护者人工核验。

## 2026-08-11 Split 滚动与预览抖动回归修复

- SourceEditor 对外部 source transaction 使用最小文本差异更新；任务复选框只改动一个 marker 字符时不再整篇替换 CodeMirror 文档，也不会把源码滚动位置重置到顶部。
- MarkdownPreview 对同一文档的后续渲染在离屏容器完成图片读取和 Mermaid SVG 增强后原子提交，并在提交前后保留预览滚动位置；因此不会出现增强节点先被拆除、页面高度暂时塌缩再恢复的抖动。
- Markdown 渲染结果记录 `contentStartOffset`，Split 同步使用 Front Matter 后首个可渲染块与标题稳定 ID 的源码/预览锚点分段映射；无锚点文档继续使用比例回退。
- `npm run smoke:rendering` 现已稳定断言：任务点击 `430 → 430`、Front Matter 首标题对齐误差约 1px、刷新期间预览高度保持 `8289 → 8289`；本轮 84 项单测、类型检查、Lint、许可证检查、Windows 打包和渲染冒烟均通过，等待维护者人工核验。
