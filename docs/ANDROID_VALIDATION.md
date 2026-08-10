# Android 技术验证记录

Android 不作为 Windows 2.0 同期完整编辑器交付。本阶段验证可移植的 `src/core`、原生 Storage Access Framework 文件生命周期和离线基础渲染，为后续完整移动端编辑器保留清晰边界。

## 已验证

- `src/core` 不依赖 React、Electron、DOM 或 Node `fs`。
- `DocumentSession`、source transaction、撤销/重做和恢复边界在 Node/Vitest 中运行。
- Unified/remark CommonMark、GFM、Front Matter、KaTeX、Mermaid 记录和安全清洗在离线测试中运行。
- `getDocumentPerformanceProfile` 对 1 MB / 10 万行基线给出 deferred 预览策略。
- 原生 WebView 外壳只加载 `WebViewAssetLoader` 提供的本地 HTTPS 资产域名，通过窄 `@JavascriptInterface` 接入系统文件选择器。
- `ACTION_OPEN_DOCUMENT` / `ACTION_CREATE_DOCUMENT` 使用授权 `content://` URI，读取和写回保持 UTF-8/BOM；Web 层和原生层都会拒绝无法无损编码的 Unicode；URI 是 Android 文档身份，不把平台 API 引入 core。
- 恢复快照写入应用私有目录，保存 sourceText、文档身份、光标和源码滚动位置；输入防抖写入之外，页面隐藏/离开时会立即刷新快照，原生 Activity 的 `onPause` 也会触发该刷新；临时文件写入、`fsync` 和原子移动后提交；文档提供器写回由 Android provider 负责，不声明跨 provider 的原子语义。
- 移动端 Web UI 复用 `DocumentSession`、Markdown 管线和安全清洗，只提供 Source + Preview；完整 Live 模式明确延后。

自动化证据（2026-08-11）：`npm run validate:android-core` 通过，包含 5 个 core 实现模块的禁用平台依赖扫描和 21 项 core 离线测试；`npm run validate:android-shell` 进一步通过 Android 直接依赖许可证检查、Vite 离线资源构建、Electron WebView 资源冒烟、页面隐藏时立即快照和无法无损编码字符拒绝、Android 快照模型测试、Android Lint 和 debug APK 编译（Android SDK 35 / AGP 8.11 / Gradle 8.14.3）。仓库当前完整 `npm test` 共 69 项。

验证命令：

```text
npm run validate:android-core
npm run validate:android-shell
```

其中 `validate:android-core` 会先扫描 `src/core` 实现，拒绝 React、Electron、Node 文件系统/进程模块和浏览器 DOM 全局，再运行 core 的离线单测。
`validate:android-shell` 在此基础上构建 `src/android/web` 的本地 WebView 资源，运行 Android Lint，并生成 `android/app/build/outputs/apk/debug/app-debug.apk`。构建产物和 WebView 资源不提交 Git，由脚本重新生成。

## 外壳安全边界

- Manifest 不声明网络权限，WebView 禁止网络加载、混合内容、内容 URI 访问、file URL 访问、多窗口和地理位置；本地资源通过 `WebViewAssetLoader` 映射到受控 appassets 域名。
- CSP 只允许本地脚本/样式，预览 HTML 仍经过共享安全清洗；原生桥不提供任意路径读写或命令执行。
- 文档大小基线暂定 4 MB，快照暂定 5 MB；超限时返回可识别错误，不截断 sourceText。

## 真实设备剩余验证

1. 在真实 Android 设备或模拟器安装 debug APK，使用系统文件选择器打开/编辑/保存 `.md` 和 `.markdown`。
2. 强制停止或回收进程后确认私有快照可恢复，并验证旋转、系统返回键和中文输入法组合输入。
3. 用 4 MB 以下文档验证持续输入、离线 CommonMark/GFM/KaTeX/代码高亮预览；记录低端设备耗时。
4. 设备门槛通过后再决定移动端完整 Live schema、签名 release APK 和发布渠道。

当前结论：共享 core、最小 Android 外壳、文件/快照桥和离线构建已通过自动化；真实设备交互、签名 APK 和完整 Live 模式仍不纳入 Windows 2.0 Release Candidate 门槛。
