use crate::{
    edit::{self, Action},
    files::{self, Result},
    profiles::{lookup, Client, CLIENTS},
    relay::Endpoint,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
};
use toml_edit::DocumentMut;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    action: String,
    #[serde(default)]
    clients: Vec<String>,
    endpoint: Option<Endpoint>,
}

pub struct Manager {
    pub home: PathBuf,
    pub dir: PathBuf,
    pub exe: String,
}

fn label(path: &Path, home: &Path) -> String {
    match path.strip_prefix(home) {
        Ok(p) => format!("~/{}", p.display()).replace('\\', "/"),
        Err(_) => path.display().to_string(),
    }
}

fn external(client: &Client, path: &Path) -> Result<()> {
    // A second source at the same scope can shadow the user's own rules.
    if matches!(client.id, "trae" | "codex") {
        let config = path.with_file_name(if client.id == "trae" {
            "traecli.toml"
        } else {
            "config.toml"
        });
        if let Some(raw) = files::read(&config)? {
            let d = raw.parse::<DocumentMut>().map_err(|_| "invalid")?;
            let flags = d.get("features");
            if ["hooks", "codex_hooks"]
                .iter()
                .any(|k| flags.and_then(|x| x.get(k)).and_then(|x| x.as_bool()) == Some(false))
            {
                return Err("disabled");
            }
            if let Some(table) = d.get("hooks") {
                if table.get("enabled").and_then(|x| x.as_bool()) == Some(false) {
                    return Err("disabled");
                }
                if client.id == "trae" || table.to_string().contains("inkpaw-") {
                    return Err("manual");
                }
            }
        }
    }
    Ok(())
}

impl Manager {
    pub fn handle(&self, req: Request) -> Result<Value> {
        let live = self.dir.join("live.json");
        let action = match req.action.as_str() {
            "enable" => {
                let endpoint = req.endpoint.filter(|e| e.valid()).ok_or("invalid")?;
                files::set_private(&live, Some(&serde_json::to_string(&endpoint).unwrap()))?;
                return Ok(json!({"ready":true}));
            }
            "pause" => {
                // A previous process exiting late must not revoke a newer one.
                if let Some(value) = files::read(&live)? {
                    let current =
                        serde_json::from_str::<Endpoint>(&value).map_err(|_| "invalid")?;
                    if req
                        .endpoint
                        .as_ref()
                        .is_some_and(|e| e.token == current.token)
                    {
                        files::write(&live, Some(&value), None, true)?;
                    }
                }
                return Ok(json!({"ready":false}));
            }
            "inspect" => Action::Inspect,
            "link" => Action::Link,
            "unlink" => Action::Unlink,
            _ => return Err("invalid"),
        };
        let requested: HashSet<&str> = req.clients.iter().map(String::as_str).collect();
        if requested.len() != req.clients.len()
            || requested.iter().any(|id| lookup(id).is_none())
            || (action != Action::Inspect && requested.is_empty())
        {
            return Err("invalid");
        }
        if !live.is_file() {
            return Err("offline");
        }
        let mut profiles = Vec::with_capacity(CLIENTS.len());
        for client in CLIENTS {
            let op = if requested.contains(client.id) {
                action
            } else {
                Action::Inspect
            };
            let file = client.path(&self.home);
            let marker = self.dir.join(client.id);
            let outcome = self.apply(client, &file, &marker, op);
            let enabled = marker.is_file();
            let status = match outcome {
                Ok(s) => s,
                Err(e) => e,
            };
            profiles.push(
                json!({"id":client.id,"path":label(&file,&self.home),"status":status,
                "enabled":enabled,"failed":op!=Action::Inspect && outcome.is_err()}),
            );
        }
        Ok(json!({"profiles":profiles,"ready":true}))
    }

    fn apply(
        &self,
        client: &Client,
        path: &Path,
        marker: &Path,
        action: Action,
    ) -> Result<&'static str> {
        let granted = files::read(marker)?;
        // Revocation takes effect even for a client that cached an older rule.
        if action == Action::Unlink {
            files::set_private(marker, None)?;
        }
        if !client.detected(path, &self.home) && !path.is_file() {
            return if action == Action::Link {
                Err("missing")
            } else {
                Ok("missing")
            };
        }
        if action != Action::Unlink {
            external(client, path)?;
        }
        let raw = files::read(path)?;
        let mut edited = edit::edit(client, &self.exe, raw.as_deref(), action)?;
        if action == Action::Inspect {
            return Ok(match edited.status {
                "linked" if granted.is_none() => "repair",
                "available" if granted.is_some() => "repair",
                s => s,
            });
        }
        let created = raw.is_none() || granted.as_deref() == Some("created");
        if action == Action::Unlink && created && edited.body.as_deref().is_some_and(empty_config) {
            edited.body = None;
        }
        if action == Action::Link
            && edit::edit(client, &self.exe, edited.body.as_deref(), Action::Inspect)?.status
                != "linked"
        {
            return Err("invalid");
        }
        files::write(path, raw.as_deref(), edited.body.as_deref(), false)?;
        if action == Action::Link {
            if let Err(e) =
                files::set_private(marker, Some(if created { "created" } else { "linked" }))
            {
                files::write(path, edited.body.as_deref(), raw.as_deref(), false)?;
                return Err(e);
            }
            Ok("linked")
        } else {
            Ok("available")
        }
    }
}

fn empty_config(body: &str) -> bool {
    body.trim().is_empty()
        || serde_json::from_str::<Value>(body)
            .is_ok_and(|v| v == json!({}) || v == json!({"version":1}))
}
