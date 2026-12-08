pub mod database;
pub mod hardware_and_updater;
pub mod inventory_expansion;
pub mod nova_atelier_core;
pub mod nova_visual_core;
pub mod nova_wallpaper_core;
pub mod security_and_assets;
pub mod systems_11_21;

use database::{DualDbHealthReport, LocalOutboxEntry, WindowsDualDatabaseEngine};
use hardware_and_updater::{HidBarcodeScannerEngine, ScanEventResult, StockLabelSpec, ThermalLabelPrintEngine};
use inventory_expansion::{
    extract_ocr_document_candidates, translate_nl_stock_query, validate_product_draft, CatalogItemSummary,
    NlFilterResult, OcrReviewResult, ProductDraft, ProductDraftValidationResult,
};
use security_and_assets::{ScopedAssetEngine, StoredAssetMetadata, VaultHandleInfo, WindowsCredentialVault};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::PathBuf;

/// Exact Fixed-Point & Stock Status Parity in Rust (verified against shared/test-vectors/domain-vectors.json!)
pub fn evaluate_stock_status(
    available_milli: i64,
    incoming_milli: i64,
    minimum_stock_milli: i64,
    reorder_point_milli: i64,
    target_stock_milli: i64,
    maximum_stock_milli: i64,
) -> &'static str {
    let safe_avail = available_milli.max(0);
    if safe_avail <= 0 {
        return if incoming_milli > 0 { "INCOMING" } else { "OUT_OF_STOCK" };
    }
    let crit = if minimum_stock_milli > 0 {
        minimum_stock_milli
    } else if reorder_point_milli > 0 {
        reorder_point_milli / 2
    } else {
        0
    };
    if crit > 0 && safe_avail <= crit {
        return "CRITICAL";
    }
    let low = reorder_point_milli.max(minimum_stock_milli);
    if low > 0 && safe_avail <= low {
        return "LOW";
    }
    let excess = if maximum_stock_milli > 0 {
        maximum_stock_milli
    } else if target_stock_milli > 0 {
        (target_stock_milli * 3) / 2
    } else {
        0
    };
    if excess > 0 && safe_avail > excess {
        return "EXCESS";
    }
    "HEALTHY"
}

pub fn compute_line_value_minor(quantity_milli: i64, unit_cost_minor: i64) -> i64 {
    if quantity_milli <= 0 || unit_cost_minor <= 0 {
        return 0;
    }
    ((quantity_milli as i128 * unit_cost_minor as i128 + 500) / 1000) as i64
}

/// Capability-enforced Typed IPC Command Router (Guide Section 10.6 & 13.3).
/// Rejects unapproved capabilities, raw SQL commands, and unrestricted file reads.
#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "cmd", content = "args")]
pub enum WindowsTypedIpcCommand {
    GetDualDbHealth,
    EnqueueSyncCommand(LocalOutboxEntry),
    RenderStockLabel(StockLabelSpec),
    ProcessHidBarcode { raw_input: String, avg_inter_key_ms: u32, now_ms: i64 },
    StoreScopedAsset { file_name: String, mime_type: String, bytes: Vec<u8> },
    StoreVaultSecret { slot: String, secret: String },
    ValidateProductDraft(ProductDraft),
    ExtractOcrDocument { raw_text: String, catalog: Vec<CatalogItemSummary> },
    TranslateNlQuery { query: String },
    ExecuteRawSql { sql: String },
    ReadArbitraryPath { path: String },
}

#[derive(Debug, Serialize, Deserialize)]
pub enum WindowsTypedIpcResponse {
    Health(DualDbHealthReport),
    Enqueued { command_id: String },
    ZplPayload { zpl: String },
    Scan(ScanEventResult),
    Asset(StoredAssetMetadata),
    Vault(VaultHandleInfo),
    ProductValidation(ProductDraftValidationResult),
    OcrReview(OcrReviewResult),
    NlFilter(NlFilterResult),
}

pub struct WindowsNativeRuntime {
    pub db: WindowsDualDatabaseEngine,
    pub vault: WindowsCredentialVault,
    pub assets: ScopedAssetEngine,
    pub scanner: HidBarcodeScannerEngine,
    granted_capabilities: HashSet<String>,
}

