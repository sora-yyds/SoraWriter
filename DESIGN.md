# SoraWriter Design System

> v2.0 · 2026-08-10
> 设计决策来源于 `src/renderer/styles.css`、`src/renderer/App.tsx` 以及 [`design_handoff/sorawriter-desktop.html`](design_handoff/sorawriter-desktop.html) 原型。

---

## 1. 品牌与视觉定位

SoraWriter 是一款免费、开源、离线优先的 Markdown 桌面编辑器。设计语言遵循：

- **工具感优先于装饰感** — 界面为写作服务，不为自我展示
- **中性底色 + 蓝色强调** — 不抢夺注意力，只在需要时指向
- **桌面原生感** — 控件尺寸、间距、行为符合 Windows 桌面应用习惯
- **深色/浅色完整覆盖** — 所有 token 均有两套值，通过 `data-theme` 切换

---

## 2. 色彩系统

### 2.1 浅色主题 (`:root` / `[data-theme="light"]`)

| Token | 值 | 用途 |
|---|---|---|
| `--app-bg` | `#f2f3f5` | 窗口底色 |
| `--surface` | `#ffffff` | 卡片、面板、弹出层 |
| `--titlebar` | `#f8f8fa` | 自定义标题栏（比 surface 更浅） |
| `--menubar` | `#fafafb` | 自定义菜单栏 |
| `--editor-bg` | `#ffffff` | 编辑器/源码区域背景 |
| `--editor-fg` | `#1a1c20` | 编辑器文字 |
| `--fg` | `#1a1c20` | 主文字色 |
| `--muted` | `#5d6670` | 辅助文字、图标、占位符 |
| `--border` | `rgb(80 90 100 / 14%)` | 分隔线、边框 |
| `--accent` | `#3657d6` | **唯一的强调色** |
| `--accent-soft` | `rgb(54 87 214 / 8%)` | 悬停/选中背景 |
| `--danger` | `#b42318` | 错误/危险操作 |
| `--danger-bg` | `#fef3f2` | 错误横幅背景 |
| `--recover-bg` | `#fff8e1` | 恢复提示背景 |
| `--recover-fg` | `#795900` | 恢复提示文字 |
| `--recover-bd` | `rgb(121 89 0 / 22%)` | 恢复提示边框 |

### 2.2 深色主题 (`[data-theme="dark"]`)

| Token | 值 | 用途 |
|---|---|---|
| `--app-bg` | `#15181c` | 窗口底色 |
| `--surface` | `#1e2228` | 卡片、面板 |
| `--titlebar` | `#17191d` | 标题栏 |
| `--menubar` | `#1a1c21` | 菜单栏 |
| `--editor-bg` | `#181c21` | 编辑器背景 |
| `--editor-fg` | `#e1e4e8` | 编辑器文字 |
| `--fg` | `#e1e4e8` | 主文字色 |
| `--muted` | `#8b949e` | 辅助文字 |
| `--border` | `rgb(220 230 240 / 12%)` | 分隔线 |
| `--accent` | `#6f86ff` | **强调色（与浅色同色相，提高亮度）** |
| `--accent-soft` | `rgb(111 134 255 / 10%)` | 悬停背景 |
| `--danger` | `#ffb4ab` | 错误 |
| `--danger-bg` | `#3d1814` | 错误背景 |
| `--recover-bg` | `#2e2814` | 恢复背景 |
| `--recover-fg` | `#e5c84a` | 恢复文字 |
| `--recover-bd` | `rgb(229 200 74 / 22%)` | 恢复边框 |

### 2.3 Accent 使用规则

- 每屏最多 2 处可见 accent：常用组合为模式切换按钮 + 链接/保存按钮
- Hover/Focus 环计入 accent 预算
- `--accent-soft`（8-10% 透明度）不计入可见次数

---

## 3. 字体系统

### 3.1 字体栈

| Token | 栈 | 用途 |
|---|---|---|
| `--font-ui` | `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif` | 界面控件、标签、导航、状态栏 |
| `--font-editor` | `"Cascadia Code", "SF Mono", "Consolas", "Fira Code", monospace` | 源码编辑器、代码块 |
| `--font-preview` | `Georgia, "Times New Roman", "PingFang SC", "Microsoft YaHei", serif` | Markdown 渲染预览 |

