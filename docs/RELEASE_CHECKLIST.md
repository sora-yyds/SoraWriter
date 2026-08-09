# SoraWriter 2.0 Windows 发布候选清单

这份清单是 2.0 在 GitHub Releases 发布安装包/便携包前的人工验收入口。构建可自动完成，最终发布仍需要维护者在干净 Windows 环境中确认。

## 自动检查

- `npm ci`
- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run check:licenses`
- `npm run package`
- `npm run make`（生成 Squirrel 安装器和 ZIP 便携包）

## Windows 冒烟

> 当前桌面环境记录：发布版便携包和开发版在全新临时用户数据目录下均弹出标题为 `Error` 的原生错误窗口，未进入工作区。请先记录错误正文并确认是否为环境特有问题，再继续下列冒烟项。

- 从系统文件选择器打开、编辑、保存 `.md` 和 `.markdown`。
- 通过 Source / Live / Split 切换并确认文档身份不改变。
- 用 Ctrl+S 保存；另存为和原子写入失败时原文件仍可读取。
- 关闭未保存文档时，保存、放弃和取消三个分支都能工作。
- 重启后可看到快照，能够预览、恢复为新文档或丢弃。
- 外部修改在干净文档中自动重载，在脏文档中进入冲突流程。
- 图片复制到文档旁 `assets/`，Markdown 引用使用相对路径。
- 未保存文档可先插入图片；附件位于应用私有临时目录，首次保存后迁移到文档旁 `assets/`，预览不中断。
- CommonMark/GFM、Front Matter、KaTeX、Mermaid、代码高亮和重复标题大纲通过 fixture。
- Live 模式中的复杂块占位卡片显示类型/状态/摘要，并可通过“编辑源码”定位到 Source 源范围。
- 原始 HTML 默认过滤；显式开启时显示文档级警告且仍经过白名单清洗。
- 导出 HTML、导出脱敏诊断和检查 GitHub Release 都需要用户显式操作。
- 系统/浅色/深色主题、中文输入法组合输入、快捷键和无障碍对比度可用。

## 发布信任说明

2.0 暂不购买 Windows 商业代码签名证书。安装器和便携包通过 GitHub Releases 提供，首次运行可能出现 SmartScreen 未知发布者提示；发布说明必须明确来源、校验和以及用户确认步骤。更新检查只展示新 Release 并打开官方页面，不在后台静默替换安装文件。

## Android 技术验证（后续）

Android 阶段复用 `src/core`，验证系统文件选择器、打开/编辑/保存 Markdown、离线 CommonMark/GFM 渲染和快照边界；不把完整 Live 模式作为 Windows 2.0 的发布条件。
