//! Produce the smallest possible edit. Look for the whole generated handler,
//! not just a substring of a user's script. A modified handler requires review.
use crate::files::Result;
use crate::profiles::{Client, Format::*};
use jsonc_parser::{
    cst::{CstInputValue, CstObject, CstRootNode},
    ParseOptions,
};
use serde_json::{json, Value};
use std::collections::HashSet;
use toml_edit::{value, ArrayOfTables, DocumentMut, Item, Table};

#[derive(Clone, Copy, PartialEq)]
pub enum Action {
    Inspect,
    Link,
    Unlink,
}
use Action::*;

pub struct Edit {
    pub status: &'static str,
    pub body: Option<String>,
}

fn command(bin: &str, client: &Client, event: &str) -> String {
    format!("\"{bin}\" --inkpaw-event {} {event}", client.id)
}

fn entry(client: &Client, event: &str, exe: &str) -> Value {
    let run = command(exe, client, event);
    match client.format {
        Cursor => json!({"command":run}),
        ZCode => {
            json!({"hooks":[{"type":"process","command":exe,"args":["--inkpaw-event",client.id,event],"timeoutMs":3000}]})
        }
        Antigravity if matches!(event, "PreInvocation" | "Stop") => {
            json!({"type":"command","command":run,"timeout":3})
        }
        Antigravity => {
            json!({"matcher":"*", "hooks":[{"type":"command","command":run,"timeout":3}]})
        }
        Copilot => {
            json!({"type":"command","exec":exe,"args":["--inkpaw-event",client.id,event],"timeoutSec":3})
        }
        _ => {
            let timeout = if client.id == "gemini" { 3000 } else { 3 };
            let mut group = json!({"hooks":[{"type":"command","command":run,"timeout":timeout}]});
            if event == "Notification" {
                group["matcher"] = json!(if client.id == "gemini" {
                    "ToolPermission"
                } else {
                    "permission_prompt"
                });
            }
            group
        }
    }
}

fn old_executable<'a>(line: &'a str, client: &Client, event: &str) -> Option<&'a str> {
    let file = line
        .strip_prefix('"')?
        .strip_suffix(&format!("\" --inkpaw-event {} {event}", client.id))?;
    is_helper(file).then_some(file)
}

fn is_helper(file: &str) -> bool {
    let name = file.rsplit(['/', '\\']).next();
    matches!(name, Some("inkpaw-connect" | "inkpaw-connect.exe"))
        && !file.contains(['\n', '\r', '"'])
}

fn is_ours(client: &Client, event: &str, v: &Value) -> bool {
    let bin = match client.format {
        Copilot => v["exec"].as_str().filter(|p| is_helper(p)),
        ZCode => v["hooks"]
            .get(0)
            .and_then(|h| h["command"].as_str())
            .filter(|p| is_helper(p)),
        Antigravity if matches!(event, "PreInvocation" | "Stop") => v["command"]
            .as_str()
            .and_then(|s| old_executable(s, client, event)),
        Cursor => v["command"]
            .as_str()
            .and_then(|s| old_executable(s, client, event)),
        _ => v["hooks"]
            .get(0)
            .and_then(|h| h["command"].as_str())
            .and_then(|s| old_executable(s, client, event)),
    };
    bin.is_some_and(|p| entry(client, event, p) == *v)
}

fn input(v: Value) -> CstInputValue {
    match v {
        Value::Object(o) => {
            CstInputValue::Object(o.into_iter().map(|(k, v)| (k, input(v))).collect())
        }
        Value::Array(a) => CstInputValue::Array(a.into_iter().map(input).collect()),
        Value::String(s) => CstInputValue::String(s),
        Value::Bool(b) => CstInputValue::Bool(b),
        Value::Number(n) => CstInputValue::Number(n.to_string()),
        Value::Null => CstInputValue::Null,
    }
}

