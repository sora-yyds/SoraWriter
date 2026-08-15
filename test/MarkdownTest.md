---

title: "Markdown 综合渲染测试"
author: "Markdown Test"
date: 2026-08-10
tags:

* markdown
* gfm
* katex
* mermaid
* test
  draft: false

---

# Markdown 综合渲染测试

这是一份用于测试 Markdown 编辑器渲染能力的综合测试文档。

---

## 1. CommonMark 基础语法

### 标题

# H1 标题

## H2 标题

### H3 标题

#### H4 标题

### 段落与强调

这是一个普通段落。

这是**粗体**，这是*斜体*，这是***粗斜体***，这是~~删除线~~。

也可以使用 `行内代码`。

### 引用

> 这是一级引用。
>
> > 这是嵌套引用。
> >
> > 可以包含**粗体**和 `代码`。

### 无序列表

* 第一项
* 第二项

  * 二级列表
  * 另一个二级列表

    * 三级列表
* 第三项

### 有序列表

1. 第一项
2. 第二项

   1. 嵌套项目
   2. 另一个项目
3. 第三项

---

## 2. GFM 测试

### Task List

* [x] 已完成任务
* [ ] 未完成任务
* [ ] 测试 Markdown 渲染
* [x] 测试代码高亮

### 表格

| Name       |    Type   |  Status | Score |
| :--------- | :-------: | ------: | ----: |
| CommonMark |  Markdown |  ✅ Pass |   100 |
| GFM        | Extension |  ✅ Pass |    95 |
| KaTeX      |    Math   | ⚠️ Test |    90 |
| Mermaid    |  Diagram  | ⚠️ Test |    85 |

### 删除线

~~这段文字应该显示为删除线。~~

### 自动链接

https://www.example.com

https://github.com/

### 行内 URL

