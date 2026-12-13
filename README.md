# Codex 工作台

在 Windows 的 Codex 桌面端，把日常、工作和对话放到一个界面里。这个项目是社区自制的增强器，和 OpenAI 官方产品分开维护。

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

## 换成自己的内容

默认读取 `%LOCALAPPDATA%\OpenCodexWorkbench\workspace.json`。未创建时显示示例事项、但不会自动打开任何用户目录。将 `examples/workspace.example.json` 复制成自己的清单，再把 `examples/projects.example.json` 复制为同目录下的 `projects.json`，换成你明确要登记的绝对路径。每个目录可指定 `work` 或 `daily`。

图片、音视频预览需要可信的 FFmpeg 在 PATH 上；PDF 和 DOCX 预览需要 Python，PDF 还需要 pypdfium2。缺少这些工具时，资产仍可列出和引用；TXT、MD 预览不依赖外部工具。

Public build replaces all personal and business integrations with explicit local inputs and fictional examples. It ships no account configuration, chat history, credentials or personal files.

MIT · [LICENSE](./LICENSE)



### Interface review / 界面监修

Open a Codex conversation and click **监修** in the Workbench toolbar. Draw a closed outline around the part of the interface you want to discuss, then drag the selection onto the current composer, or click the selection button. Only the masked PNG is added to the draft; the feature does not send the message or save a screenshot to disk. Press Esc to cancel or choose **重画** to start over. This requires the native desktop host, and is not available in the browser demo.
