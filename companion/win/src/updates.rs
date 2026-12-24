//! Signed, current-user NSIS updates. Only the update window can request an
//! installation. It never supplies a URL, a filename or a verification key.
use super::{host, AppHandle, Manager, Store, DEV, PANEL, SETTINGS};
use reqwest::{redirect, ClientBuilder, Url};
use semver::Version;
use serde_json::{json, Value};
use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri_plugin_updater::{Update, Updater, UpdaterExt};
use tokio::sync::oneshot;

const FEED: &str = "https://inkpaw.wgpstudio.site/updates/latest.json";
const BACKUP: &str = "https://github.com/Seraph-WL/InkPaw/releases/latest/download/latest.json";
const RELEASES: &str = "https://github.com/Seraph-WL/InkPaw/releases/download/";
const INSTALLER: &str = "InkPaw-Windows-x64-setup.exe";
const TARGET: &str = "windows-x86_64";
const DAY: u64 = 86_400;
const MAX_FEED: u64 = 1_048_576;
const MAX_PACKAGE: u64 = 256 * 1_048_576;
type Result<T> = std::result::Result<T, &'static str>;

fn supported() -> bool {
    cfg!(all(windows, target_arch = "x86_64")) && !DEV
}

fn allowed_redirect(url: &Url) -> bool {
    if url.scheme() != "https"
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
    {
        return false;
    }
    match url.host_str() {
        // GitHub resolves "latest" to the tag before serving a signed CDN link.
        Some("github.com") => url
            .as_str()
            .strip_prefix(RELEASES)
            .and_then(|rest| rest.split_once('/'))
            .is_some_and(|(tag, file)| {
                file == "latest.json" && !tag.is_empty() && !tag.contains('%')
            }),
        Some("release-assets.githubusercontent.com" | "objects.githubusercontent.com") => {
            url.path().starts_with("/github-production-release-asset/")
        }
        _ => false,
    }
}

fn client(builder: ClientBuilder) -> ClientBuilder {
    builder
        .https_only(true)
        .referer(false)
        .connect_timeout(Duration::from_secs(8))
        .redirect(redirect::Policy::custom(|next| {
            if next.previous().len() < 5 && allowed_redirect(next.url()) {
                next.follow()
            } else {
                next.error("unexpected update redirect")
            }
        }))
}

fn network(error: reqwest::Error) -> &'static str {
    if error.is_timeout() {
        "timeout"
    } else if error.is_connect() {
        "offline"
    } else if error.is_redirect() {
        "invalid"
    } else {
        "error"
    }
}

fn failure(error: tauri_plugin_updater::Error) -> &'static str {
    use tauri_plugin_updater::Error::*;
    match error {
        Reqwest(e) => network(e),
        Base64(_)
        | SignatureUtf8(_)
        | Minisign(_)
        | MissingSignedVersion
        | SignedVersionMismatch { .. }
        | InvalidUpdaterFormat => "invalid",
        _ => "error",
    }
}

fn newer(current: &Version, release: &Version) -> bool {
    release.pre.is_empty() && release.cmp_precedence(current).is_gt()
}

fn updater<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<Updater> {
    let handle = app.clone();
    app.updater_builder()
        .target(TARGET)
        .version_comparator(|current, release| newer(&current, &release.version))
        .configure_client(client)
        // The plugin's default cleanup hides every window and destroys the
        // tray *before* ShellExecute. Keep the UI recoverable if launch fails.
        .on_before_exit(move || {
            if let Some(icon) = handle.tray_by_id(super::TRAY) {
                let _ = icon.set_visible(false);
            }
        })
        .build()
        .map_err(failure)
}

// Read the small static manifest separately to bound its size and distinguish
// an unpublished feed (404) from a server failure. The Tauri updater interprets
// it, enforces the signed version and owns the download and installation.
fn site_installer(version: &str) -> String {
    format!("https://inkpaw.wgpstudio.site/downloads/InkPaw-Setup-{version}-x64.exe")
}

fn retryable(reason: &str) -> bool {
    matches!(reason, "offline" | "timeout" | "unpublished" | "error")
}

async fn manifest_at(feed: &str) -> Result<Value> {
    let response = client(reqwest::Client::builder())
        .user_agent("InkPaw")
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(network)?
        .get(feed)
        .send()
        .await
        .map_err(network)?;
    read_manifest(response).await
}

async fn manifest() -> Result<Value> {
    match manifest_at(FEED).await {
        Err(e) if retryable(e) => manifest_at(BACKUP).await,
        result => result,
    }
}

async fn read_manifest(mut response: reqwest::Response) -> Result<Value> {
    match response.status().as_u16() {
        404 => return Err("unpublished"),
        200 if response.content_length().is_none_or(|n| n <= MAX_FEED) => {}
        200 => return Err("invalid"),
        _ => return Err("error"),
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network)? {
        if (bytes.len() + chunk.len()) as u64 > MAX_FEED {
            return Err("invalid");
        }
        bytes.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&bytes).map_err(|_| "invalid")
}