这是一个 [GitHub](https://github.com/) 链接。

---

## 3. 代码块与语法高亮

### JavaScript

```javascript
function greet(name) {
  const message = `Hello, ${name}!`;
  console.log(message);
}

greet("Markdown");
```

### TypeScript

```typescript
interface User {
  id: number;
  name: string;
  active: boolean;
}

const user: User = {
  id: 1,
  name: "Alice",
  active: true,
};
```

### Python

```python
def fibonacci(n: int) -> int:
    if n <= 1:
        return n
    return fibonacci(n - 1) + fibonacci(n - 2)

for i in range(10):
    print(fibonacci(i))
```

### Java

```java
public class HelloWorld {
    public static void main(String[] args) {
        System.out.println("Hello, Markdown!");
    }
}
```

### JSON

```json
{
  "name": "markdown-test",
  "version": "1.0.0",
  "enabled": true,
  "features": [
    "gfm",
    "katex",
    "mermaid"
  ]
}
```

### Bash

```bash
#!/bin/bash

echo "Markdown rendering test"

for file in *.md; do
  echo "Testing: $file"
done
```

### SQL

```sql
SELECT
    id,
    name,
    created_at
FROM users
WHERE active = true
ORDER BY created_at DESC;
```

### HTML

```html
<!DOCTYPE html>
<html>
  <body>
    <h1>Hello Markdown</h1>
  </body>
</html>
```

### 无语言标记代码块

```
这是一个普通代码块。
这里的内容不应该进行语法高亮。
```

---

## 4. KaTeX / 数学公式

### 行内公式

爱因斯坦质能方程是 $E = mc^2$。
$E=mc^2$
二次方程的求根公式为：

$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$

### 块级公式

$$
E = mc^2
$$

### 积分

$$
\int_{0}^{\infty} e^{-x^2},dx
= \frac{\sqrt{\pi}}{2}
$$

### 求和

$$
\sum_{i=1}^{n} i
= \frac{n(n+1)}{2}
$$

### 矩阵

$$
A =
\begin{pmatrix}
1 & 2 & 3 \\
4 & 5 & 6 \\
7 & 8 & 9
\end{pmatrix}
$$

### 极限

$$
\lim_{x \to 0} \frac{\sin x}{x} = 1
$$

### 更复杂的公式

$$
f(x) =
\frac{1}{\sqrt{2\pi\sigma^2}}
\exp\left(
-\frac{(x-\mu)^2}{2\sigma^2}
\right)
$$

---

## 5. Mermaid 流程图

```mermaid
flowchart TD
    A[开始] --> B{Markdown 支持 Mermaid?}
    B -->|是| C[渲染流程图]
    B -->|否| D[显示 Mermaid 源代码]
    C --> E[测试完成]
    D --> E
```

---

## 6. Mermaid 时序图

```mermaid
sequenceDiagram
    participant User
    participant Editor
    participant Renderer

    User->>Editor: 输入 Markdown
    Editor->>Renderer: 解析 Markdown
    Renderer-->>Editor: 返回 HTML
    Editor-->>User: 显示渲染结果
```

---

## 7. Mermaid 类图

```mermaid
classDiagram
    class MarkdownDocument {
        +String title
        +String content
        +render()
    }

    class Renderer {
        +parse()
        +renderHTML()
    }

    MarkdownDocument --> Renderer
```

---

## 8. Mermaid 状态图

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Reviewing
    Reviewing --> Published
    Reviewing --> Draft
    Published --> Archived
    Archived --> [*]
```

---

## 9. Mermaid 饼图

```mermaid
pie title Markdown 功能占比
    "CommonMark" : 40
    "GFM" : 20
    "KaTeX" : 20
    "Mermaid" : 20
```

---

## 10. 脚注

这是一个带脚注的文本。[^1]

这里还有第二个脚注。[^note]

[^1]: 这是第一个脚注的内容。

[^note]: 这是一个命名脚注。

---

## 11. 图片

### 网络图片

![Markdown Logo](https://markdown-here.com/img/icon256.png)

### 本地相对路径

如果编辑器支持本地图片，可以测试：

![本地图片](../assets/SoraWriter.png)

### 本地绝对路径

如果编辑器允许访问本机文件，可以测试：

![绝对路径图片](E:\Users\--sora--\Desktop\ba61faf5-42a8-4dd6-98c0-73d15123a9f2-6e25bd71-b82e-4f89-8c8c-363f39d3a08b.jpg)

> 注意：请将上面的路径替换成你电脑上真实存在的图片。

---

## 12. HTML

<p>这是一段 <strong>HTML</strong> 内容。</p>

<details>
<summary>点击展开隐藏内容</summary>

这是 `<details>` 元素中的隐藏内容。

</details>

---

## 13. 转义字符

下面这些字符应该显示为普通字符，而不是 Markdown 语法：

\*不是斜体*

\**不是粗体**

\# 不是标题

\[不是链接]

---

## 14. 特殊字符

© 2026 Markdown Test

™ Markdown

® Open Source

→ ← ↑ ↓

✓ ✔ ✕ ✗

😀 🚀 📝 🧪

---

## 15. 水平线

---

---

---

---

## 16. 长文本与换行

这是第一行。
这是第二行。

这是另一个段落。

这一段用于测试比较长的文本是否能够正常换行。Markdown 编辑器应该根据窗口宽度自动进行排版，而不会因为文本过长导致页面出现异常的横向滚动。

---

## 17. GFM 表格中的 Markdown

| Feature    | Example                         | Expected                      |
| ---------- | ------------------------------- | ----------------------------- |
| **Bold**   | `**text**`                      | **text**                      |
| *Italic*   | `*text*`                        | *text*                        |
| ~~Strike~~ | `~~text~~`                      | ~~text~~                      |
| Code       | `` `code` ``                    | `code`                        |
| Link       | `[GitHub](https://github.com/)` | [GitHub](https://github.com/) |

---

## 18. 嵌套综合测试

> ### Markdown 综合测试
>
> 下面是一个列表：
>
> * **粗体**
> * *斜体*
> * `代码`
> * [链接](https://example.com)
>
> 数学公式：$E = mc^2$
>
> ```python
> print("Hello from a code block")
> ```

---

## 19. 最终检查清单

* [ ] Front Matter 是否被正确识别
* [ ] H1/H2/H3 标题是否正常
* [ ] 粗体、斜体、删除线是否正常
* [ ] 有序/无序列表是否正常
* [ ] 嵌套列表是否正常
* [ ] 引用是否正常
* [ ] Task List 是否正常
* [ ] GFM 表格是否正常
* [ ] 自动链接是否正常
* [ ] 代码高亮是否正常
* [ ] 行内 KaTeX 是否正常
* [ ] 块级 KaTeX 是否正常
* [ ] Mermaid Flowchart 是否正常
* [ ] Mermaid Sequence Diagram 是否正常
* [ ] Mermaid Class Diagram 是否正常
* [ ] Mermaid State Diagram 是否正常
* [ ] Mermaid Pie Chart 是否正常
* [ ] 脚注是否正常
* [ ] 网络图片是否正常
* [ ] 本地图片是否正常
* [ ] HTML 是否正常
* [ ] 转义字符是否正常

---

# 测试结束

如果以上内容全部正确渲染，说明你的 Markdown 编辑器至少具备较完整的 **CommonMark + GFM + 数学公式 + Mermaid + 代码高亮** 支持。

