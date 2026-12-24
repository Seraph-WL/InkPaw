//! InkPaw desktop pet windows, settings, and the WebView2 scene bridge.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agent;
mod coding;
mod focus_gate;
#[cfg(windows)]
mod secure_input;
#[cfg(windows)]
mod music;
#[cfg(windows)]
mod lyrics;
mod autostart;
mod obs;
mod partner;
mod partner_lan;
mod elevate;
mod display_placement;
mod edge_peek;
#[cfg_attr(not(windows), allow(dead_code))]
mod hook;
#[cfg_attr(not(windows), allow(dead_code))]
mod input_events;
#[cfg_attr(not(windows), allow(dead_code))]
mod keymap;
mod store;
mod updates;
mod tray_menu;
mod language;
mod pet_file;

use std::collections::{HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc;
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::image::Image;
use tauri::menu::Menu;
use tauri::tray::TrayIconBuilder;
use tauri::webview::PageLoadEvent;
use tauri::{
    AppHandle, LogicalSize, Manager, Monitor, PhysicalPosition, PhysicalSize, RunEvent, Webview, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, Wry,
};

use autostart::Mode;
use hook::{Button, Input};
use store::Store;

const DESIGN: (f64, f64) = (360.0, 368.0); // mac/App.swift designSize at scale 1
const PANEL: &str = "panel";
const CAT_LABELS: [&str;3] = [PANEL,"panel2","panel3"];
const COHORT: [&str;CAT_LABELS.len()] = ["inkpaw","orange","ragdoll"];
fn cat_index(label:&str)->usize {CAT_LABELS.iter().position(|&l|l==label).unwrap_or(0)}
fn friend_index(index:usize,length:usize)->usize {
    let sibling=index^1;
    if sibling<length{sibling}else{index.saturating_sub(1)}
}
fn limited_count(value: Option<&Value>) -> usize {
    value.and_then(Value::as_u64).unwrap_or(1).clamp(1,CAT_LABELS.len() as u64) as usize
}
const SETTINGS: &str = "settings";
const STATS: &str = "stats";
const BROWSER_ARGS: &str = "--disable-background-networking --disable-component-update --disable-sync --no-first-run --disable-features=msWebOOUI,msPdfOOUI --autoplay-policy=no-user-gesture-required";
const TRAY: &str = "tray";
const DEV: bool = cfg!(debug_assertions);
const IDENTIFIER: &str = "local.inkpaw.desktop";

const BRIDGE: &str = r#"(() => {
  const messageHandlers = Object.create(null);
  for (const channel of ["settings", "stats", "cat", "update"]) {
    messageHandlers[channel] = { postMessage(message) {
      void window.__TAURI_INTERNALS__.invoke("host_message", {channel, message}).catch(() => {});
    } };
  }
  window.webkit = {messageHandlers};
  window.inkPawWaitForCoat = true;
  document.addEventListener("contextmenu", event => event.preventDefault());
})();"#;

struct Drag {
    hit: Hit,
    edge: Option<display_placement::Side>,
    threshold: f64,
    moved: bool,
    cursor: (f64, f64),
    origin: (i32, i32),
    label: &'static str,
    last: (i32, i32),
}

impl Drag {
    fn track(&mut self, point: (f64, f64)) -> bool {
        let (dx, dy) = (point.0 - self.cursor.0, point.1 - self.cursor.1);
        if !self.moved && (dx.hypot(dy) < self.threshold
            || self.edge.is_some_and(|side| side.inward(dx) < self.threshold * 2.)) { return false; }
        self.moved = true;
        self.last.0 = self.origin.0.saturating_add(dx.round() as i32);
        self.last.1 = self.origin.1.saturating_add(dy.round() as i32);
        true
    }
}

#[derive(Default)]
struct Cat {
    last_friend: Option<(i32,i32)>,
    last_cursor: Option<(i32,i32)>,
    hit: Hit,
    unlocked: bool,
    page_ready: bool,
    answered: bool,
    peek: Option<edge_peek::Peek>,
    fullscreen_peek_active: bool,
}

#[derive(Default, Clone, Copy, Eq, PartialEq)]
enum Hit { #[default] None, Pet, Body, Cup, Lamp, Desk, Press, Mail, Peek, Welcome }

impl Hit {
    fn from_page(value: &str) -> Self {
        match value {
            "pet" => Self::Pet, "drag" => Self::Body, "cup" => Self::Cup,
            "lamp" => Self::Lamp, "desk" => Self::Desk, "press" => Self::Press, "mail" => Self::Mail,
            "peek" => Self::Peek, "welcome" => Self::Welcome, _ => Self::None,
        }
    }

    fn cursor(self) -> tauri::CursorIcon {
        match self {
            Self::Cup | Self::Lamp | Self::Press | Self::Mail | Self::Peek => tauri::CursorIcon::Hand,
            Self::Pet | Self::Desk | Self::Body => tauri::CursorIcon::Grab,
            _ => tauri::CursorIcon::Default,
        }
    }

    fn interactive(self, peeking: bool, onboarding: bool, listening: bool) -> bool {
        match self {
            Self::Welcome => onboarding && !peeking,
            Self::Peek => peeking && listening,
            Self::None => false,
            _ => !peeking && listening,
        }
    }
}

// Welcome controls receive WebView2 DOM events even while Raw Input is
// unavailable or detached for naming. Scene gestures always require it.
#[derive(Clone, Copy)]
struct ClickPolicy {
    blocked: bool,
    through: bool,
    onboarding: bool,
    naming: bool,
    hook_ready: bool,
}

impl ClickPolicy {
    fn passes(self, label: &str, pet: &Cat, raw_active: bool) -> bool {
        let listening = self.hook_ready && raw_active && !self.naming;
        self.blocked || self.through ||
            !pet.hit.interactive(pet.peek.is_some(), label == PANEL && self.onboarding, listening)
    }
}

struct Host {
    store: Store,
    updates: updates::State,
    onboarding: bool,
    naming: bool,
    stats_ready: bool,
    weekly_requested: bool,
    partner_typing: Option<(Instant, bool)>,
    partner_room: Option<partner_lan::Room>,
    pending_settings_size: Option<(Instant, LogicalSize<f64>)>,
    pending_settings_close: Option<(Instant, u64)>,
    obs:Option<obs::ObsServer>,
    obs_error:String,
    last_obs:Instant,
    hook_ready: bool,
    focus: focus_gate::FocusGate,
    pause_shortcut: bool,
    input_mode: &'static str,
    resume_input_mode: &'static str,
    music: Option<Value>,
    agent: Option<agent::Server>,
    status_sample: Option<(Instant,bool)>,
    cats: HashMap<&'static str, Cat>,
    petting: Option<&'static str>,
    drag: Option<Drag>,
    last_pointer: Option<(f64, f64)>,
    key_events: u64,
    alt_held: bool,
    manually_hidden: bool,
    fullscreen_hidden: HashSet<&'static str>,
    last_visibility: Instant,
    last_pad_poll: Instant,
    last_pad: Option<u32>,
    mouse_held_since: [Option<Instant>; 3],
    held: HashMap<u32,(u16, Option<&'static str>, Instant)>,
    login_failed: bool,
    pomodoro: bool,
    page_failed: bool,
}

#[derive(serde::Serialize)]
#[serde(rename_all="camelCase")]
struct Settings {
    coat: String, eye: String, collar: String,
    #[serde(rename="board")] keyboard_color: String,
    festival: bool, cup: bool, sound: bool,
    tune: Value, sleep_after: f64, privacy: bool, opacity: f64,
    input_mode: String, focus_goal: String,
    obs_enabled: bool, music_enabled: bool, music_display: String, music_phones: bool, agent_enabled: bool,
    #[serde(rename="through")] click_through: bool,
    #[serde(skip)] scale: f64,
    #[serde(skip)] coat2: String,
    #[serde(skip)] pair_mode: String,
    #[serde(skip)] cat_count: usize,
    #[serde(skip)] run_as_admin: bool,
}

fn input_mode(value: Option<&Value>) -> &'static str {
    match value.and_then(Value::as_str) {
        Some("exact") => "exact", Some("paused") => "paused", _ => "rhythm",
    }
}

impl Host {
    fn click_policy(&self) -> ClickPolicy {
        ClickPolicy {
            blocked: self.focus.blocked() || self.input_mode == "paused",
            through: !self.alt_held && self.store.get("clickThrough") == Some(&Value::Bool(true)),
            onboarding: self.onboarding,
            naming: self.naming,
            hook_ready: self.hook_ready,
        }
    }

    fn scale(&self) -> f64 {
        match self.store.get("catScale").and_then(Value::as_f64) {
            Some(v) if v.is_finite() && v > 0.3 => v,
            _ => 0.9,
        }
    }

    fn music_display(&self) -> &'static str {
        match self.store.get("musicDisplay").and_then(Value::as_str) {
            Some("lyrics") => "lyrics",
            Some("notes") => "notes",
            _ => "title",
        }
    }

    fn settings(&self) -> Settings {
        let prefs = &self.store;
        let text = |key, default: &str| prefs.get(key).and_then(Value::as_str).unwrap_or(default).to_owned();
        let flag = |key, default| prefs.get(key).and_then(Value::as_bool).unwrap_or(default);
        let number = |key, default| prefs.get(key).and_then(Value::as_f64).unwrap_or(default);
        let pet = |key, default: &str| match prefs.get(key).and_then(Value::as_str) {
            Some(id) if id != "bluewhale" => id.to_owned(),
            _ => default.to_owned()
        };
        let opacity = number("opacity",1.);
        Settings {
            coat: pet("coat","inkpaw"), coat2: pet("cat2.coat","orange"), pair_mode: text("pairMode","play"),
            eye: text("eyeColor","auto"), collar: text("collar","none"), keyboard_color: text("keyboardColor","cream"),
            festival: flag("festival",false), cup: flag("cup",true), sound: flag("sound",false),
            tune: prefs.get("tune").filter(|v| v.is_object()).cloned().unwrap_or_else(||json!({})),
            sleep_after: number("sleepAfter",60.), privacy: flag("privacy",false),
            input_mode: self.input_mode.to_owned(), focus_goal: text("focusGoal",""),
            obs_enabled: self.obs.is_some(), music_enabled: flag("musicEnabled",false), music_display: self.music_display().to_owned(),
            music_phones: flag("musicPhones",true), agent_enabled: self.agent.is_some(),
            opacity: if (0.3..=1.0).contains(&opacity) { opacity } else { 1. },
            click_through: flag("clickThrough",false), scale: self.scale(),
            cat_count: limited_count(prefs.get("catCount")), run_as_admin: flag("runAsAdmin",false),
        }
    }
}

fn host(app: &AppHandle) -> MutexGuard<'_,Host> {
    let state = app.state::<Mutex<Host>>();
    state.inner().lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn panel(app: &AppHandle) -> Option<WebviewWindow> { app.get_webview_window(PANEL) }

fn panels(app: &AppHandle) -> Vec<(&'static str, WebviewWindow)> {
    let mut windows = app.webview_windows();
    let mut pets = Vec::with_capacity(windows.len());
    for id in CAT_LABELS {
        if let Some(view)=windows.remove(id) { pets.push((id,view)); }
    }
    pets
}

fn cat_label(id: &str) -> Option<&'static str> {
    CAT_LABELS.get(CAT_LABELS.iter().position(|name| name == &id)?).copied()
}

fn prefix(label: &str) -> &'static str {
    ["","cat2.","cat3."][cat_index(label)]
}

static DATA_DIR: OnceLock<PathBuf> = OnceLock::new();

fn timestamp() -> String {
    let now = time::OffsetDateTime::now_utc();
    let stamp = now.replace_nanosecond(0).unwrap_or(now);
    stamp.format(&time::format_description::well_known::Rfc3339).unwrap_or_default()
}

fn log(message: &str) {
    let Some(folder) = DATA_DIR.get() else { return; };
    if fs::create_dir_all(&folder).is_err() { return; }
    let current = folder.join("log.txt");
    if current.metadata().is_ok_and(|entry| entry.len() >= 1024 * 1024) {
        let _ = fs::rename(&current, folder.join("log.old.txt"));
    }
    if let Ok(mut output) = OpenOptions::new().append(true).create(true).open(current) {
        let _ = writeln!(output, "{} {message}", timestamp());
    }
}

// MARK: Page

fn js(app: &AppHandle, script: &str) {
    let ready: Vec<_> = host(app).cats.iter().filter_map(|(id, pet)| pet.page_ready.then_some(*id)).collect();
    for label in ready { eval_window(app, label, script); }
}

fn eval_window(app: &AppHandle, label: &str, script: &str) {
    if let Some(view) = app.get_webview_window(label) { let _ = view.eval(script); }
}

fn js_to(app: &AppHandle, label: &str, script: &str) {
    let ready = host(app).cats.get(label).is_some_and(|pet| pet.page_ready);
    if ready { eval_window(app, label, script); }
}

