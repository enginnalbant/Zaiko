use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// 1. USB HID / Serial Keyboard-Wedge Barcode & QR Engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanEventResult {
    pub raw_code: String,
    pub symbology: String,
    pub resolved_zaiko_uri: Option<String>,
    pub accepted: bool,
    pub duplicate_suppressed: bool,
}

pub struct HidBarcodeScannerEngine {
    last_code: Option<String>,
    last_scan_ms: i64,
    dedup_window_ms: i64,
}

impl Default for HidBarcodeScannerEngine {
    fn default() -> Self {
        Self {
            last_code: None,
            last_scan_ms: 0,
            dedup_window_ms: 1500,
        }
    }
}

impl HidBarcodeScannerEngine {
    pub fn process_burst(
        &mut self,
        raw_input: &str,
        avg_inter_key_ms: u32,
        now_ms: i64,
    ) -> Result<ScanEventResult, String> {
        let trimmed = raw_input.trim();
        if trimmed.len() < 4 {
            return Err("SCAN_TOO_SHORT".to_string());
        }
        // Hardware HID scanners emit bursts typically <= 35ms per character
        if avg_inter_key_ms > 55 {
            return Err("HUMAN_KEYSTROKE_DETECTED_NOT_SCANNER".to_string());
        }

        if let Some(prev) = &self.last_code {
            if prev == trimmed && (now_ms - self.last_scan_ms) < self.dedup_window_ms {
                return Ok(ScanEventResult {
                    raw_code: trimmed.to_string(),
                    symbology: Self::detect_symbology(trimmed),
                    resolved_zaiko_uri: Self::extract_uri(trimmed),
                    accepted: false,
                    duplicate_suppressed: true,
                });
            }
        }

        self.last_code = Some(trimmed.to_string());
        self.last_scan_ms = now_ms;

        Ok(ScanEventResult {
            raw_code: trimmed.to_string(),
            symbology: Self::detect_symbology(trimmed),
            resolved_zaiko_uri: Self::extract_uri(trimmed),
            accepted: true,
            duplicate_suppressed: false,
        })
    }

    fn detect_symbology(code: &str) -> String {
        if code.starts_with("zaiko://") {
            "QR_ZAIKO_URI".to_string()
        } else if code.len() == 13 && code.chars().all(|c| c.is_ascii_digit()) {
            "EAN_13".to_string()
        } else if code.len() == 8 && code.chars().all(|c| c.is_ascii_digit()) {
            "EAN_8".to_string()
        } else {
            "CODE_128".to_string()
        }
    }

    fn extract_uri(code: &str) -> Option<String> {
        if code.starts_with("zaiko://") {
            Some(code.to_string())
        } else {
            None
        }
    }
}

/// 2. Windows Spooler & Industrial Thermal ZPL II Barcode/QR Label Engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StockLabelSpec {
    pub sku: String,
    pub product_name: String,
    pub location_code: String,
    pub barcode: String,
    pub quantity_label: String,
}

pub struct ThermalLabelPrintEngine;

impl ThermalLabelPrintEngine {
    pub fn render_zpl(spec: &StockLabelSpec) -> String {
        let safe_name = Self::ascii_transliterate_tr(&spec.product_name);
        let safe_sku = spec.sku.replace('^', "");
        let uri = format!("zaiko://product/{safe_sku}");
        format!(
            "^XA\n\
             ^PW800\n\
             ^LL480\n\
             ^CI28\n\
             ^FO36,32^A0N,38,38^FDZAIKO PRECISION LOGISTICS^FS\n\
             ^FO36,84^A0N,32,32^FD{safe_name}^FS\n\
             ^FO36,132^A0N,28,28^FDSKU: {safe_sku}  |  RAF: {}  |  MIKTAR: {}^FS\n\
             ^FO36,188^BY3,2,90^BCN,90,Y,N,N^FD{}^FS\n\
             ^FO580,160^BQN,2,6^FDQA,{uri}^FS\n\
             ^XZ",
            spec.location_code, spec.quantity_label, spec.barcode
        )
    }

    fn ascii_transliterate_tr(input: &str) -> String {
        input
            .replace('İ', "I")
            .replace('ı', "i")
            .replace('Ş', "S")
            .replace('ş', "s")
            .replace('Ğ', "G")
            .replace('ğ', "g")
            .replace('Ü', "U")
            .replace('ü', "u")
            .replace('Ö', "O")
            .replace('ö', "o")
            .replace('Ç', "C")
            .replace('ç', "c")
    }
}

/// 3. Signed MSI/NSIS Update Manifest Verifier & Pre-Migration Rollback Guard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SignedUpdateManifest {
    pub version: String,
    pub artifact_sha256: String,
    pub signature_token: String,
    pub min_schema_version: i32,
}

pub struct SignedUpdateEngine;

impl SignedUpdateEngine {
    pub fn verify_package(
        current_version: &str,
        manifest: &SignedUpdateManifest,
        package_bytes: &[u8],
        trusted_pub_salt: &str,
    ) -> Result<bool, String> {
        if manifest.version <= current_version.to_string() {
            return Err("DOWNGRADE_OR_SAME_VERSION_REJECTED".to_string());
        }
        let mut hasher = Sha256::new();
        hasher.update(package_bytes);
        let computed_sha = hex::encode(hasher.finalize());
        if computed_sha != manifest.artifact_sha256 {
            return Err("ARTIFACT_HASH_MISMATCH".to_string());
        }

        let mut sig_hasher = Sha256::new();
        sig_hasher.update(format!("{}:{}:{}", manifest.version, computed_sha, trusted_pub_salt).as_bytes());
        let expected_sig = hex::encode(sig_hasher.finalize());
        if expected_sig != manifest.signature_token {
            return Err("INVALID_PUBLISHER_SIGNATURE".to_string());
        }
        Ok(true)
    }
}
