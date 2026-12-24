//! Only documented, per-user locations. No workspace files, shell discovery, or log readers.
use std::path::{Path, PathBuf};
use std::{env, fs};

#[derive(Clone, Copy, PartialEq)]
pub enum Format {
    Grouped,
    Cursor,
    Copilot,
    Droid,
    Kimi,
    Vibe,
    OpenCode,
    Pi,
    Grok,
    ZCode,
    Antigravity,
}
use Format::*;

pub struct Client {
    pub id: &'static str,
    pub file: &'static str,
    pub format: Format,
    bin: &'static str,
    root: &'static str,
    pub events: &'static [&'static str],
}

const NORMAL: &[&str] = &[
    "UserPromptSubmit",
    "PreToolUse",
    "PermissionRequest",
    "PostToolUse",
    "PostToolUseFailure",
    "Stop",
    "StopFailure",
    "SessionEnd",
];

pub const CLIENTS: &[Client] = &[
    Client {
        id: "codex",
        file: ".codex/hooks.json",
        root: "CODEX_HOME",
        bin: "codex",
        format: Grouped,
        events: &[
            "UserPromptSubmit",
            "PreToolUse",
            "PermissionRequest",
            "PostToolUse",
            "Stop",
            "Interrupt",
            "SessionEnd",
        ],
    },
    Client {
        id: "claude",
        file: ".claude/settings.json",
        root: "CLAUDE_CONFIG_DIR",
        bin: "claude",
        format: Grouped,
        events: NORMAL,
    },
    Client {
        id: "cursor",
        file: ".cursor/hooks.json",
        root: "",
        bin: "cursor",
        format: Cursor,
        events: &[
            "beforeSubmitPrompt",
            "preToolUse",
            "postToolUse",
            "postToolUseFailure",
            "stop",
            "sessionEnd",
        ],
    },
    Client {
        id: "copilot",
        file: ".copilot/hooks/inkpaw.json",
        root: "COPILOT_HOME",
        bin: "copilot",
        format: Copilot,
        events: &[
            "userPromptSubmitted",
            "preToolUse",
            "postToolUse",
            "postToolUseFailure",
            "errorOccurred",
            "agentStop",
            "sessionEnd",
        ],
    },
    Client {
        id: "gemini",
        file: ".gemini/settings.json",
        root: "",
        bin: "gemini",
        format: Grouped,
        events: &[
            "BeforeAgent",
            "BeforeTool",
            "AfterTool",
            "Notification",
            "AfterAgent",
            "SessionEnd",
        ],
    },
    Client {
        id: "kimi",
        file: ".kimi-code/config.toml",
        root: "",
        bin: "kimi",
        format: Kimi,
        events: NORMAL,
    },
    Client {
        id: "qwen",
        file: ".qwen/settings.json",
        root: "",
        bin: "qwen",
        format: Grouped,
        events: &[
            "UserPromptSubmit",
            "PreToolUse",
            "PostToolUse",
            "Notification",
            "PostToolUseFailure",
            "Stop",
            "StopFailure",
            "SessionEnd",
        ],
    },
    Client {
        id: "qoder",
        file: ".qoder/settings.json",
        root: "",
        bin: "qodercli",
        format: Grouped,
        events: NORMAL,
    },
    Client {
        id: "codebuddy",
        file: ".codebuddy/settings.json",
        root: "",
        bin: "codebuddy",
        format: Grouped,
        events: NORMAL,
    },
    Client {
        id: "trae",
        file: ".trae/cli/hooks.json",
        root: "",
        bin: "traecli",
        format: Grouped,
        events: &[
            "UserPromptSubmit",
            "PreToolUse",
            "PostToolUse",
            "Stop",
            "Interrupt",
            "SessionEnd",
        ],
    },
    Client {
        id: "traecn",
        file: ".trae-cn/hooks.json",
        root: "",
        bin: "",
        format: Grouped,
        events: &[
            "UserPromptSubmit",
            "PreToolUse",
            "PostToolUse",
            "Notification",
            "Stop",
        ],
    },
    Client {
        id: "droid",
        file: ".factory/hooks.json",
        root: "",
        bin: "droid",
        format: Droid,
        events: &[
            "UserPromptSubmit",
            "PreToolUse",
            "PostToolUse",
            "PermissionRequest",
            "Stop",
            "SessionEnd",
        ],
    },
    Client {
        id: "antigravity",
        file: ".gemini/config/hooks.json",
        root: "",
        bin: "agy",
        format: Antigravity,
        events: &["PreInvocation", "PreToolUse", "PostToolUse", "Stop"],
    },
    Client {
        id: "zcode",
        file: ".zcode/cli/config.json",
        root: "",
        bin: "zcode",
        format: ZCode,
        events: &[
            "UserPromptSubmit",
            "PreToolUse",
            "PermissionRequest",
            "PostToolUse",
            "PostToolUseFailure",
            "Stop",
        ],
    },
    Client {
        id: "grok",
        file: ".grok/hooks/inkpaw.json",
        root: "",
        bin: "grok",
        format: Grok,
        events: &[
            "UserPromptSubmit",
            "PreToolUse",
            "PostToolUse",
            "PostToolUseFailure",
            "Stop",
            "StopFailure",
            "SessionEnd",
        ],
    },
    Client {
        id: "devin",
        file: ".config/devin/config.json",
        root: "",
        bin: "devin",
        format: Grouped,
        events: &[
            "UserPromptSubmit",
            "PreToolUse",
            "PermissionRequest",
            "PostToolUse",
            "Stop",
            "SessionEnd",
        ],
    },
    Client {
        id: "vibe",
        file: ".vibe/hooks.toml",
        root: "",
        bin: "vibe",
        format: Vibe,
        events: &[
            "pre_agent",
            "pre_tool",
            "post_tool",
            "notification",
            "post_agent",
            "session_end",
        ],
    },
    Client {
        id: "pi",
        file: ".pi/agent/extensions/inkpaw.js",
        root: "PI_CODING_AGENT_DIR",
        bin: "pi",
        format: Pi,
        events: &["busy", "tool", "resume", "failed", "idle", "deleted"],
    },
    Client {
        id: "opencode",
        file: ".config/opencode/plugins/inkpaw.js",
        root: "OPENCODE_CONFIG_DIR",
        bin: "opencode",
        format: OpenCode,
        events: &["busy", "permission", "resume", "failed", "idle", "deleted"],
    },
];