fn shop_decor(memory: Option<&Value>) -> &str {
    memory.and_then(|m| m.pointer("/wardrobe/decor")).and_then(Value::as_str)
        .filter(|id| memory.and_then(|m| m.pointer("/wardrobe/owned")).and_then(Value::as_array)
            .is_some_and(|items| items.iter().any(|v| v.as_str() == Some(*id)))).unwrap_or("")
}

fn desk_glyphs(memory: Option<&Value>) -> Vec<&str> {
    let mut result = Vec::new();
    let Some(wardrobe) = memory.and_then(|m| m.get("wardrobe")) else { return result };
    let Some(owned) = wardrobe["collectedGlyphs"].as_array() else { return result };
    let Some(selected) = wardrobe["deskGlyphs"].as_array() else { return result };
    if selected.is_empty() { return result; }
    let collected: HashSet<_> = owned.iter().filter_map(Value::as_str).collect();
    for ch in selected.iter().filter_map(Value::as_str) {
        if ch.chars().count() == 1 && !result.contains(&ch) && collected.contains(ch) {
            result.push(ch);
            if result.len() == 3 { break; }
        }
    }
    result
}

fn options(app: &AppHandle, label: &str) -> Value {
    // Resolve the language before taking the snapshot lock.
    let language = language::selected(app);
    let state = host(app);
    let prefs = &state.store;
    let s = state.settings();
    let primary = label == PANEL;
    let mut out = serde_json::to_value(&s).expect("serializable desktop settings");
    let index = cat_index(label);
    if !primary {
        out["coat"] = json!(if index == 1 { s.coat2.as_str() } else { COHORT[index] });
    }
    out["language"] = json!(language);
    out["systemLanguage"] = json!(language::system());
    out["persist"] = json!(primary);
    out["secureInput"] = json!(state.focus.secure());
    out["groupSize"] = json!(s.cat_count);
    out["role"] = json!(if s.cat_count > 1 && s.pair_mode == "split" { if primary {"keys"} else {"mouse"} } else {"both"});
    out["pomodoro"] = json!(primary && state.pomodoro);
    if s.sleep_after <= 0. { out["sleepAfter"] = json!(1e9); }
    for (key, default) in [
        ("deskKit",json!({})), ("deskColors",json!({})), ("alwaysOnTop",json!(true)),
        ("wardrobe",json!("auto")), ("musicHeadphones",json!("phonesRetro")), ("custom",json!({})),
        ("laowuPair",json!(false)), ("powerSave",json!(false)), ("keySound",json!("off")),
        ("keyVolume",json!(0.35)), ("hoverOpacity",json!(0.45))
    ] { out[key] = prefs.get(key).cloned().unwrap_or(default); }
    let (hide, peek) = prefs.fullscreen_modes();
    out["hideFullscreen"] = json!(hide);
    out["fullscreenPeek"] = json!(peek);
    let memory = prefs.get("memory");
    out["shopDecor"] = json!(shop_decor(memory));
    out["deskGlyphs"] = json!(desk_glyphs(memory));
    out["wardrobeOwned"] = memory.and_then(|v| v.pointer("/wardrobe/owned")).cloned().unwrap_or_else(||json!([]));
    out
}

fn push_options(app: &AppHandle) {
    updates::sync_dialog(app);
    let ids: Vec<_> = host(app).cats.keys().copied().collect();
    for id in ids { push_options_to(app,id); }
    refresh_settings(app);
}

fn push_options_to(app: &AppHandle, label: &str) {
    let value = options(app,label);
    js_to(app,label,&format!("cat.options({value})"));
}

fn memory(app: &AppHandle) -> Value {
    match host(app).store.get("memory") {
        Some(v @ Value::Object(_)) => v.clone(),
        _ => Value::Null
    }
}

fn on_page_ready(app: &AppHandle, label: &'static str) {
    let fresh = {
        let mut state = host(app);
        let pet = state.cats.entry(label).or_default();
        pet.last_cursor = None;
        pet.last_friend = None;
        pet.unlocked = false;
        pet.hit = Hit::None;
        !std::mem::replace(&mut pet.page_ready,true)
    };
    if label == PANEL {
        let data = memory(app);
        js_to(app, label, &format!("cat.memory({data})"));
        if fresh { host(app).status_sample = Some((Instant::now()+Duration::from_secs(2),false)); }
    }
    push_options_to(app,label);
    let (onboard, allowed, peek) = {
        let h = host(app);
        (label == PANEL && h.onboarding, h.hook_ready, h.cats.get(label).and_then(|p| p.peek))
    };
    if onboard {
        set_naming(app, false);
        js_to(app, label, &format!("cat.startOnboarding({{keyboardAllowed:{allowed}}})"));
    }
    if let Some(peek) = peek { js_to(app, label, &peek.script()); }
    let music = music_payload(&host(app).music);
    js_to(app,label,&format!("cat.setMusic({music})"));
    update_click_targets(app);
    apply_visibility(app,Some(label));
}

fn window_size(scale: f64) -> LogicalSize<f64> {
    LogicalSize::from((f64::round(scale * DESIGN.0), f64::round(scale * DESIGN.1)))
}

fn monitor_rect(monitor: &Monitor) -> display_placement::Rect {
    let area = monitor.work_area();
    display_placement::Rect { x: area.position.x as f64, y: area.position.y as f64,
                              w: area.size.width as f64, h: area.size.height as f64 }
}

fn reachable_origin(position: PhysicalPosition<i32>, size: PhysicalSize<u32>, areas: &[display_placement::Rect]) -> PhysicalPosition<i32> {
    let frame = display_placement::Rect { x:position.x as f64, y:position.y as f64, w:size.width as f64, h:size.height as f64 };
    let (x,y) = display_placement::origin(frame, areas);
    PhysicalPosition::new(x,y)
}

fn saved_origin(app: &AppHandle, label: &str, logical: LogicalSize<f64>) -> Option<PhysicalPosition<i32>> {
    let state = host(app);
    let coordinate = |axis: &str| state.store.get(&format!("{}{axis}", prefix(label))).and_then(Value::as_f64);
    let (x,y) = (coordinate("originX")?, coordinate("originY")?);
    drop(state);
    let pos = PhysicalPosition::new(x as i32, y as i32);
    let monitors = app.available_monitors().unwrap_or_default();
    let areas: Vec<_> = monitors.iter().map(monitor_rect).collect();
    let approximate = display_placement::Rect { x, y, w: logical.width, h: logical.height };
    let dpi = display_placement::best_screen(approximate, &areas).map(|i| monitors[i].scale_factor()).unwrap_or(1.);
    Some(reachable_origin(pos, logical.to_physical(dpi), &areas))
}

fn default_origin(app: &AppHandle, label: &str, size: LogicalSize<f64>, target: Option<&Monitor>) -> PhysicalPosition<i32> {
    let fallback = if target.is_none() && label != PANEL {
        panel(app).and_then(|p| p.current_monitor().ok().flatten())
    } else { None };
    let primary = || app.primary_monitor().ok().flatten();
    let fallback = if target.is_none() { fallback.or_else(primary) } else { None };
    let Some(monitor) = target.or(fallback.as_ref()) else { return PhysicalPosition::new(0, 0) };
    let area = monitor.work_area();
    let factor = monitor.scale_factor();
    let pixels = size.to_physical::<u32>(factor);
    let main_x = area.position.x + area.size.width.saturating_sub(pixels.width + (20. * factor).round() as u32) as i32;
    let main_y = area.position.y + area.size.height.saturating_sub(pixels.height) as i32;
    if label != PANEL {
        let anchor = if target.is_some() { Some(PhysicalPosition::new(main_x, main_y)) }
            else { panel(app).and_then(|p| p.outer_position().ok()) };
        if let Some(pos) = anchor {
            let step = (pixels.width as f64 * 0.72).min(((area.size.width as f64 - pixels.width as f64 - 20. * factor)
                / limited_count(host(app).store.get("catCount")).saturating_sub(1).max(1) as f64).max(12. * factor));
            return PhysicalPosition::new((pos.x - (cat_index(label) as f64 * step).round() as i32).max(area.position.x), pos.y);
        }
    }
    PhysicalPosition::new(main_x, main_y)
}

#[cfg(windows)]
mod display_changes {
    use super::*;
    use std::sync::atomic::{AtomicBool, AtomicPtr, Ordering};
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass};
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, IsWindowVisible, SetForegroundWindow,
        WM_ACTIVATE, WM_DISPLAYCHANGE, WM_DPICHANGED, WM_NCDESTROY, WM_SETTINGCHANGE};

    static CHANGED: AtomicBool = AtomicBool::new(true);
    static BEFORE_NAMING: AtomicPtr<std::ffi::c_void> = AtomicPtr::new(std::ptr::null_mut());

    unsafe extern "system" fn observe(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM, id: usize, _: usize) -> LRESULT {
        match msg {
            // Only the name editor may activate a pet window. Remember the
            // previous foreground window at the click, not at app launch.
            WM_ACTIVATE if wparam.0 & 0xffff != 0 => BEFORE_NAMING.store(lparam.0 as _, Ordering::Relaxed),
            WM_DISPLAYCHANGE | WM_DPICHANGED | WM_SETTINGCHANGE => CHANGED.store(true, Ordering::Relaxed),
            WM_NCDESTROY => { let _ = unsafe { RemoveWindowSubclass(hwnd, Some(observe), id) }; }
            _ => {}
        }
        unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) }
    }

    pub(super) fn return_focus(view: &WebviewWindow) {
        let previous = HWND(BEFORE_NAMING.swap(std::ptr::null_mut(), Ordering::Relaxed));
        let Ok(current) = view.hwnd() else { return };
        unsafe {
            if !previous.is_invalid() && GetForegroundWindow() == current && IsWindowVisible(previous).as_bool() {
                let _ = SetForegroundWindow(previous);
            }
        }
    }

    pub(super) fn listen(window: &WebviewWindow) {
        // Subclass installation must run on the HWND's owning thread.
        let owner = window.clone();
        let _ = window.run_on_main_thread(move || {
            if let Ok(hwnd) = owner.hwnd() {
                let installed = unsafe { SetWindowSubclass(HWND(hwnd.0), Some(observe), 1, 0) };
                if !installed.as_bool() { log("could not observe display changes"); }
            }
        });
    }

    pub(super) fn recover(app: &AppHandle) {
        if !CHANGED.swap(false, Ordering::Relaxed) { return; }
        let Ok(monitors) = app.available_monitors() else { CHANGED.store(true, Ordering::Relaxed); return };
        if monitors.is_empty() { CHANGED.store(true, Ordering::Relaxed); return; }
        let areas: Vec<_> = monitors.iter().map(monitor_rect).collect();
        let dragging = host(app).drag.as_ref().map(|d| d.label);
        for (label, w) in panels(app) {
            if dragging == Some(label) { CHANGED.store(true, Ordering::Relaxed); continue; }
            if edge_peek::realign(app, &w) { continue; }
            if let (Ok(pos), Ok(size)) = (w.outer_position(), w.outer_size()) {
                let origin = reachable_origin(pos, size, &areas);
                if origin != pos { let _ = w.set_position(origin); }
            }
        }
    }
}

fn line_up(app:&AppHandle) {
    let Some(main)=panel(app) else {return};
    let Some(m)=main.current_monitor().ok().flatten().or_else(||app.primary_monitor().ok().flatten()) else{return};
    let (area, windows)=(m.work_area(),panels(app));
    let fit_scale=(area.size.width as f64/(m.scale_factor()*DESIGN.0*windows.len().max(1) as f64)).max(0.4);
    let scale=host(app).scale();
    if scale>fit_scale {apply_scale(app,fit_scale,true);refresh_settings(app);}
    let size=window_size(scale.min(fit_scale)).to_physical::<u32>(m.scale_factor());
    let step=size.width.min(area.size.width.saturating_sub(size.width)/(windows.len().saturating_sub(1).max(1) as u32));
    for (i,(label,w)) in windows.into_iter().enumerate(){
        edge_peek::leave(app, label, false);
        let x=area.position.x+area.size.width.saturating_sub(size.width+i as u32*step) as i32;
        let y=area.position.y+area.size.height.saturating_sub(size.height) as i32;
        let _=w.set_position(PhysicalPosition::new(x,y));save_origin(app,label,(x,y));
    }
}
fn save_origin(app: &AppHandle, id: &str, pos: (i32,i32)) {
    let mut state = host(app);
    for (axis, coordinate) in [("originX",pos.0), ("originY",pos.1)] {
        state.store.set(&format!("{}{axis}", prefix(id)), Value::from(coordinate));
    }
}

fn apply_scale(app: &AppHandle, value: f64, keep: bool) {
    if !value.is_finite() { return; }
    let factor = value.clamp(0.4,2.);
    host(app).store.set("catScale", Value::from(factor));
    let logical = window_size(factor);
    for (id, view) in panels(app) {
        let prior = view.outer_position().ok().filter(|_| keep);
        let target = prior.or_else(||saved_origin(app,id,logical)).unwrap_or_else(||default_origin(app,id,logical,None));
        let _ = view.set_size(logical);
        if !edge_peek::realign(app, &view) { let _ = view.set_position(target); }
    }
}