fn candidate(updater: &Updater, raw: Value) -> Result<Option<Update>> {
    let Some(version) = raw["version"].as_str() else {
        return Err("invalid");
    };
    if !raw["platforms"][TARGET].is_object()
        || version.len() > 64
        || Version::parse(version.strip_prefix('v').unwrap_or(version)).is_err()
        || raw["draft"] == true
        || raw["prerelease"] == true
    {
        return Err("invalid");
    }
    let Some(update) = updater.restore_update(raw).map_err(|_| "invalid")? else {
        return Ok(None);
    };
    let expected = format!("{RELEASES}v{}/{INSTALLER}", update.version);
    if (update.download_url.as_str() != expected && update.download_url.as_str() != site_installer(&update.version))
        || update.raw_json["platforms"][TARGET]["url"] != update.download_url.as_str()
        || update.signature.is_empty()
        || update.signature.len() > 8192
    {
        return Err("invalid");
    }
    Ok(Some(update))
}

struct Cache(PathBuf);

impl Cache {
    fn new(app: &AppHandle) -> Result<Self> {
        app.path()
            .app_cache_dir()
            .map(|p| Self(p.join("updates")))
            .map_err(|_| "error")
    }

    fn write(&self, name: &str, bytes: &[u8]) -> std::io::Result<()> {
        fs::create_dir_all(&self.0)?;
        let mut temp = tempfile::NamedTempFile::new_in(&self.0)?;
        temp.write_all(bytes)?;
        temp.as_file().sync_all()?;
        temp.persist(self.0.join(name))?;
        Ok(())
    }

    fn store(&self, update: &Update, bytes: &[u8]) -> Result<()> {
        if !bytes.starts_with(b"MZ") || bytes.len() as u64 > MAX_PACKAGE {
            return Err("invalid");
        }
        self.write("package.bin", bytes).map_err(|_| "error")?;
        self.write("latest.json", update.raw_json.to_string().as_bytes())
            .map_err(|_| "error")
    }

    fn read(path: &Path, limit: u64) -> Result<Vec<u8>> {
        let mut bytes = Vec::new();
        fs::File::open(path)
            .map_err(|_| "error")?
            .take(limit + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "error")?;
        if bytes.len() as u64 > limit {
            return Err("invalid");
        }
        Ok(bytes)
    }

    fn package(&self) -> Result<Vec<u8>> {
        let bytes = Self::read(&self.0.join("package.bin"), MAX_PACKAGE)?;
        if !bytes.starts_with(b"MZ") {
            return Err("invalid");
        }
        Ok(bytes)
    }

    fn restore(&self, updater: &Updater) -> Result<Option<Update>> {
        let bytes = Self::read(&self.0.join("latest.json"), MAX_FEED)?;
        let raw = serde_json::from_slice(&bytes).map_err(|_| "invalid")?;
        let Some(update) = candidate(updater, raw)? else {
            return Ok(None);
        };
        update.verify(&self.package()?).map_err(failure)?;
        Ok(Some(update))
    }

