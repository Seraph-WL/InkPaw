//! Small UTF-8 config files only. No following a link into another config,
//! no truncation, and no backup copies of settings that may contain secrets.
use std::{
    fs,
    io::{self, Read, Write},
    path::Path,
};
use tempfile::NamedTempFile;

pub type Result<T> = std::result::Result<T, &'static str>;
const LIMIT: u64 = 2 * 1024 * 1024;

fn check(path: &Path) -> Result<Option<fs::Metadata>> {
    if !path.is_absolute()
        || path
            .components()
            .any(|c| c == std::path::Component::ParentDir)
    {
        return Err("unsafe");
    }
    let mut meta = None;
    for p in path.ancestors() {
        match fs::symlink_metadata(p) {
            Ok(m) => {
                if m.is_symlink() {
                    return Err("unsafe");
                }
                #[cfg(windows)]
                {
                    use std::os::windows::fs::MetadataExt;
                    if m.file_attributes() & 0x400 != 0 {
                        return Err("unsafe");
                    }
                }
                if p == path {
                    if !m.is_file() || m.len() > LIMIT {
                        return Err("unsafe");
                    }
                    #[cfg(unix)]
                    {
                        use std::os::unix::fs::MetadataExt;
                        if m.nlink() != 1 {
                            return Err("unsafe");
                        }
                    }
                    meta = Some(m);
                } else if !m.is_dir() {
                    return Err("unsafe");
                }
            }
            Err(e) if e.kind() == io::ErrorKind::NotFound => (),
            Err(_) => return Err("unsafe"),
        }
    }
    Ok(meta)
}

pub fn read(path: &Path) -> Result<Option<String>> {
    if check(path)?.is_none() {
        return Ok(None);
    }
    let mut value = String::new();
    fs::File::open(path)
        .map_err(|_| "unsafe")?
        .take(LIMIT + 1)
        .read_to_string(&mut value)
        .map_err(|_| "invalid")?;
    if value.len() as u64 > LIMIT {
        return Err("unsafe");
    }
    Ok(Some(value))
}

pub fn write(path: &Path, before: Option<&str>, after: Option<&str>, private: bool) -> Result<()> {
    if before == after {
        return Ok(());
    }
    let meta = check(path)?;
    if meta.as_ref().is_some_and(|m| m.permissions().readonly()) {
        return Err("unsafe");
    }
    let temp = if let Some(body) = after {
        if body.len() as u64 > LIMIT {
            return Err("unsafe");
        }
        let parent = path.parent().ok_or("unsafe")?;
        fs::create_dir_all(parent).map_err(|_| "unsafe")?;
        check(path)?;
        let mut f = NamedTempFile::new_in(parent).map_err(|_| "unsafe")?;
        f.write_all(body.as_bytes()).map_err(|_| "unsafe")?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = if private {
                0o600
            } else {
                meta.map_or(0o600, |m| m.permissions().mode() & 0o777)
            };
            f.as_file()
                .set_permissions(fs::Permissions::from_mode(mode))
                .map_err(|_| "unsafe")?;
        }
        #[cfg(windows)]
        let _ = private;
        f.as_file().sync_all().map_err(|_| "unsafe")?;
        Some(f)
    } else {
        None
    };
    if read(path)?.as_deref() != before {
        return Err("changed");
    }
    if let Some(f) = temp {
        if before.is_none() {
            f.persist_noclobber(path).map_err(|_| "changed")?;
        } else {
            f.persist(path).map_err(|_| "unsafe")?;
        }
    } else {
        fs::remove_file(path).map_err(|_| "unsafe")?;
    }
    Ok(())
}

pub fn set_private(path: &Path, data: Option<&str>) -> Result<()> {
    let old = read(path)?;
    write(path, old.as_deref(), data, true)
}