fn local_webview<'a>(app: &'a AppHandle, label: &str, page: &str) -> WebviewWindowBuilder<'a,Wry,AppHandle> {
    WebviewWindowBuilder::new(app,label,WebviewUrl::App(page.into()))
        .on_navigation(|url| matches!((url.scheme(),url.host_str()),
            ("tauri",Some("localhost")) | ("http" | "https",Some("tauri.localhost"))))
        .initialization_script(BRIDGE)
        .additional_browser_args(BROWSER_ARGS)
}

fn create_panel(app: &AppHandle, label: &'static str) -> tauri::Result<()> {
    let (extent, top) = {
        let mut state = host(app);
        state.cats.insert(label,Cat::default());
        (window_size(state.scale()),state.store.get("alwaysOnTop").and_then(Value::as_bool).unwrap_or(true))
    };
    let floating = local_webview(app,label,"index.html").inner_size(extent.width,extent.height)
        .visible(false).focused(false).focusable(false).skip_taskbar(true)
        .resizable(false).minimizable(false).maximizable(false).decorations(false)
        .shadow(false).always_on_top(top).transparent(true).title("墨爪键盘猫")
        .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
        .on_page_load(move |view,page| if page.event() == PageLoadEvent::Finished { on_page_ready(view.app_handle(),label); })
        .build()?;
    let anchor = saved_origin(app,label,extent).unwrap_or_else(||default_origin(app,label,extent,None));
    floating.set_position(anchor)?;
    floating.set_ignore_cursor_events(true)?;
    #[cfg(windows)] {
        display_changes::listen(&floating);
        refresh_fullscreen_panels(app);
    }
    sync_visibility(app);
    let handle = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(30));
        let failed = {
            let mut state = host(&handle);
            let silent = state.cats.get(label).is_some_and(|pet| !pet.answered);
            state.page_failed |= silent;
            silent
        };
        if failed {
            log(&format!("desktop page {label} did not respond, retrying"));
            if let Some(view) = handle.get_webview_window(label) { let _ = view.reload(); }
            refresh_menu(&handle);
        }
    });
    Ok(())
}

fn set_cat_count(app:&AppHandle,requested:usize){
    let count=requested.clamp(1,CAT_LABELS.len());
    host(app).store.set("catCount",json!(count));
    for (i,label) in CAT_LABELS.into_iter().enumerate().skip(1){
        match (i<count,app.get_webview_window(label)){
            (true,None)=>{if let Err(error)=create_panel(app,label){log(&format!("creating {label}: {error}"));host(app).cats.remove(label);}}
            (false,Some(window))=>{host(app).cats.remove(label);let _=window.destroy();}
            _=>{}
        }
    }
    for cat in host(app).cats.values_mut(){cat.last_friend=None;}
    js(app,"cat.friend(null)");push_options(app);
}

// MARK: Frame loop

fn sync_visibility(app:&AppHandle) {
    apply_visibility(app, None);
}

fn apply_visibility(app: &AppHandle, loaded: Option<&str>) {
    let (manual, hidden, release, cancelled) = {
        let mut h = host(app);
        let hidden = |label: &str| h.manually_hidden || h.fullscreen_hidden.contains(label);
        let drop_drag = h.drag.as_ref().is_some_and(|d| hidden(d.label));
        let release = h.petting.filter(|id| hidden(id));
        let cancelled = if drop_drag { h.drag.take() } else { None };
        if release.is_some() { h.petting = None; }
        (h.manually_hidden, h.fullscreen_hidden.clone(), release, cancelled)
    };
    if let Some(id) = release { js_to(app, id, "cat.pet(false,0)"); }
    if let Some(drag) = cancelled.as_ref().filter(|d| d.moved) {
        edge_peek::finish_move(app, drag, None);
    }
    if release.is_some() || cancelled.is_some() { update_click_targets(app); }
    for (label,window) in panels(app) {
        let show = !manual && !hidden.contains(label);
        let changed = window.is_visible().ok() != Some(show);
        if changed {
            if show {let _=window.show();} else {let _=window.hide();}
        }
        if changed || Some(label) == loaded { js_to(app,label,&format!("cat.visible({show})")); }
    }
}

#[cfg(windows)]
fn refresh_fullscreen_panels(app: &AppHandle) -> bool {
    let (hide, peek) = host(app).store.fullscreen_modes();
    let covered = if hide || peek { fullscreen_panels(app) } else { HashSet::new() };
    edge_peek::fullscreen(app, &covered, peek);
    let hidden = if hide { covered } else { HashSet::new() };
    let mut h = host(app);
    let changed = h.fullscreen_hidden != hidden;
    h.fullscreen_hidden = hidden;
    changed
}

#[cfg(windows)]
fn fullscreen_panels(app: &AppHandle) -> HashSet<&'static str> {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetClassNameW, GetWindowLongW, GetWindowRect,
        IsIconic, IsWindowVisible, GWL_EXSTYLE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW};

    unsafe extern "system" fn collect(hwnd: HWND, context: LPARAM) -> BOOL {
        let next = BOOL::from(true);
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() { return next; }
        let style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if style & (WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) != 0 { return next; }
        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, (&raw mut cloaked).cast(), size_of::<u32>() as u32);
        if cloaked != 0 { return next; }
        let mut class = [0; 64];
        let len = GetClassNameW(hwnd, &mut class) as usize;
        if matches!(String::from_utf16_lossy(&class[..len]).as_ref(),
                    "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") { return next; }
        let mut rect = RECT::default();
        if DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, (&raw mut rect).cast(), size_of::<RECT>() as u32).is_err()
            && GetWindowRect(hwnd, &mut rect).is_err() { return next; }
        // EnumWindows calls this synchronously, in front-to-back order.
        (*(context.0 as *mut Vec<RECT>)).push(rect);
        next
    }
    let mut windows: Vec<RECT> = Vec::new();
    if unsafe { EnumWindows(Some(collect), LPARAM((&raw mut windows) as isize)) }.is_err() {
        return HashSet::new();
    }
    let covered: HashSet<_> = app.available_monitors().unwrap_or_default().iter().filter_map(|m| {
        let p = m.position();
        let right = p.x + m.size().width as i32;
        let bottom = p.y + m.size().height as i32;
        let center = (p.x.midpoint(right), p.y.midpoint(bottom));
        let front = windows.iter().find(|r| r.left <= center.0 && r.right > center.0 && r.top <= center.1 && r.bottom > center.1)?;
        (front.left <= p.x + 1 && front.top <= p.y + 1 && front.right >= right - 1 && front.bottom >= bottom - 1)
            .then_some((p.x, p.y))
    }).collect();
    if covered.is_empty() { return HashSet::new(); }
    let dragging = host(app).drag.as_ref().map(|d| d.label);
    panels(app).into_iter().filter_map(|(label, window)| {
        let monitor = window.current_monitor().ok()??;
        let p = monitor.position();
        (Some(label) != dragging && covered.contains(&(p.x, p.y))).then_some(label)
    }).collect()
}

fn configure_input(app: &AppHandle) {
    let (blocked,exact,shortcut) = {
        let mut h = host(app);
        h.held.clear();
        h.mouse_held_since = [None; 3];
        h.drag = None;
        h.petting = None;
        h.last_pointer = None;
        for pet in h.cats.values_mut() { pet.last_cursor = None; }
        h.last_pad = None;
        h.alt_held = false;
        if let Some((_,dirty)) = &mut h.partner_typing { *dirty = false; }
        (h.focus.blocked() || h.input_mode == "paused" || h.naming, h.input_mode == "exact", h.store.get("hideShortcut").cloned())
    };
    let ready = hook::configure(panel(app),blocked,exact,shortcut.as_ref());
    let changed = {
        let mut h = host(app);
        let changed = !h.naming && h.hook_ready != ready;
        if changed { h.hook_ready = ready; }
        // The worker may have detected a password while Raw Input was registering.
        if !blocked && h.focus.blocked() { hook::block(); }
        changed
    };
    if changed { js_to(app, PANEL, &format!("cat.inputPermission({ready})")); }
    update_click_targets(app);
}

fn set_naming(app: &AppHandle, active: bool) {
    {
        let mut h = host(app);
        if active == h.naming || (active && !h.onboarding) { return; }
        // Invalidate queued keys before the WebView2 control can take focus.
        hook::block();
        h.naming = active;
    }
    if active { js(app, "cat.releaseInputs()"); }
    if let Some(view) = panel(app) {
        let _ = view.set_focusable(active);
        #[cfg(windows)]
        if !active { display_changes::return_focus(&view); }
    }
    configure_input(app);
}

// While naming, Raw Input is detached. Resolve only the main page's DOM
// controls so clicks outside the welcome card still reach the desktop.
fn poll_welcome(app: &AppHandle) {
    {
        let h = host(app);
        if !h.onboarding || h.manually_hidden || h.fullscreen_hidden.contains(PANEL)
            || h.focus.blocked() || h.input_mode == "paused" { return; }
    }
    let Some(view) = panel(app) else { return };
    let (Ok(pos), Ok(cursor), Ok(dpi)) = (view.outer_position(), app.cursor_position(), view.scale_factor()) else { return };
    let point = PetFrame { label: PANEL, x: pos.x.into(), y: pos.y.into(), dpi }.local(cursor.x, cursor.y);
    let changed = host(app).cats.get_mut(PANEL).is_some_and(|pet| pet.last_cursor.replace(point) != Some(point));
    if changed { js_to(app, PANEL, &format!("cat.cursor({},{})", point.0, point.1)); }
}

fn toggle_pause(app: &AppHandle) {
    let mode = {
        let h = host(app);
        match h.input_mode {
            "paused" => h.resume_input_mode,
            _ => "paused",
        }
    };
    set_preferences(app,json!({"inputMode":mode}).as_object().unwrap());
}

#[cfg(windows)]
fn set_secure_input(app: &AppHandle, sample: focus_gate::FocusGate) {
    if host(app).focus != sample { return; }
    let was_ready = host(app).hook_ready;
    configure_input(app);
    js(app,&format!("cat.setSecureInput({})",sample.secure()));
    if host(app).hook_ready != was_ready {
        refresh_settings(app);
        refresh_menu(app);
    }
}

fn music_payload(current: &Option<Value>) -> Value {
    current.clone().unwrap_or_else(|| json!({"playing":false,"title":"","lines":[]}))
}

fn set_music(app: &AppHandle, current: Option<Value>, mode: &str) {
    let data = {
        let mut h = host(app);
        if current.is_some() && (h.store.get("musicEnabled").and_then(Value::as_bool) != Some(true)
            || h.music_display() != mode) { return; }
        if current == h.music { return; }
        h.music = current;
        music_payload(&h.music)
    };
    js(app,&format!("cat.setMusic({data})"));
}

fn set_agent(app: &AppHandle, enabled: bool) {
    let mut h = host(app);
    if enabled && h.agent.is_none() {
        let port = h.store.get("agentPort").and_then(Value::as_u64).and_then(|p|u16::try_from(p).ok()).unwrap_or(0);
        let token = h.store.get("agentToken").and_then(Value::as_str);
        match agent::Server::start(port,token) {
            Ok(server) => {
                h.store.set("agentPort",json!(server.port));
                h.store.set("agentToken",json!(server.token));
                coding::bind(app,&server,true);
                h.agent = Some(server);
            }
            Err(e) => log(&format!("Cannot start agent: {e}")),
        }
    } else if !enabled {
        if let Some(server)=h.agent.take(){coding::bind(app,&server,false);}
        h.store.remove("agentPort");
        h.store.remove("agentToken");
    }
    let active = h.agent.is_some();
    h.store.set("agentEnabled",json!(active));
    drop(h);
    if !active { js(app,"cat.setAgent({state:'idle',reset:true})"); }
}

