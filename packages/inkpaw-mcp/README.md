# inkpaw-mcp

InkPaw 的本地 stdio MCP 服务和状态 Hook。只需 Node.js，建议使用仍受支持的 LTS 版本。无需安装依赖或启动额外的网络服务。

## 本机接入

1. 在 InkPaw 的「系统与连接 → AI 伙伴」开启本机联动。确认客户端可以通过 PATH 找到 `node`。
2. 在设置中填入本仓库 `packages/inkpaw-mcp/cli.js` 的绝对路径。保留同目录的 `package.json`。路径可含空格，Hook 路径请避开引号及 shell 展开字符。
3. 选择客户端，复制 Hook 或 MCP 配置。请把片段合并到下表的个人配置，保留已有条目。重启客户端并按其提示确认 Hook 和 MCP 工具。端口或令牌变化后需重新复制。

| 客户端 | Hook 配置 | MCP 配置 |
| --- | --- | --- |
| [Claude Code](https://code.claude.com/docs/en/hooks) | `~/.claude/settings.json` | `~/.claude.json` |
| [Codex](https://developers.openai.com/codex/hooks/) | `~/.codex/hooks.json` | `~/.codex/config.toml` |
| [Cursor](https://cursor.com/docs/agent/hooks) | `~/.cursor/hooks.json` | `~/.cursor/mcp.json` |

Windows 上的 `~` 指个人主目录。自定义了 `CODEX_HOME` 时请使用相应目录。

**本仓库没有发布 npm 包。** 脚本路径留空时生成的 `npx -y inkpaw-mcp` 是发布后使用的模板。确认包的来源和版本前，请使用上面的本机路径，避免把令牌交给同名第三方包。

## 状态与隐私

Hook 随客户端事件自动发送固定状态，包括提交提示时的 `thinking`、调用工具时的 `coding`（Cursor 在编辑文件后触发）和回合停止时的 `done`。Hook 丢弃标准输入，不传提示词、文件内容或工具参数。InkPaw 离线时，Hook 仍允许客户端继续。命令格式为 `node /绝对路径/cli.js --hook 状态 端口 令牌`，也可省略端口和令牌并由调用环境提供下述变量。

MCP 使用 `INKPAW_PORT` 和 `INKPAW_TOKEN` 两个环境变量。可让客户端按需调用以下工具。

| 工具 | 参数示例 | 约束 |
| --- | --- | --- |
| `inkpaw_set_state` | `{"state":"coding","tool":"Codex","note":"整理测试"}` | state 可选 thinking、coding、waiting、done、error、idle。tool 和 note 可省略，分别最多 64 和 280 个 Unicode 码点 |
| `inkpaw_say` | `{"text":"写完啦！"}` | 1 至 280 个码点，不能全是空白 |
| `inkpaw_apply_desk` | `{"theme":"sage"}` | cream、sage、dark、pink、mint |

请求只发往 `http://127.0.0.1:<端口>/agent/status`，使用独立的 Bearer 令牌，不跟随重定向。MCP 工具会把指定的短文案传给桌面，请勿包含隐私信息。配置和剪贴板含有令牌，Hook 的命令行参数也可能在本机进程列表中可见。请勿分享、截图或提交配置。共享电脑可通过环境变量提供令牌并从 Hook 命令移除最后两个参数。

## 验证

在本目录执行 `npm test`。测试启动临时回环服务和真实子进程，检查 MCP 握手、工具列表、请求头、无效参数、鉴权拒绝以及三种客户端的 Hook 命令。无需连接正在运行的 InkPaw，也不会改动客户端配置。

本包采用 [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0/) 许可。
