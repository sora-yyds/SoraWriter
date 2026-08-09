# Android 技术验证记录

Android 不作为 Windows 2.0 同期完整编辑器交付。本阶段只验证可移植的 `src/core` 和最小文件生命周期，为后续 Capacitor/Tauri 2 外壳保留清晰边界。

## 已验证

- `src/core` 不依赖 React、Electron、DOM 或 Node `fs`。
- `DocumentSession`、source transaction、撤销/重做和恢复边界在 Node/Vitest 中运行。
- Unified/remark CommonMark、GFM、Front Matter、KaTeX、Mermaid 记录和安全清洗在离线测试中运行。
- `getDocumentPerformanceProfile` 对 1 MB / 10 万行基线给出 deferred 预览策略。

自动化证据（2026-08-10）：`npm run validate:android-core` 通过，包含 4 个 core 实现模块的禁用平台依赖扫描和 14 项 core 离线测试；其中涵盖文档状态/撤销、恢复边界、CommonMark/GFM、KaTeX、Mermaid 记录、HTML 清洗和性能降级策略。

验证命令：

```text
npm run validate:android-core
```

其中 `validate:android-core` 会先扫描 `src/core` 实现，拒绝 React、Electron、Node 文件系统/进程模块和浏览器 DOM 全局，再运行 core 的离线单测。

## 后续外壳验证顺序

1. 选定 Capacitor 或 Tauri 2 之一，不把平台 API 引入 `src/core`。
2. 接入 Android Storage Access Framework，取得用户授权 URI 后映射为窄文件读写接口。
3. 验证打开、编辑、保存、快照恢复和离线渲染；移动端先使用较低文档大小基线。
4. 完成系统返回键、输入法组合输入、旋转/进程回收恢复等端到端场景后，再决定是否交付移动端 Live 模式。

当前结论：共享 core 已达到可开始外壳技术选型的条件；Android UI 和签名 APK 不纳入 Windows 2.0 Release Candidate 门槛。