fn tick(app: &AppHandle) {
    if hook::take_pause() { toggle_pause(app); }
    let (event, check) = {
        let h = host(app);
        (h.agent.as_ref().and_then(|s|s.events.try_recv().ok()), !h.onboarding && h.updates.due())
    };
    if check { updates::background(app); }
    if let Some(data) = event {
        if let Some(source)=data["source"].as_str() {
            if let Some(server)=host(app).agent.as_mut(){ server.seen.insert(source.to_owned()); }
            if app.get_webview_window(SETTINGS).is_some_and(|w|w.is_visible().unwrap_or(false)){
                coding::send(app,"inkToolSeen",data.clone());
            }
        }
        if data["state"] == "desk" {
            host(app).store.set("keyboardColor",data["note"].clone());
            push_options(app);
        } else { js(app,&format!("cat.setAgent({data})")); }
    }
    sample_status(app);
    let (lan_event, closed_epoch) = {
        let mut h = host(app);
        let event = h.partner_room.as_mut().and_then(partner_lan::Room::poll);
        let epoch = if h.pending_settings_close.is_some_and(|(since, _)| since.elapsed() >= Duration::from_secs(8)) {
            h.pending_settings_close.take().map(|(_, epoch)| epoch)
        } else { None };
        (event, epoch)
    };
    if let Some(epoch) = closed_epoch.filter(|&n| n == SETTINGS_EPOCH.load(Ordering::Acquire)) {
        if let Some(page) = app.get_webview_window(SETTINGS) {
            if matches!(page.is_visible(), Ok(false)) {
                let _ = page.eval(format!("if (window.inkCareCanRelease?.()) send({{releaseClosedSettings:{epoch}}})"));
            }
        }
    }
    if let Some(event) = lan_event {
        if let Some(w) = app.get_webview_window(SETTINGS) { let _ = w.eval(format!("window.inkLanEvent?.({event})")); }
    }
    let peer_motion = {
        let mut h = host(app);
        if let Some((since, dirty)) = &mut h.partner_typing {
            if since.elapsed() >= Duration::from_secs(2) {
                *since = Instant::now();
                std::mem::take(dirty)
            } else { false }
        } else { false }
    };
    if peer_motion {
        if let Some(w) = app.get_webview_window(SETTINGS) { let _ = w.eval("window.inkPartners?.typing()"); }
    }
    flush_settings_size(app, false);
    let wants_frame={
        let mut h=host(app);
        let want=h.obs.as_ref().is_some_and(|obs|obs.has_recent_client()) && h.last_obs.elapsed()>=Duration::from_millis(100);
        if want {h.last_obs=Instant::now();}
        want
    };
    if wants_frame {js_to(app,PANEL,"cat.captureOBS()");}
    #[cfg(windows)] if hook::active() {
        use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState,VK_MENU,VK_LBUTTON,VK_RBUTTON,VK_MBUTTON};
        let alt = unsafe { GetAsyncKeyState(VK_MENU.0 as i32) } < 0;
        let (changed,lost,mouse_releases) = {
            let mut h=host(app);
            let changed = h.alt_held!=alt;
            h.alt_held=alt;
            let mut lost=Vec::new();
            h.held.retain(|_,(vk,code,since)| {
                let released=since.elapsed()>Duration::from_millis(450) && unsafe {GetAsyncKeyState(*vk as i32)}>=0;
                if released { if let Some(key)=code {lost.push(*key);} }
                !released
            });
            let mut mouse_releases = 0u8;
            for (index, vk) in [VK_LBUTTON,VK_RBUTTON,VK_MBUTTON].into_iter().enumerate() {
                if h.mouse_held_since[index].is_some_and(|s| s.elapsed() > Duration::from_millis(60))
                    && unsafe { GetAsyncKeyState(vk.0 as i32) } >= 0 {
                    mouse_releases |= 1 << index;
                }
            }
            (changed,lost,mouse_releases)
        };
        for (index,button) in [Button::Left,Button::Right,Button::Middle].into_iter().enumerate() {
            if mouse_releases & (1 << index) != 0 { on_button(app,button,false); }
        }
        if changed {update_click_targets(app);}
        for key in lost {js(app,&format!("cat.key('{key}',false)"));}
    }
    #[cfg(windows)] {
        let check={let mut h=host(app);let due=h.last_visibility.elapsed()>Duration::from_millis(500);
            if due {h.last_visibility=Instant::now();} due};
        if check {
            display_changes::recover(app);
            if refresh_fullscreen_panels(app) { sync_visibility(app); }
        }
    }
    {let h=host(app);
        let visible = !h.manually_hidden && h.cats.keys().any(|label| !h.fullscreen_hidden.contains(label));
        if !visible && !h.obs.as_ref().is_some_and(|s| s.has_recent_client()) { return; }
    }
    if !host(app).cats.get(PANEL).is_some_and(|cat| cat.page_ready) {
        return;
    }
    if !hook::active() {
        poll_welcome(app);
        if host(app).store.get("alwaysOnTop").and_then(Value::as_bool).unwrap_or(true) { keep_on_top(&panels(app)); }
        return;
    }
    #[cfg(windows)]
    {
        use windows::Win32::UI::Input::XboxController::{XInputGetState,XINPUT_STATE};
        let poll={let mut h=host(app);
            let enabled=h.store.get("tune").and_then(|v|v.get("gamepadOn")).and_then(Value::as_bool)==Some(true) || h.store.get("deskKit").and_then(|v|v.get("controller")).and_then(Value::as_str)==Some("gamepad");
            let due=enabled && h.last_pad_poll.elapsed()>Duration::from_millis(if h.last_pad.is_some(){50}else{1000});
            if due{h.last_pad_poll=Instant::now();} due
        };
        if poll {
            let mut state=XINPUT_STATE::default();
            if unsafe{XInputGetState(0,&mut state)}==0 {
                let changed=host(app).last_pad.replace(state.dwPacketNumber)!=Some(state.dwPacketNumber);
                if changed{
                    let g=state.Gamepad;
                    let mask=g.wButtons.0 | (if g.bLeftTrigger>30{1024}else{0}) | (if g.bRightTrigger>30{2048}else{0});
                    let axes=[g.sThumbLX,g.sThumbLY,g.sThumbRX,g.sThumbRY].map(|v|format!("{:.3}",f64::from(v)/32768.0));
                    js(app,&format!("cat.gamepad({mask},{})",axes.join(",")));
                }
            } else {let released=host(app).last_pad.take().is_some();if released{js(app,"cat.gamepad(0,0,0,0,0)");}}
        }
    }
    update_pet_frames(app);
}

struct PetFrame {
    label: &'static str,
    x: f64,
    y: f64,
    dpi: f64,
}

impl PetFrame {
    fn local(&self, x: f64, y: f64) -> (i32,i32) {
        (((x-self.x)/self.dpi).round() as i32, ((y-self.y)/self.dpi).round() as i32)
    }
}

fn update_pet_frames(app: &AppHandle) {
    let Ok(cursor) = app.cursor_position() else { return; };
    let (size, drag, prior, pinned) = {
        let mut h = host(app);
        let origin = h.drag.as_mut().and_then(|d| {
            let first = !d.moved;
            if !d.track((cursor.x, cursor.y)) { return None; }
            Some((d.label, PhysicalPosition::new(d.last.0,d.last.1), first))
        });
        (window_size(h.scale()), origin, h.last_pointer.replace((cursor.x,cursor.y)),
            h.store.get("alwaysOnTop").and_then(Value::as_bool).unwrap_or(true))
    };
    let windows = panels(app);
    if pinned { keep_on_top(&windows); }
    let mut frames = Vec::with_capacity(windows.len());
    for (label, view) in &windows {
        let origin = if let Some((_,target,first)) = drag.filter(|(id,_,_)| id == label) {
            if first {
                edge_peek::leave(app, label, false);
                let _ = view.set_cursor_icon(tauri::CursorIcon::Grabbing);
            }
            let _ = view.set_position(target);
            target
        } else if let Ok(target) = view.outer_position() { target } else { continue; };
        let dpi = view.scale_factor().unwrap_or(1.);
        let expected = size.to_physical::<u32>(dpi);
        if view.inner_size().is_ok_and(|actual| actual.width.abs_diff(expected.width) > 1 || actual.height.abs_diff(expected.height) > 1) {
            let _ = view.set_size(size);
        }
        frames.push(PetFrame{label,x: f64::from(origin.x),y: f64::from(origin.y),dpi});
    }

    let source_dpi = frames.first().map_or(1.,|f| f.dpi);
    let travel = prior.map(|(x,y)|((cursor.x-x)/source_dpi,(cursor.y-y)/source_dpi)).filter(|p| *p != (0.,0.));
    for (index, frame) in frames.iter().enumerate() {
        let point = frame.local(cursor.x,cursor.y);
        let partner = (frames.len()>1).then(||{
            let other = &frames[friend_index(index,frames.len())];
            frame.local(other.x+size.width*0.49*other.dpi, other.y+size.height*0.36*other.dpi)
        });
        let mut calls = Vec::with_capacity(3);
        {
            let mut h = host(app);
            let hidden = h.manually_hidden || h.fullscreen_hidden.contains(frame.label);
            if hidden && !(frame.label==PANEL && h.obs.as_ref().is_some_and(|v|v.has_recent_client())) { continue; }
            let Some(pet) = h.cats.get_mut(frame.label) else { continue; };
            if pet.last_cursor.replace(point) != Some(point) {
                calls.push(format!("cat.cursor({},{})",point.0,point.1));
            }
            if let Some((x,y)) = partner {
                if pet.last_friend.is_none_or(|p| p.0.abs_diff(x).saturating_add(p.1.abs_diff(y))>2) {
                    pet.last_friend = Some((x,y));
                    calls.push(format!("cat.friend({x},{y})"));
                }
            }
        }
        if let Some((dx,dy)) = travel {
            let h=host(app);
            if h.petting!=Some(frame.label) && !h.drag.as_ref().is_some_and(|d|d.label==frame.label) {
                calls.push(format!("cat.mouseMove({dx:.1},{dy:.1})"));
            }
        }
        if !calls.is_empty() { js_to(app,frame.label,&calls.join(";")); }
    }
}

fn start_pump(app: &AppHandle) {
    const FRAME: Duration = Duration::from_millis(32);
    let (sender, receiver) = mpsc::sync_channel(256);
    match hook::start(panel(app), sender.clone()) {
        Ok(shortcut) => {
            host(app).pause_shortcut = shortcut;
            configure_input(app);
        }
        Err(reason) => log(&format!("desktop input unavailable: {reason}")),
    }

    let gui = app.clone();
    thread::spawn(move || {
        // Keep ticking if the pet window could not register for input.
        let _keep_alive = sender;
        let (finished, wait) = mpsc::channel();
        let mut frame_at = Instant::now() + FRAME;
        loop {
            let first = receiver.recv_timeout(frame_at.saturating_duration_since(Instant::now())).ok();
            let batch: Vec<_> = first.into_iter().chain(receiver.try_iter()).take(64).collect();
            let due = Instant::now() >= frame_at;
            if due { frame_at = Instant::now() + FRAME; }
            let app = gui.clone();
            let ack = finished.clone();
            // A busy UI can have at most one dispatch pending.
            if gui.run_on_main_thread(move || {
                for (epoch,input) in batch {
                    if hook::current(epoch) { on_input(&app,input); }
                }
                if due { tick(&app); }
                let _ = ack.send(());
            }).is_err() || wait.recv().is_err() { break; }
        }
    });
}

fn panel_under_pointer(app: &AppHandle) -> Option<(&'static str, WebviewWindow, (f64, f64))> {
    let pt = app.cursor_position().ok()?;
    for (label, window) in panels(app) {
        if !window.is_visible().unwrap_or(false) { continue; }
        let (Ok(pos), Ok(size)) = (window.outer_position(), window.outer_size()) else { continue };
        let (x, y) = (pt.x - f64::from(pos.x), pt.y - f64::from(pos.y));
        if (0.0..f64::from(size.width)).contains(&x) && (0.0..f64::from(size.height)).contains(&y)
            && host(app).cats.get(label).is_some_and(|pet| pet.hit != Hit::None) {
            return Some((label, window, (pt.x, pt.y)));
        }
    }
    None
}

fn on_input(app: &AppHandle, input: Input) {
    match input {
        Input::ToggleVisibility => {
            let mut h=host(app); h.manually_hidden=!h.manually_hidden; drop(h); sync_visibility(app);
        }
        Input::Rhythm { left, captured_ms } => {
            let code = if left { "KeyF" } else { "KeyJ" };
            {
                let mut h = host(app);
                if h.focus.blocked() || h.input_mode != "rhythm" { return; }
                h.key_events += 1;
                if let Some((_, dirty)) = &mut h.partner_typing { *dirty = true; }
            }
            // A shared cap cannot represent two simultaneous keys on the same side.
            js(app,&format!("cat.key('{code}',true,{captured_ms});cat.key('{code}',false,{captured_ms})"));
        }
        Input::Key { id, vk, code, down, captured_ms } => {
            {
                let mut h = host(app);
                if h.focus.blocked() || h.input_mode != "exact" { return; }
                // Autorepeat: one paw press per physical press.
                if down {
                    if h.held.contains_key(&id) { return; }
                    h.held.insert(id,(vk,code,Instant::now()));
                }
                if !down {
                    h.held.remove(&id);
                }
                let default=json!({"code":"F12","ctrl":true,"alt":true});
                let shortcut=h.store.get("hideShortcut").unwrap_or(&default);
                let groups=[("ctrl",29,0x11d),("alt",56,0x138),("shift",42,54),("meta",0x15b,0x15c)];
                if down && code.is_some() && code==shortcut.get("code").and_then(Value::as_str)
                    && groups.iter().all(|(k,left,right)| (h.held.contains_key(left)||h.held.contains_key(right))==shortcut.get(*k).and_then(Value::as_bool).unwrap_or(false)) {
                    h.manually_hidden=!h.manually_hidden;drop(h);sync_visibility(app);return;
                }
                h.key_events += 1;
                if down { if let Some((_, dirty)) = &mut h.partner_typing { *dirty = true; } }
            }
            if let Some(code) = code {
                js(app, &format!("cat.key('{code}',{down},{captured_ms})"));
            }
        }
        Input::Button { button, down } => on_button(app, button, down),
        Input::Wheel(notches) => {
            if notches > 0.0 { js(app, "cat.wheel(1)"); }
            if notches < 0.0 { js(app, "cat.wheel(-1)"); }
        }
    }
}

