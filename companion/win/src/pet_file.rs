// Keep pet names in the JSON untouched. Only the local filename needs a portable spelling.
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

pub(crate) fn filename_stem(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .take(80)
        .map(|ch| {
            if ch.is_control() || r#"<>:"/\|?*"#.contains(ch) {
                '-'
            } else {
                ch
            }
        })
        .collect();
    let stem = cleaned.trim_matches(|c: char| c == '.' || c.is_whitespace());
    if stem.is_empty() {
        return "InkPaw".to_owned();
    }
    let first = stem.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = matches!(
        first.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) || (["COM", "LPT"].iter().any(|prefix| {
        first.strip_prefix(prefix).is_some_and(|suffix| {
            ["1", "2", "3", "4", "5", "6", "7", "8", "9", "¹", "²", "³"].contains(&suffix)
        })
    }));
    if reserved {
        format!("_{stem}")
    } else {
        stem.to_owned()
    }
}

pub fn save(dir: &Path, name: &str, bytes: &[u8]) -> io::Result<PathBuf> {
    fs::create_dir_all(dir)?;
    let stem = filename_stem(name);
    for index in 1.. {
        let leaf = if index == 1 {
            format!("{stem}.keycat.json")
        } else {
            format!("{stem} ({index}).keycat.json")
        };
        let dest = dir.join(leaf);
        match OpenOptions::new().write(true).create_new(true).open(&dest) {
            Ok(mut file) => {
                if let Err(error) = file.write_all(bytes) {
                    drop(file);
                    let _ = fs::remove_file(&dest);
                    return Err(error);
                }
                return Ok(dest);
            }
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error),
        }
    }
    unreachable!()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn filenames_preserve_names_and_do_not_replace_previous_exports() {
        assert_eq!(filename_stem("英国可卡犬"), "英国可卡犬");
        assert_eq!(filename_stem("../阿/狸:2."), "-阿-狸-2");
        assert_eq!(filename_stem("CON.notes"), "_CON.notes");
        let dir = std::env::temp_dir().join(format!("inkpaw-export-test-{}", std::process::id()));
        let a = save(&dir, "小夏", b"one").unwrap();
        let b = save(&dir, "小夏", b"two").unwrap();
        assert_eq!(a.file_name().unwrap(), "小夏.keycat.json");
        assert_eq!(b.file_name().unwrap(), "小夏 (2).keycat.json");
        assert_eq!(fs::read(&a).unwrap(), b"one");
        assert_eq!(fs::read(&b).unwrap(), b"two");
        fs::remove_dir_all(dir).unwrap();
    }
}
