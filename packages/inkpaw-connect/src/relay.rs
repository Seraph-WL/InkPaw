//! The provider owns stdin. Discard everything except a few lifecycle flags
//! and a short-lived, locally salted grouping key. Never forward hook JSON.
use crate::files;
use crate::profiles::lookup;
use serde::{de::IgnoredAny, Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    io::{self, Read, Write},
    net::{Ipv4Addr, TcpStream},
    path::Path,
    time::Duration,
};

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Endpoint {
    pub port: u16,
    pub token: String,
}

impl Endpoint {
    pub fn valid(&self) -> bool {
        self.port != 0
            && self.token.len() == 32
            && self.token.bytes().all(|b| b.is_ascii_hexdigit())
    }
}

#[derive(Deserialize, Default)]
struct ToolResult {
    error: Option<IgnoredAny>,
}

#[derive(Deserialize)]
struct Hook {
    #[serde(alias = "sessionId", alias = "sessionID")]
    session_id: Option<String>,
    #[serde(alias = "conversationId")]
    conversation_id: Option<String>,
    tool_status: Option<String>,
    #[serde(rename = "terminationReason")]
    termination: Option<String>,
    #[serde(rename = "fullyIdle")]
    fully_idle: Option<bool>,
    agent_id: Option<String>,
    #[serde(alias = "parentSessionId", alias = "parent_session_id")]
    parent_session: Option<String>,
    #[serde(alias = "notificationType")]
    notification_type: Option<String>,
    status: Option<String>,
    #[serde(skip)]
    tool_response: Option<ToolResult>,
}

#[derive(Serialize)]
struct Packet<'a> {
    state: &'static str,
    source: &'a str,
    session: String,
}

fn state(client: &str, event: &str, input: &Hook) -> Option<&'static str> {
    // A delegated tool or child completion must not end the parent's turn.
    if input.parent_session.is_some() || (client == "claude" && input.agent_id.is_some()) {
        return None;
    }
    Some(match event {
        "UserPromptSubmit"
        | "userPromptSubmitted"
        | "beforeSubmitPrompt"
        | "BeforeAgent"
        | "busy"
        | "PreInvocation"
        | "pre_agent" => "thinking",
        "PreToolUse" | "preToolUse" | "BeforeTool" | "pre_tool" | "tool" => "coding",
        "notification" => match input.notification_type.as_deref() {
            Some("approval_requested" | "question_asked") => "waiting",
            Some("turn_failed") => "error",
            _ => return None,
        },
        "post_tool" if input.tool_status.as_deref() == Some("failure") => "error",
        "post_tool" => "working",
        "Stop" if client == "antigravity" => match input.termination.as_deref() {
            Some("ERROR") => "error",
            Some("USER_CANCELED") => "idle",
            _ if input.fully_idle == Some(false) => "working",
            _ => "done",
        },
        "PermissionRequest" | "permission" => "waiting",
        "Notification"
            if matches!(
                input.notification_type.as_deref(),
                Some("ToolPermission" | "permission_prompt")
            ) =>
        {
            "waiting"
        }
        "AfterTool"
            if input
                .tool_response
                .as_ref()
                .is_some_and(|r| r.error.is_some()) =>
        {
            "error"
        }
        "PostToolUse" | "postToolUse" | "AfterTool" | "resume" => "working",
        "PostToolUseFailure" | "postToolUseFailure" | "StopFailure" | "errorOccurred"
        | "failed" => "error",
        "stop" if input.status.as_deref() == Some("error") => "error",
        "stop" if input.status.as_deref() == Some("aborted") => "idle",
        "Stop" | "stop" | "agentStop" | "AfterAgent" | "idle" | "post_agent" => "done",
        "SessionEnd" | "sessionEnd" | "Interrupt" | "deleted" | "session_end" => "idle",
        _ => return None,
    })
}

fn packet<'a>(client: &'a str, event: &str, raw: &[u8], token: &str) -> Option<Packet<'a>> {
    let profile = lookup(client)?;
    if !profile.events.contains(&event) {
        return None;
    }
    let mut input: Hook = serde_json::from_slice(raw).ok()?;
    if client == "gemini" && event == "AfterTool" {
        #[derive(Deserialize)]
        struct ToolEvent {
            tool_response: Option<ToolResult>,
        }
        input.tool_response = serde_json::from_slice::<ToolEvent>(raw).ok()?.tool_response;
    }
    let state = state(client, event, &input)?;
    let id = input
        .conversation_id
        .or(input.session_id)
        .unwrap_or_default();
    if id.len() > 512 {
        return None;
    }
    let digest = Sha256::new()
        .chain_update(token)
        .chain_update(client)
        .chain_update([0])
        .chain_update(id)
        .finalize();
    Some(Packet {
        state,
        source: client,
        session: format!("{digest:x}")[..24].to_owned(),
    })
}

pub fn run(dir: &Path, client: &str, event: &str, mut bytes: impl Read) -> Option<()> {
    let profile = lookup(client)?;
    if !profile.events.contains(&event) {
        return None;
    }
    let mut raw = Vec::new();
    // Read the hook even when InkPaw is paused. Some clients treat EPIPE as
    // a failed hook. Keep memory bounded even with very large tool responses.
    const MAX: u64 = 1024 * 1024;
    (&mut bytes).take(MAX + 1).read_to_end(&mut raw).ok()?;
    if raw.len() as u64 > MAX {
        io::copy(&mut bytes, &mut io::sink()).ok()?;
        return None;
    }
    // Some tools also import the user's Claude/Cursor files. Only their own
    // opted-in adapter may report these events; never count inherited hooks twice.
    if (client == "claude" || client == "cursor")
        && (std::env::var_os("GROK_HOOK_EVENT").is_some()
            || std::env::var_os("DEVIN_PROJECT_DIR").is_some())
    {
        return None;
    }
    let file = files::read(&dir.join("live.json")).ok()??;
    let endpoint: Endpoint = serde_json::from_str(&file).ok()?;
    if !endpoint.valid() || !dir.join(client).is_file() {
        return None;
    }
    let data = packet(client, event, &raw, &endpoint.token)?;
    let body = serde_json::to_string(&data).ok()?;
    let timeout = Duration::from_millis(120);
    let port = endpoint.port;
    let mut socket =
        TcpStream::connect_timeout(&(Ipv4Addr::LOCALHOST, port).into(), timeout).ok()?;
    socket.set_write_timeout(Some(timeout)).ok()?;
    socket.set_read_timeout(Some(timeout)).ok()?;
    write!(socket,"POST /agent/status HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAuthorization: Bearer {}\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{body}",endpoint.token,body.len()).ok()?;
    let _ = socket.read(&mut [0; 256]);
    Some(())
}
