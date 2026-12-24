//! Managed tools share the same edit and validation code as the Mac helper.
//! Only the settings webview can select providers, never paths or commands.
use crate::{agent, host, js, AppHandle, Manager, Value, SETTINGS};
use serde_json::json;
use std::{path::PathBuf, sync::Mutex};

static EDIT: Mutex<()> = Mutex::new(());

fn helper(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().resource_dir().ok()?.join("inkpaw-connect.exe"))
}

pub fn bind(app: &AppHandle, server: &agent::Server, enable: bool) {
    if let Some(file) = helper(app) {
        let _ = inkpaw_connect::manage_request(
            &file,
            json!({
                "action":if enable {"enable"} else {"pause"},
                "endpoint":{"port":server.port,"token":server.relay_token}
            }),
        );
    }
}

pub fn send(app: &AppHandle, callback: &str, data: Value) {
    if let Some(window) = app.get_webview_window(SETTINGS) {
        let _ = window.eval(format!("window.{callback}?.({data})"));
    }
}

pub fn settings(app: &AppHandle, body: &Value) {
    let Some(window) = app.get_webview_window(SETTINGS) else {
        return;
    };
    if !window.is_visible().unwrap_or(false) || window.is_minimized().unwrap_or(true) {
        return;
    }
    let Some(action @ ("inspect" | "link" | "unlink")) = body["toolAction"].as_str() else {
        return;
    };
    let Some(ids) = body["clients"]
        .as_array()
        .filter(|v| v.len() <= 32)
        .cloned()
    else {
        return;
    };
    if !ids.iter().all(|v| {
        v.as_str().is_some_and(|s| {
            (1..=16).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_lowercase())
        })
    }) {
        return;
    }
    let Some(session) = host(app).agent.as_ref().map(|a| a.relay_token.clone()) else {
        send(app, "inkToolResult", json!({"error":"offline"}));
        return;
    };
    let Some(file) = helper(app) else { return };
    let app = app.clone();
    let action = action.to_owned();
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(_edit) = EDIT.lock() else { return };
        if !host(&app)
            .agent
            .as_ref()
            .is_some_and(|a| a.relay_token == session)
        {
            return;
        }
        let mut result = if file.is_file() || action == "unlink" {
            inkpaw_connect::manage_request(&file, json!({"action":action,"clients":ids}))
        } else {
            json!({"error":"unavailable"})
        };
        {
            let mut h = host(&app);
            let Some(server) = h.agent.as_mut().filter(|a| a.relay_token == session) else {
                return;
            };
            if action == "unlink" {
                for id in &ids {
                    server.seen.remove(id.as_str().unwrap());
                }
            }
            result["seen"] = json!(server.seen);
        }
        if action == "unlink" {
            for id in ids {
                js(&app, &format!("cat.setAgent({{state:'idle',source:{id}}})"));
            }
        }
        send(&app, "inkToolResult", result);
    });
}
