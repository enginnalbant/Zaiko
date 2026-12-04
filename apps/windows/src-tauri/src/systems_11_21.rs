//! Zaiko Windows Native Systems 11–21 Parity Helpers
//! - System 11: Windows Native Notification payload (route ID only, zero sensitive business records)
//! - System 18: Double-entry journal balance validator parity
//! - System 21: Internal opaque JSON QR (`zaiko.stock-item`) + external URL block + EAN-13 Mod-10 checksum

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct WindowsNotificationEnvelope {
    pub notification_id: String,
    pub title: String,
    pub body_preview: String,
    pub deep_link_route: String,
    pub delivery_status: String,
}

/// Section 11.5: Windows native notification payload carries ONLY safe route IDs, never raw secrets or full business records.
pub fn build_windows_notification_envelope(
    notification_id: &str,
    title: &str,
    body_preview: &str,
    entity_type: &str,
    entity_id: &str,
) -> Result<WindowsNotificationEnvelope, String> {
    if notification_id.trim().is_empty() || entity_id.trim().is_empty() {
        return Err("NOTIFICATION_AND_ENTITY_ID_REQUIRED".to_string());
    }
    let safe_route = match entity_type {
        "PRODUCT" => format!("/inventory/{entity_id}"),
        "PURCHASE_ORDER" => format!("/procurement/{entity_id}"),
        "TASK" => format!("/work/tasks/{entity_id}"),
        "INVOICE" => format!("/finance/invoices/{entity_id}"),
        _ => "/work/notifications".to_string(),
    };
    Ok(WindowsNotificationEnvelope {
        notification_id: notification_id.to_string(),
        title: title.chars().take(120).collect(),
        body_preview: body_preview.chars().take(240).collect(),
        deep_link_route: safe_route,
        delivery_status: "pending".to_string(),
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NativeBarcodeParseResult {
    pub format: String,
    pub valid: bool,
    pub entity_id: Option<String>,
    pub blocked_external_url: bool,
}

/// Section 21.10 & 21.15: Rust-side validation for internal opaque JSON QR, blocked URLs, and EAN-13 Mod-10.
pub fn parse_native_barcode(raw_input: &str) -> NativeBarcodeParseResult {
    let raw = raw_input.trim();
    if raw.starts_with("http://") || raw.starts_with("https://") {
        return NativeBarcodeParseResult {
            format: "EXTERNAL_URL_BLOCKED".into(),
            valid: false,
            entity_id: None,
            blocked_external_url: true,
        };
    }
    if raw.starts_with('{') && raw.ends_with('}') {
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
            if v.get("schema").and_then(|s| s.as_str()) == Some("zaiko.stock-item")
                && v.get("version").and_then(|n| n.as_u64()) == Some(1)
            {
                if let Some(eid) = v.get("entityId").and_then(|e| e.as_str()) {
                    if !eid.is_empty() {
                        return NativeBarcodeParseResult {
                            format: "ZAIKO_INTERNAL_QR".into(),
                            valid: true,
                            entity_id: Some(eid.to_string()),
                            blocked_external_url: false,
                        };
                    }
                }
            }
        }
        return NativeBarcodeParseResult {
            format: "JSON_INVALID".into(),
            valid: false,
            entity_id: None,
            blocked_external_url: false,
        };
    }
    if raw.len() == 13 && raw.chars().all(|c| c.is_ascii_digit()) {
        let digits: Vec<u32> = raw.chars().filter_map(|c| c.to_digit(10)).collect();
        let sum: u32 = digits[..12]
            .iter()
            .enumerate()
            .map(|(i, d)| d * if i % 2 == 0 { 1 } else { 3 })
            .sum();
        let check = (10 - (sum % 10)) % 10;
        return NativeBarcodeParseResult {
            format: "EAN_13".into(),
            valid: check == digits[12],
            entity_id: None,
            blocked_external_url: false,
        };
    }
    NativeBarcodeParseResult {
        format: "CODE_128".into(),
        valid: raw.len() >= 3,
        entity_id: None,
        blocked_external_url: false,
    }
}

/// Section 18.4: Double-entry balanced journal invariant parity in Rust.
pub fn validate_double_entry_minor(lines: &[(i64, i64)]) -> Result<i64, String> {
    if lines.len() < 2 {
        return Err("MIN_TWO_LINES_REQUIRED".into());
    }
    let mut debit_total: i64 = 0;
    let mut credit_total: i64 = 0;
    for &(d, c) in lines {
        if d < 0 || c < 0 || (d > 0 && c > 0) {
            return Err("INVALID_LINE_AMOUNTS".into());
        }
        debit_total += d;
        credit_total += c;
    }
    if debit_total == 0 || debit_total != credit_total {
        return Err(format!("UNBALANCED_JOURNAL:{debit_total}!={credit_total}"));
    }
    Ok(debit_total)
}
