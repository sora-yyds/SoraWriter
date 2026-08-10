# Android 外壳第三方许可证

Android 技术验证外壳的直接运行时依赖固定如下；构建前由
`npm run check:android-licenses` 检查依赖坐标和本清单是否一致。传递 AndroidX 依赖沿用同一 Apache-2.0 许可证族，发布时保留其随包 NOTICE/许可证文本。

| 依赖 | 版本 | SPDX 许可证 |
|---|---:|---|
| `androidx.webkit:webkit:1.14.0` | 1.14.0 | Apache-2.0 |

Android Gradle Plugin `com.android.application` 8.11.0 仅用于构建，不进入 APK；其许可证为 Apache-2.0。
