use crate::edit::{Action, Edit};
use crate::files::Result;

use crate::profiles::{Client, Format};

fn source(client: &Client, exe: &str) -> String {
    let script = if client.format == Format::Pi {
        include_str!("pi.mjs")
    } else {
        include_str!("opencode.mjs")
    };
    let prefix = include_str!("plugin-base.mjs")
        .replace("__INKPAW_TOOL__", client.id)
        .replace("'__INKPAW_HELPER__'", &serde_json::to_string(exe).unwrap());
    format!("{prefix}\n{script}")
}

pub fn plugin(client: &Client, exe: &str, raw: Option<&str>, action: Action) -> Result<Edit> {
    let expected = source(client, exe);
    let status = match raw {
        None => "available",
        Some(text) if text == expected => "linked",
        Some(text) => {
            // Leave every byte intact if the user has customized the plugin.
            let old = text
                .lines()
                .nth(2)
                .and_then(|s| s.strip_prefix("const executable = "))
                .and_then(|s| s.strip_suffix(';'))
                .and_then(|s| serde_json::from_str::<String>(s).ok());
            if old.is_some_and(|s| source(client, &s) == text) {
                "repair"
            } else {
                return Err("manual");
            }
        }
    };
    let body = match action {
        Action::Link => Some(expected),
        Action::Unlink => None,
        _ => raw.map(str::to_owned),
    };
    Ok(Edit { body, status })
}