### 3.2 字号阶梯

| 用途 | 大小 |
|---|---|
| 状态栏、outline 标题 | 10-11px |
| 按钮、菜单项、标签 | 12px |
| 界面正文 | 13px |
| 源码编辑器 | 14px |
| 预览正文 | 16px |
| 对话框标题 | 16px |

### 3.3 行高

| 上下文 | 值 |
|---|---|
| 界面正文（CJK） | 1.7 |
| 源码编辑器 | 1.7 |
| Markdown 预览 | 1.8 |
| 标题（h1-h3） | 1.3 |

---

## 4. 间距与布局

### 4.1 圆角

| Token | 值 | 用途 |
|---|---|---|
| `--radius` | `6px` | 按钮、输入框、卡片、toggle |

- 标题栏按钮、菜单项：4px
- 设置面板、模式切换 pill：6-16px

### 4.2 间距尺度

| 用途 | 值 |
|---|---|
| 紧凑间隙（按钮组内、icon-text） | 4px |
| 标准内边距（按钮、面板） | 8-12px |
| 章节内边距 | 14-24px |
| 组件间距 | 10-14px |

---

## 5. 布局结构

```
┌─ Title Bar (32px) ─────────────────────────────────────────────┐
│ [icon] SoraWriter                          [─] [□] [✕]        │
├─ Menu Bar (28px) ──────────────────────────────────────────────┤
│ 文件 ▾  编辑 ▾  帮助 ▾                                         │
├─ Toolbar (38px) ───────────────────────────────────────────────┤
│ [新建] [打开] [保存] [另存为] │ [图片] [导出] │ [撤销] [重做] │  │ [源码] [实时] [分栏] │
│                                     [查找] [⚙]                │
├─ Banners ──────────────────────────────────────────────────────┤
│ ⚠ 恢复快照 / 冲突提示 / 更新提示                                │
├─ Workspace (1fr) ──────────────────────────────────────────────┤
│ 大纲 │ 源码编辑器 │ 渲染预览                                    │
├─ Status Bar (28px) ────────────────────────────────────────────┤
│ 已保存 · LF UTF-8 │ [主题▾] [语言▾] [自动保存]  v2.0.0-dev    │
└────────────────────────────────────────────────────────────────┘
```

- Shell 使用 `display: grid; grid-template-rows: auto auto auto auto 1fr auto`
- Workspace 内网格随模式变化：`source`/`live` → 2 列，`split` → 3 列
- 大纲侧栏固定 200px，编辑器/预览按比例分配剩余空间

---

## 6. 组件规范

### 6.1 按钮

| 状态 | 样式 |
|---|---|
| 默认 | `background: transparent; border: 1px solid var(--border);` |
| Hover | `border-color: var(--accent); background: var(--accent-soft);` |
| Active | 同 active/primary 按钮维持 `background: var(--accent); color: #fff;` |
| Disabled | `opacity: 0.4; cursor: default;` |
| Focus | `outline: 2px solid var(--accent); outline-offset: 1px;` |

过渡：`background 0.12s ease-out, border-color 0.12s ease-out`

### 6.2 Toggle 开关

- 尺寸：36×20px，圆角 10px
- Off：`background: var(--border)`
- On：`background: var(--accent)` + 白圆点右移 16px
- 过渡：`background 0.15s ease-out` / `transform 0.15s ease-out`

### 6.3 模式切换 Pill

- 尺寸：`padding: 3px 12px; border-radius: 16px`
- Inactive：`border: 1px solid var(--border); color: var(--muted)`
- Active：`background: var(--accent); color: #fff; border-color: var(--accent)`

### 6.4 菜单下拉

- 最小宽度 220px，4px 内边距
- 投影：`0 8px 24px rgb(0 0 0 / 12%)`
- 菜单项：`padding: 6px 10px; border-radius: 4px`，快捷键右对齐 `color: var(--muted)`
- 分隔线：`margin: 4px 8px`

