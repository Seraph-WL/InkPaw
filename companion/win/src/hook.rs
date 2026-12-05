//! The pet's own HWND receives Windows Raw Input. Only physical transitions used
//! by the drawing enter the host. Character translation and text messages are unnecessary.
pub use crate::input_events::{Button, Input};

#[cfg(windows)]
mod device {
    use super::Input;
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
                KeyboardAndMouse::{MapVirtualKeyW, MAPVK_VK_TO_VSC_EX},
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

    thread_local! {static SINK:RefCell<Option<SyncSender<Input>>> = const {RefCell::new(None)};}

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
        input_events::keyboard(scan, flags, k.VKey, now)
    }

    fn deliver(handle: HRAWINPUT, sink: &SyncSender<Input>) {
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
                let _ = sink.try_send(event);
            }
        } else if packet.header.dwType == RIM_TYPEMOUSE.0 {
            let buttons = unsafe { packet.data.mouse.Anonymous.Anonymous };
            input_events::mouse(buttons.usButtonFlags, buttons.usButtonData, |event| {
                let _ = sink.try_send(event);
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
        } else if msg == WM_NCDESTROY {
            SINK.take();
            let _ = registration(HWND::default(), RIDEV_REMOVE);
            let _ = unsafe { RemoveWindowSubclass(hwnd, Some(observe), id) };
        }
        // Windows performs the normal foreground WM_INPUT cleanup downstream.
        unsafe { DefSubclassProc(hwnd, msg, w, l) }
    }

    /// Called during Tauri setup on the HWND's owning thread.
    pub fn start(window: Option<WebviewWindow>, sink: SyncSender<Input>) -> Result<(), String> {
        let target = window
            .ok_or("desktop pet window unavailable")?
            .hwnd()
            .map_err(|e| e.to_string())?;
        let hwnd = HWND(target.0);
        if !unsafe { SetWindowSubclass(hwnd, Some(observe), 1, 0) }.as_bool() {
            return Err("could not attach the pet input listener".into());
        }
        if let Err(e) = registration(hwnd, RIDEV_INPUTSINK) {
            let _ = unsafe { RemoveWindowSubclass(hwnd, Some(observe), 1) };
            return Err(e.to_string());
        }
        SINK.set(Some(sink));
        Ok(())
    }
}

#[cfg(windows)]
pub use device::start;

#[cfg(not(windows))]
pub fn start(
    _: Option<tauri::WebviewWindow>,
    _: std::sync::mpsc::SyncSender<Input>,
) -> Result<(), String> {
    Err("Windows Raw Input is unavailable on this platform".into())
}
