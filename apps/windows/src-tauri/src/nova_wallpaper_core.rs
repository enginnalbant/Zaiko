//! NOVA WALLPAPER ENGINE — NATIVE RUST CORE (Direct Wallpaper-to-Liquid-Glass Architecture)
//!
//! Enforces the Fundamental Architecture Rule:
//!   WALLPAPER ENGINE (Z = 0) ---> Shared WallpaperBackdropHandle ---> LIQUID GLASS COMPONENTS
//!   (One Background Source. Multiple Independent Glass Components. No Intermediate Visual Layer.)

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const MAX_WALLPAPER_DIMENSION_PX: u32 = 16_384;
pub const MAX_WALLPAPER_FILE_BYTES: u64 = 250 * 1024 * 1024;

/// Section 10: SQLite DDL for the Wallpaper Library & Display Assignments.
pub const WALLPAPER_LIBRARY_SQLITE_SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS wallpapers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    content_type TEXT NOT NULL,
    source_uri TEXT NOT NULL,
    source_format TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    file_size INTEGER NOT NULL,
    duration_sec REAL,
    frame_rate REAL NOT NULL DEFAULT 0,
    color_space TEXT NOT NULL DEFAULT 'display-p3',
    alpha_support INTEGER NOT NULL DEFAULT 0,
    codec TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_used_at TEXT
);
CREATE TABLE IF NOT EXISTS wallpaper_display_assignments (
    display_id TEXT PRIMARY KEY,
    wallpaper_id TEXT NOT NULL REFERENCES wallpapers(id),
    display_mode TEXT NOT NULL DEFAULT 'per-monitor',
    scale_mode TEXT NOT NULL DEFAULT 'cover',
    performance_profile TEXT NOT NULL DEFAULT 'balanced'
);
CREATE TABLE IF NOT EXISTS wallpaper_collections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS wallpaper_tags (
    wallpaper_id TEXT NOT NULL REFERENCES wallpapers(id),
    tag TEXT NOT NULL,
    PRIMARY KEY (wallpaper_id, tag)
);
"#;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WallpaperContentType {
    StaticImage,
    Video,
    AnimatedImage,
    Scene2D,
    Animated2D,
    CanvasScene,
    ProceduralScene,
    Scene3D,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WallpaperScalingMode {
    Cover,
    Contain,
    Stretch,
    Center,
    Tile,
    Custom,
    Span,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WallpaperPerformanceProfile {
    Efficiency,
    Balanced,
    HighQuality,
    Ultra,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WallpaperEntry {
    pub id: String,
    pub name: String,
    pub content_type: WallpaperContentType,
    pub source_uri: String,
    pub width: u32,
    pub height: u32,
    pub color_space: String,
    pub muted_by_default: bool,
}

/// Section 5.2: Direct Liquid Glass Backdrop Sampling Contract (Z = 0 shared GPU resource)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WallpaperBackdropHandle {
    pub wallpaper_id: String,
    pub texture_id: String,
    pub width: u32,
    pub height: u32,
    pub format: String,
    pub color_space: String,
    pub frame_id: u64,
    pub generation: u64,
    pub is_paused: bool,
}

#[derive(Debug, Clone, Default)]
pub struct WallpaperCoreRuntime {
    pub registry: HashMap<String, WallpaperEntry>,
    pub display_assignments: HashMap<String, (String, WallpaperScalingMode)>,
    pub active_wallpaper_id: Option<String>,
    pub generation: u64,
    pub frame_id: u64,
    pub is_paused: bool,
}

impl WallpaperCoreRuntime {
    pub fn register_wallpaper(&mut self, entry: WallpaperEntry) {
        self.registry.insert(entry.id.clone(), entry);
    }

    pub fn activate_wallpaper(&mut self, wallpaper_id: &str) -> Result<WallpaperBackdropHandle, String> {
        let entry = self
            .registry
            .get(wallpaper_id)
            .ok_or_else(|| format!("Wallpaper not registered: {wallpaper_id}"))?;
        self.active_wallpaper_id = Some(entry.id.clone());
        self.generation += 1;
        self.frame_id += 1;
        Ok(self.acquire_backdrop().unwrap())
    }

    pub fn assign_to_display(
        &mut self,
        display_id: &str,
        wallpaper_id: &str,
        scaling: WallpaperScalingMode,
    ) -> Result<(), String> {
        if !self.registry.contains_key(wallpaper_id) {
            return Err(format!("Wallpaper not registered: {wallpaper_id}"));
        }
        self.display_assignments
            .insert(display_id.to_string(), (wallpaper_id.to_string(), scaling));
        Ok(())
    }

    pub fn pause_for_power_state(&mut self, locked_or_off: bool) {
        self.is_paused = locked_or_off;
    }

    /// Section 5.2: Liquid Glass acquires the current Z=0 wallpaper backdrop without restarting.
    pub fn acquire_backdrop(&self) -> Option<WallpaperBackdropHandle> {
        let id = self.active_wallpaper_id.as_ref()?;
        let entry = self.registry.get(id)?;
        Some(WallpaperBackdropHandle {
            wallpaper_id: entry.id.clone(),
            texture_id: format!("wgpu_z0_tex_gen_{}", self.generation),
            width: entry.width,
            height: entry.height,
            format: "rgba8unorm".into(),
            color_space: entry.color_space.clone(),
            frame_id: self.frame_id,
            generation: self.generation,
            is_paused: self.is_paused,
        })
    }
}

/// Section 12: Security & Format Validator for untrusted wallpaper imports.
pub fn validate_wallpaper_import(
    file_name: &str,
    file_size_bytes: u64,
    width: u32,
    height: u32,
) -> Result<WallpaperContentType, String> {
    if file_name.is_empty() || file_name.contains("..") || file_name.contains('/') || file_name.contains('\\') {
        return Err("Path traversal or invalid file name rejected.".into());
    }
    if file_size_bytes == 0 || file_size_bytes > MAX_WALLPAPER_FILE_BYTES {
        return Err("File size outside allowed security bounds.".into());
    }
    if width > MAX_WALLPAPER_DIMENSION_PX || height > MAX_WALLPAPER_DIMENSION_PX {
        return Err("Image/video dimension exceeds 16384px safety limit.".into());
    }
    let ext = file_name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "jpg" | "jpeg" | "png" | "tiff" | "tif" | "webp" | "avif" | "bmp" => Ok(WallpaperContentType::StaticImage),
        "gif" | "apng" => Ok(WallpaperContentType::AnimatedImage),
        "mp4" | "webm" | "mov" => Ok(WallpaperContentType::Video),
        _ => Err(format!("Unsupported wallpaper format: .{ext}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wallpaper_core_direct_backdrop_security_and_displays_work() {
        // Security & format validation
        assert_eq!(validate_wallpaper_import("nebula.avif", 1024, 3840, 2160).unwrap(), WallpaperContentType::StaticImage);
        assert_eq!(validate_wallpaper_import("loop.mp4", 4096, 1920, 1080).unwrap(), WallpaperContentType::Video);
        assert_eq!(validate_wallpaper_import("waves.gif", 2048, 1280, 720).unwrap(), WallpaperContentType::AnimatedImage);
        assert!(validate_wallpaper_import("../etc/passwd.png", 100, 100, 100).is_err());
        assert!(validate_wallpaper_import("malware.exe", 100, 100, 100).is_err());
        assert!(validate_wallpaper_import("huge.png", 100, 20000, 20000).is_err());

        // Lifecycle, direct Liquid Glass backdrop generation bump, multi-display & power pause
        let mut rt = WallpaperCoreRuntime::default();
        rt.register_wallpaper(WallpaperEntry {
            id: "wp_obsidian".into(),
            name: "Obsidian Topo".into(),
            content_type: WallpaperContentType::ProceduralScene,
            source_uri: "builtin://obsidian".into(),
            width: 3840,
            height: 2160,
            color_space: "display-p3".into(),
            muted_by_default: true,
        });
        rt.register_wallpaper(WallpaperEntry {
            id: "wp_static".into(),
            name: "Crimson Horizon".into(),
            content_type: WallpaperContentType::StaticImage,
            source_uri: "builtin://crimson".into(),
            width: 3840,
            height: 2160,
            color_space: "display-p3".into(),
            muted_by_default: true,
        });

        let b1 = rt.activate_wallpaper("wp_obsidian").unwrap();
        assert_eq!(b1.generation, 1);
        assert_eq!(b1.color_space, "display-p3");

        let b2 = rt.activate_wallpaper("wp_static").unwrap();
        assert_eq!(b2.generation, 2);
        assert_eq!(b2.wallpaper_id, "wp_static");

        rt.assign_to_display("disp_1", "wp_obsidian", WallpaperScalingMode::Cover).unwrap();
        rt.assign_to_display("disp_2", "wp_static", WallpaperScalingMode::Span).unwrap();
        assert_eq!(rt.display_assignments.len(), 2);

        rt.pause_for_power_state(true);
        assert!(rt.acquire_backdrop().unwrap().is_paused);
        assert!(WALLPAPER_LIBRARY_SQLITE_SCHEMA.contains("CREATE TABLE IF NOT EXISTS wallpapers"));
    }
}
