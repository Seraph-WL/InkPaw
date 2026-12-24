// Sanitize photo and animation filenames without changing the partner name.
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

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn media_filenames_preserve_names_and_avoid_reserved_paths() {
        assert_eq!(filename_stem("英国可卡犬"), "英国可卡犬");
        assert_eq!(filename_stem("../阿/狸:2."), "-阿-狸-2");
        assert_eq!(filename_stem("CON.notes"), "_CON.notes");
    }
}
