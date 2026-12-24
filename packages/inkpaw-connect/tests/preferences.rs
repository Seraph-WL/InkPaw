//! Process-level isolation also exercises a moved app and alternate user config roots.
use serde_json::{json, Value};
use std::{
    fs,
    io::Write,
    path::Path,
    process::{Command, Stdio},
};
use tempfile::TempDir;

struct Fixture {
    dir: TempDir,
}

impl Fixture {
    fn new() -> Self {
        let result = Fixture {
            dir: tempfile::tempdir().unwrap(),
        };
        fs::create_dir(result.home().join("my-codex")).unwrap();
        let start = result.manage(
            None,
            json!({"action":"enable","endpoint":{"port":35557,"token":"b".repeat(32)}}),
        );
        assert_eq!(start["ready"], true);
        result
    }
    fn home(&self) -> std::path::PathBuf {
        let dir = self.dir.path().canonicalize().unwrap();
        #[cfg(windows)]
        let dir = std::path::PathBuf::from(dir.to_str().unwrap().trim_start_matches(r"\\?\"));
        dir
    }
    fn manage(&self, exe: Option<&Path>, body: Value) -> Value {
        let home = self.home();
        let mut cmd =
            Command::new(exe.unwrap_or_else(|| Path::new(env!("CARGO_BIN_EXE_inkpaw-connect"))));
        cmd.env_clear()
            .env("PATH", &home)
            .env("HOME", &home)
            .env("USERPROFILE", &home)
            .env("APPDATA", &home)
            .env("LOCALAPPDATA", &home)
            .env("CODEX_HOME", home.join("my-codex"));
        #[cfg(windows)]
        if let Some(system) = std::env::var_os("SystemRoot") {
            cmd.env("SystemRoot", system);
        }
        let mut sub = cmd
            .current_dir(&home)
            .arg("--manage")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        sub.stdin
            .take()
            .unwrap()
            .write_all(body.to_string().as_bytes())
            .unwrap();
        let reply = sub.wait_with_output().unwrap();
        assert!(reply.status.success() && reply.stderr.is_empty());
        let reply: Value = serde_json::from_slice(&reply.stdout).unwrap();
        assert!(!reply.to_string().contains(&"b".repeat(32)));
        reply
    }
    fn codex(&self, exe: Option<&Path>, action: &str) -> String {
        let response = self.manage(exe, json!({"action":action,"clients":["codex"]}));
        let item = response["profiles"]
            .as_array()
            .unwrap()
            .iter()
            .find(|p| p["id"] == "codex")
            .unwrap();
        assert_eq!(item["path"], "~/my-codex/hooks.json");
        item["status"].as_str().unwrap().to_owned()
    }
}

#[test]
fn does_not_edit_trust_or_shadow_a_disabled_tool() {
    let f = Fixture::new();
    let config = f.home().join("my-codex/config.toml");
    let body = "# keep me\n[features]\nhooks = false\n";
    fs::write(&config, body).unwrap();
    assert_eq!(f.codex(None, "link"), "disabled");
    assert_eq!(fs::read_to_string(config).unwrap(), body);
    assert!(!f.home().join("my-codex/hooks.json").exists());
    assert!(!f.home().join(".codex").exists());
}

#[test]
fn moving_the_helper_requires_explicit_repair() {
    let f = Fixture::new();
    let config = f.home().join("my-codex/hooks.json");
    let original = json!({"note":"do not change","hooks":{"Stop":[{"hooks":[{"type":"command","command":"other-tool"}]}]}});
    fs::write(&config, original.to_string()).unwrap();
    assert_eq!(f.codex(None, "link"), "linked");
    let old = fs::read(&config).unwrap();
    let old_bin = Path::new(env!("CARGO_BIN_EXE_inkpaw-connect"));
    let moved = f.home().join("墨爪 2").join(old_bin.file_name().unwrap());
    fs::create_dir(moved.parent().unwrap()).unwrap();
    fs::copy(old_bin, &moved).unwrap();
    assert_eq!(f.codex(Some(&moved), "inspect"), "repair");
    assert_eq!(fs::read(&config).unwrap(), old);
    assert_eq!(f.codex(Some(&moved), "link"), "linked");
    let changed = fs::read_to_string(&config).unwrap();
    assert!(changed.contains("墨爪 2"));
    assert_eq!(changed.matches("--inkpaw-event codex Stop").count(), 1);
    assert_eq!(f.codex(Some(&moved), "unlink"), "available");
    let removed: Value = serde_json::from_slice(&fs::read(config).unwrap()).unwrap();
    assert_eq!(removed, original);
}

#[test]
fn link_rejects_paths_and_unrecognized_provider_ids() {
    let f = Fixture::new();
    for request in [
        json!({"action":"link","clients":["codex"],"file":"/outside"}),
        json!({"action":"link","clients":["codex","../x"]}),
        json!({"action":"link","clients":["codex","codex"]}),
        json!({"action":"link","clients":[]}),
        json!({"action":"approve","clients":["codex"]}),
    ] {
        assert_eq!(f.manage(None, request)["error"], "invalid");
    }
    assert_eq!(f.codex(None, "inspect"), "available");
    assert!(!f.home().join("my-codex/hooks.json").exists());
}

#[test]
fn unsafe_user_edits_require_manual_review() {
    let f = Fixture::new();
    let config = f.home().join("my-codex/hooks.json");
    assert_eq!(f.codex(None, "link"), "linked");
    let mut value: Value = serde_json::from_slice(&fs::read(&config).unwrap()).unwrap();
    value["hooks"]["Stop"][0]["hooks"][0]["enabled"] = json!(false);
    fs::write(&config, value.to_string()).unwrap();
    assert_eq!(f.codex(None, "link"), "manual");
    assert_eq!(fs::read_to_string(&config).unwrap(), value.to_string());
    f.codex(None, "unlink");
    let kept: Value = serde_json::from_slice(&fs::read(&config).unwrap()).unwrap();
    assert_eq!(kept["hooks"]["Stop"], value["hooks"]["Stop"]);
}