fn on_button(app: &AppHandle, button: Button, pressed: bool) {
    let index = match button { Button::Left=>0, Button::Right=>1, Button::Middle=>2, Button::Other=>3 };
    if let Some(slot) = host(app).mouse_held_since.get_mut(index) {
        if slot.is_some() == pressed { return; }
        *slot = pressed.then(Instant::now);
    }
    let mirror = || js(app, &format!("cat.mouseButton({pressed},{index})"));
    if !pressed {
        if button == Button::Left {
            let (pet, drag) = { let mut h=host(app); (h.petting.take(),h.drag.take()) };
            if let Some(id)=pet {
                js_to(app,id,"cat.pet(false,0);cat.tap('pet')");
                update_click_targets(app);
                return;
            }
            if let Some(mut d)=drag {
                // The release can land between two 30 Hz pointer samples.
                let pointer = app.cursor_position().ok().map(|p| (p.x, p.y));
                if let Some(point) = pointer { d.track(point); }
                if d.moved {
                    edge_peek::finish_move(app, &d, pointer);
                } else if pointer.is_some_and(|p| (p.0-d.cursor.0).hypot(p.1-d.cursor.1)<d.threshold) {
                    match d.hit {
                        Hit::Body => js_to(app,d.label,"cat.tap('drag')"),
                        Hit::Cup => js_to(app,d.label,"cat.tap('cup')"),
                        Hit::Lamp => js_to(app,d.label,"cat.tap('lamp')"),
                        Hit::Press => js_to(app,d.label,"cat.tap('press')"),
                        Hit::Mail => js_to(app,d.label,"cat.tap('mail')"),
                        Hit::Peek => edge_peek::leave(app, d.label, true),
                        Hit::Desk => {
                            if let Some(view) = app.get_webview_window(d.label) {
                                let dpi = view.scale_factor().unwrap_or(1.);
                                let x = (d.cursor.0 - f64::from(d.origin.0)) / dpi;
                                let y = (d.cursor.1 - f64::from(d.origin.1)) / dpi;
                                js_to(app,d.label,&format!("cat.cursor({x},{y});cat.tap('desk')"));
                            }
                        }
                        _ => {}
                    }
                }
                update_click_targets(app);
                return;
            }
        }
        return mirror();
    }
    if !matches!(button,Button::Left|Button::Right) { return mirror(); }
    let Some((id,view,pointer)) = panel_under_pointer(app) else { return mirror(); };
    let (hit, edge, through) = {
        let state=host(app);
        let Some(pet) = state.cats.get(id) else { return };
        (pet.hit, pet.peek.map(|p| p.side), state.click_policy().passes(id, pet, hook::active()))
    };
    match (button,hit,through) {
        (_, Hit::Welcome, false) => {
            // WebView2 delivers the ordinary DOM click. Do not echo its up event.
            host(app).mouse_held_since[index] = None;
        }
        (Button::Right, _, false) => { mirror(); show_context_menu(app,&view); }
        (Button::Left, Hit::Pet, false) => {
            let mut h=host(app);
            if h.petting.is_some() { return; }
            h.petting=Some(id);
            drop(h);
            let left=view.outer_position().map_or(0.,|p|f64::from(p.x));
            let local=((pointer.0-left)/view.scale_factor().unwrap_or(1.)).round();
            js_to(app,id,&format!("cat.pet(true,{local})"));
        }
        (Button::Left, Hit::Desk|Hit::Body|Hit::Cup|Hit::Lamp|Hit::Press|Hit::Mail|Hit::Peek, false) => {
            if let Ok(p) = view.outer_position() {
                let origin=(p.x,p.y);
                let threshold=5.*view.scale_factor().unwrap_or(1.);
                host(app).drag.get_or_insert(Drag{label:id,cursor:pointer,origin,last:origin,hit,edge,threshold,moved:false});
                let _=view.set_ignore_cursor_events(false);
            }
        }
        _=>mirror()
    }
}

fn update_click_targets(app: &AppHandle) {
    let policies: Vec<_> = {
        let mut h = host(app);
        let alt = h.alt_held;
        let policy = h.click_policy();
        let listening = hook::active();
        // Preserve the same target and unlock policy through mouse-up,
        // including when Alt is released just before the mouse button.
        let captured = h.petting.or_else(|| h.drag.as_ref().map(|d| d.label));
        h.cats.iter_mut().filter_map(|(&id,pet)| {
            if captured == Some(id) { return None; }
            let changed = (pet.unlocked != alt).then_some(alt);
            pet.unlocked = alt;
            Some((id, policy.passes(id, pet, listening), changed, pet.hit.cursor()))
        }).collect()
    };
    for (id, pass, changed, cursor) in policies {
        if let Some(held) = changed { js_to(app,id,&format!("cat.unlock({held})")); }
        if let Some(window) = app.get_webview_window(id) {
            let _ = window.set_ignore_cursor_events(pass);
            let _ = window.set_cursor_icon(if pass { tauri::CursorIcon::Default } else { cursor });
        }
    }
}

#[tauri::command]
fn host_message(app: AppHandle, webview: Webview, channel: String, message: Value) {
    let owner = webview.label();
    if channel == "cat" {
        if let Some(id) = cat_label(owner) { on_cat_message(&app,id,&message); }
    } else if owner == updates::DIALOG && channel == "update" {
        updates::dialog_action(&app,&message);
    } else if owner == SETTINGS && channel == SETTINGS {
        on_settings_message(&app,&message);
    } else if owner == STATS && channel == STATS {
        on_stats_message(&app,&message);
    }
}

fn on_cat_message(app: &AppHandle, label: &'static str, message: &Value) {
    let recovered = {
        let mut state = host(app);
        if let Some(pet) = state.cats.get_mut(label) { pet.answered = true; }
        let ready = state.cats.contains_key(PANEL) && state.cats.values().all(|p| p.answered);
        ready && std::mem::take(&mut state.page_failed)
    };
    if recovered { refresh_menu(app); }
    if message["openWeekly"] == true {
        host(app).weekly_requested = true;
        open_stats(app);
        return;
    }
    if label==PANEL {
        if message["onboarded"] == true && host(app).onboarding {
            {
                let mut h = host(app);
                h.onboarding = false;
                h.store.set("onboarded", json!(true));
            }
            set_naming(app, false);
            update_click_targets(app);
            return;
        }
        if let Some(active) = message.get("onboardingName").and_then(Value::as_bool) {
            set_naming(app, active);
            return;
        }
        if message["onboardingPermission"] == true && host(app).onboarding {
            configure_input(app);
            return;
        }
        if let Some(frame)=message.get("obsFrame").and_then(Value::as_str){
            if let Some(server)=host(app).obs.as_ref(){if server.has_recent_client(){server.publish_data_url(frame);}}
            return;
        }
        if let Some(preview)=message.get("catPreview"){
            if let Some(w)=app.get_webview_window(SETTINGS){let _=w.eval(format!("window.showCatPreview?.({preview})"));}
            return;
        }
        if let Some(state)=message.get("shopState"){
            if let Some(w)=app.get_webview_window(SETTINGS){let _=w.eval(format!("window.showWardrobe?.({state})"));}
            return;
        }
    }
    if let Some(hit) = message.get("hit").and_then(Value::as_str) {
        if let Some(cat) = host(app).cats.get_mut(label) {
            cat.hit = Hit::from_page(hit);
        }
        update_click_targets(app);
    } else if let Some(ticks) = message.get("ticks").and_then(Value::as_f64) {
        write_status(app, ticks);
    } else if let Some(snapshot) = message.get("profileMemory").filter(|v| v.is_object() && label == PANEL) {
        if let Some(settings) = app.get_webview_window(SETTINGS) {
            let _ = settings.eval(format!("finishProfileExport({snapshot})"));
        }
    } else if let Some(memory) = message.get("memory").filter(|m| m.is_object() && label == PANEL) {
        let shop_changed = {
            let mut h = host(app);
            let previous = h.store.get("memory");
            let changed = previous.and_then(|m| m.pointer("/wardrobe/owned")) != memory.pointer("/wardrobe/owned")
                || shop_decor(previous) != shop_decor(Some(memory))
                || desk_glyphs(previous) != desk_glyphs(Some(memory));
            h.store.set("memory", memory.clone());
            if h.updates.saving() {
                let persisted = h.store.get("memory") == Some(memory);
                h.updates.saved(persisted);
            }
            changed
        };
        if shop_changed { for (other, _) in panels(app) { if other != PANEL { push_options_to(app, other); } } }
        stats_memory_changed(app);
    } else if let Some(file) = message.get("saveFile") {
        save_image_message(app,file);
    } else if let Some(png) = message.get("portrait").and_then(Value::as_str).filter(|s|s.starts_with("data:image/png;base64,")) {
        eval_window(app,STATS,&format!("showPortrait({})",json!(png)));
    } else if let Some(effect @ ("swat"|"blink")) = message.get("friend").and_then(Value::as_str) {
        let siblings=panels(app);
        if siblings.len()>1 {
            if let Some(index)=siblings.iter().position(|(id,_)|*id==label) {
                js_to(app,siblings[friend_index(index,siblings.len())].0,&format!("cat.friendEvent({})",json!(effect)));
            }
        }
    }
}

fn save_image_message(app: &AppHandle, file: &Value) {
    let name=file.get("name").and_then(Value::as_str);
    let data=file.get("base64").and_then(Value::as_str);
    if let Some((name, data))=name.zip(data) { save_picture(app,name,data); }
}

fn set_obs(app:&AppHandle,on:bool){
    {
        let mut h=host(app);
        h.obs_error.clear();
        if !on {h.obs.take();}
        else if h.obs.is_none(){
            let port=h.store.get("obsPort").and_then(Value::as_u64).and_then(|p|u16::try_from(p).ok()).unwrap_or(0);
            let token=h.store.get("obsToken").and_then(Value::as_str);
            match obs::ObsServer::start(port,token){
                Ok(server)=>{h.store.set("obsPort",json!(server.port));h.store.set("obsToken",json!(server.token));h.obs=Some(server);}
                Err(e)=>h.obs_error=format!("无法启动本机直播源：{e}"),
            }
        }
        let enabled=h.obs.is_some();h.store.set("obsEnabled",json!(enabled));
    }
    push_options(app);
}
fn settings_visible(window: &WebviewWindow) -> bool {
    window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(true)
}