impl WindowsNativeRuntime {
    pub fn new(db: WindowsDualDatabaseEngine, asset_root: PathBuf, capabilities: Vec<&str>) -> Self {
        Self {
            db,
            vault: WindowsCredentialVault::default(),
            assets: ScopedAssetEngine::new(asset_root),
            scanner: HidBarcodeScannerEngine::default(),
            granted_capabilities: capabilities.into_iter().map(String::from).collect(),
        }
    }

    fn require_cap(&self, cap: &str) -> Result<(), String> {
        if self.granted_capabilities.contains(cap) {
            Ok(())
        } else {
            Err(format!("CAPABILITY_DENIED:{cap}"))
        }
    }

    pub fn dispatch_ipc(&mut self, command: WindowsTypedIpcCommand) -> Result<WindowsTypedIpcResponse, String> {
        match command {
            WindowsTypedIpcCommand::ExecuteRawSql { .. } => {
                Err("FORBIDDEN_IPC_COMMAND:RAW_SQL_PROHIBITED".to_string())
            }
            WindowsTypedIpcCommand::ReadArbitraryPath { .. } => {
                Err("FORBIDDEN_IPC_COMMAND:ARBITRARY_FS_PROHIBITED".to_string())
            }
            WindowsTypedIpcCommand::GetDualDbHealth => {
                self.require_cap("zaiko:allow-local-db-repository")?;
                let rep = self.db.health_report().map_err(|e| e.to_string())?;
                Ok(WindowsTypedIpcResponse::Health(rep))
            }
            WindowsTypedIpcCommand::EnqueueSyncCommand(entry) => {
                self.require_cap("zaiko:allow-sync-outbox")?;
                let cid = entry.command_id.clone();
                self.db.enqueue_command(&entry).map_err(|e| e.to_string())?;
                Ok(WindowsTypedIpcResponse::Enqueued { command_id: cid })
            }
            WindowsTypedIpcCommand::RenderStockLabel(spec) => {
                self.require_cap("zaiko:allow-thermal-label-print")?;
                Ok(WindowsTypedIpcResponse::ZplPayload {
                    zpl: ThermalLabelPrintEngine::render_zpl(&spec),
                })
            }
            WindowsTypedIpcCommand::ProcessHidBarcode { raw_input, avg_inter_key_ms, now_ms } => {
                self.require_cap("zaiko:allow-hid-barcode-scanner")?;
                let res = self.scanner.process_burst(&raw_input, avg_inter_key_ms, now_ms)?;
                Ok(WindowsTypedIpcResponse::Scan(res))
            }
            WindowsTypedIpcCommand::StoreScopedAsset { file_name, mime_type, bytes } => {
                self.require_cap("zaiko:allow-scoped-asset-import")?;
                let meta = self.assets.store_staged_asset(&file_name, &mime_type, &bytes)?;
                Ok(WindowsTypedIpcResponse::Asset(meta))
            }
            WindowsTypedIpcCommand::StoreVaultSecret { slot, secret } => {
                self.require_cap("zaiko:allow-credential-handle")?;
                let info = self.vault.store_secret(&slot, &secret)?;
                Ok(WindowsTypedIpcResponse::Vault(info))
            }
            WindowsTypedIpcCommand::ValidateProductDraft(draft) => {
                self.require_cap("zaiko:allow-local-db-repository")?;
                Ok(WindowsTypedIpcResponse::ProductValidation(validate_product_draft(&draft)))
            }
            WindowsTypedIpcCommand::ExtractOcrDocument { raw_text, catalog } => {
                self.require_cap("zaiko:allow-local-db-repository")?;
                Ok(WindowsTypedIpcResponse::OcrReview(extract_ocr_document_candidates(&raw_text, &catalog)))
            }
            WindowsTypedIpcCommand::TranslateNlQuery { query } => {
                self.require_cap("zaiko:allow-local-db-repository")?;
                Ok(WindowsTypedIpcResponse::NlFilter(translate_nl_stock_query(&query)))
            }
        }
    }