pub fn lookup(id: &str) -> Option<&'static Client> {
    CLIENTS.iter().find(|c| c.id == id)
}

impl Client {
    pub fn path(&self, home: &Path) -> PathBuf {
        #[cfg(windows)]
        if self.id == "devin" {
            if let Some(dir) = env::var_os("APPDATA")
                .map(PathBuf::from)
                .filter(|p| p.is_absolute())
            {
                return dir.join("devin/config.json");
            }
        }
        let default = home.join(self.file);
        if !self.root.is_empty() {
            let base = env::var_os(self.root).map(PathBuf::from);
            if let Some(base) = base.filter(|p| p.is_absolute()) {
                let name = if self.format == OpenCode {
                    "plugins/inkpaw.js"
                } else if self.format == Pi {
                    "extensions/inkpaw.js"
                } else {
                    self.file.split_once('/').unwrap().1
                };
                return base.join(name);
            }
        }
        if self.format == OpenCode {
            if let Some(base) = env::var_os("XDG_CONFIG_HOME")
                .map(PathBuf::from)
                .filter(|p| p.is_absolute())
            {
                return base.join("opencode/plugins/inkpaw.js");
            }
        }
        default
    }

    pub fn detected(&self, path: &Path, home: &Path) -> bool {
        // Never treat the shared .config folder or another TRAE edition as the CLI.
        let parent = path.parent().unwrap();
        let config = match self.format {
            Copilot | OpenCode | Grok | Pi => parent.parent().unwrap_or(parent),
            _ => parent,
        };
        if self.format == Antigravity
            && [
                ".gemini/antigravity-cli",
                ".gemini/antigravity",
                ".gemini/antigravity-ide",
            ]
            .iter()
            .any(|s| home.join(s).is_dir())
        {
            return true;
        }
        if fs::symlink_metadata(config).is_ok() {
            return true;
        }
        if self.bin.is_empty() {
            return false;
        }
        let mut paths = vec![home.join(".local/bin"), home.join(".cargo/bin")];
        if cfg!(windows) {
            if let Some(roaming) = env::var_os("APPDATA") {
                paths.push(PathBuf::from(roaming).join("npm"));
            }
        } else {
            paths.push("/opt/homebrew/bin".into());
            paths.push("/usr/local/bin".into());
        }
        if let Some(value) = env::var_os("PATH") {
            paths.extend(
                env::split_paths(&value)
                    .filter(|p| p.is_absolute())
                    .take(64),
            );
        }
        paths.iter().any(|p| {
            let name = p.join(self.bin);
            if cfg!(windows) {
                name.with_extension("exe").is_file() || name.with_extension("cmd").is_file()
            } else {
                name.is_file()
            }
        })
    }
}
