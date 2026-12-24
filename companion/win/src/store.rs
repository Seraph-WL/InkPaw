//! Desktop preferences and the companion memory sidecar.
use serde_json::{Map, Value};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

// Fields shared verbatim by the settings bridge and the preferences file.
pub fn shared_preference(key: &str) -> bool {
    matches!(
        key,
        "language"
            | "alwaysOnTop"
            | "deskKit"
            | "laowuPair"
            | "hideShortcut"
            | "deskColors"
            | "catShelf"
            | "keySound"
            | "keyVolume"
            | "hoverOpacity"
            | "powerSave"
            | "hideFullscreen"
            | "fullscreenPeek"
            | "coat"
            | "wardrobe"
            | "musicHeadphones"
            | "custom"
            | "opacity"
            | "sound"
            | "cup"
            | "privacy"
            | "festival"
            | "collar"
            | "pairMode"
            | "sleepAfter"
            | "tune"
    )
}

fn preference(key: &str) -> bool {
    shared_preference(key)
        || matches!(
            key,
            "eyeColor"
                | "keyboardColor"
                | "clickThrough"
                | "cat2.coat"
                | "catScale"
                | "catCount"
                | "inputMode"
                | "autoUpdate"
                | "loginDefaultApplied"
                | "lastUpdateCheck"
                | "skippedVersion"
                | "pendingInstallOnQuit"
                | "resumeInputMode"
                | "focusGoal"
                | "musicEnabled"
                | "musicDisplay"
                | "musicPhones"
                | "obsEnabled"
                | "obsToken"
                | "obsPort"
                | "agentEnabled"
                | "agentPort"
                | "agentToken"
                | "runAsAdmin"
                | "careWindowSize"
                | "onboarded"
                | "memory"
                | "originX"
                | "originY"
                | "cat2.originX"
                | "cat2.originY"
                | "cat3.originX"
                | "cat3.originY"
        )
}

// The built-in personalities still use all of the numeric and boolean behavior settings.
fn clean_tuning(value: &mut Value) {
    let Some(fields) = value.as_object_mut() else {
        *value = Value::Object(Map::new());
        return;
    };
    fields.retain(|key, v| {
        (v.is_boolean() || v.is_number())
            && matches!(
                key.as_str(),
                "annoyOn"
                    | "typeRate"
                    | "mashKeys"
                    | "petLimit"
                    | "wakeAnnoy"
                    | "crossAt"
                    | "calmRate"
                    | "slamOn"
                    | "slamOnlyFast"
                    | "thumpRate"
                    | "curiousOn"
                    | "curiousSpeed"
                    | "pupilSize"
                    | "curiousHold"
                    | "gamepadOn"
                    | "mouseGain"
                    | "catMouse"
                    | "clockSize"
                    | "purrVolume"
                    | "purrAfter"
                    | "blinkBack"
                    | "needyAfter"
                    | "sprawlAfter"
                    | "breakAfter"
                    | "nightOn"
                    | "nightAt"
                    | "pomoFocus"
                    | "pomoBreak"
            )
    });
}

