//! Read SMTC metadata on a worker. No audio device or capture session is involved.
use std::{thread, time::Duration};
use tauri::AppHandle;
use windows::{
    Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Playback,
    },
    Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED},
};

fn playing(manager: &Manager, titles: bool) -> windows::core::Result<Option<String>> {
    for session in manager.GetSessions()? {
        if session.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()) != Ok(Playback::Playing) {
            continue;
        }
        let title = if titles {
            session
                .TryGetMediaPropertiesAsync()
                .and_then(|a| a.join())
                .and_then(|p| p.Title())
                .map(|s| s.to_string_lossy().chars().take(160).collect())
                .unwrap_or_default()
        } else {
            String::new()
        };
        return Ok(Some(title));
    }
    Ok(None)
}

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        if unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_err() {
            return;
        }
        let mut manager = None;
        loop {
            let (enabled, titles) = {
                let h = crate::host(&app);
                (
                    h.store
                        .get("musicEnabled")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false),
                    h.store
                        .get("musicTitles")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(true),
                )
            };
            if enabled {
                if manager.is_none() {
                    manager = Manager::RequestAsync().and_then(|a| a.join()).ok();
                }
                let current = match manager.as_ref().map(|m| playing(m, titles)) {
                    Some(Ok(value)) => value,
                    _ => {
                        manager = None;
                        None
                    }
                };
                let gui = app.clone();
                if app
                    .run_on_main_thread(move || crate::set_music(&gui, current))
                    .is_err()
                {
                    break;
                }
            } else {
                manager = None;
            }
            thread::sleep(Duration::from_millis(1500));
        }
    });
}
