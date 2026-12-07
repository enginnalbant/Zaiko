#![cfg_attr(all(not(debug_assertions), target_os = "windows"), windows_subsystem = "windows")]

use std::env;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;

use zaiko_windows_native::database::WindowsDualDatabaseEngine;
use zaiko_windows_native::inventory_expansion::{
    extract_ocr_document_candidates, translate_nl_stock_query, validate_product_draft,
    CatalogItemSummary, ProductDraft,
};
use zaiko_windows_native::WindowsNativeRuntime;

include!(concat!(env!("OUT_DIR"), "/embedded_assets.rs"));

fn resolve_app_data_dir() -> PathBuf {
    if let Ok(custom) = env::var("ZAIKO_DATA_DIR") {
        return PathBuf::from(custom);
    }
    #[cfg(target_os = "windows")]
    if let Ok(local_app_data) = env::var("LOCALAPPDATA") {
        return PathBuf::from(local_app_data).join("Zaiko");
    }
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home).join(".local").join("share").join("zaiko");
    }
    env::temp_dir().join("zaiko_windows_data")
}

fn write_http_response(
    stream: &mut TcpStream,
    status: &str,
    content_type: &str,
    body: &[u8],
) {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, X-Device-Id, X-Client-Platform, X-Actor-Role\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(body);
    let _ = stream.flush();
}

fn handle_client(mut stream: TcpStream, runtime: Arc<Mutex<WindowsNativeRuntime>>) {
    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
        return;
    }
    let parts: Vec<&str> = request_line.split_whitespace().collect();
    if parts.len() < 2 {
        write_http_response(&mut stream, "400 Bad Request", "text/plain", b"Bad Request");
        return;
    }
    let method = parts[0];
    let raw_target = parts[1];
    let (path_only, query_str) = match raw_target.split_once('?') {
        Some((p, q)) => (p, q),
        None => (raw_target, ""),
    };

    let mut content_length: usize = 0;
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).unwrap_or(0) == 0 || line == "\r\n" || line == "\n" {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            if k.eq_ignore_ascii_case("Content-Length") {
                content_length = v.trim().parse().unwrap_or(0).min(10 * 1024 * 1024);
            }
        }
    }

    if method == "OPTIONS" {
        write_http_response(&mut stream, "204 No Content", "text/plain", b"");
        return;
    }

    let mut body_bytes = vec![0u8; content_length];
    if content_length > 0 {
        let _ = reader.read_exact(&mut body_bytes);
    }
    let body_text = String::from_utf8_lossy(&body_bytes);

    // 1. Native Rust API Endpoints
    if method == "GET" && path_only == "/v1/native/health" {
        let health = {
            let rt = runtime.lock().unwrap();
            rt.db.health_report()
        };
        match health {
            Ok(rep) => {
                let json = serde_json::json!({
                    "ok": true,
                    "product": "Zaiko Windows Native Desktop (Rust)",
                    "version": env!("CARGO_PKG_VERSION"),
                    "platform": std::env::consts::OS,
                    "arch": std::env::consts::ARCH,
                    "dualDatabase": rep
                });
                write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", json.to_string().as_bytes());
            }
            Err(e) => {
                let json = serde_json::json!({ "ok": false, "error": e.to_string() });
                write_http_response(&mut stream, "500 Internal Server Error", "application/json; charset=utf-8", json.to_string().as_bytes());
            }
        }
        return;
    }

    if method == "POST" && path_only == "/v1/native/ipc" {
        let resp = {
            let mut rt = runtime.lock().unwrap();
            rt.dispatch_ipc_json(&body_text)
        };
        write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", resp.as_bytes());
        return;
    }

    if method == "POST" && path_only == "/v1/native/validate-product" {
        match serde_json::from_str::<ProductDraft>(&body_text) {
            Ok(draft) => {
                let out = validate_product_draft(&draft);
                let json = serde_json::to_string(&out).unwrap_or_else(|_| "{}".into());
                write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", json.as_bytes());
            }
            Err(e) => {
                let json = serde_json::json!({ "error": format!("INVALID_PRODUCT_DRAFT: {e}") });
                write_http_response(&mut stream, "400 Bad Request", "application/json; charset=utf-8", json.to_string().as_bytes());
            }
        }
        return;
    }

    if method == "POST" && path_only == "/v1/native/ocr-review" {
        #[derive(serde::Deserialize)]
        struct OcrReq {
            raw_text: String,
            #[serde(default)]
            catalog: Vec<CatalogItemSummary>,
        }
        match serde_json::from_str::<OcrReq>(&body_text) {
            Ok(req) => {
                let out = extract_ocr_document_candidates(&req.raw_text, &req.catalog);
                let json = serde_json::to_string(&out).unwrap_or_else(|_| "{}".into());
                write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", json.as_bytes());
            }
            Err(e) => {
                let json = serde_json::json!({ "error": format!("INVALID_OCR_REQUEST: {e}") });
                write_http_response(&mut stream, "400 Bad Request", "application/json; charset=utf-8", json.to_string().as_bytes());
            }
        }
        return;
    }

    if method == "GET" && path_only == "/v1/native/nl-filter" {
        let q = query_str
            .split('&')
            .find_map(|pair| pair.strip_prefix("q="))
            .unwrap_or("")
            .replace('+', " ");
        let out = translate_nl_stock_query(&q);
        let json = serde_json::to_string(&out).unwrap_or_else(|_| "{}".into());
        write_http_response(&mut stream, "200 OK", "application/json; charset=utf-8", json.as_bytes());
        return;
    }

    // 2. Serve Embedded Production Windows SPA Assets
    if let Some((mime, bytes)) = lookup_embedded_asset(path_only) {
        write_http_response(&mut stream, "200 OK", mime, bytes);
        return;
    }

    // SPA fallback to index.html for client-side routes
    if !path_only.starts_with("/v1/") {
        if let Some((mime, bytes)) = lookup_embedded_asset("/index.html") {
            write_http_response(&mut stream, "200 OK", mime, bytes);
            return;
        }
    }

    write_http_response(
        &mut stream,
        "404 Not Found",
        "application/json; charset=utf-8",
        b"{\"error\":\"ROUTE_NOT_FOUND\"}",
    );
}

