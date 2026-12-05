//! Explicit, consent-based relaunch of the current executable.
#[cfg(windows)]
mod windows_launch {
    use std::{
        io,
        mem::size_of,
        os::windows::{
            ffi::OsStrExt,
            io::{AsRawHandle, FromRawHandle, OwnedHandle},
        },
    };
    use windows::core::{w, PCWSTR};
    use windows::Win32::{
        Foundation::HANDLE,
        Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY},
        System::Threading::{
            GetCurrentProcess, OpenProcess, OpenProcessToken, WaitForSingleObject,
            PROCESS_SYNCHRONIZE,
        },
        UI::{
            Shell::{ShellExecuteExW, SEE_MASK_NOASYNC, SHELLEXECUTEINFOW},
            WindowsAndMessaging::SW_SHOWNORMAL,
        },
    };

    pub fn is_elevated() -> bool {
        // Both the result and the actual returned length must describe a TOKEN_ELEVATION.
        let mut raw = HANDLE::default();
        if unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut raw) }.is_err() {
            return false;
        }
        let owned = unsafe { OwnedHandle::from_raw_handle(raw.0) };
        let mut info = TOKEN_ELEVATION::default();
        let mut len = 0;
        let expected = size_of::<TOKEN_ELEVATION>() as u32;
        let result = unsafe {
            GetTokenInformation(
                HANDLE(owned.as_raw_handle()),
                TokenElevation,
                Some(std::ptr::from_mut(&mut info).cast()),
                expected,
                &mut len,
            )
        };
        result.is_ok() && len == expected && info.TokenIsElevated != 0
    }

    pub fn relaunch(after: Option<u32>) -> io::Result<()> {
        let executable: Vec<u16> = std::env::current_exe()?
            .as_os_str()
            .encode_wide()
            .chain([0])
            .collect();
        let handoff: Vec<u16> = after
            .map(|pid| format!("--after {pid}"))
            .unwrap_or_default()
            .encode_utf16()
            .chain([0])
            .collect();
        let mut launch = SHELLEXECUTEINFOW {
            cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
            fMask: SEE_MASK_NOASYNC,
            lpVerb: w!("runas"),
            lpFile: PCWSTR(executable.as_ptr()),
            lpParameters: PCWSTR(handoff.as_ptr()),
            nShow: SW_SHOWNORMAL.0,
            ..Default::default()
        };
        use windows::Win32::System::Com::{
            CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED,
        };
        let apartment = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        let result = unsafe { ShellExecuteExW(&mut launch) };
        if apartment.is_ok() {
            unsafe { CoUninitialize() };
        }
        result.map_err(io::Error::other)
    }

    pub fn wait_for_exit(pid: u32) {
        if pid == std::process::id() {
            return;
        }
        if let Ok(raw) = unsafe { OpenProcess(PROCESS_SYNCHRONIZE, false, pid) } {
            let parent = unsafe { OwnedHandle::from_raw_handle(raw.0) };
            unsafe { WaitForSingleObject(HANDLE(parent.as_raw_handle()), 10_000) };
        }
    }
}

#[cfg(windows)]
pub use windows_launch::{is_elevated, relaunch, wait_for_exit};

#[cfg(not(windows))]
pub fn is_elevated() -> bool {
    false
}
#[cfg(not(windows))]
pub fn relaunch(_: Option<u32>) -> std::io::Result<()> {
    Err(std::io::ErrorKind::Unsupported.into())
}
#[cfg(not(windows))]
pub fn wait_for_exit(_: u32) {}