### 6.5 设置面板（Overlay）

- 遮罩：`position: fixed; background: rgb(0 0 0 / 30%)`
- 面板：520px 宽，max-height 80vh，圆角 10px，投影 `0 16px 48px`
- 动画：`opacity + translateY(12px) → 0`，200ms ease-out
- 分区标题：11px CAPS，`letter-spacing: 0.06em`

### 6.6 标题栏窗口控制按钮

| 按钮 | Hover 背景 |
|---|---|
| 最小化 | `var(--accent-soft)` |
| 最大化 | `var(--accent-soft)` |
| 关闭 | `#e81123`（浅色）/ `#c42b1c`（深色） |

---

## 7. 交互状态覆盖

### 7.1 状态一览

| 状态 | 触发条件 | UI 表现 |
|---|---|---|
| 新建 | `status === 'new' && sourceText.length === 0` | 欢迎页（新/打 开按钮 + 最近文件） |
| 脏 | 编辑后未保存 | 状态栏显示「未保存」 |
| 已保存 | 写入磁盘成功 | 状态栏显示「已保存」 |
| 保存失败 | 原子写入失败 | 状态栏显示「保存失败」 |
| 外部冲突 | 文件被外部修改 | 红色横幅 + 重载/另存为/差异视图 |
| 恢复可用 | 检测到快照 | 黄底横幅 + 预览/恢复/丢弃 |
| 更新可用 | GitHub Release 检查 | 蓝底横幅 + 下载安装/详情/关闭 |

### 7.2 空/加载/错误

- **空文档**：欢迎页
- **空大纲**：显示「目录为空」
- **加载中**：状态栏/预览区显示 pending 提示
- **渲染错误**：预览区显示错误信息（红色）
- **大文档**：超过 1MB/10 万行时延迟渲染，显示「渲染已延迟，点击刷新」

---

## 8. 动效规范

| 类型 | 持续时间 | 缓动 | 属性 |
|---|---|---|---|
| 按钮/控件 Hover | 100-120ms | `ease-out` | `background`, `border-color` |
| Toggle 开关 | 150ms | `ease-out` | `background`, `transform` |
| 菜单下拉出现 | 150ms | `ease-out` | 即时显示（CSS display） |
| 设置面板入场 | 200ms | `ease-out` | `opacity`, `transform: translateY` |
| 主题切换 | 280ms | `ease-out` | `background-color`, `color`, `border-color` |
| 模式切换 | 即时 | — | 网格列模板（无动画，避免闪烁） |

### 8.1 动效约束

- 所有动画均使用 `transform` + `opacity` + `background-color`，不触发布局（layout）
- `@media (prefers-reduced-motion: reduce)` 关闭所有动画和过渡
- 不使用 GSAP 或第三方动画库 — 全部 CSS transition 实现

---

## 9. 可访问性基线

| 要求 | 实现 |
|---|---|
| 语言声明 | `<html lang="zh-CN">` |
| 焦点可见 | 所有可聚焦元素有 `:focus-visible { outline: 2px solid var(--accent) }` |
| 色彩对比度 | `--fg` on `--surface` ≥ 4.5:1 |
| 动效减弱 | `prefers-reduced-motion: reduce` 完全覆盖 |
| 语义化 | `<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>` 语义标签 |
| ARIA | 模式切换 `role="group"`，设置面板 `role="dialog"`，横幅 `role="alert"`/`role="status"` |
| Close button | `aria-label="关闭"` |

---

## 10. 代码约定

- **颜色**：所有颜色使用 CSS 变量（`var(--token)`），禁止裸 hex 值
- **字体**：UI 使用 `--font-ui`，编辑器使用 `--font-editor`，预览使用 `--font-preview`
- **过渡**：统一使用 `ease-out` 缓动，禁止使用 `ease` 和 `ease-in-out`
- **层级**：标题栏 z-10，菜单下拉 z-100，设置面板 z-200
- **圆角**：统一 `var(--radius)` (6px)，pill 组件 16px
- **data 属性**：`data-theme` 控制主题，`data-mode` 控制编辑器模式
