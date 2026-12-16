use serde_json::Value;
use std::{collections::HashMap, sync::OnceLock};
use tauri::AppHandle;

pub fn system() -> &'static str {
    #[cfg(windows)] {
        #[link(name = "kernel32")]
        extern "system" { fn GetUserDefaultUILanguage() -> u16; }
        match unsafe { GetUserDefaultUILanguage() } {
            0x0404 | 0x0c04 | 0x1404 | 0x7c04 => "zh-TW", // Taiwan, Hong Kong, Macao, Hant
            id => match id & 0x3ff {
                4 => "zh", 17 => "ja", 18 => "ko", _ => "en",
            },
        }
    }
    #[cfg(not(windows))] { "en" }
}

pub fn selected(app: &AppHandle) -> String {
    match super::host(app).store.get("language").and_then(Value::as_str) {
        Some(lang @ ("en" | "ja" | "zh" | "zh-TW" | "ko")) => lang.to_owned(),
        _ => "auto".into()
    }
}

pub fn text(app: &AppHandle, source: &str) -> String {
    let selected=selected(app);
    let lang=if selected == "auto" {system()} else {&selected};
    if lang=="zh" {return source.to_owned();}
    static PHRASES: OnceLock<HashMap<&'static str, [&'static str; 4]>> = OnceLock::new();
    let phrases=PHRASES.get_or_init(|| include_str!("../../web/locales/catalog.js").lines()
        .filter(|line| !line.starts_with("//")).filter_map(|line| {
            let mut cells=line.split('|');
            Some((cells.next()?, [cells.next()?, cells.next()?, cells.next()?, cells.next()?]))
        }).collect());
    if source.starts_with("墨爪键盘猫 ") && source.ends_with(" · 离线版") {
        return source.replace("墨爪键盘猫","InkPaw").replace(" · 离线版","");
    }
    let column = match lang { "ja" => 1, "zh-TW" => 2, "ko" => 3, _ => 0 };
    phrases.get(source).map(|row| row[column]).unwrap_or(source).to_owned()
}