fn read_json(path: &Path) -> io::Result<Option<Value>> {
    match fs::File::open(path) {
        Ok(file) => serde_json::from_reader(io::BufReader::new(file))
            .map(Some)
            .map_err(Into::into),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn replace_json(path: &Path, data: &impl serde::Serialize) -> io::Result<()> {
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    fs::create_dir_all(parent)?;
    let mut next = tempfile::NamedTempFile::new_in(parent)?;
    {
        use io::Write;
        let mut out = io::BufWriter::new(next.as_file_mut());
        serde_json::to_writer(&mut out, data)?;
        out.flush()?;
    }
    next.as_file().sync_all()?;
    next.persist(path).map_err(|e| e.error)?;
    Ok(())
}

pub struct Store {
    path: PathBuf,
    preferences: Map<String, Value>,
    counters: Option<Value>,
    // An unreadable existing document must survive subsequent UI autosaves.
    can_write_preferences: bool,
    can_write_counters: bool,
}

impl Store {
    pub fn open(path: PathBuf) -> Self {
        let settings = read_json(&path).and_then(|doc| match doc {
            Some(Value::Object(mut fields)) => {
                fields.retain(|key, _| preference(key));
                if let Some(tune) = fields.get_mut("tune") {
                    clean_tuning(tune);
                }
                Ok(fields)
            }
            None => Ok(Map::new()),
            _ => Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "expected an object",
            )),
        });
        let counters = read_json(&path.with_extension("memory.json"));
        Self {
            path,
            can_write_preferences: settings.is_ok(),
            can_write_counters: counters.is_ok(),
            preferences: settings.unwrap_or_default(),
            counters: counters.unwrap_or_default(),
        }
    }

    pub fn get(&self, key: &str) -> Option<&Value> {
        let saved = self.preferences.get(key);
        let result = if key == "memory" {
            self.counters.as_ref().or(saved)
        } else {
            saved
        };
        result.filter(|v| !v.is_null())
    }

    pub fn begin_onboarding(&mut self) -> bool {
        if self.is_new_profile() {
            self.set("onboarded", Value::Bool(false));
            return true;
        }
        self.can_write_preferences && self.can_write_counters
            && self.get("onboarded") == Some(&Value::Bool(false))
    }

    pub fn is_new_profile(&self) -> bool {
        self.can_write_preferences && self.can_write_counters
            && self.preferences.keys().all(|key| key == "loginDefaultApplied")
            && self.counters.is_none()
    }

    // Missing = undecided on a new profile, false = retry an incomplete
    // registration, true = registration verified or the user made a choice.
    pub fn needs_login_default(&self) -> bool {
        self.can_write_preferences && self.can_write_counters
            && match self.get("loginDefaultApplied") {
                None => self.is_new_profile(),
                Some(Value::Bool(false)) => true,
                _ => false,
            }
    }

    pub fn finish_login_default(&mut self) {
        self.set("loginDefaultApplied", Value::Bool(true));
    }

    pub fn fullscreen_modes(&self) -> (bool, bool) {
        let hide = self.get("hideFullscreen") == Some(&Value::Bool(true));
        (hide, !hide && self.get("fullscreenPeek") == Some(&Value::Bool(true)))
    }

    pub fn set_fullscreen(&mut self, hide: Option<bool>, peek: Option<bool>) {
        // Clear the other mode first so an interrupted save cannot enable both.
        if hide == Some(true) {
            self.set("fullscreenPeek", Value::Bool(false));
            self.set("hideFullscreen", Value::Bool(true));
        } else if peek == Some(true) {
            self.set("hideFullscreen", Value::Bool(false));
            self.set("fullscreenPeek", Value::Bool(true));
        } else {
            if let Some(hide) = hide { self.set("hideFullscreen", Value::Bool(hide)); }
            if let Some(peek) = peek { self.set("fullscreenPeek", Value::Bool(peek)); }
        }
    }

    fn edit_preference(&mut self, key: &str, value: Option<Value>) -> io::Result<()> {
        if self.preferences.get(key) == value.as_ref() {
            return Ok(());
        }
        if !self.can_write_preferences {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let previous = match value {
            Some(new) => self.preferences.insert(key.into(), new),
            None => self.preferences.remove(key),
        };
        if let Err(error) = replace_json(&self.path, &self.preferences) {
            match previous {
                Some(old) => {
                    self.preferences.insert(key.into(), old);
                }
                None => {
                    self.preferences.remove(key);
                }
            }
            return Err(error);
        }
        Ok(())
    }

    fn change(&mut self, key: &str, mut value: Option<Value>) -> io::Result<()> {
        if !preference(key) {
            return Err(io::ErrorKind::InvalidInput.into());
        }
        if let ("tune", Some(tune)) = (key, &mut value) {
            clean_tuning(tune);
        }
        if key != "memory" {
            return self.edit_preference(key, value);
        }
        if !self.can_write_counters {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let sidecar = self.path.with_extension("memory.json");
        if let Some(memory) = value {
            if self.counters.as_ref() != Some(&memory) {
                replace_json(&sidecar, &memory)?;
                self.counters = Some(memory);
            }
            // Commit the split file first. On interruption it wins over the legacy entry.
            self.edit_preference("memory", None)
        } else {
            // Clearing in the opposite order prevents old counters from resurfacing.
            self.edit_preference("memory", None)?;
            match fs::remove_file(sidecar) {
                Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
                _ => self.counters = None,
            }
            Ok(())
        }
    }

    pub fn set(&mut self, key: &str, value: Value) {
        if let Err(e) = self.change(key, Some(value)) {
            eprintln!("Could not save InkPaw settings ({e})");
        }
    }

    pub fn remove(&mut self, key: &str) {
        if let Err(e) = self.change(key, None) {
            eprintln!("Could not remove InkPaw setting ({e})");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn startup_marker_is_private_and_does_not_skip_the_welcome() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("settings.json");
        let mut s = Store::open(file.clone());
        assert!(s.needs_login_default());
        s.finish_login_default();
        assert!(s.is_new_profile());
        assert!(!s.needs_login_default());
        assert!(!shared_preference("loginDefaultApplied"));
        assert!(!Store::open(file.clone()).needs_login_default());
        std::fs::write(file.clone(), b"not a profile").unwrap();
        assert!(!Store::open(file).needs_login_default());
    }

    #[test]
    fn onboarding_is_only_for_a_new_profile_and_is_not_an_importable_preference() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let mut store = Store::open(file.clone());
        assert!(store.is_new_profile());
        assert!(!shared_preference("onboarded"));
        assert!(store.begin_onboarding());
        store.set("catScale", json!(0.9));
        assert!(Store::open(file.clone()).begin_onboarding());
        store.remove("catScale");
        store.set("onboarded", json!(true));
        assert!(!Store::open(file.clone()).is_new_profile());
        assert!(!Store::open(file.clone()).begin_onboarding());
        replace_json(&file, &json!({"catScale": 0.8})).unwrap();
        assert!(!Store::open(file.clone()).is_new_profile());
        let mut store = Store::open(file.clone());
        store.remove("catScale");
        let memory = json!({
            "firstMet":"2026-12-22","name":"墨墨",
            "days":{"2026-12-22":{"hours":[0,1,0],"glyphCounts":{"猫":1}}},
            "wardrobe":{"collectedGlyphs":["猫"],"deskGlyphs":["猫"]}
        });
        store.set("memory", memory.clone());
        let loaded = Store::open(file.clone());
        assert_eq!(loaded.get("memory"), Some(&memory));
        assert!(!loaded.is_new_profile());
        fs::remove_file(file.with_extension("memory.json")).unwrap();
        fs::write(&file, b"broken").unwrap();
        assert!(!Store::open(file).is_new_profile());
    }

    #[test]
    fn fullscreen_modes_are_mutually_exclusive_and_default_off() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let mut store = Store::open(file.clone());
        assert_eq!(store.fullscreen_modes(), (false, false));
        store.set_fullscreen(Some(true), None);
        assert_eq!(store.fullscreen_modes(), (true, false));
        store.set_fullscreen(None, Some(true));
        assert_eq!(Store::open(file.clone()).fullscreen_modes(), (false, true));
        store.set_fullscreen(Some(true), Some(true));
        assert_eq!(Store::open(file).fullscreen_modes(), (true, false));
        store.set_fullscreen(Some(false), None);
        assert_eq!(store.fullscreen_modes(), (false, false));
    }

    #[test]
    fn wardrobe_preserves_manual_slot_combinations() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let mut prefs = Store::open(file.clone());
        assert!(shared_preference("wardrobe"));
        for selection in ["sweater", "raincoat", "sweater+office+sakura"] {
            prefs.set("wardrobe", json!(selection));
            assert_eq!(Store::open(file.clone()).get("wardrobe"), Some(&json!(selection)));
        }
    }

    #[test]
    fn opens_legacy_data_and_changes_only_the_target_document() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let art = json!({"image":"retained"});
        replace_json(&file, &json!({"deskKit":art,"memory":{"keys":4}})).unwrap();
        let mut store = Store::open(file.clone());
        assert_eq!(store.get("memory"), Some(&json!({"keys":4})));
        store.set("memory", json!({"keys":5}));
        let before = fs::read(&file).unwrap();
        assert_eq!(read_json(&file).unwrap(), Some(json!({"deskKit":art})));
        store.set("memory", json!({"keys":6}));
        assert_eq!(fs::read(&file).unwrap(), before);
        let mut store = Store::open(file.clone());
        assert_eq!(store.get("memory"), Some(&json!({"keys":6})));
        store.remove("memory");
        assert_eq!(Store::open(file).get("memory"), None);
    }

    #[test]
    fn only_current_preferences_round_trip_with_shop_and_personality() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let retired = [
            "style",
            "pattern.orange",
            "eyeShine",
            "hair",
            "gloves",
            "blush",
            "whiskers",
            "mouseCable",
            "secondCat",
        ];
        let mut saved =
            json!({"wardrobe":"sailor", "catCount":2, "tune":{"hoverFade":true, "mouseGain":45}});
        for key in retired {
            saved[key] = json!(true);
        }
        replace_json(&file, &saved).unwrap();
        let mut store = Store::open(file.clone());
        assert_eq!(store.get("tune"), Some(&json!({"mouseGain":45})));
        for key in retired {
            assert!(store.get(key).is_none());
            assert!(store.change(key, Some(json!(true))).is_err());
        }
        store.set("tune", json!({"hoverFade":false, "pomoFocus":35, "typeRate":6, "slamOn":false, "annoyOn":false}));
        assert_eq!(
            read_json(&file).unwrap(),
            Some(json!({
                "wardrobe":"sailor", "catCount":2,
                "tune":{"pomoFocus":35, "typeRate":6, "slamOn":false, "annoyOn":false}
            }))
        );
    }

    #[test]
    fn unreadable_preferences_are_preserved_and_failed_saves_roll_back() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        fs::write(&file, b"broken").unwrap();
        let mut store = Store::open(file.clone());
        assert!(store.change("catScale", Some(json!(2))).is_err());
        assert_eq!(fs::read(&file).unwrap(), b"broken");
        fs::remove_file(&file).unwrap();
        let mut store = Store::open(file.clone());
        fs::create_dir(&file).unwrap();
        assert!(store.change("catScale", Some(json!(2))).is_err());
        assert_eq!(store.get("catScale"), None);
    }
}