    fn clear(&self) {
        for name in ["latest.json", "package.bin"] {
            let _ = fs::remove_file(self.0.join(name));
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Request {
    Restore,
    Background,
    Manual,
    Download,
}

pub struct State {
    pub automatic: bool,
    pub report: Value,
    next: Option<Instant>,
    generation: u64,
    job: Option<(Request, oneshot::Sender<()>)>,
    skipped: Option<String>,
    deferred: Option<String>,
    notes: String,
    offer: Option<Update>,
    pending: Option<Update>,
    memory_saved: Option<oneshot::Sender<bool>>,
}

fn unix_time() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn check_delay(last: u64, now: u64) -> Duration {
    let remaining = now
        .checked_sub(last)
        .map_or(0, |elapsed| DAY.saturating_sub(elapsed));
    Duration::from_secs(remaining.max(60))
}

impl State {
    pub fn new(prefs: &Store) -> Self {
        let automatic = prefs
            .get("autoUpdate")
            .and_then(Value::as_bool)
            .unwrap_or(true);
        let last = prefs
            .get("lastUpdateCheck")
            .and_then(Value::as_u64)
            .unwrap_or_default();
        Self {
            automatic,
            report: json!({"status":"idle"}),
            generation: 0,
            next: supported().then(|| Instant::now() + check_delay(last, unix_time())),
            job: None,
            skipped: prefs
                .get("skippedVersion")
                .and_then(Value::as_str)
                .map(str::to_owned),
            deferred: prefs
                .get("pendingInstallOnQuit")
                .and_then(Value::as_str)
                .map(str::to_owned),
            notes: String::new(),
            offer: None,
            pending: None,
            memory_saved: None,
        }
    }

    pub fn due(&self) -> bool {
        self.next.is_some_and(|time| Instant::now() >= time)
            && self.job.is_none()
            && self.pending.is_none()
            && self.report["status"] != "installing"
    }

    fn should_offer(&self, version: &str, kind: Request) -> bool {
        matches!(kind, Request::Manual | Request::Download)
            || self.skipped.as_deref() != Some(version)
    }

    fn defer_install(&mut self) -> Option<String> {
        self.deferred = Some(self.pending.as_ref()?.version.clone());
        self.deferred.clone()
    }

    fn on_quit(&self) -> bool {
        self.pending
            .as_ref()
            .is_some_and(|u| self.deferred.as_deref() == Some(&u.version))
    }

    fn skip(&mut self) -> Option<String> {
        if self.job.is_some() {
            return None;
        }
        let version = self.pending.take().or_else(|| self.offer.take())?.version;
        self.skipped = Some(version.clone());
        self.deferred = None;
        self.report = json!({"status":"idle"});
        self.notes.clear();
        Some(version)
    }

    fn cancel_download(&mut self) {
        if self.report["status"] != "downloading" {
            return;
        }
        self.job = None;
        self.generation += 1;
        self.offer = None;
        self.report = json!({"status":"cancelled"});
    }

    fn set_auto(&mut self, automatic: bool) {
        self.automatic = automatic;
        if !automatic && matches!(self.job, Some((Request::Background, _))) {
            self.cancel_download();
        }
    }

    fn begin(&mut self, kind: Request) -> Option<(u64, oneshot::Receiver<()>)> {
        // A manual check must not inherit a background job's skip filter.
        // Once the package is downloading, just show the existing transfer.
        if kind == Request::Manual
            && self.report["status"] == "checking"
            && matches!(self.job, Some((Request::Background | Request::Restore, _)))
        {
            self.job = None;
        }
        if self.job.is_some()
            || self.pending.is_some()
            || self.report["status"] == "installing"
            || (kind == Request::Download && self.offer.is_none())
            || (kind == Request::Manual && self.offer.is_some())
        {
            return None;
        }
        // Even a cancelled download consumes today's scheduled attempt.
        // Otherwise the next desktop tick can immediately restart it.
        if kind != Request::Restore {
            self.next = Some(Instant::now() + Duration::from_secs(DAY));
        }
        let (cancel, receiver) = oneshot::channel();
        self.generation += 1;
        self.job = Some((kind, cancel));
        if kind == Request::Download {
            self.report["status"] = json!("downloading");
            self.report["progress"] = json!(0);
        } else {
            self.offer = None;
            self.notes.clear();
            self.report = json!({"status":"checking"});
        }
        Some((self.generation, receiver))
    }

    pub fn saving(&self) -> bool {
        self.memory_saved.is_some()
    }

    pub fn saved(&mut self, persisted: bool) {
        if let Some(waiter) = self.memory_saved.take() {
            let _ = waiter.send(persisted);
        }
    }
}

pub const DIALOG: &str = "update-dialog";

pub fn sync_dialog(app: &AppHandle) {
    let Some(view) = app.get_webview_window(DIALOG) else {
        return;
    };
    let mut model = {
        let h = host(app);
        let state = &h.updates;
        let mut model = state.report.clone();
        model["autoUpdate"] = json!(state.automatic);
        model["pendingInstallOnQuit"] = json!(state.on_quit());
        model["notes"] = json!(state.notes);
        model
    };
    model["current"] = json!(app.package_info().version.to_string());
    model["language"] = json!(super::language::selected(app));
    model["systemLanguage"] = json!(super::language::system());
    let _ = view.set_title(&super::language::text(app, "软件更新"));
    let _ = view.eval(format!("window.inkUpdateDialog?.({model})"));
}

fn publish(app: &AppHandle) {
    if let Some(view) = app
        .get_webview_window(SETTINGS)
        .filter(super::settings_visible)
    {
        let mut message = {
            let state = &host(app).updates;
            let mut value = state.report.clone();
            value["autoUpdate"] = json!(state.automatic);
            value
        };
        message["pendingInstallOnQuit"] = json!(host(app).updates.on_quit());
        let _ = view.eval(format!("window.inkUpdateResult?.({message})"));
    }
    sync_dialog(app);
}

fn show(app: &AppHandle, manual: bool) {
    // WebView2 creation must not block a synchronous menu or IPC callback.
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let view = app.get_webview_window(DIALOG).or_else(|| {
            let detailed = matches!(
                host(&app).updates.report["status"].as_str(),
                Some("available" | "ready" | "downloading")
            );
            let (width, height) = if detailed { (626., 360.) } else { (476., 160.) };
            super::local_webview(&app, DIALOG, "update-dialog.html")
                .title(super::language::text(&app, "软件更新"))
                .inner_size(width, height)
                .resizable(false)
                .maximizable(false)
                .center()
                .always_on_top(true)
                .focused(manual)
                .visible(false)
                .build()
                .ok()
        });
        if let Some(view) = view {
            let _ = view.unminimize();
            let _ = view.show();
            if manual {
                let _ = view.set_focus();
            }
            sync_dialog(&app);
        }
    });
}

pub fn manual(app: &AppHandle) {
    check(app, Request::Manual);
    show(app, true);
}

fn automatic(app: &AppHandle, on: bool) {
    {
        let mut h = host(app);
        h.updates.set_auto(on);
        h.store.set("autoUpdate", json!(on));
    }
    publish(app);
}

pub fn dialog_action(app: &AppHandle, body: &Value) {
    let Some(view) = app.get_webview_window(DIALOG) else {
        return;
    };
    let action = body["action"].as_str().unwrap_or_default();
    if action == "init" {
        sync_dialog(app);
        return;
    }
    if !view.is_visible().unwrap_or(false) {
        return;
    }
    match action {
        "fit" => {
            if let (Some(compact), Some(h)) = (body["compact"].as_bool(), body["height"].as_u64()) {
                let width = if compact { 476. } else { 626. };
                let size = tauri::LogicalSize::new(width, h.clamp(140, 620) as f64);
                if let (Ok(current), Ok(scale)) = (view.inner_size(), view.scale_factor()) {
                    if current != size.to_physical::<u32>(scale) && view.set_size(size).is_ok() {
                        let _ = view.center();
                    }
                }
            }
        }
        "check" => check(app, Request::Manual),
        "auto" => {
            if let Some(on) = body["enabled"].as_bool() {
                automatic(app, on);
            }
        }
        "download" => check(app, Request::Download),
        "cancel" => {
            host(app).updates.cancel_download();
            publish(app);
        }
        "skip" | "quitInstall" => {
            {
                let mut h = host(app);
                if action == "skip" {
                    let Some(version) = h.updates.skip() else {
                        return;
                    };
                    h.store.set("skippedVersion", json!(version));
                    h.store.remove("pendingInstallOnQuit");
                    if let Ok(cache) = Cache::new(app) {
                        cache.clear();
                    }
                } else {
                    let Some(version) = h.updates.defer_install() else {
                        return;
                    };
                    h.store.set("pendingInstallOnQuit", json!(version));
                }
            }
            publish(app);
            let _ = view.close();
        }
        "install" => install(app, true),
        "close" => {
            let _ = view.close();
        }
        _ => {}
    }
}

pub fn quit(app: &AppHandle) {
    let deferred = {
        let h = host(app);
        if h.updates.report["status"] == "installing" {
            return;
        }
        h.updates.on_quit()
    };
    if deferred {
        install(app, false)
    } else {
        app.exit(0);
    }
}

enum Outcome {
    Quiet,
    Current,
    Available(Update),
    Ready(Update),
}

// Resolve only the validated release tag on the configured distribution repository.
// Release text is optional and must never be used to locate an installer.
async fn github_notes(version: &str) -> Option<String> {
    let repo = RELEASES
        .strip_prefix("https://github.com/")?
        .strip_suffix("/releases/download/")?;
    let response = reqwest::Client::builder()
        .https_only(true)
        .redirect(redirect::Policy::none())
        .user_agent("InkPaw")
        .timeout(Duration::from_secs(6))
        .build()
        .ok()?
        .get(format!(
            "https://api.github.com/repos/{repo}/releases/tags/v{version}"
        ))
        .send()
        .await
        .ok()?;
    let data = read_manifest(response).await.ok()?;
    if data["tag_name"] != format!("v{version}") {
        return None;
    }
    Some(data["body"].as_str()?.chars().take(32768).collect())
}

async fn fetch(app: &AppHandle, generation: u64, kind: Request) -> Result<Outcome> {
    let cache = Cache::new(app)?;
    let updater = updater(app)?;
    if kind == Request::Restore {
        let restored = cache.restore(&updater);
        if !matches!(restored, Ok(Some(_))) {
            cache.clear();
        }
        return Ok(match restored? {
            Some(u) if host(app).updates.should_offer(&u.version, kind) => Outcome::Ready(u),
            _ => Outcome::Quiet,
        });
    }
    let mut update = if kind == Request::Download {
        host(app).updates.offer.clone().ok_or("error")?
    } else {
        let Some(mut candidate) = candidate(&updater, manifest().await?)? else {
            return Ok(Outcome::Current);
        };
        if !host(app).updates.should_offer(&candidate.version, kind) {
            return Ok(Outcome::Quiet);
        }
        if candidate.body.as_deref().unwrap_or_default().is_empty() {
            candidate.body = github_notes(&candidate.version).await;
            candidate.raw_json["notes"] = json!(candidate.body);
        }
        let mut h = host(app);
        let state = &mut h.updates;
        if state.generation != generation || !state.should_offer(&candidate.version, kind) {
            return Ok(Outcome::Quiet);
        }
        state.notes = candidate
            .body
            .as_deref()
            .unwrap_or_default()
            .chars()
            .take(32768)
            .collect();
        if kind == Request::Manual || !state.automatic {
            return Ok(Outcome::Available(candidate));
        }
        candidate
    };
    update.timeout = Some(Duration::from_secs(300));
    let mut report = |percent: Option<u64>,received: u64,total: Option<u64>| {
        {
            let mut h = host(app);
            if h.updates.generation != generation { return; }
            h.updates.report = json!({"status":"downloading", "version":update.version, "progress":percent,
                "received":received, "total":total});
        }
        publish(app);
    };
    let bytes = match download(&update, &mut report).await {
        Err(e) if retryable(e) && update.download_url.as_str() == site_installer(&update.version) => {
            if host(app).updates.generation != generation {
                return Ok(Outcome::Quiet);
            }
            // Keep the original signed version and signature on transport failure.
            let url = format!("{RELEASES}v{}/{INSTALLER}", update.version);
            update.download_url = Url::parse(&url).map_err(|_| "invalid")?;
            update.raw_json["platforms"][TARGET]["url"] = json!(url);
            download(&update, report).await?
        }
        result => result?,
    };
    if host(app).updates.generation != generation {
        return Ok(Outcome::Quiet);
    }
    cache.store(&update, &bytes)?;
    Ok(Outcome::Ready(update))
}

async fn download(
    update: &Update,
    mut report: impl FnMut(Option<u64>, u64, Option<u64>),
) -> Result<Vec<u8>> {
    report(Some(0), 0, None);
    let mut received = 0u64;
    let mut last = None;
    let mut sent = 0u64;
    let oversized = tokio::sync::Notify::new();
    let download = update.download(
        |chunk, total| {
            received += chunk as u64;
            if received > MAX_PACKAGE || total.is_some_and(|n| n > MAX_PACKAGE) {
                oversized.notify_one();
                return;
            }
            let percent = total
                .filter(|&n| n > 0)
                .map(|n| (received * 100 / n).min(99));
            if percent != last || (percent.is_none() && received - sent >= 65536) {
                last = percent;
                sent = received;
                report(percent, received, total);
            }
        },
        || {},
    );
    let bytes = tokio::select! {
        biased;
        _ = oversized.notified() => return Err("invalid"),
        result = download => result.map_err(failure)?,
    };
    // download() returns only after signature and signed-version verification.
    Ok(bytes)
}

fn check(app: &AppHandle, kind: Request) {
    if !supported() {
        if kind == Request::Manual {
            host(app).updates.report = json!({"status":"unsupported"});
            publish(app);
        }
        return;
    }
    let task = {
        let mut h = host(app);
        let task = h.updates.begin(kind);
        if task.is_some() && kind != Request::Restore {
            h.store.set("lastUpdateCheck", json!(unix_time()));
        }
        if task.is_some()
            && kind == Request::Download
            && h.updates
                .offer
                .as_ref()
                .is_some_and(|u| Some(&u.version) == h.updates.skipped.as_ref())
        {
            h.updates.skipped = None;
            h.store.remove("skippedVersion");
        }
        task
    };
    publish(app);
    let Some((generation, cancel)) = task else {
        return;
    };
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let result = tokio::select! {
            biased;
            _ = cancel => return,
            result = fetch(&app, generation, kind) => result,
        };
        let prompt = {
            let mut h = host(&app);
            if h.updates.generation != generation {
                return;
            }
            h.updates.job = None;
            h.updates.report = match result {
                Ok(Outcome::Ready(update)) => {
                    let portable = tauri::utils::platform::bundle_type().is_none();
                    let report =
                        json!({"status":"ready", "version":update.version, "portable":portable});
                    h.updates.notes = update
                        .body
                        .as_deref()
                        .unwrap_or_default()
                        .chars()
                        .take(32768)
                        .collect();
                    h.updates.pending = Some(update);
                    report
                }
                Ok(Outcome::Available(update)) => {
                    let report = json!({"status":"available","version":update.version});
                    h.updates.offer = Some(update);
                    report
                }
                Ok(Outcome::Quiet) => json!({"status":"idle"}),
                Ok(Outcome::Current) => json!({"status":"current"}),
                Err(status) => json!({"status":status}),
            };
            if h.updates.report["status"] != "available" {
                h.updates.offer = None;
            }
            kind == Request::Background
                && matches!(
                    h.updates.report["status"].as_str(),
                    Some("ready" | "available")
                )
        };
        publish(&app);
        if prompt {
            show(&app, false);
        }
    });
}

