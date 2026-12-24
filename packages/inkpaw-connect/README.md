# 编程伴侣

在「系统与连接 → AI 伙伴」开启「接收本机编程状态」。墨爪会在本机查找支持的工具。可单独打开每一项，也可一次接入已检测到的工具。连接前会显示对应的个人配置文件。桌宠跟随状态无需模型账号、API 密钥或另装 Node.js。「可选对话接口」可以一直留空。

1. 接入后重新打开对应工具，开始一次任务。需要确认信任时，请先检查命令和程序路径。墨爪不会勾选信任、批准操作或修改工具的安全设置。
2. 「已配置，等待首次响应」表示已写入配置。收到事件后才显示实时状态，同时运行的任务会显示数量。工具能发出的事件各不相同，有些工具只在开始、调用工具和结束时通知。
3. 关闭单个工具会撤销本地接收并移除墨爪写入的规则。总开关只暂停接收，保留工具配置。卸载墨爪前可逐项关闭。安装目录移动后，点「重新检测」和「修复接入」。如果自己改过规则，先核对文件里的改动。
4. 共用电脑或工作设备的策略可能禁用通知。损坏、只读、软链接、同名自定义文件或已有手动规则不会被强制覆盖。检测不到时，先运行一次开发工具再检测。如果命令行使用了自定义配置目录，桌宠也要能看到同一目录。手动方案见[Hook 和 MCP](../inkpaw-mcp/README.md)。

## 支持范围

下表只列本机用户级联动。远程沙箱、云端会话和其他设备的任务不会自动接入。表内路径以默认配置为例，用户目录记作 `~`。

| 开发工具 | 默认文件 | 可用的提示 |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/hooks/) | `~/.codex/hooks.json` | 开始、工具、等确认、结束、中断。需要用户信任 |
| [Claude Code](https://code.claude.com/docs/en/hooks) | `~/.claude/settings.json` | 开始、工具、等确认、异常、结束 |
| [Cursor](https://cursor.com/docs/agent/hooks) | `~/.cursor/hooks.json` | 提交、工具、结束或取消、异常 |
| [GitHub Copilot CLI](https://docs.github.com/en/copilot/reference/hooks-reference) | `~/.copilot/hooks/inkpaw.json` | 开始、工具、异常、结束 |
| [Gemini CLI](https://geminicli.com/docs/hooks/reference/) | `~/.gemini/settings.json` | 模型、工具、等确认、异常、结束 |
| [Kimi Code CLI](https://www.kimi.com/code/docs/kimi-code-cli/customization/hooks.html) | `~/.kimi-code/config.toml` | 开始、工具、等确认、异常、结束 |
| [Qwen Code](https://github.com/QwenLM/qwen-code/blob/main/docs/users/features/hooks.md) | `~/.qwen/settings.json` | 开始、工具、等确认、异常、结束 |
| [Qoder CLI](https://docs.qoder.com/cli/hooks) | `~/.qoder/settings.json` | 开始、工具、等确认、异常、结束 |
| [CodeBuddy Code](https://www.codebuddy.cn/docs/cli/hooks) | `~/.codebuddy/settings.json` | 开始、工具、等确认、异常、结束 |
| [TRAE CLI](https://docs.trae.cn/cli_hooks?lang=zh) | `~/.trae/cli/hooks.json` | 开始、工具、结束、中断 |
| [TRAE IDE 中国版](https://docs.trae.cn/ide_hook-configuration-reference) | `~/.trae-cn/hooks.json` | 开始、工具、等确认、结束 |
| [Factory Droid](https://docs.factory.ai/cli/configuration/hooks-guide) | `~/.factory/hooks.json` | 开始、工具、等确认、结束 |
| [OpenCode](https://opencode.ai/docs/plugins/) | `~/.config/opencode/plugins/inkpaw.js` | 工作、等确认、异常、结束 |
| [Google Antigravity](https://antigravity.google/docs/hooks/?tab=cli) | `~/.gemini/config/hooks.json` | 模型、工具、结束或取消、异常 |
| [ZCode](https://zcode.z.ai/en/docs/hooks) | `~/.zcode/cli/config.json` | 开始、工具、等确认、异常、结束 |
| [Grok Build](https://docs.grok.com/build/features/hooks) | `~/.grok/hooks/inkpaw.json` | 开始、工具、异常、结束 |
| [Devin Local](https://docs.devin.ai/cli/extensibility/hooks/overview) | `~/.config/devin/config.json`，Windows 为 `%APPDATA%/devin/config.json` | 开始、工具、等确认、结束 |
| [Mistral Vibe](https://github.com/mistralai/mistral-vibe/blob/main/vibe/plugins/builtins/vibe/skills/vibe/SKILL.md) | `~/.vibe/hooks.toml` | 工作、等确认、问题、异常、结束 |
| [Pi Agent](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md) | `~/.pi/agent/extensions/inkpaw.js` | 开始、工具、异常、任务稳定结束或取消 |

## 本地数据

- 接收器只监听 IPv4 回环地址。每次开启生成只允许状态上报的凭据，和手动 MCP 的凭据分开管理。凭据保存在用户的墨爪应用数据目录，开发工具配置只记录本地接入程序和事件名。关闭后原凭据失效。
- 部分客户端会把上下文随 Hook 一起写入标准输入。接入程序仅读取有限长度，提取状态字段和会话标识，忽略其余内容。发往桌宠的 JSON 仅含 `source`、`state` 和经过本次随机值处理的 `session`。不读取日志或转录文件，也不把提示词、代码、工作区路径、工具输出或原始会话 ID 发送给桌宠。
- 一次保留最多 32 个匿名会话，按等待、异常、工作和完成的顺序选择演出。一次确认只轻敲一次双拍。没有后续通知时，等待在 15 分钟后收起，工作在 30 分钟后清理。完成和异常的短提示约 4 秒。会话状态只保存在内存中。
- 修改配置前检查文件类型和原内容，用同目录临时文件写入。JSON、JSONC 和 TOML 保留其他用户规则。专属插件文件只有在内容与墨爪的模板吻合时才会替换或移除。

## 验证

在仓库根目录构建 Mac 或 Windows 安装包后，可以运行以下隔离测试。Python 测试使用 3.11 或更新版本，JS 测试使用 Node.js 和 Playwright。通过 `--helper` 或 `INKPAW_HELPER` 指定待测接入程序。测试会创建独立临时主目录，不要求任何厂商登录。

```sh
cargo test --locked --manifest-path packages/inkpaw-connect/Cargo.toml
python3 tests/check-agent-tools.py
python3 tests/agent-mac.py
tests/check-coding-bridge.sh
node tests/agent-tools.cjs
```

本机已安装 Codex CLI 时，可另在 macOS 运行 `python3 tests/check-codex-hooks.py`。它使用临时的 `CODEX_HOME`，在禁网环境调用 `hooks/list`，检查七项事件均已发现且仍待用户确认。

常规测试使用不同客户端格式的模拟事件和真实桌宠渲染器。客户端版本更新、组织策略、个人路径及信任状态仍需在目标环境核验。