    pub fn dispatch_ipc_json(&mut self, raw_json: &str) -> String {
        match serde_json::from_str::<WindowsTypedIpcCommand>(raw_json) {
            Ok(cmd) => match self.dispatch_ipc(cmd) {
                Ok(resp) => serde_json::to_string(&resp).unwrap_or_else(|_| "{\"error\":\"SERIALIZE_ERROR\"}".into()),
                Err(code) => serde_json::json!({ "error": code }).to_string(),
            },
            Err(_) => serde_json::json!({ "error": "INVALID_IPC_SCHEMA" }).to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hardware_and_updater::{SignedUpdateEngine, SignedUpdateManifest};
    use sha2::{Digest, Sha256};
    use tempfile::tempdir;

    #[test]
    fn shared_domain_vectors_match_android_and_web_exactly() {
        let raw = include_str!("../../../../shared/test-vectors/domain-vectors.json");
        let parsed: serde_json::Value = serde_json::from_str(raw).expect("valid vectors json");

        for lv in parsed["lineValueVectors"].as_array().unwrap() {
            let q = lv["quantityMilli"].as_i64().unwrap();
            let c = lv["unitCostMinor"].as_i64().unwrap();
            let expected = lv["expectedLineMinor"].as_i64().unwrap();
            assert_eq!(compute_line_value_minor(q, c), expected);
        }

        for sv in parsed["stockStatusVectors"].as_array().unwrap() {
            let actual = evaluate_stock_status(
                sv["availableMilli"].as_i64().unwrap(),
                sv["incomingMilli"].as_i64().unwrap(),
                sv["minimumStockMilli"].as_i64().unwrap(),
                sv["reorderPointMilli"].as_i64().unwrap(),
                sv["targetStockMilli"].as_i64().unwrap(),
                sv["maximumStockMilli"].as_i64().unwrap(),
            );
            assert_eq!(actual, sv["expectedStatus"].as_str().unwrap());
        }
    }

    #[test]
    fn windows_dual_sqlite_wal_and_recursive_cte_graph_work() {
        let dir = tempdir().unwrap();
        let db = WindowsDualDatabaseEngine::open_in_dir(dir.path()).unwrap();
        let health = db.health_report().unwrap();
        assert_eq!(health.app_journal_mode, "WAL");
        assert_eq!(health.ai_journal_mode, "WAL");

        db.upsert_verified_graph_relation(
            "PRODUCT:part_hid_040",
            "zaiko://product/part_hid_040",
            "PRODUCT",
            "Hidrolik Pompa P40",
            "LOCATION:loc_main_wh",
            "zaiko://location/loc_main_wh",
            "LOCATION",
            "DEPO-ANA",
            "edge_1",
            "STORED_AT_LOCATION",
        )
        .unwrap();
        db.upsert_verified_graph_relation(
            "LOCATION:loc_main_wh",
            "zaiko://location/loc_main_wh",
            "LOCATION",
            "DEPO-ANA",
            "LOCATION:loc_a1",
            "zaiko://location/loc_a1",
            "LOCATION",
            "DEPO-A1",
            "edge_2",
            "CONTAINS_SUBLOCATION",
        )
        .unwrap();

        let hits = db.traverse_verified_graph_cte("PRODUCT:part_hid_040", 3).unwrap();
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[0].node_id, "LOCATION:loc_main_wh");
        assert_eq!(hits[1].node_id, "LOCATION:loc_a1");
    }

    #[test]
    fn ipc_capability_boundary_blocks_raw_sql_path_traversal_and_verifies_hardware_engines() {
        let dir = tempdir().unwrap();
        let db = WindowsDualDatabaseEngine::open_in_memory().unwrap();
        let mut rt = WindowsNativeRuntime::new(
            db,
            dir.path().join("assets"),
            vec![
                "zaiko:allow-local-db-repository",
                "zaiko:allow-sync-outbox",
                "zaiko:allow-scoped-asset-import",
                "zaiko:allow-thermal-label-print",
                "zaiko:allow-hid-barcode-scanner",
                "zaiko:allow-credential-handle",
            ],
        );

        // Forbidden raw SQL & arbitrary path reads must fail hard
        assert!(rt
            .dispatch_ipc(WindowsTypedIpcCommand::ExecuteRawSql {
                sql: "DROP TABLE local_products_cache".into()
            })
            .is_err());
        assert!(rt
            .dispatch_ipc(WindowsTypedIpcCommand::ReadArbitraryPath {
                path: "C:\\Windows\\System32\\config\\SAM".into()
            })
            .is_err());

        // Path traversal inside scoped asset import must fail
        assert!(rt
            .dispatch_ipc(WindowsTypedIpcCommand::StoreScopedAsset {
                file_name: "../../escape.pdf".into(),
                mime_type: "application/pdf".into(),
                bytes: vec![1, 2, 3, 4]
            })
            .is_err());

        // Legitimate asset import succeeds with SHA-256
        let asset_res = rt
            .dispatch_ipc(WindowsTypedIpcCommand::StoreScopedAsset {
                file_name: "irsaliye_040.pdf".into(),
                mime_type: "application/pdf".into(),
                bytes: b"%PDF-1.7 Zaiko Delivery Note".to_vec()
            })
            .unwrap();
        match asset_res {
            WindowsTypedIpcResponse::Asset(meta) => assert_eq!(meta.sha256_hex.len(), 64),
            _ => panic!("expected Asset response"),
        }

        // HID Scanner burst acceptance + duplicate suppression
        let scan1 = rt
            .dispatch_ipc(WindowsTypedIpcCommand::ProcessHidBarcode {
                raw_input: "8690001000401".into(),
                avg_inter_key_ms: 14,
                now_ms: 10_000,
            })
            .unwrap();
        match scan1 {
            WindowsTypedIpcResponse::Scan(s) => {
                assert!(s.accepted);
                assert_eq!(s.symbology, "EAN_13");
            }
            _ => panic!("expected Scan"),
        }

        let scan_dup = rt
            .dispatch_ipc(WindowsTypedIpcCommand::ProcessHidBarcode {
                raw_input: "8690001000401".into(),
                avg_inter_key_ms: 14,
                now_ms: 10_500,
            })
            .unwrap();
        match scan_dup {
            WindowsTypedIpcResponse::Scan(s) => assert!(s.duplicate_suppressed),
            _ => panic!("expected duplicate Scan"),
        }

        // ZPL Thermal Label output
        let zpl_res = rt
            .dispatch_ipc(WindowsTypedIpcCommand::RenderStockLabel(StockLabelSpec {
                sku: "HID-040".into(),
                product_name: "Hidrolik Pompa Şaftı".into(),
                location_code: "DEPO-ANA".into(),
                barcode: "8690001000401".into(),
                quantity_label: "25 adet".into(),
            }))
            .unwrap();
        match zpl_res {
            WindowsTypedIpcResponse::ZplPayload { zpl } => {
                assert!(zpl.contains("^XA"));
                assert!(zpl.contains("zaiko://product/HID-040"));
            }
            _ => panic!("expected ZplPayload"),
        }

        // Signed MSI/NSIS update verification
        let pkg = b"zaiko-windows-2.1.0.msi-binary";
        let mut h = Sha256::new();
        h.update(pkg);
        let sha = hex::encode(h.finalize());
        let mut sh = Sha256::new();
        sh.update(format!("2.1.0:{sha}:zaiko_release_key_v1").as_bytes());
        let sig = hex::encode(sh.finalize());

        let manifest = SignedUpdateManifest {
            version: "2.1.0".into(),
            artifact_sha256: sha,
            signature_token: sig,
            min_schema_version: 2,
        };
        assert!(SignedUpdateEngine::verify_package("2.0.0", &manifest, pkg, "zaiko_release_key_v1").unwrap());
    }

    #[test]
    fn test_systems_11_18_21_native_parity() {
        use crate::systems_11_21::{
            build_windows_notification_envelope, parse_native_barcode, validate_double_entry_minor,
        };

        let ntf = build_windows_notification_envelope(
            "ntf_1",
            "Kritik Stok",
            "Hidrolik Valf stoğu azaldı",
            "PRODUCT",
            "part_hid_040",
        )
        .unwrap();
        assert_eq!(ntf.deep_link_route, "/inventory/part_hid_040");
        assert_eq!(ntf.delivery_status, "pending");

        let qr = parse_native_barcode(
            r#"{"schema":"zaiko.stock-item","version":1,"entityId":"part_hid_040","tenantHint":"t1"}"#,
        );
        assert!(qr.valid);
        assert_eq!(qr.format, "ZAIKO_INTERNAL_QR");
        assert_eq!(qr.entity_id.as_deref(), Some("part_hid_040"));

        let blocked = parse_native_barcode("https://untrusted.example/redirect");
        assert!(!blocked.valid);
        assert!(blocked.blocked_external_url);

        let ean = parse_native_barcode("8690000123452");
        assert!(ean.valid);
        assert_eq!(ean.format, "EAN_13");

        assert_eq!(validate_double_entry_minor(&[(100_000, 0), (0, 100_000)]).unwrap(), 100_000);
        assert!(validate_double_entry_minor(&[(100_000, 0), (0, 90_000)]).is_err());
    }
}