pub fn restore(app: &AppHandle) {
    if supported() && Cache::new(app).is_ok_and(|dir| dir.0.join("latest.json").is_file()) {
        check(app, Request::Restore);
    }
}

pub fn background(app: &AppHandle) {
    check(app, Request::Background);
}

fn install(app: &AppHandle, restart: bool) {
    let (update, saved) = {
        let mut h = host(app);
        let Some(update) = h.updates.pending.take() else {
            drop(h);
            publish(app);
            return;
        };
        h.store.remove("pendingInstallOnQuit");
        h.updates.deferred = None;
        let saved = if h.cats.get(PANEL).is_some_and(|p| p.page_ready) {
            let (done, saved) = oneshot::channel();
            h.updates.memory_saved = Some(done);
            Some(saved)
        } else {
            None
        };
        h.updates.report = json!({"status":"installing"});
        (update, saved)
    };
    publish(app);
    super::js_to(app, PANEL, "cat.saveMemory()");
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // A successful Windows install handoff exits this process immediately.
        if let Some(receiver) = saved {
            if !matches!(
                tokio::time::timeout(Duration::from_secs(4), receiver).await,
                Ok(Ok(true))
            ) {
                {
                    let mut h = host(&app);
                    h.updates.memory_saved = None;
                    h.updates.report = json!({"status":"error"});
                }
                publish(&app);
                return;
            }
        }
        super::flush_settings_size(&app, true);
        let result = Cache::new(&app)
            .and_then(|cache| cache.package())
            .and_then(|bytes| {
                update
                    .restart_after_install(restart)
                    .install(bytes)
                    .map_err(failure)
            });
        // The official installer verifies the bytes again. A successful handoff
        // never returns on Windows, so do not claim the app has been updated.
        if let Some(icon) = app.tray_by_id(super::TRAY) {
            let _ = icon.set_visible(true);
        }
        let status = result.err().unwrap_or("error");
        host(&app).updates.report = json!({"status":status});
        publish(&app);
    });
}

