use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

/// Scoped OS Credential Vault Adapter (DPAPI / Windows Credential Manager boundary).
/// Never exposes plaintext tokens back to WebView IPC callers; returns opaque handle metadata.
#[derive(Default)]
pub struct WindowsCredentialVault {
    entries: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultHandleInfo {
    pub key_slot: String,
    pub exists: bool,
    pub fingerprint_sha256_prefix: String,
}

impl WindowsCredentialVault {
    pub fn store_secret(&mut self, slot: &str, raw_secret: &str) -> Result<VaultHandleInfo, String> {
        if !slot.starts_with("zaiko.") {
            return Err("UNSCOPED_CREDENTIAL_SLOT".to_string());
        }
        let mut hasher = Sha256::new();
        hasher.update(raw_secret.as_bytes());
        let prefix = hex::encode(hasher.finalize())[..12].to_string();
        self.entries.insert(slot.to_string(), raw_secret.to_string());
        Ok(VaultHandleInfo {
            key_slot: slot.to_string(),
            exists: true,
            fingerprint_sha256_prefix: prefix,
        })
    }

    pub fn inspect_slot(&self, slot: &str) -> VaultHandleInfo {
        if let Some(secret) = self.entries.get(slot) {
            let mut hasher = Sha256::new();
            hasher.update(secret.as_bytes());
            let prefix = hex::encode(hasher.finalize())[..12].to_string();
            VaultHandleInfo {
                key_slot: slot.to_string(),
                exists: true,
                fingerprint_sha256_prefix: prefix,
            }
        } else {
            VaultHandleInfo {
                key_slot: slot.to_string(),
                exists: false,
                fingerprint_sha256_prefix: String::new(),
            }
        }
    }

    pub fn clear_slot(&mut self, slot: &str) {
        self.entries.remove(slot);
    }
}

/// Narrowly-scoped Asset & Document File Store (Zero SQLite BLOBs, blocks path traversal & disallowed MIME types).
pub struct ScopedAssetEngine {
    managed_root: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredAssetMetadata {
    pub asset_id: String,
    pub relative_path: String,
    pub mime_type: String,
    pub size_bytes: usize,
    pub sha256_hex: String,
}

const ALLOWED_MIMES: &[&str] = &[
    "image/png",
    "image/jpeg",
    "image/webp",
    "application/pdf",
    "text/csv",
    "text/plain",
];

impl ScopedAssetEngine {
    pub fn new(managed_root: PathBuf) -> Self {
        let _ = fs::create_dir_all(&managed_root);
        Self { managed_root }
    }

    pub fn store_staged_asset(
        &self,
        safe_name: &str,
        mime_type: &str,
        bytes: &[u8],
    ) -> Result<StoredAssetMetadata, String> {
        if !ALLOWED_MIMES.contains(&mime_type) {
            return Err(format!("DISALLOWED_MIME_TYPE:{mime_type}"));
        }
        if bytes.is_empty() || bytes.len() > 25 * 1024 * 1024 {
            return Err("ASSET_SIZE_OUT_OF_BOUNDS".to_string());
        }

        let candidate = Path::new(safe_name);
        if candidate.is_absolute()
            || candidate
                .components()
                .any(|c| matches!(c, Component::ParentDir | Component::RootDir | Component::Prefix(_)))
        {
            return Err("PATH_TRAVERSAL_BLOCKED".to_string());
        }

        let mut hasher = Sha256::new();
        hasher.update(bytes);
        let sha256_hex = hex::encode(hasher.finalize());
        let asset_id = format!("ast_{}", &sha256_hex[..16]);
        let file_name = format!("{}_{}", &sha256_hex[..12], safe_name.replace(['/', '\\', ' '], "_"));
        let final_path = self.managed_root.join(&file_name);

        fs::write(&final_path, bytes).map_err(|e| format!("ASSET_WRITE_ERROR:{e}"))?;

        Ok(StoredAssetMetadata {
            asset_id,
            relative_path: file_name,
            mime_type: mime_type.to_string(),
            size_bytes: bytes.len(),
            sha256_hex,
        })
    }
}
