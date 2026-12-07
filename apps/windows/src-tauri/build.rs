use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn collect_files(root: &Path, current: &Path, out: &mut Vec<(String, PathBuf)>) {
    if let Ok(entries) = fs::read_dir(current) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                collect_files(root, &path, out);
            } else if path.is_file() {
                if let Ok(rel) = path.strip_prefix(root) {
                    let web_path = format!("/{}", rel.to_string_lossy().replace('\\', "/"));
                    out.push((web_path, path));
                }
            }
        }
    }
}

fn mime_for(path: &str) -> &'static str {
    if path.ends_with(".html") {
        "text/html; charset=utf-8"
    } else if path.ends_with(".js") || path.ends_with(".mjs") {
        "application/javascript; charset=utf-8"
    } else if path.ends_with(".css") {
        "text/css; charset=utf-8"
    } else if path.ends_with(".svg") {
        "image/svg+xml"
    } else if path.ends_with(".png") {
        "image/png"
    } else if path.ends_with(".ico") {
        "image/x-icon"
    } else if path.ends_with(".json") || path.ends_with(".webmanifest") {
        "application/json; charset=utf-8"
    } else {
        "application/octet-stream"
    }
}

fn main() {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let dist_dir = manifest_dir.join("../dist");
    let icons_dir = manifest_dir.join("icons");

    println!("cargo:rerun-if-changed=../dist");
    println!("cargo:rerun-if-changed=icons/icon.ico");
    println!("cargo:rerun-if-changed=icons/icon.png");

    // 1. Generate Rust embedded asset table from apps/windows/dist + icons/icon.png
    let mut files = Vec::new();
    if dist_dir.exists() {
        collect_files(&dist_dir, &dist_dir, &mut files);
    }
    let icon_png = icons_dir.join("icon.png");
    if icon_png.exists() {
        files.push(("/icons/icon.png".to_string(), icon_png));
    }
    files.sort_by(|a, b| a.0.cmp(&b.0));

    let mut generated = String::from(
        "pub fn lookup_embedded_asset(path: &str) -> Option<(&'static str, &'static [u8])> {\n    let key = if path == \"/\" || path.is_empty() { \"/index.html\" } else { path };\n    match key {\n",
    );
    for (web_path, abs_path) in &files {
        let canonical = fs::canonicalize(abs_path).unwrap_or_else(|_| abs_path.clone());
        let escaped = canonical.to_string_lossy().replace('\\', "\\\\");
        generated.push_str(&format!(
            "        {:?} => Some(({:?}, include_bytes!({:?}))),\n",
            web_path,
            mime_for(web_path),
            escaped
        ));
    }
    generated.push_str("        _ => None,\n    }\n}\n");
    fs::write(out_dir.join("embedded_assets.rs"), generated).expect("write embedded_assets.rs");

    // 2. Embed Windows .ico + VersionInfo resource when building for Windows
    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    if target_os == "windows" {
        let icon_ico = icons_dir.join("icon.ico");
        if icon_ico.exists() {
            let rc_path = out_dir.join("zaiko_windows.rc");
            let res_path = out_dir.join("zaiko_windows.o");
            let ico_escaped = fs::canonicalize(&icon_ico)
                .unwrap_or(icon_ico)
                .to_string_lossy()
                .replace('\\', "\\\\");
            let rc_content = format!(
                r#"1 ICON "{ico}"
1 VERSIONINFO
FILEVERSION 2,0,0,0
PRODUCTVERSION 2,0,0,0
BEGIN
  BLOCK "StringFileInfo"
  BEGIN
    BLOCK "041F04B0"
    BEGIN
      VALUE "CompanyName", "Zaiko Logistics Technologies"
      VALUE "FileDescription", "Zaiko Stok, Tedarik, Finans ve Operasyon Komuta Merkezi"
      VALUE "FileVersion", "2.0.0.0"
      VALUE "InternalName", "zaiko-windows"
      VALUE "OriginalFilename", "zaiko-windows.exe"
      VALUE "ProductName", "Zaiko"
      VALUE "ProductVersion", "2.0.0"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x041F, 1200
  END
END
"#,
                ico = ico_escaped
            );
            fs::write(&rc_path, rc_content).expect("write zaiko_windows.rc");

            let windres = if Command::new("x86_64-w64-mingw32-windres").arg("--version").output().is_ok() {
                "x86_64-w64-mingw32-windres"
            } else {
                "windres"
            };
            if let Ok(status) = Command::new(windres)
                .args([
                    rc_path.to_str().unwrap(),
                    "-O",
                    "coff",
                    "-o",
                    res_path.to_str().unwrap(),
                ])
                .status()
            {
                if status.success() {
                    println!("cargo:rustc-link-arg={}", res_path.display());
                }
            }
        }
    }
}