// Tauri canonicalizes the executable path, which adds the Windows verbatim
// prefix. Copied hook commands expect a drive-qualified path.
fn cli_path(path: &str) -> &str {
    path.strip_prefix(r"\\?\").unwrap_or(path)
}

fn refresh_settings(app:&AppHandle) {
    let Some(window)=app.get_webview_window(SETTINGS) else {return};
    if !settings_visible(&window) { return; }
    let mut prefs=options(app,PANEL);
    prefs["appVersion"]=json!(app.package_info().version.to_string());
    prefs["language"]=json!(language::selected(app));prefs["systemLanguage"]=json!(language::system());
    let _=window.set_title(&language::text(app,"墨爪 · 养猫设置"));
    let s=host(app).settings();
    prefs["scale"]=json!(s.scale);
    prefs["catCount"]=json!(s.cat_count);prefs["coat2"]=json!(s.coat2); prefs["pairMode"]=json!(s.pair_mode);
    prefs["sleepAfter"]=json!(s.sleep_after);
    if let Ok(resources) = app.path().resource_dir() {
        let cli = resources.join("inkpaw-mcp").join("cli.js");
        if cli.is_file() && cli.with_file_name("package.json").is_file() {
            if let Some(path) = cli.to_str() { prefs["agentPath"] = json!(cli_path(path)); }
        }
    }
    {
        let h=host(app);
        prefs["obs"]=json!({"url":h.obs.as_ref().map(|s|s.url()),"error":h.obs_error});
        prefs["agentInfo"] = h.agent.as_ref().map(|a| json!({"port":a.port,"token":a.token,"seen":a.seen})).unwrap_or(Value::Null);
        prefs["keyboardAccess"]=json!(h.hook_ready);
        prefs["autoUpdate"]=json!(h.updates.automatic);
        prefs["update"]=h.updates.report.clone();
        prefs["pauseShortcut"]=json!(h.pause_shortcut);

        for key in ["catShelf","hideShortcut"]{if let Some(v)=h.store.get(key){prefs[key]=v.clone();}}
    }
    if !DEV {
        let failed = host(app).login_failed;
        let status = if failed { language::text(app,"未能更改登录项，请重试。") } else { String::new() };
        prefs["login"]=json!({"on":autostart::current()==Mode::RunKey,"status":status});
    }
    let _=window.eval(format!("initCare({prefs})"));
}

fn set_preferences(app:&AppHandle, values:&serde_json::Map<String,Value>) {
    let mut reconfigure = values.contains_key("hideShortcut");
    let hide = values.get("hideFullscreen").and_then(Value::as_bool);
    let peek = values.get("fullscreenPeek").and_then(Value::as_bool);
    {
        let mut h=host(app);
        h.store.set_fullscreen(hide, peek);
        for (k,v) in values {
            let dst=match k.as_str() {
                "eye"=>"eyeColor","board"=>"keyboardColor",
                "through"=>"clickThrough","coat2"=>"cat2.coat",
                "hideFullscreen" | "fullscreenPeek" => continue,
                "inputMode" if matches!(v.as_str(),Some("rhythm"|"exact"|"paused")) => {
                    let old = h.input_mode;
                    if Some(old) != v.as_str() {
                        hook::block();
                        reconfigure = true;
                        // A failed file save must never undo a live privacy decision.
                        if old == "paused" || v == "paused" { h.focus.reset(); }
                        h.input_mode = input_mode(Some(v));
                        if v == "paused" {
                            h.resume_input_mode = old;
                            h.store.set("resumeInputMode",json!(old));
                        }
                    }
                    "inputMode"
                },
                "focusGoal" => {
                    if let Some(text) = v.as_str() {
                        let goal: String = text.lines().next().unwrap_or("").chars().take(120).collect();
                        h.store.set("focusGoal",json!(goal));
                    }
                    continue;
                }
                "musicDisplay" if matches!(v.as_str(),Some("notes"|"title"|"lyrics"))=> k.as_str(),
                "musicEnabled"|"musicPhones" if v.is_boolean()=> k.as_str(),
                name if store::shared_preference(name) => name,
                _=>continue
            };
            h.store.set(dst,v.clone());
        }
    }
    if reconfigure { configure_input(app); }
    #[cfg(windows)]
    if (hide.is_some() || peek.is_some()) && refresh_fullscreen_panels(app) { sync_visibility(app); }
    if let Some(on) = values.get("agentEnabled").and_then(Value::as_bool) { set_agent(app,on); }
    if values.contains_key("musicEnabled") || values.contains_key("musicDisplay") {
        set_music(app,None,"");
    }
    // Saving the collection changes neither cat options nor the tray menu.
    if values.len() == 1 && values.contains_key("catShelf") { return; }
    if let Some(on)=values.get("alwaysOnTop").and_then(Value::as_bool){for (_,w) in panels(app){let _=w.set_always_on_top(on);}}
    if values.contains_key("language") || values.contains_key("tune") { stats_memory_changed(app); }
    if let Some(scale)=values.get("scale").and_then(Value::as_f64) {apply_scale(app,scale,true);}
    if let Some(count) = values.get("catCount").filter(|v| v.is_number()) {
        set_cat_count(app,limited_count(Some(count)));
    }
    push_options(app); update_click_targets(app); refresh_menu(app);
    if (values.contains_key("coat") || values.contains_key("custom"))
        && app.get_webview_window(STATS).is_some_and(|w| w.is_visible().unwrap_or(false)) {
        refresh_stats(app);
    }
}
fn on_settings_message(app: &AppHandle, body: &Value) {
    if body.get("toolAction").is_some() {coding::settings(app,body);return;}
    if updates::handle(app, body) { return; }
    if let Some(epoch) = body.get("releaseClosedSettings").and_then(Value::as_u64) {
        let app = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let Ok(_guard) = SETTINGS_LIFECYCLE.lock() else { return };
            if SETTINGS_EPOCH.load(Ordering::Acquire) != epoch || host(&app).partner_room.is_some() { return; }
            if let Some(window) = app.get_webview_window(SETTINGS) {
                if matches!(window.is_visible(), Ok(false)) {
                    flush_settings_size(&app, true);
                    let _ = window.destroy();
                }
            }
        });
        return;
    }
    if let Some(msg) = body.get("partnerLan") {
        let Some(id) = msg["id"].as_str().filter(|s|s.len()==36 && s.bytes().all(|b|b.is_ascii_hexdigit()||b==b'-')) else {return};
        if msg["cmd"] == "open" {
            let event = match partner_lan::Room::open(id) {
                Ok((room,event)) => {host(app).partner_room=Some(room);event}
                Err(_) => json!({"id":id,"type":"error"}),
            };
            if let Some(w)=app.get_webview_window(SETTINGS) {let _=w.eval(format!("window.inkLanEvent?.({event})"));}
        } else {
            let mut h=host(app);
            if let Some(room)=h.partner_room.as_ref().filter(|s|s.id==id) {
                if msg["cmd"]=="send" {room.send(msg);} else if msg["cmd"]=="close" {h.partner_room=None;}
            }
        }
        return;
    }
    if let Some(on) = body.get("partnerShareTyping").and_then(Value::as_bool) {
        host(app).partner_typing = on.then(|| (Instant::now(), false));
        return;
    }
    if let Some(action) = body.get("partnerMotion").and_then(Value::as_u64) {
        if let Some(pose) = ["friendtyping", "curious", "stretch", "squint", "yawn"].get(action as usize) {
            js_to(app, PANEL, &format!("cat.test('{pose}')"));
        }
        return;
    }
    if let Some(query) = body.get("partnerChat") {
        if let Some(id) = query["id"].as_str().filter(|s| s.len() == 36 && s.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')) {
            let app = app.clone();
            let id = id.to_string();
            let query = query.clone();
            static BUSY: AtomicBool = AtomicBool::new(false);
            let busy = BUSY.swap(true, Ordering::AcqRel);
            tauri::async_runtime::spawn_blocking(move || {
                let result = if busy { Err("busy".into()) } else { partner::reply(&query) };
                if !busy { BUSY.store(false, Ordering::Release); }
                let value = match result { Ok(text) => json!({"id":id, "text":text}), Err(e) => json!({"id":id, "error":e}) };
                if let Some(w) = app.get_webview_window(SETTINGS) { let _ = w.eval(format!("window.inkPartnersReply?.({value})")); }
            });
        }
        return;
    }
    if let Some(action) = body.get("careAction").and_then(Value::as_str) {
        if action == "stats" && !app.get_webview_window(SETTINGS).is_some_and(|w| settings_visible(&w)) { return; }
        if action=="lineup" { line_up(app);return; }
        let menu_id = match action {
            "stats" => "stats", "gif" => "record", "pomodoro" => "pomodoro", "resetPosition" => "home",
            _ => return,
        };
        on_menu(app, menu_id);
        return;
    }
    if let Some(on)=body.get("loginSwitch").and_then(Value::as_bool){
        if !DEV {set_autostart(app,if on{Mode::RunKey}else{Mode::Off}); refresh_menu(app);}
        refresh_settings(app);return;
    }
    if let Some(on)=body.get("obsSwitch").and_then(Value::as_bool){set_obs(app,on);return;}
    if let Some(id)=body.get("catPreview").and_then(Value::as_u64){js_to(app,PANEL,&format!("cat.preview({id})"));return;}
    if let Some(action)=body.get("shop").and_then(Value::as_str).filter(|a|a.len()<40){js_to(app,PANEL,&format!("cat.wardrobe({})",json!(action)));return;}
    if let Some(values)=body.get("prefs").and_then(Value::as_object) {set_preferences(app,values);return;}
    if body.get("wantProfileMemory").and_then(Value::as_bool)==Some(true) {
        js_to(app,PANEL,"cat.exportMemory()");return;
    }
    if let Some(snapshot)=body.get("mergeMemory").filter(|v|v.is_object()) {
        let encoded=snapshot.to_string();
        if encoded.len()<=2*1024*1024 { js_to(app,PANEL,&format!("cat.mergeMemory({encoded})")); }
        return;
    }
    if let Some(name)=body.get("photo").and_then(Value::as_str) {
        if ["sitting","squint","sleeping","yawn","annoy","curious","board"].contains(&name) {js_to(app,PANEL,&format!("cat.photo('{}')",name));}
        return;
    }
    if let Some(data)=body.get("export").and_then(Value::as_str).filter(|s|s.len()<=8*1024*1024) {
        if let Ok(dir)=app.path().document_dir(){
            let path=dir.join(format!("墨爪养猫设置-{}.json",timestamp().replace(':',"-")));
            if fs::create_dir_all(&dir).and_then(|_|fs::write(&path,data)).is_ok(){reveal(&path);}
        }
        return;
    }
    let revised = if let Some(patch) = body.get("tune").and_then(Value::as_object) {
        let mut values=host(app).settings().tune.as_object().cloned().unwrap_or_default();
        values.extend(patch.clone());
        Some(Value::Object(values))
    } else {
        body.get("preset").filter(|v| v.is_object()).cloned()
    };
    if let Some(value)=revised {
        host(app).store.set("tune", value);
        stats_memory_changed(app);
        push_options(app);
    } else if body.get("test").and_then(Value::as_str) == Some("voice") {
        js_to(app,PANEL,"cat.test('voice')");
    }
}

fn on_stats_message(app: &AppHandle, body: &Value) {
    match body.get("save") {
        Some(file) => save_image_message(app,file),
        None if body["readWeekly"] == true => js_to(app, PANEL, "cat.readWeekly()"),
        None if body.get("refresh").is_some() => refresh_stats(app),
        _=>{}
    }
}

fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let coats = [
        ("狸奴",json!("linuBrown")), ("金狸奴",json!("linuGold")), ("英国可卡犬",json!("spaniel")), ("蓝色大肥鱼",json!("deepseekChan")),
        ("墨爪", json!("inkpaw")),
        ("金渐层", json!("golden")), ("银渐层", json!("shaded")), ("缅因猫", json!("maine")),
        ("黑猫", json!("black")),
        ("奶牛猫", json!("tuxedo")),
        ("橘猫", json!("orange")),
        ("蓝灰猫", json!("grey")),
        ("白猫", json!("white")),
        ("三花猫", json!("calico")),
        ("暹罗猫", json!("siamese")),
        ("布偶猫", json!("ragdoll")),
        ("德文卷毛猫", json!("devon")),
        ("美短银虎斑", json!("silver")),
        ("狸花猫", json!("lihua")),
    ];
    tray_menu::build(app, &coats)
}

fn rebuild_menu(app: &AppHandle) {
    if let Some(tray) = app.tray_by_id(TRAY) {
        if let Err(e) = build_menu(app).and_then(|menu| tray.set_menu(Some(menu))) {
            log(&format!("could not update the tray menu: {e}"));
        }
    }
}

fn refresh_menu(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || rebuild_menu(&handle));
}

fn show_context_menu(app: &AppHandle, window: &WebviewWindow) {
    if let Err(e) = build_menu(app).and_then(|menu| window.popup_menu(&menu)) {
        log(&format!("could not open the pet menu: {e}"));
    }
}

fn return_home(app: &AppHandle) {
                let size = window_size(host(app).scale());
                let target = settings_monitor(app);
                let areas: Vec<_> = app.available_monitors().unwrap_or_default().iter().map(monitor_rect).collect();
                for (label, window) in panels(app) {
                    if label != PANEL {
                        if let (Some(target), Ok(Some(current)), Ok(pos), Ok(size)) =
                            (&target, window.current_monitor(), window.outer_position(), window.outer_size()) {
                            if current.position() != target.position() && pos == reachable_origin(pos, size, &areas) { continue; }
                        }
                    }
                    {
                        let mut h = host(app);
                        for axis in ["originX", "originY"] { h.store.remove(&format!("{}{axis}", prefix(label))); }
                    }
                    edge_peek::leave(app, label, false);
                    let _ = window.set_position(default_origin(app, label, size, target.as_ref()));
                }
}

fn on_menu(app: &AppHandle, command: &str) {
    let (command, parameter) = command.split_once(':').unwrap_or((command,""));
    match command {
        "set" => {
            if let Some((key, value)) = parameter.split_once('=').and_then(|(k,v)| Some((k,serde_json::from_str(v).ok()?))) {
                host(app).store.set(key,value);
                update_click_targets(app);
                push_options(app);
            }
        }
        "pause" => return toggle_pause(app),
        "scale" => if let Ok(n)=parameter.parse() { apply_scale(app,n,true); },
        "visibility" => {
            let mut h=host(app); h.manually_hidden=!h.manually_hidden; drop(h); sync_visibility(app);
        }
        "autostart" => {
            let desired = match autostart::current() { Mode::Off=>Mode::RunKey,Mode::RunKey=>Mode::Off };
            set_autostart(app,desired);
            refresh_settings(app);
        }
        "pomodoro" => { let mut h=host(app); h.pomodoro=!h.pomodoro; drop(h); push_options(app); }
        "cat2" => {
            let count = limited_count(host(app).store.get("catCount"));
            set_cat_count(app,if count > 1 {1} else {2});
        }
        "home"=>return_home(app),
        "peek"=>edge_peek::toggle(app),
        "admin"=>toggle_admin(app),
        "record"=>js_to(app,PANEL,"cat.record(3)"),
        "care" | "settings"=>open_settings(app),
        "stats"=>open_stats(app),
        "update"=>return updates::manual(app),
        "quit"=>return updates::quit(app),
        _=>return
    }
    rebuild_menu(app);
}

