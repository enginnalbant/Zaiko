# Zaiko Inventory Expansion — Mimari, Veri Sözlüğü, Sözleşmeler ve Doğrulama Raporu

Bu belge, `Zaiko_Inventory_Expansion_Development_Guide` **Bölüm 20** kapsamında istenen teknik teslimatları (1–10 arası maddeler) gerçek depo kodu ve doğrulanmış test çıktıları temelinde belgeler.

---

## 1. Mimari ve Modül Diyagramı

Zaiko, tek bir çekirdek iş kuralı seti ve çift veritabanlı izolasyon (Merkezi Uygulama Veritabanı + İzole AI Bilgi Veritabanı) üzerinde çalışan dört istemcili bir ekosistemdir:

```mermaid
flowchart TD
    subgraph Clients["İstemci Katmanı (Ortak Tasarım Dili & Sözleşmeler)"]
        AND["Android Native\nKotlin / Jetpack Compose\nRoom v5 (MIGRATION_4_5)"]
        WEB["Web PWA\nReact / TypeScript / Vite\nIndexedDB + Service Worker"]
        WIN["Windows Native Desktop\nRust PE32+ x64 (zaiko-windows.exe)\nEmbedded React UI + Bundled SQLite WAL"]
    end

    subgraph Shared["Paylaşılan İş Kuralları & Tasarım Çekirdeği"]
        TOK["@zaiko/design-tokens\nPrecision Commerce Ultra (DCI-P3 / OLED)"]
        DOM["@zaiko/domain-core\n26+8 Şema, OOXML Şablon/Parser, Dedup, OCR, Barkod/QR, Sistemler 11-21"]
        UI["@zaiko/ui-workspace\nBulk Wizard, 9 Adımlı Tekil Kart, Dinamik Liste, Birleşik Hareket & OCR"]
    end

    subgraph Backend["Merkezi Modüler Monolit Backend (Node.js 22 + node:sqlite WAL)"]
        API["REST /v1/* + SSE /v1/sync/stream\nRBAC Yetki Kapısı + Idempotency"]
        INV["InventoryExpansionService\n13 Aşamalı Aktarım, ZIP Medya, OCR, SoD Onay, Ters Kayıt"]
        SYS["Systems11To21Service\nBildirim, Takvim, Görev, Finans, Çift Taraflı Muhasebe, 3-Yönlü Eşleşme"]
        APPDB[("Uygulama DB (v3)\nAppend-Only StockMovement\nTüretilmiş StockBalance\nTransactional Outbox")]
        AIDB[("İzole AI DB (v3)\nai_import_suggestions\nai_document_ocr_jobs\nai_product_drafts")]
        MEDIA[("Kontrollü Medya & Belge Deposu\nmedia_assets/ + media_assets/ocr_docs/\nMagic-Byte + SHA-256")]
    end

    AND --> API
    WEB --> UI --> API
    WIN --> UI
    WIN --> API
    UI --> DOM
    UI --> TOK
    API --> INV --> APPDB
    API --> SYS --> APPDB
    INV --> AIDB
    INV --> MEDIA
```

### Temel Veri Bütünlüğü Kuralları
1. **`StockMovement` Salt-Eklemeli (Append-Only):** Hiçbir sihirbaz, AI önerisi, toplu aktarım veya tablo hücresi `stock_balances` tablosunu doğrudan güncelleyemez.
2. **Açılış Stoku:** `Açılış Stokları` sayfasındaki veya 9 adımlı sihirbazdaki açılış bakiyesi her zaman açık bir `OPENING_BALANCE` hareketi olarak işlenir.
3. **Düzeltmeler:** Geçmiş hareket silinmez veya değiştirilmez; `POST /v1/stock-movements/:id/reverse` ile orijinal kayda referanslı karşı yönlü ters kayıt (`REVERSAL`) oluşturulur.
4. **AI İzolasyonu:** AI yalnızca yapılandırılmış öneri/aday üretir; doğrudan veritabanına yazmaz, keyfi SQL çalıştırmaz, eksik alanları uydurmaz (`null` bırakır).

---

## 2. Veri Sözlüğü ve Migrasyon Notları

