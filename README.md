# Codex 工作台

在 Codex 桌面端，把日常、工作和对话放到一个界面里。Windows 用开源主版；macOS 可试社区适配包。这个项目是社区自制的增强器，和 OpenAI 官方产品分开维护。

- **工作 / 日常**：硬币翻面或天文拨盘切换，两面可以分别设配色和小字。
- **连线引用**：把事项、文本片段或资产拖向对话，变成引用标签。内容留在草稿里，由你发送。
- **项目资产与对比**：按项目浏览你明确登记的本地目录，预览内容，将两项并排比较。也可以手动登记 HTTPS 文档链接。
- **回到原版**：从工作台切回原版新对话，再点侧栏里的 Dot 返回。

## 先试玩

需要 Node.js 22 或更新版本，无需安装依赖。Windows、macOS 或 Linux 都能用浏览器试玩。

```sh
npm run demo
```

打开 [http://127.0.0.1:4173/demo/](http://127.0.0.1:4173/demo/)。试玩用的是同一套工作台界面和虚构资料，聊天发送只是本地演示，关掉重开会恢复示例。

## 在 Windows 的 Codex 里运行

要求：官方 Windows Codex 桌面应用、能打开的 Dot、Node.js 22+。该接入目前为预览版，依赖桌面端界面结构，应用更新后可能需要适配。它通过仅限本机的调试接口接到已安装的应用，**请勿将该端口暴露到网络**。

1. 解压源码，保存现有工作后正常退出 Codex。
2. 在普通 PowerShell 中进入源码目录，运行 `powershell -NoProfile -File .\windows\start.ps1`。
3. 应用打开后，点开你的 Dot。停止时在运行窗口按 Ctrl+C，原版 Codex 仍可正常使用。若机器已用兼容的本机调试端口运行应用，可使用 `-AttachOnly -Port <端口>`。

### 界面监修（Windows 主版预览）

打开 Codex 对话，在工作台工具栏点 **监修**，圈出要讨论的区域；点击选区缩略图，或拖到当前对话输入框。只有圈内的 PNG 会加入草稿，不自动发送、不保存截图文件。按 Esc 退出，或点 **重画**。此功能需要桌面宿主，浏览器试玩不显示。

## 换成自己的内容

默认读取 `%LOCALAPPDATA%\OpenCodexWorkbench\workspace.json`。未创建时显示示例事项、但不会自动打开任何用户目录。将 `examples/workspace.example.json` 复制成自己的清单，再把 `examples/projects.example.json` 复制为同目录下的 `projects.json`，换成你明确要登记的绝对路径。每个目录可指定 `work` 或 `daily`。

图片、音视频预览需要可信的 FFmpeg 在 PATH 上；PDF 和 DOCX 预览需要 Python，PDF 还需要 pypdfium2。缺少这些工具时，资产仍可列出和引用；TXT、MD 预览不依赖外部工具。

Public build replaces all personal and business integrations with explicit local inputs and fictional examples. It ships no account configuration, chat history, credentials or personal files.

## macOS 社区适配版

**适配协助：热心市民李先生。** [下载 Mac 社区适配版 v1.0.0](https://github.com/q2522879285-source/codex-workbench/releases/tag/mac-v1.0.0)（2026-12-14，独立于 Windows 主版）。新版带安装脚本，升级会先确认并备份旧程序；首次打开会核对当前账号和本机目录。解压后先读《使用说明.txt》，安装完再启动；启动器可能退出并重开 ChatGPT，请先保存工作。

需要本机官方 ChatGPT 桌面应用、Codex/Dot 和兼容 Node.js（建议 24）。包内文件夹选择器为 Apple 芯片构建，最低 macOS 27.2；Intel 与更早系统未验证。此次对原包做了完整性和静态核查，未在 Mac 上复测实际挂载。Mac 包不含 Windows 的新监修功能。

新版 SHA-256：c240fe423e38388add8035fd56c981ec78cb5d5b323cff4af0ab38471cc9bcd4。[上一个 Mac 包](https://github.com/q2522879285-source/codex-workbench/releases/download/v4.1.0/codex-dot-workbench-Mac-2026-12-13.zip)仍可下载。