fn set_autostart(app: &AppHandle, desired: Mode) {
    let result = autostart::set(desired);
    let failed = result.is_err() || autostart::current() != desired;
    if let Err(e) = result { log(&format!("could not change startup preference: {e}")); }
    let mut h = host(app);
    h.login_failed = failed;
    if !failed || desired == Mode::Off { h.store.finish_login_default(); }
}

fn toggle_admin(app: &AppHandle) {
    let enabled = !host(app).settings().run_as_admin;
    host(app).store.set("runAsAdmin", json!(enabled));
    if enabled && !elevate::is_elevated() {
        if let Err(error) = elevate::relaunch(Some(std::process::id())) {
            host(app).store.set("runAsAdmin", json!(false));
            log(&format!("UAC relaunch cancelled or unavailable: {error}"));
        } else {
            app.exit(0);
        }
    }
}

fn prepare_launch() -> bool {
    let mut args = std::env::args_os().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--after" {
            if let Some(pid) = args.next().and_then(|v| v.to_str()?.parse::<u32>().ok()) {
                elevate::wait_for_exit(pid);
                return true;
            }
        }
    }
    if DEV || elevate::is_elevated() { return true; }
    let preferred = std::env::var_os("APPDATA").is_some_and(|root| {
        let path = PathBuf::from(root).join(IDENTIFIER).join("settings.json");
        Store::open(path).get("runAsAdmin").and_then(Value::as_bool) == Some(true)
    });
    !preferred || elevate::relaunch(None).is_err()
}

// MARK: Settings window

const DEFAULT_CARE_SIZE: LogicalSize<f64> = LogicalSize::new(1080.0, 720.0);
const MIN_CARE_SIZE: LogicalSize<f64> = LogicalSize::new(420.0, 360.0);

fn saved_settings_size(app: &AppHandle) -> LogicalSize<f64> {
    let h = host(app);
    let saved = h.store.get("careWindowSize").and_then(|v| {
        Some(LogicalSize::new(v.get(0)?.as_f64()?, v.get(1)?.as_f64()?))
    });
    saved.filter(|s| s.width.is_finite() && s.height.is_finite() && s.width > 0.0 && s.height > 0.0)
        .unwrap_or(DEFAULT_CARE_SIZE)
}

fn flush_settings_size(app: &AppHandle, now: bool) {
    let mut h = host(app);
    let Some((since, size)) = h.pending_settings_size else { return };
    if !now && since.elapsed() < Duration::from_millis(400) { return; }
    h.pending_settings_size = None;
    let value = json!([size.width, size.height]);
    if h.store.get("careWindowSize") != Some(&value) { h.store.set("careWindowSize", value); }
}

fn settings_monitor(app: &AppHandle) -> Option<Monitor> {
    app.cursor_position().ok().and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten())
}

fn fit_settings_window(window: &WebviewWindow, monitor: &Monitor, saved: Option<LogicalSize<f64>>) {
    let work = monitor.work_area();
    let dpi = monitor.scale_factor();
    let Ok(inner) = window.inner_size() else { return };
    let Ok(outer) = window.outer_size() else { return };
    let source_dpi = window.scale_factor().unwrap_or(dpi);
    let border = PhysicalSize::new(outer.width.saturating_sub(inner.width), outer.height.saturating_sub(inner.height))
        .to_logical::<f64>(source_dpi).to_physical::<u32>(dpi);
    let available = PhysicalSize::new(work.size.width.saturating_sub(border.width).max(1),
                                     work.size.height.saturating_sub(border.height).max(1));
    let min = MIN_CARE_SIZE.to_physical::<u32>(dpi);
    let min = PhysicalSize::new(min.width.min(available.width), min.height.min(available.height));
    let desired = saved.unwrap_or_else(|| inner.to_logical(source_dpi)).to_physical::<u32>(dpi);
    let size = PhysicalSize::new(desired.width.clamp(min.width, available.width),
                                desired.height.clamp(min.height, available.height));
    let dx = work.size.width.saturating_sub(size.width + border.width) as i32;
    let dy = work.size.height.saturating_sub(size.height + border.height) as i32;
    let centered = PhysicalPosition::new(work.position.x + dx / 2, work.position.y + dy / 2);
    let prior = window.outer_position().unwrap_or(centered);
    let position = if saved.is_some() { centered } else {
        PhysicalPosition::new(prior.x.clamp(work.position.x, work.position.x + dx),
                              prior.y.clamp(work.position.y, work.position.y + dy))
    };
    // Position on the destination monitor before applying its physical-pixel client size.
    if position != prior { let _ = window.set_position(position); }
    let _ = window.set_min_size(Some(min.to_logical::<f64>(dpi)));
    if saved.is_some() || size != inner { let _ = window.set_size(size); }
}

fn set_preview_open(window: &WebviewWindow, open: bool) {
    let _ = window.eval(format!("window.inkPreview?.setOpen({open})"));
}

// WebView2 builds must run outside the calling IPC/tray event handler. Collapse simultaneous
// requests during creation, then use the registered window on later requests.
fn open_from_event(app: &AppHandle, opening: &'static AtomicBool, show: fn(&AppHandle)) {
    if opening.swap(true, Ordering::AcqRel) { return; }
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        show(&app);
        opening.store(false, Ordering::Release);
    });
}

// An open racing a cold close must either keep the live page or build its replacement.
static SETTINGS_LIFECYCLE: Mutex<()> = Mutex::new(());
static SETTINGS_EPOCH: AtomicU64 = AtomicU64::new(0);

fn open_settings(app: &AppHandle) {
    SETTINGS_EPOCH.fetch_add(1, Ordering::AcqRel);
    static OPENING: AtomicBool = AtomicBool::new(false);
    open_from_event(app, &OPENING, show_settings);
}

fn show_settings(app: &AppHandle) {
    let Ok(_guard) = SETTINGS_LIFECYCLE.lock() else { return };
    if let Some(window) = app.get_webview_window(SETTINGS) {
        let _=window.unminimize();
        if !window.is_maximized().unwrap_or(false) {
            if let Some(m) = window.current_monitor().ok().flatten().or_else(|| settings_monitor(app)) {
                fit_settings_window(&window, &m, None);
            }
        }
        let _=window.set_ignore_cursor_events(false);
        let _=window.show();
        let _=window.set_focus();
        refresh_settings(app);
        set_preview_open(&window, true);
        return;
    }
    let size = saved_settings_size(app);
    let monitor = settings_monitor(app);
    let built = local_webview(app, SETTINGS, "settings.html")
        // Keep HTML5 file drops in WebView2 for the local .inkdesk.json importer.
        .disable_drag_drop_handler()
        .title(language::text(app,"墨爪 · 养猫设置"))
        .visible(false)
        .inner_size(DEFAULT_CARE_SIZE.width, DEFAULT_CARE_SIZE.height)
        .min_inner_size(MIN_CARE_SIZE.width, MIN_CARE_SIZE.height)
        .resizable(true)
        .maximizable(true)
        .center()
        .on_page_load(|window, payload| {
            if payload.event() == PageLoadEvent::Finished {
                refresh_settings(window.app_handle());
                set_preview_open(&window, window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(true));
            }
        })
        .build();
    match built {
        Ok(window)=>{
            #[cfg(windows)]
            if let Ok(hwnd) = window.hwnd() {
                use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_TRANSITIONS_FORCEDISABLED};
                let disabled: i32 = 1;
                unsafe { let _ = DwmSetWindowAttribute(hwnd, DWMWA_TRANSITIONS_FORCEDISABLED,
                    (&raw const disabled).cast(), size_of::<i32>() as u32); }
            }
            if let Some(m) = monitor { fit_settings_window(&window, &m, Some(size)); }
            else { let _ = window.set_size(size); }
            let pane = window.clone();
            let minimized = AtomicBool::new(false);
            window.on_window_event(move |event| match event {
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    let _ = pane.set_ignore_cursor_events(true);
                    let _ = pane.hide();
                    set_preview_open(&pane, false);
                    let epoch = SETTINGS_EPOCH.fetch_add(1, Ordering::AcqRel) + 1;
                    host(pane.app_handle()).pending_settings_close = Some((Instant::now(), epoch));
                    // The regular size debounce (and the exit hook) persist the dimensions.
                }
                tauri::WindowEvent::Resized(size) => {
                    let small = size.width == 0 || size.height == 0 || pane.is_minimized().unwrap_or(false);
                    let visible = pane.is_visible().unwrap_or(false);
                    if minimized.swap(small, Ordering::Relaxed) != small {
                        if visible && !small { refresh_settings(pane.app_handle()); }
                        set_preview_open(&pane, visible && !small);
                    }
                    if visible && !small && !pane.is_maximized().unwrap_or(false) {
                        if let Ok(dpi) = pane.scale_factor() {
                            host(pane.app_handle()).pending_settings_size = Some((Instant::now(), size.to_logical(dpi)));
                        }
                    }
                }
                _ => {}
            });
            let _ = window.show();
            let _ = window.set_focus();
            refresh_settings(app);
            set_preview_open(&window, true);
        }
        Err(error)=>log(&format!("settings window failed: {error}")),
    }
}

fn open_stats(app: &AppHandle) {
    static BUSY: AtomicBool=AtomicBool::new(false);
    open_from_event(app,&BUSY,show_stats);
}

fn show_stats(app: &AppHandle) {
    match app.get_webview_window(STATS) {
        Some(view) => {
            let _=view.unminimize(); let _=view.show(); let _=view.set_focus();
            refresh_stats(app);
        }
        None => {
            host(app).stats_ready = false;
            let page=local_webview(app,STATS,"stats.html")
                .inner_size(380.,720.).center().maximizable(false).resizable(false)
                .title(language::text(app,"今日陪伴手账"))
                .on_page_load(|view,page| {
                    let ready = page.event() == PageLoadEvent::Finished;
                    host(view.app_handle()).stats_ready = ready;
                    if ready { refresh_stats(view.app_handle()); }
                });
            if let Err(e)=page.build() {
                host(app).weekly_requested = false;
                log(&format!("could not open the daily summary: {e}"));
            }
        }
    }
}

fn refresh_stats(app: &AppHandle) {
    stats_memory_changed(app);
    js_to(app,PANEL,"cat.saveMemory();cat.portrait()");
}

fn stats_memory_changed(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(STATS) {
        let _=window.set_title(&language::text(app,"今日陪伴手账"));
        let pet = {
            let mut h = host(app);
            if !h.stats_ready { return; }
            let weekly = std::mem::take(&mut h.weekly_requested);
            stats_profile(&h.store, weekly)
        };
        let _ = window.eval(format!("initStats({}, {}, {}, {})", memory(app),json!(language::selected(app)),json!(language::system()),pet));
    }
}

fn stats_profile(store: &Store, weekly: bool) -> Value {
    let coat = store.get("coat").and_then(Value::as_str).unwrap_or("inkpaw");
    let definition = store.get("custom").map(|c| c.get("definition").unwrap_or(c));
    let tune = store.get("tune").filter(|v| v.is_object()).cloned().unwrap_or_else(||json!({}));
    let mut profile = json!({"coat": coat, "tune": tune, "custom": {
        "species": definition.and_then(|d| d.get("species")).and_then(Value::as_str),
        "silhouette": definition.and_then(|d| d.get("silhouette")).and_then(Value::as_str)
    }});
    if weekly { profile["weekly"] = json!(true); }
    profile
}

fn save_picture(app: &AppHandle, name: &str, encoded: &str) {
    use base64::prelude::*;
    let Some((stem, extension)) = name.rsplit_once('.') else { return; };
    let ext = extension.to_ascii_lowercase();
    if !matches!(ext.as_str(), "gif" | "png") || stem.is_empty() || stem.starts_with('.') { return; }
    let filename = format!("{}.{}", pet_file::filename_stem(stem), ext);
    let Ok(dir) = app.path().picture_dir().map(|p| p.join("墨爪键盘猫")) else { return; };
    let Ok(bytes) = BASE64_STANDARD.decode(encoded) else { return; };
    let dest = dir.join(filename);
    match fs::create_dir_all(dir).and_then(|_| fs::write(&dest, bytes)) {
        Ok(()) => reveal(&dest),
        Err(e) => log(&format!("could not save the picture: {e}")),
    }
}