### 2.1 Backend Çift Veritabanı Migrasyonları (`backend/migrations/`)
| Sürüm | Dosya | Kapsam |
|---|---|---|
| `V001` | `backend/migrations/V001__initial_dual_schema.sql` | Çekirdek operasyonel katalog, hareketler, depo lokasyonları, senkronizasyon akışı ve izole AI başlangıç şeması |
| `V002` | `backend/migrations/V002__systems_11_21_schema.sql` | Sistemler 11–21 (Bildirimler, Takvim, Hatırlatıcılar, Görevler/Bağımlılıklar, Akıllı Widget'lar, Finans, Çift Taraflı Muhasebe, Tedarik 3-Yönlü Eşleşme) |
| `V003` | `backend/migrations/V003__inventory_expansion_schema.sql` | **Uygulama DB:** `inv_product_identifiers`, `inv_attribute_definitions`, `inv_product_attribute_values`, `inv_product_media`, `inv_import_jobs`, `inv_import_rows`, `inv_stock_saved_views`, `inv_movement_drafts`, `inv_movement_draft_lines`, `inv_audit_events` + `products` zenginleştirme sütunları.<br>**İzole AI DB:** `ai_import_suggestions`, `ai_document_ocr_jobs`, `ai_product_drafts`. |

### 2.2 Android Native Room Migrasyonları (`app/src/main/java/com/example/core/database/`)
- **Mevcut Şema Sürümü:** `CURRENT_SCHEMA_VERSION = 5` (26 kayıtlı tablo).
- **`MIGRATION_4_5` (`DatabaseInfrastructureRepository.kt`):** Yıkıcı olmayan (`non-destructive`) ileri geçişle `inv_product_identifiers`, `inv_attribute_definitions`, `inv_stock_saved_views` ve `inv_movement_drafts` tablolarını oluşturur ve mevcut verileri korur.
- **Doğrulama:** `InventoryExpansionRobolectricTest` ve `DualDatabaseAndGraphRobolectricTest` (70/70 birim testi PASS).

### 2.3 Windows Native SQLite WAL (`apps/windows/src-tauri/src/`)
- `%LOCALAPPDATA%\Zaiko\` altında çift izole SQLite WAL (`zaiko_application.sqlite` ve `zaiko_ai.sqlite`) yerel önbellek ve çevrimdışı kuyruk olarak çalışır.

---

## 3. Excel Şablon Spesifikasyonu ve Üretilen Örnek Şablon

- **Üretilen Resmi Örnek Şablon:** [`docs/templates/Zaiko-Stok-Sablon-v1.0.xlsx`](file:///home/antigravity/enginnalbant/Zaiko/docs/templates/Zaiko-Stok-Sablon-v1.0.xlsx) (sürüm `1.0.0`, SHA-256 doğrulamalı olarak `release/1.0.0/templates/` altına kopyalanır).
- **Üretici & Ayrıştırıcı Modül:** [`shared/domain-core/src/inventory-expansion/xlsx-template-and-parser.js`](file:///home/antigravity/enginnalbant/Zaiko/shared/domain-core/src/inventory-expansion/xlsx-template-and-parser.js).
- **Çalışma Sayfaları (4 Sayfa):**
  1. `Talimatlar`: Türkçe doldurma kuralları, şablon sürümü (`1.0.0`), zorunlu/opsiyonel alan açıklamaları ve sayı biçimi rehberi.
  2. `Stok Kartları`: 26 kanonik katalog sütunu (A–Z) + OOXML `<dataValidations>` açılır listeleri (`J2:J1000` Temel Birim, `K2:K1000` Satın Alma Birimi, `M2:M1000` Satış Birimi, `U2:U1000` Para Birimi, `Y2:Y1000` Durum).
  3. `Açılış Stokları`: 8 açılış hareketi sütunu (A–H) + `<dataValidations>` (`D2:D1000` Para Birimi).
  4. `Listeler`: Birim, para birimi, durum ve depo lokasyon kodu referans sözlüğü.
- **Güvenlik Korumaları:** ZIP-bomb (dosya sayısı/şişme oranı/15 MB sınır), path-traversal (`..`, kök yol), geçersiz MIME/magic-byte reddi ve `extractImageArchiveSafe` ile görsel arşivi eşleştirme.

---

## 4. 13 Aşamalı Aktarım Durum Makinesi ve Hata Kodu Kataloğu

### 4.1 Durum Makinesi (`inv_import_jobs.state`)
`DRAFT` → `FILE_UPLOADED` → `PARSED` → `MAPPED` → `NORMALIZED` → `VALIDATED` → `DEDUP_REVIEW` → `PREVIEW_READY` → `COMMITTING` → `COMPLETED` | `COMPLETED_WITH_ERRORS` | `FAILED` | `CANCELLED`

- **İdempotency:** Her satır commit anahtarı `imp_prod_<jobId>_<rowNumber>` veya `imp_open_<jobId>_<rowNumber>` üzerinden tekilleştirilir; tekrarlanan commit çağrıları mükerrer ürün veya mükerrer hareket oluşturmaz.
- **Kısmi Yeniden Deneme (Partial Retry):** Yalnızca hatalı satırlar düzeltilip yeniden doğrulanabilir; `COMPLETED` satırlar atlanır.
- **Çıktı Raporları:**
  - Hata Raporu: `GET /v1/inventory/import-jobs/:id/error-report.csv`
  - Tam Sonuç Raporu: `GET /v1/inventory/import-jobs/:id/result-report.csv`

### 4.2 Hata Kodu Kataloğu
| Kod | Şiddet | Açıklama |
|---|---|---|
| `REQUIRED_FIELD_MISSING` | ERROR | `sku`, `name`, `baseUnitCode` veya açılış stoku `locationCode` eksik |
| `INVALID_BARCODE_CHECK_DIGIT` | ERROR | EAN-13 / EAN-8 / UPC-A / GTIN-14 GS1 kontrol basamağı geçersiz |
| `INVALID_DECIMAL_FORMAT` | ERROR | Sayısal veya parasal alan ayrıştırılamadı (ondalık/birim hatası) |
| `INVALID_UNIT_CONVERSION` | ERROR | Birim dönüşüm katsayısı `<= 0` veya temel birimle uyumsuz |
| `INVALID_THRESHOLD_ORDER` | WARNING | `minStock > reorderPoint` veya `reorderPoint > targetStock` |
| `DUPLICATE_IN_FILE` | ERROR | Aynı dosya içinde mükerrer SKU veya barkod |
| `DUPLICATE_EXISTING_SKU` | WARNING | Mevcut katalogda aynı SKU bulundu (güncelleme/atlama seçimi gerekir) |
| `DUPLICATE_CANDIDATE_SIMILAR` | WARNING | Trigram/normalize ad benzerliği saptandı (AI otomatik birleştirme yapmaz) |
| `IDENTIFIER_SCOPE_CONFLICT` | ERROR (`409`) | `INTERNAL_SKU`/`EAN_13`/`GTIN_14` tenant içinde veya `SUPPLIER_CODE` aynı tedarikçi kapsamında çakışıyor |
| `INVALID_MEDIA_SIGNATURE` | ERROR (`415`) | Magic-byte doğrulaması başarısız (yalnızca PNG, JPEG, WEBP, PDF) |
| `PERMISSION_DENIED` | ERROR (`403`) | Kullanıcının rolü bu operasyon için yetkili değil |
| `APPROVAL_REQUIRED` | ERROR (`409`) | Yönetici onayı bekleyen hareket taslağı onaylanmadan işlenemez |
| `SOD_VIOLATION` | ERROR (`403`) | Taslağı oluşturan kullanıcı kendi taslağına yönetici onayı veremez |

---

## 5. Ürün Alan Şeması (26 + 8 Alan) ve Özel Nitelik Kuralları

### 5.1 Katalog Alanları (`Stok Kartları` — 26 Kanonik Alan)
1. **Temel (1–9):** `sku`, `name`, `shortDescription`, `categoryCode`, `brand`, `manufacturer`, `model`, `variant`, `tags`
2. **Birimler & Ölçü (10–14):** `baseUnitCode`, `purchaseUnitCode`, `purchaseToBaseFactor`, `saleUnitCode`, `saleToBaseFactor`
3. **Tanımlayıcılar & Takip (15–18):** `primaryBarcode`, `supplierProductCode`, `trackLot`, `trackSerial`
4. **Stok Politikası & Fiyat (19–24):** `minimumStock`, `reorderPoint`, `targetStock`, `currencyCode`, `purchaseUnitCost`, `saleUnitPrice`
5. **Yaşam Döngüsü & Medya (25–26):** `lifecycleStatus`, `primaryImageFileName`

### 5.2 Açılış Stoku Alanları (`Açılış Stokları` — 8 Kanonik Alan)
`sku`, `locationCode`, `openingQuantity`, `currencyCode`, `unitCost`, `lotNo`, `referenceNo`, `description`

### 5.3 Tipli Özel Nitelikler (`inv_attribute_definitions` & `inv_product_attribute_values`)
- Desteklenen veri tipleri: `TEXT`, `NUMBER`, `BOOLEAN`, `ENUM`, `DATE`.
- Kategoriye bağlı nitelikler (`category_id`), zorunluluk bayrağı (`is_required`), birim etiketi (`unit_label`) ve `enum_options_json` üzerinden deterministik olarak doğrulanır.

---

## 6. API ve Olay Sözleşmeleri

Tüm HTTP uç noktaları [`contracts/openapi/zaiko-v1.yaml`](file:///home/antigravity/enginnalbant/Zaiko/contracts/openapi/zaiko-v1.yaml) içerisinde tanımlıdır.

### 6.1 Envanter Genişleme Uç Noktaları
- **Şablonlar:** `GET /v1/inventory/import-templates`, `GET /v1/inventory/import-templates/:version/download`
- **Toplu Aktarım:** `POST /v1/inventory/import-jobs`, `GET /v1/inventory/import-jobs`, `GET /v1/inventory/import-jobs/:id`, `PATCH /v1/inventory/import-jobs/:id/mapping`, `POST /v1/inventory/import-jobs/:id/validate`, `POST /v1/inventory/import-jobs/:id/images-zip`, `POST /v1/inventory/import-jobs/:id/commit`, `POST /v1/inventory/import-jobs/:id/cancel`, `GET /v1/inventory/import-jobs/:id/error-report.csv`, `GET /v1/inventory/import-jobs/:id/result-report.csv`
- **Zengin Ürün Kartı, Tanımlayıcı & Medya:** `GET /v1/products/:partId/rich-detail`, `POST /v1/products/rich`, `POST /v1/products/:partId/identifiers`, `POST /v1/products/:partId/media`, `GET /v1/products/:partId/media/:mediaId`, `PATCH /v1/products/:partId/media/:mediaId`, `DELETE /v1/products/:partId/media/:mediaId`, `POST /v1/products/bulk-metadata`
- **Dinamik Stok Listesi, Görünümler & İçgörüler:** `GET /v1/stock-items/query`, `GET /v1/stock-items/export.csv`, `GET /v1/inventory/ai-insights`, `GET/POST/DELETE /v1/inventory/saved-views`
- **Birleşik Hareket, OCR, Onay & Ters Kayıt:** `POST /v1/inventory/ocr-jobs`, `GET /v1/inventory/ocr-jobs/:id`, `POST /v1/stock-movements/drafts`, `POST /v1/stock-movements/drafts/:id/approve`, `POST /v1/stock-movements/drafts/:id/commit`, `POST /v1/stock-movements/:movementId/reverse`
- **Sistemler 11–21 Tamamlayıcı Uç Noktalar (Bölüm 29):** `PATCH /v1/calendar/events/:id`, `POST /v1/tasks/:id/assign`, `POST /v1/accounting/journals/:id/validate`, `POST /v1/procurement/rfqs`, `POST /v1/procurement/purchase-orders/:id/release`

### 6.2 Transactional Outbox Olayları (`server_change_feed`)
Her yazma işlemi denetim kaydı (`inv_audit_events`) ile birlikte `server_change_feed` akışına aşağıdaki olayları yayımlar:
`ImportJobCreated`, `ImportJobMappingUpdated`, `ImportJobValidated`, `ImportImageArchiveAttached`, `ImportJobCompleted`, `ImportJobCancelled`, `ProductRichCreated`, `ProductIdentifierAdded`, `ProductMediaAttached`, `ProductMediaUpdated`, `ProductMediaDeleted`, `ProductBulkMetadataUpdated`, `DocumentOcrCompleted`, `MovementDraftCreated`, `MovementDraftApproved`, `MovementDraftCommitted`, `StockMovementReversed`.

---

## 7. OCR Çıkarım Şeması ve Kanıt Modeli

- **Orijinal Belge Saklama:** Yüklenen her belge `media_assets/ocr_docs/<jobId>_<sha256_12>_<safeFileName>` yoluna SHA-256 özeti ile kaydedilir.
- **Çok Sayfalı İzleme:** `--- SAYFA N ---` veya `Page N` ayraçları ile her satıra `source_page` numarası atanır.
- **Çift Güven Ayrımı:** Her satırda `ocr_confidence` (ham metin okuma güveni) ile `ai_confidence` (ürün eşleştirme/yorumlama güveni) ayrı alanlarda tutulur.
- **Kanıt ve Normalizasyon İzi:** `raw_line_text`, `normalization_operation` (örn. `tr_decimal_comma_to_number`), `resolved_part_id`, `resolution_status` (`RESOLVED` | `UNRESOLVED`), `requires_human_review: true`.
- **Prompt-Injection Koruması:** Belge metni içinde talimat/enjeksiyon desenleri saptandığında `prompt_injection_detected: true` ve `prompt_injection_flags[]` ile operatör uyarılır; OCR çıktısı **asla otomatik olarak** stok hareketine dönüştürülmez.

---

## 8. RBAC Yetki ve Denetim Matrisi

| Yetki Anahtarı | `VIEWER` | `OPERATOR` | `STOCK_MANAGER` | `ADMIN` |
|---|---|---|---|---|
| `inventory.read` / `inventory.export` | ✓ | ✓ | ✓ | ✓ |
| `inventory.import.stage` / `inventory.product.create` | — | ✓ | ✓ | ✓ |
| `inventory.import.commit` | — | — | ✓ | ✓ |
| `inventory.product.bulk_metadata` / `inventory.media.delete` | — | — | ✓ | ✓ |
| `inventory.movement.draft` / `inventory.ocr.run` | — | ✓ | ✓ | ✓ |
| `inventory.movement.commit` | — | ✓ (Onaysız tipler) | ✓ | ✓ |
| `inventory.movement.approve` (SoD zorunlu) | — | — | ✓ | ✓ |
| `inventory.movement.reverse` | — | — | ✓ | ✓ |

- Yetkisiz istekler sunucu tarafında `HTTP 403 PERMISSION_DENIED` döndürür; `X-Zaiko-Role` / oturum bağlamı her hassas uç noktada kontrol edilir.

---

## 9. Çapraz Platform Yetenek Matrisi

| Yetenek | Android Native (Kotlin/Compose) | Web PWA (React/Vite) | Windows Native (Rust PE32+ x64) |
|---|---|---|---|
| Yerel Veritabanı | Room v5 (`MIGRATION_4_5`) | IndexedDB + SW | Bundled SQLite WAL (`%LOCALAPPDATA%\Zaiko`) |
| Toplu Excel/CSV Aktarım & Şablon | ✓ (`InventoryExpansionEngines.kt` + Hub) | ✓ (`BulkIntakeWizardModal`) | ✓ (Gömülü UI + Rust Motoru) |
| 9 Adımlı Tekil Ürün Sihirbazı | ✓ (`InventoryExpansionHubScreen`) | ✓ (`SingleItemCreationWizardModal`) | ✓ (Gömülü UI) |
| Barkod/QR Okuma & Üretme | ✓ (`SmartIdentifierInput` + Kamera) | ✓ (`SmartIdentifierInput` + HID/Kamera) | ✓ (HID USB Okuyucu + ZPL Etiket) |
| Birleşik Hareket & Çok Sayfalı OCR | ✓ (`InventoryExpansionEngines.kt`) | ✓ (`UnifiedMovementAndOcrModal`) | ✓ (`inventory_expansion.rs` + UI) |
| Gerçek Zamanlı Eşitleme (SSE) | ✓ (`/v1/sync/stream`) | ✓ (`/v1/sync/stream`) | ✓ (`/v1/sync/stream`) |

---

## 10. Otomatik Test ve Performans Raporu Özeti

Son doğrulama sonuçları (`release/1.0.0/test-report.md` ile uyumlu):
- **Paylaşılan Domain Core & Şablon/OCR Testleri (`npm run test:domain`):** **13/13 PASS** (OOXML `<dataValidations>`, `extractImageArchiveSafe`, çok sayfalı OCR, dedup, sistemler 11–21).
- **Merkezi Backend & Entegrasyon Testleri (`npm run test:backend`):** **5/5 suite PASS** (RBAC `403`, kapsamlı benzersizlik `409`/`201`, medya GET/PATCH/DELETE, CSV dışa aktarma, AI içgörüleri, SoD onay kapısı, ters kayıt + bakiye mutabakatı, çok sayfalı OCR, Bölüm 29 uç noktaları).
- **1.000 Satırlık Büyük Veri Performans Testi:** 1.000 satırlık CSV yükleme + doğrulama + idempotent commit uçtan uca **< 1 saniye (~430 ms)** içinde tamamlandı.
- **Windows Native Rust Testleri (`npm run test:rust`):** **5/5 PASS** (Dual SQLite WAL, Türkçe OCR/İ normalizasyonu, barkod/GS1 doğrulama, sistem paritesi).
- **Android Birim & Robolectric Testleri (`gradle :app:testDebugUnitTest`):** **70/70 PASS** (`0` hata, Room `v5` 26 tablo + `MIGRATION_4_5` doğrulandı).
