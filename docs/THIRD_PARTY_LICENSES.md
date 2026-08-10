# SoraWriter 第三方依赖许可证清单

> 此清单由 `npm run licenses:write` 根据 `package-lock.json` 生成。构建前会执行 `npm run check:licenses`，发现未知或未审核许可证时失败。

Android 外壳的 Gradle 直接依赖及许可证见 [`android/THIRD_PARTY_LICENSES.md`](../android/THIRD_PARTY_LICENSES.md)，并由 `npm run check:android-licenses` 在验证构建前检查。

锁文件版本：3

## 运行时直接依赖

| 包 | 版本 | SPDX 许可证 |
|---|---:|---|
| @codemirror/lang-markdown | 6.5.2 | MIT |
| @tiptap/core | 2.27.2 | MIT |
| @tiptap/react | 2.27.2 | MIT |
| codemirror | 6.0.2 | MIT |
| highlight.js | 11.11.1 | BSD-3-Clause |
| katex | 0.18.3 | MIT |
| mdast-util-to-string | 4.0.0 | MIT |
| mermaid | 11.16.1 | MIT |
| react | 19.2.8 | MIT |
| react-dom | 19.2.8 | MIT |
| rehype-highlight | 7.0.2 | MIT |
| rehype-katex | 7.0.1 | MIT |
| rehype-raw | 7.0.0 | MIT |
| rehype-sanitize | 6.0.0 | MIT |
| rehype-stringify | 10.0.1 | MIT |
| remark-frontmatter | 5.0.0 | MIT |
| remark-gfm | 4.0.1 | MIT |
| remark-math | 6.0.0 | MIT |
| remark-parse | 11.0.0 | MIT |
| remark-rehype | 11.1.2 | MIT |
| unified | 11.0.5 | MIT |
| unist-util-visit | 5.1.0 | MIT |

## 已解析依赖统计

| SPDX 许可证 | 包数量 |
|---|---:|
| (MIT OR CC0-1.0) | 3 |
| (MPL-2.0 OR Apache-2.0) | 1 |
| Apache-2.0 | 30 |
| BlueOak-1.0.0 | 2 |
| BSD-2-Clause | 18 |
| BSD-3-Clause | 16 |
| CC-BY-3.0 | 1 |
| CC-BY-4.0 | 1 |
| CC0-1.0 | 1 |
| ISC | 111 |
| MIT | 831 |
| Python-2.0 | 1 |
| Unlicense | 1 |

这份统计覆盖锁文件中的生产与开发依赖；应用发布包只会包含生产依赖。许可证文本和版权声明仍以各依赖包随附文件为准。