#[cfg(windows)]
fn keep_on_top(pets: &[(&'static str, WebviewWindow)]) {
    use std::sync::atomic::AtomicPtr;
    use windows::Win32::UI::WindowsAndMessaging::*;
    static ACTIVE_WINDOW: AtomicPtr<std::ffi::c_void> = AtomicPtr::new(std::ptr::null_mut());
    let active = unsafe { GetForegroundWindow() }.0;
    let focus_changed = ACTIVE_WINDOW.swap(active, Ordering::Relaxed) != active;
    let options = SWP_NOACTIVATE | SWP_NOSIZE | SWP_NOMOVE | SWP_NOOWNERZORDER;
    for view in pets.iter().map(|(_,v)|v) {
        let Ok(id) = view.hwnd() else { continue; };
        if !focus_changed && unsafe { GetWindowLongPtrW(id,GWL_EXSTYLE) } as u32 & WS_EX_TOPMOST.0 != 0 { continue; }
        let _ = unsafe { SetWindowPos(id,Some(HWND_TOPMOST),0,0,0,0,options) };
    }
}

#[cfg(not(windows))]
fn keep_on_top(_: &[(&'static str, WebviewWindow)]) {}

#[cfg(windows)]
fn reveal(path: &std::path::Path) {
    use std::os::windows::ffi::OsStrExt;
    use windows::{core::PCWSTR,Win32::{System::Com::{CoInitializeEx,CoUninitialize,COINIT_APARTMENTTHREADED,CoTaskMemFree},
        UI::Shell::{SHParseDisplayName,SHOpenFolderAndSelectItems}}};
    let wide:Vec<_>=path.as_os_str().encode_wide().chain([0]).collect();
    thread::spawn(move || unsafe {
        if CoInitializeEx(None,COINIT_APARTMENTTHREADED).is_err() { return; }
        let mut item=std::ptr::null_mut();
        if SHParseDisplayName(PCWSTR(wide.as_ptr()),None,&mut item,0,None).is_ok() {
            let _=SHOpenFolderAndSelectItems(item,None,0);
            CoTaskMemFree(Some(item.cast()));
        }
        CoUninitialize();
    });
}

#[cfg(not(windows))]
fn reveal(_: &std::path::Path) {}

fn sample_status(app: &AppHandle) {
    let stage = {
        let mut h=host(app);
        let Some((due, reading))=h.status_sample.as_mut() else { return; };
        if Instant::now()<*due { return; }
        let collect=*reading;
        *due=Instant::now()+Duration::from_secs(if collect {14} else {1});
        *reading=!collect;
        collect
    };
    if stage { js_to(app,PANEL,"window.webkit.messageHandlers.cat.postMessage({ticks:cat.state.ticks})"); }
    else { js_to(app,PANEL,"cat.state.ticks=0"); }
}

fn write_status(app: &AppHandle, fps: f64) {
    let (state,total) = {
        let h=host(app);
        let status = if h.input_mode == "paused" { "paused" }
            else if !h.hook_ready { "missing" }
            else if hook::active() { "active" } else { "inactive" };
        (status,h.key_events)
    };
    let row=format!("{} keyboard={state} keyEvents={total} fps={:.0}\n",timestamp(),fps);
    if let Some(folder)=DATA_DIR.get() { let _=fs::write(folder.join("status.txt"),row); }
}

fn attach_tray(app: &AppHandle) -> tauri::Result<()> {
    use tauri::tray::{MouseButton,MouseButtonState,TrayIconEvent};
    let icon = Image::from_bytes(include_bytes!("../icons/tray.png"))?;
    let tray = TrayIconBuilder::with_id(TRAY).tooltip("墨爪键盘猫").icon(icon).show_menu_on_left_click(false);
    tray.on_tray_icon_event(|icon,event| {
        if let TrayIconEvent::Click {button:MouseButton::Left,button_state:MouseButtonState::Up,..} = event {
            open_settings(icon.app_handle());
        }
    }).build(app)?;
    Ok(())
}

fn setup(app: &AppHandle) -> tauri::Result<()> {
    app.plugin(tauri_plugin_updater::Builder::new().build())?;
    let dir = app.path().app_data_dir()?;
    let _ = DATA_DIR.set(dir.clone());
    let mut prefs = Store::open(dir.join("settings.json"));
    #[cfg(windows)]
    if let Ok(old)=winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).open_subkey("Software\\InkPaw"){
        if prefs.get("catScale").is_none(){if let Ok(w)=old.get_value::<u32,_>("width"){prefs.set("catScale",json!((f64::from(w)/DESIGN.0).clamp(0.4,2.0)));}}
        if prefs.get("clickThrough").is_none(){if let Ok(on)=old.get_value::<u32,_>("through"){prefs.set("clickThrough",json!(on!=0));}}
    }
    let autostart = autostart::initial(&mut prefs, DEV);
    let onboarding = prefs.begin_onboarding();
    let prefs_retry_login = prefs.needs_login_default();
    app.manage(Mutex::new(Host {
        updates: updates::State::new(&prefs),
        onboarding, naming: false, stats_ready: false, weekly_requested: false,
        input_mode: input_mode(prefs.get("inputMode")),
        resume_input_mode: if input_mode(prefs.get("resumeInputMode")) == "exact" { "exact" } else { "rhythm" },
        store:prefs, partner_typing: None, partner_room: None, pending_settings_size: None, pending_settings_close: None,
        obs:None,obs_error:String::new(),last_obs:Instant::now(),
        hook_ready: false, status_sample:None,
        focus: Default::default(), pause_shortcut: false, music: None, agent: None,
        cats: HashMap::new(),
        petting: None,
        drag: None,
        last_pointer: None,
        key_events: 0,
        mouse_held_since: [None; 3],
        held: HashMap::new(),
        alt_held:false, manually_hidden:false, fullscreen_hidden:HashSet::new(),last_visibility:Instant::now(),last_pad_poll:Instant::now(),last_pad:None,
        login_failed: autostart == Mode::Off && prefs_retry_login,
        pomodoro: false,
        page_failed: false,
    }));
    attach_tray(app)?;
    let count = limited_count(host(app).store.get("catCount"));
    let result = create_panel(app, PANEL);
    if let Err(reason)=result {
        host(app).page_failed = true;
        log(&format!("desktop window unavailable: {reason}"));
    }
    if count>1 { set_cat_count(app,count); }
    let obs = host(app).store.get("obsEnabled").and_then(Value::as_bool).unwrap_or_default();
    if obs { set_obs(app,true); }
    let agent = host(app).store.get("agentEnabled").and_then(Value::as_bool).unwrap_or(false);
    if agent { set_agent(app,true); }
    start_pump(app);
    updates::restore(app);
    #[cfg(windows)] {
        secure_input::start(app.clone());
        music::start(app.clone());
    }
    rebuild_menu(app);
    log(&format!("InkPaw {} started", app.package_info().version));
    Ok(())
}

fn lifecycle(app: &AppHandle, event: RunEvent) {
    match event {
        RunEvent::ExitRequested {code:None,api,..} => api.prevent_exit(),
        RunEvent::Exit | RunEvent::ExitRequested {..} => {
            flush_settings_size(app,true);
            if let Some(server)=host(app).agent.take(){coding::bind(app,&server,false);}
        },
        _=>{}
    }
}

fn main() {
    if prepare_launch() {
        let desktop = tauri::Builder::default()
            .device_event_filter(tauri::DeviceEventFilter::Always)
            .invoke_handler(tauri::generate_handler![host_message])
            .setup(|app| setup(app.handle()).map_err(Into::into))
            .plugin(tauri_plugin_single_instance::init(|app,_,_|open_settings(app)))
            .on_menu_event(|app, command|on_menu(app,command.id().as_ref()))
            .build(tauri::generate_context!());
        desktop.expect("could not start InkPaw").run(lifecycle);
    }
}


#[cfg(test)]
mod privacy_tests {
    use super::*;
    #[test]
    fn welcome_controls_work_without_raw_input_and_never_unlock_other_panels() {
        let button = Cat { hit: Hit::Welcome, ..Default::default() };
        let body = Cat { hit: Hit::Body, ..Default::default() };
        let base = ClickPolicy { blocked: false, through: false, onboarding: true, naming: false, hook_ready: false };
        for (hook_ready, naming) in [(false, false), (false, true), (true, true)] {
            let policy = ClickPolicy { hook_ready, naming, ..base };
            assert!(!policy.passes(PANEL, &button, false));
            assert!(policy.passes("panel2", &button, false));
            assert!(policy.passes(PANEL, &Cat::default(), false));
            assert!(policy.passes(PANEL, &body, true));
            assert!(ClickPolicy { blocked: true, ..policy }.passes(PANEL, &button, false));
            assert!(ClickPolicy { through: true, ..policy }.passes(PANEL, &button, false));
        }
        assert!(ClickPolicy { onboarding: false, ..base }.passes(PANEL, &button, false));
    }

    #[test]
    fn desktop_hits_respect_peek_and_welcome_boundaries() {
        for name in ["lamp", "cup", "press", "mail"] {
            let hit = Hit::from_page(name);
            assert!(hit.interactive(false, false, true));
            assert!(!hit.interactive(true, false, true));
            assert!(!hit.interactive(false, false, false));
            assert_eq!(hit.cursor(), tauri::CursorIcon::Hand);
        }
        let head = Hit::from_page("peek");
        assert!(head.interactive(true, false, true));
        assert!(!head.interactive(true, false, false));
        assert!(!head.interactive(false, false, true));
        let control = Hit::from_page("welcome");
        assert!(control.interactive(false, true, false));
        assert!(!control.interactive(false, false, true));
        assert!(!Hit::from_page("unknown").interactive(false, true, true));
    }

    #[test]
    fn drag_threshold_and_inward_direction_survive_jitter() {
        use display_placement::Side;
        let mut d = Drag { hit: Hit::Peek, edge: Some(Side::Right), threshold: 10., moved: false,
            cursor: (-20., 200.), origin: (-480, 0), label: PANEL, last: (-480, 0) };
        assert!(!d.track((-4., 180.)));
        assert!(!d.track((-35., 200.)));
        assert!(d.track((-40., 205.)));
        assert_eq!(d.last, (-500, 5));
        assert!(d.track((-20., 200.)));
        assert_eq!(d.last, d.origin);
        d.edge = Some(Side::Left);
        d.moved = false;
        assert!(d.track((2., 200.)));
        d.hit = Hit::Mail;
        d.edge = None;
        d.moved = false;
        assert!(!d.track((-18., 201.)));
        assert!(d.track((-22., 212.)));
    }

    #[test]
    fn desk_glyphs_require_ownership_and_preserve_selected_order() {
        let mem = json!({"wardrobe":{"collectedGlyphs":["甲","乙","丙","丁","多字"],
            "deskGlyphs":["丁","丁","未",null,"多字","乙","丙","甲"]}});
        assert_eq!(desk_glyphs(Some(&mem)), ["丁", "乙", "丙"]);
        assert!(desk_glyphs(Some(&json!({"wardrobe":{"deskGlyphs":["甲"]}}))).is_empty());
        assert!(desk_glyphs(None).is_empty());
    }

    #[test]
    fn weekly_navigation_does_not_replace_the_profile_or_repeat_on_memory_changes() {
        let dir = tempfile::tempdir().unwrap();
        let mut prefs = Store::open(dir.path().join("settings.json"));
        prefs.set("coat", json!("custom"));
        prefs.set("custom", json!({"definition":{"species":"dog","silhouette":"spaniel","texture":"private"}}));
        prefs.set("tune", json!({"mouseGain":42,"retired":1}));
        let mut requested = true;
        let first = stats_profile(&prefs, std::mem::take(&mut requested));
        assert_eq!(first, json!({"coat":"custom","custom":{"species":"dog","silhouette":"spaniel"},
            "tune":{"mouseGain":42},"weekly":true}));
        let refresh = stats_profile(&prefs, std::mem::take(&mut requested));
        assert!(refresh.get("weekly").is_none());
        assert_eq!(refresh["tune"], first["tune"]);
    }

    #[test]
    fn bundled_cli_uses_a_drive_path_in_copied_config() {
        let expected = r"C:\Program Files\InkPaw\inkpaw-mcp\cli.js";
        assert_eq!(cli_path(r"\\?\C:\Program Files\InkPaw\inkpaw-mcp\cli.js"), expected);
        assert_eq!(cli_path(expected), expected);
    }

    #[test]
    fn desk_has_up_to_three_companions() {
        assert_eq!(CAT_LABELS, [PANEL, "panel2", "panel3"]);
        for (requested, shown) in [(-1,1),(0,1),(1,1),(2,2),(3,3),(10,3)] {
            assert_eq!(limited_count(Some(&json!(requested))), shown);
        }
        assert_eq!(limited_count(None), 1);
    }

    #[test]
    fn exact_mapping_requires_an_explicit_choice() {
        assert_eq!(input_mode(None), "rhythm");
        assert_eq!(input_mode(Some(&json!("invalid"))), "rhythm");
        assert_eq!(input_mode(Some(&json!(false))), "rhythm");
        assert_eq!(input_mode(Some(&json!("exact"))), "exact");
        assert_eq!(input_mode(Some(&json!("paused"))), "paused");
    }
}
