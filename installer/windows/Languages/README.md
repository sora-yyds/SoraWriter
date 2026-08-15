# 安装器语言文件

`ChineseSimplified.isl` 是 Inno Setup 的官方简体中文界面翻译，来源为
<https://github.com/jrsoftware/issrc/blob/main/Files/Languages/ChineseSimplified.isl>
（维护者 Zhenghan Yang，文件头部保留了原始署名）。

它被随仓库一起跟踪而不是引用 `compiler:Languages\ChineseSimplified.isl`，原因是该翻译
在 6.7.3 之后才进入 Inno Setup 的发布包：本地的 6.7.3 与 GitHub Windows runner 的
6.7.1 都不带这个文件，引用编译器目录会导致 `ISCC` 直接编译失败。随仓库分发同时让安装器
界面文案不随构建机上的 Inno 版本漂移。

Inno Setup 的许可证允许在保留版权声明的前提下重新分发，本目录未修改文件内容。更新方式：
从上面的地址重新下载并覆盖，保持 UTF-8 编码与 CRLF 换行。