#[cfg(target_os = "windows")]
fn launch_windows_desktop_window(url: &str) {
    use std::process::Command;
    let app_arg = format!("--app={url}");
    let launched = Command::new("msedge")
        .args([&app_arg, "--window-size=1440,920", "--new-window"])
        .spawn()
        .is_ok();
    if !launched {
        let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
    }
}

fn main() {
    let args: Vec<String> = env::args().collect();
    let smoke_test = args.iter().any(|a| a == "--smoke-test");

    let data_dir = resolve_app_data_dir();
    fs::create_dir_all(&data_dir).expect("Failed to create Zaiko data directory");
    let db = WindowsDualDatabaseEngine::open_in_dir(&data_dir)
        .expect("Failed to open Zaiko Dual SQLite WAL databases");
    let health = db.health_report().expect("Failed to read Dual DB health");

    let runtime = Arc::new(Mutex::new(WindowsNativeRuntime::new(
        db,
        data_dir.join("assets"),
        vec![
            "zaiko:allow-local-db-repository",
            "zaiko:allow-sync-outbox",
            "zaiko:allow-scoped-asset-import",
            "zaiko:allow-thermal-label-print",
            "zaiko:allow-hid-barcode-scanner",
            "zaiko:allow-credential-handle",
        ],
    )));

    if smoke_test {
        let has_index = lookup_embedded_asset("/index.html").is_some();
        println!(
            "{}",
            serde_json::json!({
                "smokeTest": "PASSED",
                "product": "Zaiko Windows Native Desktop (Rust)",
                "version": env!("CARGO_PKG_VERSION"),
                "embeddedIndexHtml": has_index,
                "dualDatabase": health
            })
        );
        return;
    }

    let preferred_port = env::var("ZAIKO_WINDOWS_PORT").unwrap_or_else(|_| "18787".into());
    let listener = TcpListener::bind(format!("127.0.0.1:{preferred_port}"))
        .or_else(|_| TcpListener::bind("127.0.0.1:0"))
        .expect("Failed to bind local Zaiko desktop server");
    let addr = listener.local_addr().expect("Failed to get bound address");
    let url = format!("http://127.0.0.1:{}", addr.port());

    println!("[Zaiko Windows Native Rust App v{}] Running at {url}", env!("CARGO_PKG_VERSION"));
    println!("[Zaiko Dual SQLite WAL] App={} | AI={}", health.app_journal_mode, health.ai_journal_mode);

    #[cfg(target_os = "windows")]
    launch_windows_desktop_window(&url);

    for stream in listener.incoming().flatten() {
        let rt_clone = Arc::clone(&runtime);
        thread::spawn(move || handle_client(stream, rt_clone));
    }
}
