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

fn password_edit() -> bool {
    let mut info = GUITHREADINFO {
        cbSize: size_of::<GUITHREADINFO>() as u32,
        ..Default::default()
    };
    let mut name = [0u16; 64];
    unsafe {
        if GetGUIThreadInfo(0, &mut info).is_err() || info.hwndFocus.is_invalid() {
            return false;
        }
        let n = GetClassNameW(info.hwndFocus, &mut name);
        let class = String::from_utf16_lossy(&name[..n as usize]).to_ascii_lowercase();
        (class == "edit" || class.starts_with("richedit"))
            && GetWindowLongW(info.hwndFocus, GWL_STYLE) & ES_PASSWORD as i32 != 0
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
        let mut previous = false;
        loop {
            let secure = password_edit()
                || automation.as_ref().is_some_and(|uia| unsafe {
                    uia.GetFocusedElement()
                        .and_then(|e| e.CurrentIsPassword())
                        .is_ok_and(|b| b.as_bool())
                });
            if secure != previous {
                previous = secure;
                if secure {
                    crate::hook::block();
                }
                let gui = app.clone();
                if app
                    .run_on_main_thread(move || crate::set_secure_input(&gui, secure))
                    .is_err()
                {
                    break;
                }
            }
            thread::sleep(Duration::from_millis(250));
        }
    });
}