fn unique(obj: &CstObject) -> Result<()> {
    let mut keys = HashSet::new();
    for p in obj.properties() {
        let key = p
            .name()
            .ok_or("invalid")?
            .decoded_value()
            .map_err(|_| "invalid")?;
        if !keys.insert(key) {
            return Err("invalid");
        }
    }
    Ok(())
}

fn parse(raw: &str) -> Result<CstRootNode> {
    let options = ParseOptions {
        allow_comments: true,
        allow_trailing_commas: true,
        allow_missing_commas: false,
        allow_loose_object_property_names: false,
        allow_single_quoted_strings: false,
        allow_hexadecimal_numbers: false,
        allow_unary_plus_numbers: false,
        allow_bare_decimal_point_numbers: false,
        allow_non_finite_numbers: false,
        allow_extended_string_escapes: false,
    };
    CstRootNode::parse(raw, &options).map_err(|_| "invalid")
}

fn conflict(s: &str) -> bool {
    s.contains("--inkpaw-event") || (s.contains("inkpaw-mcp") && s.contains("--hook"))
}

fn status(owned: usize, complete: bool) -> &'static str {
    if complete {
        "linked"
    } else if owned > 0 {
        "repair"
    } else {
        "available"
    }
}

fn json_file(client: &Client, exe: &str, raw: Option<&str>, action: Action) -> Result<Edit> {
    let original = raw.unwrap_or("{}\n");
    let bom = if original.starts_with('\u{feff}') {
        "\u{feff}"
    } else {
        ""
    };
    let doc = parse(&original[bom.len()..])?;
    let root = doc.object_value().ok_or("invalid")?;
    unique(&root)?;
    let settings = root.to_serde_value().ok_or("invalid")?;
    if action != Unlink
        && (settings["disableAllHooks"] == true
            || settings["hooksEnabled"] == false
            || settings["hooksConfig"]["enabled"] == false
            || settings["hooks"]["enabled"] == false
            || client.format == Antigravity && settings["InkPaw"]["enabled"] == false)
    {
        return Err("disabled");
    }
    if matches!(client.format, Cursor | Copilot) {
        if root.get("version").is_none() {
            if action == Link {
                root.append("version", 1.into());
            }
        } else if settings["version"] != 1 {
            return Err("invalid");
        }
    }
    // Each tool defines its own envelope. Remember the parents so unlinking
    // can prune only empty objects on the path we just edited.
    let route: &[&str] = match client.format {
        Droid => &[],
        ZCode => &["hooks", "events"],
        Antigravity => &["InkPaw"],
        _ => &["hooks"],
    };
    let mut parents = vec![];
    let mut hooks = root.clone();
    for &key in route {
        parents.push((hooks.clone(), key));
        hooks = hooks.object_value_or_create(key).ok_or("invalid")?;
        unique(&hooks)?;
    }
    let mut owned = 0;
    let mut complete = true;
    let mut changed = false;
    for event in client.events {
        let expected = entry(client, event, exe);
        let mut removed_here = false;
        if hooks.get(event).is_none() && action != Link {
            complete = false;
            continue;
        }
        let rules = hooks.array_value_or_create(event).ok_or("invalid")?;
        let mut found = false;
        for rule in rules.elements() {
            let v = rule.to_serde_value().ok_or("invalid")?;
            if !v.is_object() {
                return Err("invalid");
            }
            if is_ours(client, event, &v) {
                owned += 1;
                if action != Unlink && !found && v == expected {
                    found = true;
                    continue;
                }
                complete = false;
                if action != Inspect {
                    rule.remove();
                    changed = true;
                    removed_here = true;
                }
            } else if action != Unlink && conflict(&v.to_string()) {
                return Err("manual");
            }
        }
        if !found {
            complete = false;
            if action == Link {
                rules.append(input(expected));
                changed = true;
            }
        }
        if action == Unlink
            && rules.elements().is_empty()
            && removed_here
            && rules
                .to_string()
                .chars()
                .all(|c| c.is_whitespace() || "[]".contains(c))
        {
            if let Some(p) = hooks.get(event) {
                p.remove();
            }
        }
    }
    if action == Unlink && changed {
        for (parent, prop) in parents.into_iter().rev() {
            if !hooks.properties().is_empty()
                || !hooks
                    .to_string()
                    .chars()
                    .all(|c| c.is_whitespace() || "{}".contains(c))
            {
                break;
            }
            if let Some(p) = parent.get(prop) {
                p.remove();
            }
            hooks = parent;
        }
    }
    let mut body = raw.map(str::to_owned);
    if changed {
        let edited = format!("{bom}{doc}");
        let again = parse(&edited[bom.len()..])?;
        if again.object_value().is_none() {
            return Err("invalid");
        }
        if serde_json::from_str::<Value>(&original[bom.len()..]).is_ok()
            && serde_json::from_str::<Value>(&edited[bom.len()..]).is_err()
        {
            return Err("invalid");
        }
        body = Some(edited);
    }
    Ok(Edit {
        status: status(owned, complete),
        body,
    })
}

