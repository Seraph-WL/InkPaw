use std::{env, fs, io, path::Path};

// Keep the modelers' reference art in the checkout. The nested coat masks
// and the separate portraits directory are runtime assets.
fn stage_web(src: &Path, dst: &Path) -> io::Result<()> {
    fs::create_dir_all(dst)?;
    let reference_dir = src == Path::new("../web/pet-art");
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let path = entry.path();
        let target = dst.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            stage_web(&path, &target)?;
        } else if !reference_dir || path.extension().and_then(|ext| ext.to_str()) != Some("png") {
            fs::copy(path, target)?;
        }
    }
    Ok(())
}

fn main() {
    println!("cargo:rerun-if-changed=../web");
    println!("cargo:rerun-if-changed=package.json");
    tauri_build::build();

    // generate_context! embeds frontendDist at compile time. Isolate each
    // target/profile and preserve any other Tauri CLI configuration overrides.
    let web = Path::new(&env::var_os("OUT_DIR").unwrap()).join("web");
    if web.exists() {
        fs::remove_dir_all(&web).unwrap();
    }
    stage_web(Path::new("../web"), &web).expect("stage Windows web assets");
    let mut config = env::var("TAURI_CONFIG")
        .map(|s| serde_json::from_str(&s).expect("valid TAURI_CONFIG"))
        .unwrap_or_else(|_| serde_json::json!({}));
    config["build"]["frontendDist"] = serde_json::json!(web);
    println!("cargo:rustc-env=TAURI_CONFIG={config}");
}
