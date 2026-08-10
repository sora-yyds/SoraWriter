# Android 技术验证外壳

这里是 SoraWriter 2.0 的第一阶段 Android 技术验证，不是 Windows 2.0 的同期移动端交付。

## 构建

在仓库根目录执行：

```text
npm run validate:android-shell
```

脚本会检查 AndroidX 直接依赖许可证、构建离线 WebView 资源、运行 Android Lint，并生成：

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

也可以直接使用 `android/gradlew.bat`（Windows）或 `android/gradlew`（Unix）执行 Gradle 任务。Android SDK 35、Java 17 和 Gradle Wrapper 8.14.3 是当前验证基线。

## 范围

- Source 编辑 + Preview 预览，共享 `src/core` Markdown 管线。
- Storage Access Framework 的打开/创建文档和授权 `content://` URI 写回。
- 应用私有恢复快照，使用临时文件、同步和原子移动。
- WebView 无网络、严格 CSP、`WebViewAssetLoader` 本地资产域名、无通用路径读写桥。

完整 Live 模式、签名 release APK、系统返回键/旋转/输入法端到端矩阵和应用商店发布均延后。
