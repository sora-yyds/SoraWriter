# SoraWriter 2.0 Windows 发布候选清单

这份清单是 2.0 在 GitHub Releases 发布安装包/便携包前的人工验收入口。Windows 维护者人工验收已完成；Android 真实设备验证按当前发布范围延期。

## 自动检查

- `npm ci`
- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run check:licenses`
- `npm run package`
- `npm run smoke:electron`
- `npm run smoke:settings`（设置控件交互、持久化、重载生效和取消语义）
- `npm run smoke:recovery`
- `npm run smoke:packaged`（直接运行 `out/SoraWriter-win32-x64/SoraWriter.exe`，验证命令行打开和单实例复用）
- `npm run smoke:installer`（在确认没有现有 SoraWriter 安装时，静默安装/检查文件关联/卸载本地安装包）
- `npm run verify:release-artifacts`（从 `package.json` 动态解析版本，检查安装器、便携包和打包 EXE 的存在、大小和 SHA-256）
- `npm run make`（生成 ZIP 便携包）
- `npm run make:installer`（用 Inno Setup 从打包目录生成安装器，需要本机安装 Inno Setup 6）

推送到 `main` 时，`.github/workflows/release.yml` 会在 `package.json` 版本对应的 tag 尚不存在时自动执行上述自动检查中的非 GUI 部分、构建两个产物并创建 Release。GUI 冒烟和本清单的人工项仍由维护者在真实 Windows 桌面执行。

### 2026-08-11 本地与维护者验证记录

- 自动检查、真实 Electron UI 冒烟、打包后应用冒烟和 Windows Forge 打包均通过。维护者人工验收进一步确认安装/卸载、文件关联、文件管理器交互、图片流程、三模式、恢复/冲突、中文 IME、主题和无障碍；Android 真实设备验证延期。
- 安装器：`out/make/squirrel.windows/x64/SoraWriter-2.0.0 Setup.exe`（该次记录使用 Squirrel；现已改为 `out/make/inno/x64/SoraWriter-2.0.0-Setup.exe`）
- 便携包：`out/make/zip/win32/x64/SoraWriter-win32-x64-2.0.0.zip`
- `smoke:electron` 覆盖标题/品牌、欢迎页、大纲、重启后最近文件打开与 Renderer 授权、恢复列表/只读预览/恢复/丢弃、空源码未保存文档的快照落盘、UTF-8 BOM/CRLF 编辑后仍保持 BOM 和换行样式、固定命令工具栏/快捷键、真实系统剪切/复制/粘贴（含原生剪贴板位图）、组合输入期间快捷键保护、通过原生帮助菜单触发更新检查并显示 SHA-256 可校验安装器、Source → Live → Source → Split、Front Matter/数学/Mermaid/高亮代码/表格的 Live 只读真实渲染与源码回退、原始 HTML 安全边界、中文/英文切换、当前语言下关闭保存/放弃提示、CodeMirror 查找/替换、图片拖放与绝对 Windows 图片路径的受控预览、1 MB/10 万行文档延迟预览保护、非法 UTF-8 拒绝、外部冲突差异流程，以及临时 fixture 的单实例打开、源码编辑和 Ctrl+S 写回；`smoke:rendering` 额外以真实布局几何验证表格铺满容器、代码高亮、KaTeX、Mermaid、图片、滚动同步和安全 HTML；`smoke:recovery` 额外验证非正常退出后的快照 JSON、光标/滚动上下文、恢复预览和源码精确无损恢复；`smoke:packaged` 直接运行发布目录中的 EXE，验证命令行传入 Markdown、最近文件持久化和第二实例复用；`smoke:installer` 的历史运行会在无既有安装前提下安装、查询 `.md/.markdown` 文件关联并卸载，当前环境因已有安装由保护逻辑跳过；`verify:release-artifacts` 会从 `package.json` 动态解析版本并检查产物的存在、大小和 SHA-256；中文 IME 和无障碍已由维护者人工确认。
- 打包 EXE：204,719,616 字节，SHA-256 `8BC6085C71542AB26B94AB768C0C7EE3D4A2574FE36D7EB44BB66BA8EE318E04`
- 安装器：132,277,760 字节，SHA-256 `B029161BA689FB0491B742D0EB81514E9A54846F8099E29E997E22F6E7795D50`
- 便携包：135,519,144 字节，SHA-256 `6DB2177C20019B39095356FF5D2D680CF5AED06D41FAC973B5B40CBCD0DBC041`

> 上述尺寸与 SHA-256 属于 Squirrel 时期的构建，已失效。自 2026-08-16 起，每次发布的产物尺寸与 SHA-256 由 `.github/workflows/release.yml` 中的 `verify:release-artifacts` 步骤写入该次运行的 job summary，不再在本文件中手工维护。

## Windows 冒烟

> 2026-08-10 启动阻塞已修复：根包的 `type: module` 曾把 Forge Vite 的 CommonJS 主进程按 ESM 加载，现已移除；发布版在全新用户数据目录下可正常创建主窗口。自动化 UI 冒烟已通过，以下安装器和系统交互项目仍需人工执行。

- 从系统文件选择器打开、编辑、保存 `.md` 和 `.markdown`。
- 通过 Source / Live / Split 切换并确认文档身份不改变。
- 用 Ctrl+S 保存；另存为和原子写入失败时原文件仍可读取。
- 关闭未保存文档时，保存、放弃和取消三个分支都能工作。
- 重启后可看到快照，能够预览、恢复为新文档或丢弃。
- 外部修改在干净文档中自动重载，在脏文档中进入冲突流程。
- 图片复制到文档旁 `assets/`，Markdown 引用使用相对路径。
- 未保存文档可先插入图片；附件位于应用私有临时目录，首次保存后迁移到文档旁 `assets/`，预览不中断。
- CommonMark/GFM、Front Matter、KaTeX、Mermaid、代码高亮和重复标题大纲通过 fixture。
- Live 模式中的数学、Mermaid、代码、复杂表格、嵌套列表和引用以无占位卡片外壳的方式直接显示真实结果；连续和嵌套结构不残留 Markdown 标记。围栏代码常驻显示可直接编辑的高亮代码面；选中数学或 Mermaid 后，源码在结果上方展开。失焦或 `Ctrl/Cmd+Enter` 提交，`Esc` 取消，提交可撤销/重做且保持 Live；界面无右上角编辑按钮。Front Matter 显示只读元信息，原始 HTML 继续受文档信任和无脚本沙箱约束。
- 原始 HTML 默认过滤；显式开启时显示文档级警告、经过白名单清洗并放入无脚本 sandbox iframe。
- 导出 HTML、导出脱敏诊断和检查 GitHub Release 都需要用户显式操作；检测到带 SHA-256 digest 的官方安装器后，下载和安装仍需再次确认，下载完成后由安装器接管，不静默替换。
- 系统/浅色/深色主题、中文输入法组合输入、快捷键和无障碍对比度已通过人工验收。

## 发布信任说明

2.0 暂不购买 Windows 商业代码签名证书。安装器和便携包通过 GitHub Releases 提供，首次运行可能出现 SmartScreen 未知发布者提示；发布说明必须明确来源、校验和以及用户确认步骤。更新检查只接受官方 GitHub Release；带 SHA-256 digest 的安装器可在用户确认后下载、校验并交给安装器启动，未签名版本不在后台静默替换安装文件。

## Android 技术验证（后续）

Android 阶段复用 `src/core`，验证系统文件选择器、打开/编辑/保存 Markdown、离线 CommonMark/GFM 渲染和快照边界；不把完整 Live 模式作为 Windows 2.0 的发布条件。
