//! On-disk compatibility with InkPaw's existing settings.json and settings.memory.json.
use serde_json::{Map, Value};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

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
            Some(Value::Object(fields)) => Ok(fields),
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

    fn change(&mut self, key: &str, value: Option<Value>) -> io::Result<()> {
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
    fn opens_legacy_data_and_changes_only_the_target_document() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        let art = json!({"image":"retained"});
        replace_json(&file, &json!({"customArt":art,"memory":{"keys":4}})).unwrap();
        let mut store = Store::open(file.clone());
        assert_eq!(store.get("memory"), Some(&json!({"keys":4})));
        store.set("memory", json!({"keys":5}));
        let before = fs::read(&file).unwrap();
        assert_eq!(read_json(&file).unwrap(), Some(json!({"customArt":art})));
        store.set("memory", json!({"keys":6}));
        assert_eq!(fs::read(&file).unwrap(), before);
        let mut store = Store::open(file.clone());
        assert_eq!(store.get("memory"), Some(&json!({"keys":6})));
        store.remove("memory");
        assert_eq!(Store::open(file).get("memory"), None);
    }

    #[test]
    fn unreadable_preferences_are_preserved_and_failed_saves_roll_back() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        fs::write(&file, b"broken").unwrap();
        let mut store = Store::open(file.clone());
        assert!(store.change("scale", Some(json!(2))).is_err());
        assert_eq!(fs::read(&file).unwrap(), b"broken");
        fs::remove_file(&file).unwrap();
        let mut store = Store::open(file.clone());
        fs::create_dir(&file).unwrap();
        assert!(store.change("scale", Some(json!(2))).is_err());
        assert_eq!(store.get("scale"), None);
    }
}
