//! The tray switch controls InkPaw's current-user login entry.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum Mode {
    #[default]
    Off,
    RunKey,
}

/// Use the existing, user-visible tray toggle's registration. Never change
/// an existing command, and never re-register on a subsequent launch.
pub fn initial(store: &mut super::Store, development: bool) -> Mode {
    if development { return Mode::Off; }
    let mode = current();
    if store.claim_login_default() && mode == Mode::Off {
        match set(Mode::RunKey) {
            Ok(()) => return current(),
            Err(error) => super::log(&format!("login item unavailable: {error}")),
        }
    }
    mode
}

#[cfg(windows)]
mod registry {
    use super::Mode;
    use std::{ffi::OsString, io};
    use winreg::{
        enums::{HKEY_CURRENT_USER, KEY_QUERY_VALUE, KEY_SET_VALUE},
        RegKey,
    };

    const LOCATION: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    const ENTRY: &str = "InkPaw";

    pub fn current() -> Mode {
        let command = RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey_with_flags(LOCATION, KEY_QUERY_VALUE)
            .and_then(|key| key.get_value::<OsString, _>(ENTRY));
        match command {
            Ok(path) if !path.is_empty() => Mode::RunKey,
            _ => Mode::Off,
        }
    }

    pub fn set(mode: Mode) -> io::Result<()> {
        let user = RegKey::predef(HKEY_CURRENT_USER);
        if mode == Mode::Off {
            let removed = user
                .open_subkey_with_flags(LOCATION, KEY_SET_VALUE)
                .and_then(|key| key.delete_value(ENTRY));
            return match removed {
                Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
                result => result,
            };
        }
        let mut command = OsString::from("\"");
        command.push(std::env::current_exe()?);
        command.push("\"");
        let (key, _) = user.create_subkey_with_flags(LOCATION, KEY_SET_VALUE)?;
        key.set_value(ENTRY, &command)
    }
}

#[cfg(windows)]
pub use registry::{current, set};

#[cfg(not(windows))]
pub fn current() -> Mode {
    Mode::Off
}

#[cfg(not(windows))]
pub fn set(_: Mode) -> std::io::Result<()> {
    Err(std::io::ErrorKind::Unsupported.into())
}
