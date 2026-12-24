//! The tray switch controls InkPaw's current-user login entry.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum Mode {
    #[default]
    Off,
    RunKey,
}

// Mark the initial choice only after we see the registry entry. A failed
// write is retryable on the next launch. Never recreate an opted-out entry.
pub fn initial(store: &mut super::Store, development: bool) -> Mode {
    if development { return Mode::Off; }
    register_default(store, current, || {
        #[cfg(windows)]
        if registry::has_entry()? {
            // A portable copy must never silently take over another install.
            return Err(std::io::ErrorKind::AlreadyExists.into());
        }
        set(Mode::RunKey)
    })
}

fn register_default(
    store: &mut super::Store,
    read: impl Fn() -> Mode,
    enable: impl FnOnce() -> std::io::Result<()>,
) -> Mode {
    let mut mode = read();
    if !store.needs_login_default() { return mode; }
    if mode == Mode::Off {
        if let Err(error) = enable() {
            super::log(&format!("login item unavailable: {error}"));
        }
        mode = read();
    }
    if mode == Mode::RunKey { store.finish_login_default(); }
    else { store.set("loginDefaultApplied", serde_json::json!(false)); }
    mode
}

#[cfg(any(windows, test))]
fn owns_command(command: &str, exe: &str) -> bool {
    fn normalized(path: &str) -> String {
        path.strip_prefix(r"\\?\").unwrap_or(path).replace('/', "\\").to_lowercase()
    }
    let quoted = command.strip_prefix('"').and_then(|s| s.strip_suffix('"'));
    !exe.is_empty() && quoted.is_some_and(|s| normalized(s) == normalized(exe))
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

    fn command() -> io::Result<OsString> {
        RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey_with_flags(LOCATION, KEY_QUERY_VALUE)?
            .get_value(ENTRY)
    }

    pub(super) fn has_entry() -> io::Result<bool> {
        match command() {
            Ok(path) => Ok(!path.is_empty()),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(false),
            Err(e) => Err(e),
        }
    }

    pub fn current() -> Mode {
        if let (Ok(path), Ok(exe)) = (command(), std::env::current_exe()) {
            if super::owns_command(&path.to_string_lossy(), &exe.to_string_lossy()) {
                return Mode::RunKey;
            }
        }
        Mode::Off
    }

    pub fn set(mode: Mode) -> io::Result<()> {
        let user = RegKey::predef(HKEY_CURRENT_USER);
        if mode == Mode::Off {
            if current() != Mode::RunKey { return Ok(()); }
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[test]
    fn login_references_this_executable_only() {
        let exe = r"C:\Program Files\InkPaw\InkPaw.exe";
        assert!(owns_command(r#""C:\Program Files\InkPaw\InkPaw.exe""#, exe));
        assert!(owns_command(r#""\\?\c:\program files\inkpaw\InkPaw.exe""#, exe));
        for other in ["", r#""D:\old\InkPaw.exe""#, r#""C:\Program Files\InkPaw\InkPaw.exe" --other"#, "anything"] {
            assert!(!owns_command(other, exe));
        }
    }

    #[test]
    fn startup_default_checks_result_and_respects_user_removal() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let mut store = super::super::Store::open(file.clone());
        let mode = Cell::new(Mode::Off);
        let read = || mode.get();
        assert_eq!(register_default(&mut store,read,|| Ok(())), Mode::Off);
        store.set("catScale",serde_json::json!(0.9));
        let mut store = super::super::Store::open(file.clone());
        assert!(store.needs_login_default());
        assert_eq!(register_default(&mut store,read,|| {
            mode.set(Mode::RunKey);
            Ok(())
        }), Mode::RunKey);
        let mut next = super::super::Store::open(file);
        mode.set(Mode::Off);
        assert_eq!(register_default(&mut next,read,|| panic!("reset user's choice")),Mode::Off);
        assert_eq!(initial(&mut next,true), Mode::Off);
    }
}
