//! UI Automation runs off the UI thread. Only request the password flag, never text.
use std::{thread, time::Duration};
use tauri::AppHandle;
use windows::Win32::{
    System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED},
    UI::{
        Accessibility::{CUIAutomation, IUIAutomation},
        WindowsAndMessaging::{
            GetClassNameW, GetGUIThreadInfo, GetWindowLongW, ES_PASSWORD, GUITHREADINFO, GWL_STYLE,
        },
    },
};

fn password_edit() -> Option<bool> {
    let mut info = GUITHREADINFO {
        cbSize: size_of::<GUITHREADINFO>() as u32,
        ..Default::default()
    };
    let mut name = [0u16; 64];
    unsafe {
        if GetGUIThreadInfo(0, &mut info).is_err() || info.hwndFocus.is_invalid() {
            return None;
        }
        let n = GetClassNameW(info.hwndFocus, &mut name);
        if n == 0 {
            return None;
        }
        let class = String::from_utf16_lossy(&name[..n as usize]).to_ascii_lowercase();
        Some(
            (class == "edit" || class.starts_with("richedit"))
                && GetWindowLongW(info.hwndFocus, GWL_STYLE) & ES_PASSWORD as i32 != 0,
        )
    }
}

fn sample(automation: Option<&IUIAutomation>) -> Option<bool> {
    let native = password_edit();
    if native == Some(true) {
        return native;
    }
    // Fall back to the native check if UI Automation isn't available. Once
    // connected, an error is inconclusive, particularly in browser controls.
    let Some(uia) = automation else {
        return native;
    };
    unsafe {
        uia.GetFocusedElement()
            .and_then(|e| e.CurrentIsPassword())
            .ok()
            .map(|b| b.as_bool())
    }
}

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let automation: Option<IUIAutomation> = unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED)
                .ok()
                .and_then(|_| CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER))
                .ok()
        };
        loop {
            let snapshot = {
                let h = crate::host(&app);
                (h.input_mode != "paused").then_some(h.focus)
            };
            if let Some(snapshot) = snapshot {
                // A provider may block. Never hold the host lock during COM calls.
                let reading = sample(automation.as_ref());
                let change = {
                    let mut h = crate::host(&app);
                    if h.focus.observe(snapshot, reading) {
                        if h.focus.secure() {
                            crate::hook::block();
                        }
                        Some(h.focus)
                    } else {
                        None
                    }
                };
                if let Some(state) = change {
                    let gui = app.clone();
                    if app
                        .run_on_main_thread(move || crate::set_secure_input(&gui, state))
                        .is_err()
                    {
                        break;
                    }
                }
            }
            thread::sleep(Duration::from_millis(250));
        }
    });
}
