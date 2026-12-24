//! SMTC metadata only. No audio device or capture session is involved.
use serde_json::{json, Value};
use std::{
    collections::VecDeque,
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};
use tauri::AppHandle;
use windows::{
    Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Playback,
    },
    Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED},
};
type Song = (String, String);
type Lines = Vec<Value>;

fn mode(app: &AppHandle) -> Option<&'static str> {
    let h = crate::host(app);
    (h.store.get("musicEnabled").and_then(Value::as_bool) == Some(true)).then(|| h.music_display())
}

fn playing(manager: &Manager, display: &str) -> windows::core::Result<Option<Value>> {
    for session in manager.GetSessions()? {
        if session.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()) != Ok(Playback::Playing) {
            continue;
        }
        let mut data = json!({"playing":true,"title":"","lines":[]});
        if display != "notes" {
            if let Ok(p) = session.TryGetMediaPropertiesAsync().and_then(|a| a.join()) {
                for (key, result) in [
                    ("title", p.Title()),
                    ("artist", p.Artist()),
                    ("album", p.AlbumTitle()),
                ] {
                    if let Ok(text) = result {
                        data[key] =
                            Value::String(text.to_string_lossy().chars().take(160).collect());
                    }
                }
            }
            if let Ok(time) = session.GetTimelineProperties() {
                if let (Ok(pos), Ok(stamp)) = (time.Position(), time.LastUpdatedTime()) {
                    data["position"] = json!(pos.Duration.max(0) as f64 / 1e7);
                    // Windows ticks start in 1601. WebView expects Unix milliseconds.
                    let ms = stamp.UniversalTime / 10_000 - 11_644_473_600_000;
                    if ms > 0 {
                        data["updatedAt"] = json!(ms);
                    }
                }
                if let Ok(end) = time.EndTime() {
                    data["duration"] = json!(end.Duration.max(0) as f64 / 1e7);
                }
            }
        }
        return Ok(Some(data));
    }
    Ok(None)
}

struct Pending {
    song: Song,
    result: mpsc::Receiver<Lines>,
    start: Instant,
}

#[derive(Default)]
struct Lyrics {
    cache: VecDeque<(Song, Lines)>,
    pending: Option<Pending>,
}

impl Lyrics {
    fn fill(&mut self, app: &AppHandle, data: &mut Value) {
        let (Some(title), Some(artist)) = (data["title"].as_str(), data["artist"].as_str()) else {
            return;
        };
        if title.trim().is_empty() || artist.trim().is_empty() {
            return;
        }
        let song = (title.to_owned(), artist.to_owned());
        if let Some(i) = self.cache.iter().position(|(key, _)| *key == song) {
            let hit = self.cache.remove(i).unwrap();
            data["lines"] = Value::Array(hit.1.clone());
            self.cache.push_back(hit);
            return;
        }
        if self.pending.as_ref().is_some_and(|p| p.song == song) {
            return;
        }
        let (tx, rx) = mpsc::channel();
        self.pending = Some(Pending {
            song: song.clone(),
            result: rx,
            start: Instant::now(),
        });
        let app = app.clone();
        thread::spawn(move || {
            if mode(&app) != Some("lyrics") {
                return;
            }
            let lrc = crate::partner::lyrics(&song.0, &song.1).unwrap_or_default();
            let lines = crate::lyrics::parse(&lrc)
                .into_iter()
                .map(|(t, text)| json!({"t":t,"text":text}))
                .collect();
            let _ = tx.send(lines);
        });
    }
    // Wake on completion, but never block the SMTC poll or accept late results.
    fn wait(&mut self, delay: Duration) {
        let Some(p) = &self.pending else {
            thread::sleep(delay);
            return;
        };
        let remaining = Duration::from_secs(3).saturating_sub(p.start.elapsed());
        let lines = match p.result.recv_timeout(remaining.min(delay)) {
            Ok(value) if p.start.elapsed() <= Duration::from_secs(3) => value,
            Err(mpsc::RecvTimeoutError::Timeout) if remaining > delay => return,
            _ => vec![],
        };
        self.cache.push_back((p.song.clone(), lines));
        if self.cache.len() > 80 {
            self.cache.pop_front();
        }
        self.pending = None;
    }
}

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        if unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_err() {
            return;
        }
        let mut manager = None;
        let mut lyrics = Lyrics::default();
        loop {
            let display = mode(&app);
            if display != Some("lyrics") {
                lyrics.pending = None;
            }
            if let Some(display) = display {
                if manager.is_none() {
                    manager = Manager::RequestAsync().and_then(|a| a.join()).ok();
                }
                let mut current = match manager.as_ref().map(|m| playing(m, display)) {
                    Some(Ok(value)) => value,
                    _ => {
                        manager = None;
                        None
                    }
                };
                if display == "lyrics" {
                    if let Some(data) = &mut current {
                        lyrics.fill(&app, data);
                    }
                }
                let gui = app.clone();
                if app
                    .run_on_main_thread(move || crate::set_music(&gui, current, display))
                    .is_err()
                {
                    break;
                }
            } else {
                manager = None;
            }
            lyrics.wait(Duration::from_millis(if display == Some("lyrics") {
                500
            } else {
                1500
            }));
        }
    });
}
