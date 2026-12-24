//! Shared by the signed macOS helper and the in-process Windows settings host.
mod edit;
mod files;
mod manage;
mod plugins;
mod profiles;
pub mod relay;

use serde_json::{json, Value};
use std::{
    env,
    path::{Path, PathBuf},
};

pub fn paths() -> Option<(PathBuf, PathBuf)> {
    let home = PathBuf::from(env::var_os(if cfg!(windows) {
        "USERPROFILE"
    } else {
        "HOME"
    })?);
    if !home.is_absolute() {
        return None;
    }
    #[cfg(windows)]
    let base = PathBuf::from(env::var_os("LOCALAPPDATA")?);
    #[cfg(not(windows))]
    let base = home.join("Library/Application Support");
    if !base.is_absolute() {
        return None;
    }
    Some((home, base.join("InkPaw/Connections")))
}

pub fn manage_request(helper: &Path, request: Value) -> Value {
    let Some((home, dir)) = paths() else {
        return json!({"error":"unavailable"});
    };
    let Some(name) = helper.to_str().filter(|_| helper.is_absolute()) else {
        return json!({"error":"unavailable"});
    };
    let exe = name.trim_start_matches(r"\\?\").to_owned();
    let Ok(request) = serde_json::from_value(request) else {
        return json!({"error":"invalid"});
    };
    manage::Manager { home, dir, exe }
        .handle(request)
        .unwrap_or_else(|e| json!({"error":e}))
}