fn toml_file(client: &Client, exe: &str, raw: Option<&str>, action: Action) -> Result<Edit> {
    let mut doc = raw
        .unwrap_or("")
        .parse::<DocumentMut>()
        .map_err(|_| "invalid")?;
    if !doc.contains_key("hooks") {
        doc["hooks"] = Item::ArrayOfTables(ArrayOfTables::new());
    }
    let tables = doc["hooks"].as_array_of_tables_mut().ok_or("manual")?;
    let vibe = client.format == Vibe;
    let field = if vibe { "type" } else { "event" };
    let mut seen = HashSet::new();
    let mut remove = Vec::new();
    for (i, t) in tables.iter().enumerate() {
        let cmd = t.get("command").and_then(Item::as_str).ok_or("invalid")?;
        let event = t.get(field).and_then(Item::as_str).ok_or("invalid")?;
        let named = t.get("name").and_then(Item::as_str) == Some(&format!("inkpaw_{event}"));
        if (!vibe && t.len() == 3 || vibe && t.len() == 4 && named)
            && client.events.contains(&event)
            && old_executable(cmd, client, event).is_some()
            && t.get("timeout").and_then(Item::as_integer) == Some(3)
        {
            if action == Unlink
                || cmd != command(exe, client, event)
                || !seen.insert(event.to_string())
            {
                remove.push(i);
            }
        } else if action != Unlink && (conflict(cmd) || (vibe && named)) {
            return Err("manual");
        }
    }
    let complete = seen.len() == client.events.len() && remove.is_empty();
    let owned = seen.len() + remove.len();
    if action != Inspect {
        for i in remove.iter().rev() {
            tables.remove(*i);
        }
    }
    if action == Link {
        for event in client.events.iter().filter(|e| !seen.contains(**e)) {
            let mut hook = Table::new();
            if vibe {
                hook["name"] = value(format!("inkpaw_{event}"));
            }
            hook[field] = value(*event);
            hook["command"] = value(command(exe, client, event));
            hook["timeout"] = value(3);
            tables.push(hook);
        }
    }
    let body = if action == Link && !complete || action == Unlink && owned > 0 {
        let result = doc.to_string();
        result.parse::<DocumentMut>().map_err(|_| "invalid")?;
        Some(result)
    } else {
        raw.map(str::to_owned)
    };
    Ok(Edit {
        status: status(owned, complete),
        body,
    })
}

pub fn edit(client: &Client, exe: &str, raw: Option<&str>, action: Action) -> Result<Edit> {
    if !is_helper(exe)
        || exe
            .chars()
            .any(|c| c.is_control() || "\"“”„‟$`%!".contains(c))
    {
        return Err("unsafe");
    }
    match client.format {
        Kimi | Vibe => toml_file(client, exe, raw, action),
        OpenCode | Pi => crate::plugins::plugin(client, exe, raw, action),
        _ => json_file(client, exe, raw, action),
    }
}
