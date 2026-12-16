//! The pet's own HWND receives Windows Raw Input. Only physical transitions used
//! by the drawing enter the host. Character translation and text messages are unnecessary.
pub use crate::input_events::{Button, Input};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

pub type Event = (u64, Input);
static EPOCH: AtomicU64 = AtomicU64::new(0);
static BLOCKED: AtomicBool = AtomicBool::new(true);
static PAUSE: AtomicBool = AtomicBool::new(false);

pub fn block() {
    BLOCKED.store(true, Ordering::Release);
    EPOCH.fetch_add(1, Ordering::AcqRel);
}

pub fn active() -> bool {
    !BLOCKED.load(Ordering::Acquire) && !PAUSE.load(Ordering::Acquire)
}

pub fn current(epoch: u64) -> bool {
    active() && epoch == EPOCH.load(Ordering::Acquire)
}

pub fn take_pause() -> bool {
    PAUSE.swap(false, Ordering::AcqRel)
}

#[cfg(windows)]
mod device {
    use super::{Event, Input, Ordering};
    use crate::input_events;
    use std::cell::RefCell;
    use std::{
        mem::size_of,
        ptr,
        sync::mpsc::SyncSender,
        time::{SystemTime, UNIX_EPOCH},
    };
    use tauri::WebviewWindow;
    use windows::Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        UI::{
            Input::{
                GetRawInputData,
                KeyboardAndMouse::{
                    MapVirtualKeyW, RegisterHotKey, UnregisterHotKey, MAPVK_VK_TO_VSC_EX, MOD_ALT,
                    MOD_CONTROL, MOD_NOREPEAT, VK_P,
                },
                RegisterRawInputDevices, HRAWINPUT, RAWINPUT, RAWINPUTDEVICE, RAWINPUTDEVICE_FLAGS,
                RAWINPUTHEADER, RAWKEYBOARD, RIDEV_INPUTSINK, RIDEV_REMOVE, RID_INPUT,
                RIM_TYPEKEYBOARD, RIM_TYPEMOUSE,
            },
            Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
            WindowsAndMessaging::*,
        },
    };

    fn registration(target: HWND, flags: RAWINPUTDEVICE_FLAGS) -> windows::core::Result<()> {
        // Desktop HID usages 2 and 6 represent the mouse and keyboard.
        let devices = [2, 6].map(|usage| RAWINPUTDEVICE {
            usUsagePage: 1,
            usUsage: usage,
            dwFlags: flags,
            hwndTarget: target,
        });
        unsafe { RegisterRawInputDevices(&devices, size_of::<RAWINPUTDEVICE>() as u32) }
    }

    const PAUSE_ID: i32 = 0x4950;
    thread_local! {
        static SINK:RefCell<Option<SyncSender<Event>>> = const {RefCell::new(None)};
        static RHYTHM:RefCell<Option<input_events::Rhythm>> = const {RefCell::new(None)};
    }

    /// Called on the HWND owner thread on every mode or password transition.
    pub fn configure(
        window: Option<WebviewWindow>,
        blocked: bool,
        exact: bool,
        shortcut: Option<&serde_json::Value>,
    ) -> bool {
        super::block();
        let Some(hwnd) = window.and_then(|w| w.hwnd().ok()) else {
            return false;
        };
        if !SINK.with_borrow(Option::is_some) {
            return false;
        }
        RHYTHM.set(None);
        if blocked {
            let _ = registration(HWND::default(), RIDEV_REMOVE);
            return true;
        }
        if !exact {
            let code = shortcut.and_then(|s| s["code"].as_str()).unwrap_or("F12");
            let modifiers = ["ctrl", "alt", "shift", "meta"].map(|k| {
                shortcut
                    .and_then(|s| s[k].as_bool())
                    .unwrap_or(matches!(k, "ctrl" | "alt"))
            });
            RHYTHM.set(Some(input_events::Rhythm::with_shortcut(code, modifiers)));
        }
        if registration(HWND(hwnd.0), RIDEV_INPUTSINK).is_err() {
            return false;
        }
        super::BLOCKED.store(false, Ordering::Release);
        true
    }

    fn key(k: RAWKEYBOARD) -> Option<Input> {
        let (scan, flags) = if k.MakeCode == 0 {
            let mapped = unsafe { MapVirtualKeyW(u32::from(k.VKey), MAPVK_VK_TO_VSC_EX) };
            (
                (mapped & 0xff) as u16,
                k.Flags
                    | if mapped >> 8 == 0xe0 {
                        RI_KEY_E0 as u16
                    } else {
                        0
                    },
            )
        } else {
            (k.MakeCode, k.Flags)
        };
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis();
        RHYTHM.with_borrow_mut(|mode| match mode {
            Some(rhythm) => rhythm.event(scan, flags, now),
            None => input_events::keyboard(scan, flags, k.VKey, now),
        })
    }

    fn deliver(handle: HRAWINPUT, sink: &SyncSender<Event>) {
        let epoch = super::EPOCH.load(Ordering::Acquire);
        if !super::current(epoch) {
            return;
        }
        let mut packet = RAWINPUT::default();
        let mut size = size_of::<RAWINPUT>() as u32;
        let copied = unsafe {
            GetRawInputData(
                handle,
                RID_INPUT,
                Some(ptr::from_mut(&mut packet).cast()),
                &mut size,
                size_of::<RAWINPUTHEADER>() as u32,
            )
        };
        if copied == u32::MAX || copied != packet.header.dwSize {
            return;
        }
        if packet.header.dwType == RIM_TYPEKEYBOARD.0 {
            if let Some(event) = key(unsafe { packet.data.keyboard }) {
                let _ = sink.try_send((epoch, event));
            }
        } else if packet.header.dwType == RIM_TYPEMOUSE.0 {
            let buttons = unsafe { packet.data.mouse.Anonymous.Anonymous };
            input_events::mouse(buttons.usButtonFlags, buttons.usButtonData, |event| {
                let _ = sink.try_send((epoch, event));
            });
        }
    }

    unsafe extern "system" fn observe(
        hwnd: HWND,
        msg: u32,
        w: WPARAM,
        l: LPARAM,
        id: usize,
        _: usize,
    ) -> LRESULT {
        if msg == WM_INPUT {
            SINK.with_borrow(|target| {
                if let Some(sender) = target {
                    deliver(HRAWINPUT(l.0 as _), sender);
                }
            });
        } else if msg == WM_HOTKEY && w.0 == PAUSE_ID as usize {
            super::block();
            super::PAUSE.store(true, Ordering::Release);
        } else if msg == WM_NCDESTROY {
            let _ = unsafe { UnregisterHotKey(Some(hwnd), PAUSE_ID) };
            SINK.take();
            let _ = registration(HWND::default(), RIDEV_REMOVE);
            let _ = unsafe { RemoveWindowSubclass(hwnd, Some(observe), id) };
        }
        // Windows performs the normal foreground WM_INPUT cleanup downstream.
        unsafe { DefSubclassProc(hwnd, msg, w, l) }
    }

    /// Called during Tauri setup on the HWND's owning thread.
    pub fn start(window: Option<WebviewWindow>, sink: SyncSender<Event>) -> Result<bool, String> {
        let target = window
            .ok_or("desktop pet window unavailable")?
            .hwnd()
            .map_err(|e| e.to_string())?;
        let hwnd = HWND(target.0);
        if !unsafe { SetWindowSubclass(hwnd, Some(observe), 1, 0) }.as_bool() {
            return Err("could not attach the pet input listener".into());
        }
        let shortcut = unsafe {
            RegisterHotKey(
                Some(hwnd),
                PAUSE_ID,
                MOD_CONTROL | MOD_ALT | MOD_NOREPEAT,
                VK_P.0.into(),
            )
        }
        .is_ok();
        if !shortcut {
            crate::log("Ctrl+Alt+P unavailable, use tray pause");
        }
        SINK.set(Some(sink));
        Ok(shortcut)
    }
}

#[cfg(windows)]
pub use device::{configure, start};

#[cfg(not(windows))]
pub fn configure(
    _: Option<tauri::WebviewWindow>,
    _: bool,
    _: bool,
    _: Option<&serde_json::Value>,
) -> bool {
    false
}

#[cfg(not(windows))]
pub fn start(
    _: Option<tauri::WebviewWindow>,
    _: std::sync::mpsc::SyncSender<Event>,
) -> Result<bool, String> {
    Err("Windows Raw Input is unavailable on this platform".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pause_invalidates_queued_events_even_after_resume() {
        BLOCKED.store(false, Ordering::Release);
        let before = EPOCH.load(Ordering::Acquire);
        assert!(current(before));
        block();
        assert!(!active() && !current(before));
        BLOCKED.store(false, Ordering::Release);
        assert!(!current(before));
    }
}