// Only the already verified, staged update determines the manual link.
#[cfg(any(windows, test))]
fn installer_url(state: &State) -> Option<&str> {
    let pending = state.pending.as_ref()?;
    let url = pending.download_url.as_str();
    (state.report["status"] == "ready"
        && (url == format!("{RELEASES}v{}/{INSTALLER}", pending.version) || url == site_installer(&pending.version)))
    .then_some(url)
}

#[cfg(windows)]
fn open_release_link(url: &str) {
    use windows::{
        core::{w, HSTRING},
        Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL},
    };
    unsafe {
        let _ = ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(url),
            None,
            None,
            SW_SHOWNORMAL,
        );
    }
}

pub fn handle(app: &AppHandle, body: &Value) -> bool {
    let enabled = body.get("autoUpdate").and_then(Value::as_bool);
    let action = body.get("systemAction").and_then(Value::as_str);
    if enabled.is_none()
        && !matches!(
            action,
            Some("checkUpdate" | "downloadInstaller" | "reportIssue")
        )
    {
        return false;
    }
    if !app
        .get_webview_window(SETTINGS)
        .is_some_and(|w| super::settings_visible(&w))
    {
        return true;
    }
    if let Some(on) = enabled {
        automatic(app, on);
    } else {
        match action {
            Some("checkUpdate") => manual(app),
            #[cfg(windows)]
            Some("downloadInstaller") => {
                let link = installer_url(&host(app).updates).map(str::to_owned);
                if let Some(url) = link {
                    open_release_link(&url);
                }
            }
            #[cfg(windows)]
            Some("reportIssue") => {
                open_release_link("https://github.com/Seraph-WL/InkPaw/issues/new")
            }
            _ => {}
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::test::{mock_builder, mock_context, noop_assets};

    // Non-executable test bytes, signed with a discarded test-only key and
    // tauri signer sign --app-version 1.0.0. No release credentials required.
    const BYTES: &[u8] = b"MZ InkPaw offline test fixture";
    const PUBLIC: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDZEMThDRTBFQUQ2QzY2NDIKUldSQ1pteXREczRZYllTMXduSmVnR2VDQzJTUXNad2JmRDZzYkg3LzhVc3VSMGppaWQ0TmF0NEkK";
    const SIGNATURE: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVSQ1pteXREczRZYlM1Vi9DSGtaeWxaS0I3T2hDNTg4MzZwRE5RbGZvcjRJVEMyVjNrZndTMmNrVHZOU0hBaUJkRm44QVhVUWpCdFRMTmJuZkNsTTdoV1lBcUo1WjJKOGdnPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk3OTk1OTU4CWZpbGU6cGF5bG9hZC5iaW4JdmVyc2lvbjoxLjAuMAppbTdQRFZOcWNybHRPeGFIUnp1WHIzRHVraWN5eC9renFEdG5tSXY2NEd1YTdLazFIT1FSdGpkazlYaGwvaUtXbzdVajVBM0JidXpXMU44OU1jYUdCdz09Cg==";

    fn mock_desktop() -> tauri::App<tauri::test::MockRuntime> {
        let mut context = mock_context(noop_assets());
        context.package_info_mut().version = Version::parse("1.0.0-dev.56").unwrap();
        let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let updater_config = config["plugins"]["updater"].clone();
        assert_eq!(updater_config["endpoints"], json!([FEED, BACKUP]));
        assert_eq!(updater_config["requireSignedVersion"], true);
        assert_ne!(updater_config["pubkey"], PUBLIC);
        assert_eq!(config["bundle"]["createUpdaterArtifacts"], true);
        assert_eq!(
            config["bundle"]["windows"]["nsis"]["installMode"],
            "currentUser"
        );
        assert_eq!(config["bundle"]["windows"]["allowDowngrades"], false);
        context
            .config_mut()
            .plugins
            .0
            .insert("updater".into(), updater_config);
        mock_builder()
            .plugin(tauri_plugin_updater::Builder::new().pubkey(PUBLIC).build())
            .build(context)
            .unwrap()
    }

    // Run explicitly during packaging. Verify the installer using the public key
    // shipped in the app, rather than the signer's copy of the private key.
    #[test]
    #[ignore = "requires a signed installer, run by tools/package-nsis.py"]
    fn verify_distribution_installer() {
        let path =
            PathBuf::from(std::env::var_os("INKPAW_NSIS").expect("missing signed installer"));
        let version = serde_json::from_str::<Value>(include_str!("../package.json")).unwrap()
            ["version"]
            .as_str()
            .unwrap()
            .to_owned();
        let mut context = mock_context(noop_assets());
        context.package_info_mut().version = Version::new(0, 0, 0);
        let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        context
            .config_mut()
            .plugins
            .0
            .insert("updater".into(), config["plugins"]["updater"].clone());
        let client = mock_builder()
            .plugin(tauri_plugin_updater::Builder::new().build())
            .build(context)
            .unwrap();
        let service = client.updater_builder().target(TARGET).build().unwrap();
        let mut raw = fixture(&version);
        let sig = fs::read_to_string(path.with_extension("exe.sig")).unwrap();
        raw["platforms"][TARGET]["signature"] = json!(sig.trim());
        // A development installer is verified locally but never offered on
        // the stable feed. Production selection still goes through newer().
        let artifact = service
            .restore_update(raw)
            .unwrap()
            .expect("invalid release manifest");
        let mut package = fs::read(path).unwrap();
        assert!(package.starts_with(b"MZ"));
        artifact
            .verify(&package)
            .expect("signed build verification failed");
        package[0] ^= 1;
        assert!(artifact.verify(&package).is_err());
    }

    fn testing_updater() -> Updater {
        updater(mock_desktop().handle()).unwrap()
    }

    fn fixture(version: &str) -> Value {
        json!({"version":version, "platforms":{"windows-x86_64":{
            "url":format!("{RELEASES}v{version}/{INSTALLER}"), "signature":SIGNATURE
        }}})
    }

    #[test]
    fn website_first_and_fail_closed() {
        let service = testing_updater();
        let mut raw = fixture("1.0.0");
        let site = site_installer("1.0.0");
        raw["platforms"][TARGET]["url"] = json!(site);
        let u = candidate(&service, raw.clone()).unwrap().unwrap();
        assert_eq!(u.download_url.as_str(), site);
        assert_eq!(u.signature, SIGNATURE);
        for url in [site_installer("1.0.1"), site + "?other", site_installer("1.0.0").replace(".site/",".site.invalid/")] {
            raw["platforms"][TARGET]["url"] = json!(url);
            assert!(candidate(&service, raw.clone()).is_err());
        }
        assert!(retryable("offline") && retryable("timeout") && retryable("unpublished"));
        assert!(!retryable("invalid") && !retryable("cancelled"));
    }

    #[test]
    fn updates_to_a_newer_stable_release_only() {
        let version = |v: &str| Version::parse(v).unwrap();
        for (current, offered, available) in [
            ("0.9.0-dev.56", "0.9.0", true),
            ("0.9.0-dev.56", "1.0.0", true),
            ("0.9.0", "0.10.0", true),
            ("1.0.0", "1.0.0+build.9", false),
            ("1.0.4", "1.0.0", false),
            ("1.0.4", "1.0.0+64", false),
            ("1.0.0", "1.1.0-beta.1", false),
            ("1.1.0-dev.4", "1.0.0", false),
        ] {
            assert_eq!(newer(&version(current), &version(offered)), available);
        }
        let service = testing_updater();
        for v in ["0.9.0", "2.0.0-rc.4", "1.0.0-dev.56"] {
            assert!(candidate(&service, fixture(v)).unwrap().is_none());
        }
        assert!(candidate(&service, fixture("broken")).is_err());
        assert!(candidate(&service, fixture("vv1.0.0")).is_err());
        let mut payload = fixture("1.0.0");
        payload["notes"] = json!("## What's new\n- **InkPaw**");
        assert_eq!(
            candidate(&service, payload.clone())
                .unwrap()
                .unwrap()
                .body
                .as_deref(),
            Some("## What's new\n- **InkPaw**")
        );
        payload["version"] = json!("v1.0.0");
        assert!(candidate(&service, payload).unwrap().is_some());
    }

    #[test]
    fn separate_download_is_bound_to_a_ready_native_offer() {
        let dir = tempfile::tempdir().unwrap();
        let mut state = State::new(&Store::open(dir.path().join("settings.json")));
        let service = testing_updater();
        state.report = json!({"status":"ready","version":"1.0.0","url":"https://invalid.test"});
        assert!(installer_url(&state).is_none());
        state.pending = candidate(&service, fixture("1.0.0")).unwrap();
        let expected = format!("{RELEASES}v1.0.0/{INSTALLER}");
        assert_eq!(installer_url(&state), Some(expected.as_str()));
        state.report = json!({"status":"installing"});
        assert!(installer_url(&state).is_none());
        state.report = json!({"status":"ready"});
        state.pending.as_mut().unwrap().download_url =
            Url::parse("https://invalid.test/file.exe").unwrap();
        assert!(installer_url(&state).is_none());
    }

    #[test]
    fn only_official_release_paths_and_redirects() {
        let service = testing_updater();
        for url in [
            "http://github.com/Seraph-WL/InkPaw/releases/download/v1.0.0/InkPaw-Windows-x64-setup.exe",
            "https://github.com/other/InkPaw/releases/download/v1.0.0/InkPaw-Windows-x64-setup.exe",
            "https://github.com/Seraph-WL/InkPaw/releases/download/v0.9.0/InkPaw-Windows-x64-setup.exe",
            "https://github.com/Seraph-WL/InkPaw/releases/download/v1.0.0/InkPaw-Windows-x64.zip",
            "https://github.com@invalid.test/file.exe",
        ] {
            let mut metadata = fixture("1.0.0");
            metadata["platforms"][TARGET]["url"] = json!(url);
            assert!(candidate(&service, metadata).is_err());
        }
        let allowed = |s: &str| allowed_redirect(&Url::parse(s).unwrap());
        assert!(allowed(
            "https://github.com/Seraph-WL/InkPaw/releases/download/v1.0.0/latest.json"
        ));
        assert!(allowed(
            "https://release-assets.githubusercontent.com/github-production-release-asset/1/2?sig=example"
        ));
        assert!(!allowed(
            "http://release-assets.githubusercontent.com/github-production-release-asset/1/2"
        ));
        assert!(!allowed(
            "https://github.com/other/InkPaw/releases/download/v1.0.0/latest.json"
        ));
        assert!(!allowed(
            "https://release-assets.githubusercontent.com.invalid.test/file"
        ));
    }

    #[test]
    fn verified_cache_survives_restart_but_rejects_substituted_bytes_and_versions() {
        let service = testing_updater();
        let update = candidate(&service, fixture("1.0.0")).unwrap().unwrap();
        update.verify(BYTES).unwrap();
        let temp = tempfile::tempdir().unwrap();
        let cache = Cache(temp.path().to_owned());
        cache.store(&update, BYTES).unwrap();
        assert_eq!(cache.restore(&service).unwrap().unwrap().version, "1.0.0");
        fs::write(temp.path().join("package.bin"), b"MZ invalid").unwrap();
        assert!(matches!(cache.restore(&service), Err("invalid")));
        cache.store(&update, BYTES).unwrap();
        fs::write(
            temp.path().join("latest.json"),
            fixture("2.0.0").to_string(),
        )
        .unwrap();
        assert!(matches!(cache.restore(&service), Err("invalid")));
        assert!(cache.store(&update, b"PK archive").is_err());
        cache.clear();
        assert!(!temp.path().join("package.bin").exists());
    }

    #[tokio::test]
    async fn simulated_feed_reports_unpublished_and_invalid_responses_separately() {
        let response = |status, data: &str| {
            reqwest::Response::from(
                tauri::http::Response::builder()
                    .status(status)
                    .body(data.to_owned())
                    .unwrap(),
            )
        };
        assert_eq!(read_manifest(response(404, "")).await, Err("unpublished"));
        assert_eq!(read_manifest(response(502, "")).await, Err("error"));
        assert_eq!(read_manifest(response(200, "<html>")).await, Err("invalid"));
        let valid = fixture("1.0.0");
        assert_eq!(
            read_manifest(response(200, &valid.to_string()))
                .await
                .unwrap(),
            valid
        );
    }

    #[tokio::test]
    async fn official_downloader_verifies_bytes_before_returning_and_reports_timeouts() {
        // Exercise the real updater on loopback only. The production path has
        // a fixed GitHub source and an HTTPS-only client.
        use std::{net::TcpListener, thread};
        fn local_reply(bytes: &'static [u8], delay: Duration) -> Url {
            let server = TcpListener::bind(("127.0.0.1", 0)).unwrap();
            let url = format!("http://{}/test.bin", server.local_addr().unwrap())
                .parse()
                .unwrap();
            thread::spawn(move || {
                let (mut stream, _) = server.accept().unwrap();
                let _ = stream.read(&mut [0; 2048]);
                thread::sleep(delay);
                let _ = write!(
                    stream,
                    "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    bytes.len()
                );
                let _ = stream.write_all(bytes);
            });
            url
        }
        let app = mock_desktop();
        let service = app
            .updater_builder()
            .target(TARGET)
            .no_proxy()
            .build()
            .unwrap();
        let mut update = candidate(&service, fixture("1.0.0")).unwrap().unwrap();
        update.timeout = Some(Duration::from_secs(3));
        update.download_url = local_reply(BYTES, Duration::ZERO);
        let mut progress = vec![];
        let bytes = download(&update, |p, _, _| progress.push(p)).await.unwrap();
        assert_eq!(bytes, BYTES);
        assert_eq!(progress.first(), Some(&Some(0)));
        assert_eq!(progress.last(), Some(&Some(99)));
        update.download_url = local_reply(b"MZ unsigned", Duration::ZERO);
        assert_eq!(download(&update, |_, _, _| {}).await, Err("invalid"));
        update.timeout = Some(Duration::from_millis(100));
        update.download_url = local_reply(BYTES, Duration::from_millis(400));
        assert_eq!(download(&update, |_, _, _| {}).await, Err("timeout"));
    }

    #[test]
    fn cancelled_background_download_waits_until_tomorrow_but_allows_manual_retry() {
        let dir = tempfile::tempdir().unwrap();
        let mut state = State::new(&Store::open(dir.path().join("settings.json")));
        state.next = Some(Instant::now());
        assert!(state.due());
        let _running = state.begin(Request::Background).unwrap();
        state.report = json!({"status":"downloading"});
        state.cancel_download();
        assert!(!state.due());
        assert!(state.begin(Request::Manual).is_some());
    }

    #[test]
    fn skip_only_affects_automatic_prompts_and_defer_binds_to_one_package() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let mut store = Store::open(file.clone());
        let mut state = State::new(&store);
        assert!(state.defer_install().is_none());
        state.pending = candidate(&testing_updater(), fixture("1.0.0")).unwrap();
        let version = state.defer_install().unwrap();
        assert!(state.on_quit());
        store.set("pendingInstallOnQuit", json!(version));
        let mut restored = State::new(&Store::open(file.clone()));
        assert!(!restored.on_quit());
        restored.pending = state.pending.take();
        assert!(restored.on_quit());
        let skip = restored.skip().unwrap();
        store.set("skippedVersion", json!(skip));
        store.remove("pendingInstallOnQuit");
        let saved = State::new(&Store::open(file));
        assert!(!saved.should_offer("1.0.0", Request::Background));
        assert!(saved.should_offer("1.0.0", Request::Manual));
        assert!(saved.should_offer("1.0.1", Request::Background));
        assert!(!restored.on_quit() && !saved.on_quit());
    }

    #[test]
    fn opt_out_cancels_only_background_jobs_and_persists_outside_importable_settings() {
        use oneshot::error::TryRecvError;
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let mut prefs = Store::open(file.clone());
        let mut state = State::new(&prefs);
        assert!(state.automatic && !super::super::store::shared_preference("autoUpdate"));
        let (_, mut background) = state.begin(Request::Background).unwrap();
        state.report = json!({"status":"downloading"});
        assert!(state.begin(Request::Manual).is_none());
        state.set_auto(false);
        assert!(matches!(background.try_recv(), Err(TryRecvError::Closed)));
        let (generation, mut checking) = state.begin(Request::Background).unwrap();
        let (replacement, mut manual) = state.begin(Request::Manual).unwrap();
        assert!(replacement > generation);
        assert!(matches!(checking.try_recv(), Err(TryRecvError::Closed)));
        state.set_auto(false);
        assert!(matches!(manual.try_recv(), Err(TryRecvError::Empty)));
        prefs.set("autoUpdate", json!(false));
        assert!(!State::new(&Store::open(file)).automatic);
        assert_eq!(check_delay(0, DAY + 1), Duration::from_secs(60));
        assert_eq!(check_delay(DAY, DAY + 1), Duration::from_secs(DAY - 1));
    }
}
