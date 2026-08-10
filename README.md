# SoraWriter

SoraWriter 是一个面向普通 Markdown 写作者的免费开源编辑器。2.0 版本正在进行全新重写，目标是提供现代、跨平台、离线优先的 Typora 风格写作体验。

当前 2.0 重点：

- Windows 优先，Electron + React + TypeScript
- Android 第一阶段提供原生 WebView + Storage Access Framework 技术验证外壳（Source + Preview，不承诺同期完整 Live）
- Source / Live / Split 三种编辑模式
- CommonMark、GFM、YAML Front Matter、KaTeX、Mermaid 和代码高亮
- 原始 Markdown 文本无损保存
- 自动快照、崩溃恢复、外部修改冲突保护
- 默认安全清洗 HTML，不上传文档内容

当前实现状态见 [STATUS.md](docs/STATUS.md)。

规划文档：

- [项目规划](docs/PROJECT_PLAN.md)
- [架构与数据模型](docs/ARCHITECTURE.md)
- [路线图](docs/ROADMAP.md)
- [验收标准](docs/ACCEPTANCE.md)
- [决策记录](docs/DECISIONS.md)
- [当前实施状态](docs/STATUS.md)
- [Windows 发布候选清单](docs/RELEASE_CHECKLIST.md)
- [使用指南](docs/USER_GUIDE.md)
- [固定快捷键](docs/SHORTCUTS.md)
- [已知限制](docs/LIMITATIONS.md)
- [第三方依赖许可证清单](docs/THIRD_PARTY_LICENSES.md)
- [Android 技术验证记录](docs/ANDROID_VALIDATION.md)
- [Android 外壳构建说明](android/README.md)

项目采用 AGPL-3.0-or-later，详见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。2.0 尚未进入公开 Release 阶段。
