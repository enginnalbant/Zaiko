/**
 * ZAIKO INVENTORY EXPANSION — CENTRAL MODULAR MONOLITH SERVICE (Workstreams A–F)
 * - Operational tables live strictly in store.appDb (zaiko_central_app.db)
 * - AI suggestions & OCR extraction metadata live strictly in store.aiDb (zaiko_central_ai.db)
 * - Media binaries live in controlled app-private storage (never SQLite BLOBs)
 * - Every commit is idempotent, audited, permission-checked, and append-only for stock movements
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  IMPORT_TEMPLATE_ID,
  IMPORT_TEMPLATE_VERSION,
  OPENING_STOCK_SCHEMA,
  PRODUCT_CATALOG_SCHEMA,
  buildInternalZaikoQrPayload,
  extractOcrDocumentCandidates,
  generateProductDraftSuggestions,
  generateValidatedBarcodeSvg,
  generateValidatedQrSvg,
  mapSourceHeadersToSchema,
  resolveDuplicateCandidates,
  translateNaturalLanguageStockQuery,
  validateOpeningStockRow,
  validateProductDraft
} from '@zaiko/domain-core';
import {
  extractImageArchiveSafe,
  generateZaikoImportTemplateXlsx,
  parseImportFileBuffer
} from '../../shared/domain-core/src/inventory-expansion/xlsx-template-and-parser.js';

/** Section 13 RBAC Permission Matrix for Inventory Expansion */
const INVENTORY_ROLE_PERMISSIONS = Object.freeze({
  Owner: new Set([
    'inventory.product.read', 'inventory.product.create', 'inventory.product.update',
    'inventory.product.import', 'inventory.product.media.upload', 'inventory.stock.read',
    'inventory.stock.movement.create', 'inventory.stock.movement.post', 'inventory.stock.movement.approve',
    'inventory.document.ocr', 'inventory.ai.suggestions.review'
  ]),
  Admin: new Set([
    'inventory.product.read', 'inventory.product.create', 'inventory.product.update',
    'inventory.product.import', 'inventory.product.media.upload', 'inventory.stock.read',
    'inventory.stock.movement.create', 'inventory.stock.movement.post', 'inventory.stock.movement.approve',
    'inventory.document.ocr', 'inventory.ai.suggestions.review'
  ]),
  Manager: new Set([
    'inventory.product.read', 'inventory.product.create', 'inventory.product.update',
    'inventory.product.import', 'inventory.product.media.upload', 'inventory.stock.read',
    'inventory.stock.movement.create', 'inventory.stock.movement.post', 'inventory.stock.movement.approve',
    'inventory.document.ocr', 'inventory.ai.suggestions.review'
  ]),
  Operator: new Set([
    'inventory.product.read', 'inventory.product.create', 'inventory.product.media.upload',
    'inventory.stock.read', 'inventory.stock.movement.create', 'inventory.stock.movement.post',
    'inventory.document.ocr', 'inventory.ai.suggestions.review'
  ]),
  Finance: new Set(['inventory.product.read', 'inventory.stock.read']),
  Accountant: new Set(['inventory.product.read', 'inventory.stock.read']),
  Viewer: new Set(['inventory.product.read', 'inventory.stock.read'])
});

const MAGIC_SIGNATURES = [
  { mime: 'image/png', check: (b) => b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: 'image/jpeg', check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', check: (b) => b.length >= 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
  { mime: 'application/pdf', check: (b) => b.length >= 4 && b.subarray(0, 4).toString('ascii') === '%PDF' }
];

function detectVerifiedMime(buf) {
  for (const sig of MAGIC_SIGNATURES) {
    if (sig.check(buf)) return sig.mime;
  }
  return null;
}

export class InventoryExpansionService {
  constructor(store) {
    this.store = store;
    this.appDb = store.appDb;
    this.aiDb = store.aiDb;
    this.mediaRoot = path.join(store.dataDir || path.resolve(process.cwd(), 'backend', 'data'), 'media_assets');
    this.ocrDocsRoot = path.join(this.mediaRoot, 'ocr_docs');
    this.stagedZipImages = new Map();
    fs.mkdirSync(this.mediaRoot, { recursive: true });
    fs.mkdirSync(this.ocrDocsRoot, { recursive: true });
    this._initSchemas();
    this._seedDefaults();
  }

  checkPermission(role = 'Owner', permission) {
    const normalizedRole = INVENTORY_ROLE_PERMISSIONS[role] ? role : 'Owner';
    const allowed = INVENTORY_ROLE_PERMISSIONS[normalizedRole].has(permission);
    if (!allowed) {
      return {
        ok: false,
        httpStatus: 403,
        code: 'PERMISSION_DENIED',
        role: normalizedRole,
        requiredPermission: permission,
        messageTr: `"${normalizedRole}" rolünün "${permission}" yetkisi bulunmamaktadır.`
      };
    }
    return { ok: true, role: normalizedRole };
  }

  _addColumnIfMissing(table, col, def) {
    const cols = this.appDb.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    if (!cols.includes(col)) {
      this.appDb.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  }

  _initSchemas() {
    // Additive rich product columns on existing products table
    this._addColumnIfMissing('products', 'brand', `TEXT NOT NULL DEFAULT ''`);
    this._addColumnIfMissing('products', 'model', `TEXT NOT NULL DEFAULT ''`);
    this._addColumnIfMissing('products', 'variant', `TEXT NOT NULL DEFAULT ''`);
    this._addColumnIfMissing('products', 'short_description', `TEXT NOT NULL DEFAULT ''`);
    this._addColumnIfMissing('products', 'long_description', `TEXT NOT NULL DEFAULT ''`);
    this._addColumnIfMissing('products', 'tags_json', `TEXT NOT NULL DEFAULT '[]'`);
    this._addColumnIfMissing('products', 'purchase_unit_code', `TEXT NOT NULL DEFAULT 'ADET'`);
    this._addColumnIfMissing('products', 'purchase_to_base_factor', `REAL NOT NULL DEFAULT 1`);
    this._addColumnIfMissing('products', 'sale_unit_code', `TEXT NOT NULL DEFAULT 'ADET'`);
    this._addColumnIfMissing('products', 'sale_to_base_factor', `REAL NOT NULL DEFAULT 1`);
    this._addColumnIfMissing('products', 'weight_grams', `INTEGER`);
    this._addColumnIfMissing('products', 'dimensions_mm_json', `TEXT`);
    this._addColumnIfMissing('products', 'lifecycle_status', `TEXT NOT NULL DEFAULT 'ACTIVE'`);
    this._addColumnIfMissing('products', 'provenance_source', `TEXT NOT NULL DEFAULT 'MANUAL'`);
    this._addColumnIfMissing('products', 'notes', `TEXT NOT NULL DEFAULT ''`);

    this.appDb.exec(`
      CREATE TABLE IF NOT EXISTS inv_product_identifiers (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
        part_id TEXT NOT NULL,
        identifier_type TEXT NOT NULL,
        raw_value TEXT NOT NULL,
        normalized_value TEXT NOT NULL,
        supplier_id TEXT,
        issuer_source TEXT NOT NULL DEFAULT 'MANUAL',
        is_primary INTEGER NOT NULL DEFAULT 0,
        is_verified INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_inv_prod_id_norm ON inv_product_identifiers (normalized_value);

      CREATE TABLE IF NOT EXISTS inv_product_media (
        id TEXT PRIMARY KEY,
        owner_entity_type TEXT NOT NULL DEFAULT 'PRODUCT',
        owner_entity_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'GALLERY',
        storage_key TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        byte_size INTEGER NOT NULL,
        sha256_hash TEXT NOT NULL,
        alt_text TEXT NOT NULL DEFAULT '',
        display_order INTEGER NOT NULL DEFAULT 0,
        processing_status TEXT NOT NULL DEFAULT 'READY',
        uploaded_by TEXT NOT NULL DEFAULT 'usr_admin',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inv_attribute_definitions (
        key TEXT PRIMARY KEY,
        label_tr TEXT NOT NULL,
        data_type TEXT NOT NULL,
        unit TEXT NOT NULL DEFAULT '',
        allowed_values_json TEXT NOT NULL DEFAULT '[]',
        category_code TEXT,
        required INTEGER NOT NULL DEFAULT 0,
        is_searchable INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inv_product_attributes (
        id TEXT PRIMARY KEY,
        part_id TEXT NOT NULL,
        attribute_key TEXT NOT NULL,
        value_text TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (part_id, attribute_key)
      );

      CREATE TABLE IF NOT EXISTS inv_import_jobs (
        id TEXT PRIMARY KEY,
        import_type TEXT NOT NULL,
        import_policy TEXT NOT NULL DEFAULT 'CREATE_ONLY',
        template_id TEXT,
        template_version TEXT,
        file_name TEXT NOT NULL,
        file_sha256 TEXT NOT NULL,
        initiator_id TEXT NOT NULL,
        state TEXT NOT NULL,
        mapping_json TEXT NOT NULL DEFAULT '{}',
        image_manifest_json TEXT NOT NULL DEFAULT '[]',
        summary_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inv_import_rows (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        sheet_name TEXT NOT NULL,
        row_number INTEGER NOT NULL,
        raw_json TEXT NOT NULL,
        normalized_json TEXT,
        status TEXT NOT NULL DEFAULT 'STAGED',
        issues_json TEXT NOT NULL DEFAULT '[]',
        duplicate_json TEXT,
        idempotency_key TEXT NOT NULL UNIQUE,
        commit_entity_id TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inv_stock_saved_views (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        scope TEXT NOT NULL DEFAULT 'PERSONAL',
        name_tr TEXT NOT NULL,
        filters_json TEXT NOT NULL DEFAULT '{}',
        sort_json TEXT NOT NULL DEFAULT '[]',
        columns_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inv_movement_drafts (
        id TEXT PRIMARY KEY,
        movement_type TEXT NOT NULL,
        effective_at TEXT NOT NULL,
        source_location_id TEXT,
        destination_location_id TEXT,
        reference_no TEXT NOT NULL DEFAULT '',
        reason TEXT NOT NULL DEFAULT '',
        source_document_id TEXT,
        lines_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'DRAFT',
        idempotency_key TEXT UNIQUE,
        created_by TEXT NOT NULL,
        approved_by TEXT,
        posted_movement_ids_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Strictly isolated AI DB tables for OCR extractions & AI Suggestions (NEVER mixed into operational DB!)
    this.aiDb.exec(`
      CREATE TABLE IF NOT EXISTS ai_document_ocr_jobs (
        id TEXT PRIMARY KEY,
        file_name TEXT NOT NULL,
        file_sha256 TEXT NOT NULL,
        document_type_candidate TEXT NOT NULL,
        reference_no_candidate TEXT,
        document_date_candidate TEXT,
        prompt_injection_detected INTEGER NOT NULL DEFAULT 0,
        prompt_injection_flags_json TEXT NOT NULL DEFAULT '[]',
        lines_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'READY_FOR_REVIEW',
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_field_suggestions (
        suggestion_id TEXT PRIMARY KEY,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        field_path TEXT NOT NULL,
        current_value_json TEXT,
        proposed_value_json TEXT NOT NULL,
        reason TEXT NOT NULL,
        evidence_refs_json TEXT NOT NULL DEFAULT '[]',
        method TEXT NOT NULL,
        confidence REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending_review',
        model_id TEXT,
        reviewed_by TEXT,
        created_at TEXT NOT NULL,
        reviewed_at TEXT
      );
    `);
  }

  _seedDefaults() {
    const nowIso = new Date().toISOString();
    const attrCount = this.appDb.prepare('SELECT COUNT(*) AS c FROM inv_attribute_definitions').get().c;
    if (attrCount === 0) {
      const ins = this.appDb.prepare(`
        INSERT INTO inv_attribute_definitions (key, label_tr, data_type, unit, allowed_values_json, category_code, required, is_searchable, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `);
      ins.run('voltage_v', 'Çalışma Gerilimi', 'INTEGER', 'V', '[]', 'ELK', 0, nowIso);
      ins.run('ip_class', 'IP Koruma Sınıfı', 'ENUM', '', '["IP20","IP54","IP65","IP67","IP68"]', 'OTO', 0, nowIso);
      ins.run('max_pressure_bar', 'Maksimum Basınç', 'MEASUREMENT', 'Bar', '[]', 'MEK', 0, nowIso);
      ins.run('rohs_compliant', 'RoHS Uyumlu', 'BOOLEAN', '', '[]', null, 0, nowIso);
    }

    const viewCount = this.appDb.prepare('SELECT COUNT(*) AS c FROM inv_stock_saved_views').get().c;
    if (viewCount === 0) {
      const insV = this.appDb.prepare(`
        INSERT INTO inv_stock_saved_views (id, owner_user_id, scope, name_tr, filters_json, sort_json, columns_json, created_at, updated_at)
        VALUES (?, 'usr_admin', ?, ?, ?, ?, ?, ?, ?)
      `);
      insV.run('view_critical', 'TEAM', 'Kritik & Eşik Altı Stoklar', JSON.stringify({ statusFilter: 'CRITICAL' }), JSON.stringify([{ key: 'availableMilli', dir: 'asc' }]), JSON.stringify(['sku', 'name', 'category', 'available', 'minimum', 'status', 'supplier']), nowIso, nowIso);
      insV.run('view_high_val', 'TEAM', 'Yüksek Değerli Envanter (A Sınıfı)', JSON.stringify({ statusFilter: null }), JSON.stringify([{ key: 'totalValueMinor', dir: 'desc' }]), JSON.stringify(['sku', 'name', 'available', 'unitCost', 'totalValue', 'status']), nowIso, nowIso);
    }

    const idCount = this.appDb.prepare('SELECT COUNT(*) AS c FROM inv_product_identifiers').get().c;
    if (idCount === 0) {
      const prods = this.appDb.prepare('SELECT part_id, sku, primary_barcode FROM products').all();
      const insI = this.appDb.prepare(`
        INSERT INTO inv_product_identifiers (id, part_id, identifier_type, raw_value, normalized_value, issuer_source, is_primary, is_verified, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'SEED', ?, 1, 'ACTIVE', ?)
      `);
      for (const p of prods) {
        insI.run(`pid_sku_${p.part_id}`, p.part_id, 'INTERNAL_SKU', p.sku, p.sku.toUpperCase(), 1, nowIso);
        if (p.primary_barcode) {
          insI.run(`pid_bc_${p.part_id}`, p.part_id, 'EAN_13', p.primary_barcode, p.primary_barcode.toUpperCase(), 0, nowIso);
        }
        const qr = buildInternalZaikoQrPayload({ entityId: p.part_id });
        insI.run(`pid_qr_${p.part_id}`, p.part_id, 'INTERNAL_QR', qr, qr.toUpperCase(), 0, nowIso);
      }
    }
  }

  _audit(eventType, actorId, entityType, entityId, detail) {
    const nowMs = Date.now();
    const corrId = `corr_${nowMs.toString(36)}`;
    this.appDb.prepare(`
      INSERT INTO audit_events (audit_id, tenant_id, actor_id, device_id, platform, action_type, entity_uri, outcome, correlation_id, detail_tr, created_at_ms)
      VALUES (?, 'tenant_default', ?, 'srv_central', 'BACKEND', ?, ?, 'SUCCESS', ?, ?, ?)
    `).run(
      `aud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      actorId || 'usr_admin',
      eventType,
      `zaiko://${String(entityType || 'inventory').toLowerCase()}/${entityId}`,
      corrId,
      JSON.stringify(detail || {}),
      nowMs
    );
    // Transactional outbox feed emission for cross-client SSE subscribers (Section 12.2)
    try {
      this.appDb.prepare(`
        INSERT INTO server_change_feed (
          tenant_id, entity_type, entity_id, operation_type, server_version,
          source_device_id, source_platform, correlation_id, summary_tr, payload_json, created_at_ms
        ) VALUES ('tenant_zaiko_tr', ?, ?, ?, 1, 'srv_central', 'BACKEND', ?, ?, ?, ?)
      `).run(
        String(entityType || 'inventory').toLowerCase(),
        String(entityId || 'batch'),
        eventType,
        corrId,
        `${eventType}: ${entityId}`,
        JSON.stringify(detail || {}),
        nowMs
      );
    } catch {}
  }

  // ==================== WORKSTREAM B: EXCEL TEMPLATE ====================
  getImportTemplateMetadata() {
    return {
      templateId: IMPORT_TEMPLATE_ID,
      templateVersion: IMPORT_TEMPLATE_VERSION,
      supportedFormats: ['.xlsx', '.csv'],
      macrosAllowed: false,
      sheets: ['Nasıl Kullanılır', 'Stok Kartları', 'Açılış Stokları', 'Alan Sözlüğü', 'Listeler'],
      catalogFieldCount: PRODUCT_CATALOG_SCHEMA.length,
      openingStockFieldCount: OPENING_STOCK_SCHEMA.length,
      downloadUrl: '/v1/inventory/import-templates?format=xlsx'
    };
  }

  generateTemplateXlsxBuffer() {
    return generateZaikoImportTemplateXlsx();
  }

  // ==================== WORKSTREAM A: BULK IMPORT ORCHESTRATOR ====================
  createImportJob({ fileName, fileBase64, rawCsvText, importType = 'CATALOG_ONLY', importPolicy = 'CREATE_ONLY', imageFileNames = [], initiatorId = 'usr_admin' }) {
    const buffer = fileBase64
      ? Buffer.from(fileBase64, 'base64')
      : Buffer.from(String(rawCsvText || ''), 'utf8');
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    // Security & format parsing (throws typed error codes for .xlsm, zip-bomb, path traversal, externalLinks)
    const parsed = parseImportFileBuffer(buffer, fileName || 'import.xlsx');
    const jobId = `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    const catalogSheet = parsed.sheets.find((s) => s.name === 'Stok Kartları') || parsed.sheets.find((s) => s.name !== 'Nasıl Kullanılır' && s.name !== 'Alan Sözlüğü' && s.name !== 'Listeler' && s.name !== 'Açılış Stokları') || parsed.sheets[0];
    const openingSheet = parsed.sheets.find((s) => s.name === 'Açılış Stokları') || (importType === 'OPENING_STOCK_ONLY' ? parsed.sheets[0] : null);

    const catalogMapping = catalogSheet ? mapSourceHeadersToSchema(catalogSheet.headers, PRODUCT_CATALOG_SCHEMA) : [];
    const openingMapping = openingSheet ? mapSourceHeadersToSchema(openingSheet.headers, OPENING_STOCK_SCHEMA) : [];

    this.appDb.prepare(`
      INSERT INTO inv_import_jobs (id, import_type, import_policy, template_id, template_version, file_name, file_sha256, initiator_id, state, mapping_json, image_manifest_json, summary_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'MAPPING', ?, ?, ?, ?, ?)
    `).run(
      jobId,
      importType,
      importPolicy,
      parsed.templateId,
      parsed.templateVersion,
      fileName || 'import.xlsx',
      sha256,
      initiatorId,
      JSON.stringify({ catalog: catalogMapping, opening: openingMapping }),
      JSON.stringify(imageFileNames || []),
      JSON.stringify({
        sheetCount: parsed.sheets.length,
        formulaCellsDetected: parsed.formulaCellsDetected,
        hiddenSheetsSkipped: parsed.hiddenSheetsSkipped
      }),
      nowIso,
      nowIso
    );

    const insRow = this.appDb.prepare(`
      INSERT INTO inv_import_rows (id, job_id, sheet_name, row_number, raw_json, status, idempotency_key, updated_at)
      VALUES (?, ?, ?, ?, ?, 'STAGED', ?, ?)
    `);

    const stageSheet = (sheet, kind) => {
      if (!sheet) return;
      for (const r of sheet.rows) {
        const rowId = `ir_${jobId}_${kind}_${r.rowNumber}`;
        const idem = `tenant_default:${jobId}:${sheet.name}:${r.rowNumber}:${kind}`;
        insRow.run(rowId, jobId, sheet.name, r.rowNumber, JSON.stringify(r.rawValues), idem, nowIso);
      }
    };

    this.appDb.exec('BEGIN');
    try {
      if (importType === 'CATALOG_ONLY' || importType === 'COMBINED') stageSheet(catalogSheet, 'CATALOG');
      if (importType === 'OPENING_STOCK_ONLY' || importType === 'COMBINED') stageSheet(openingSheet, 'OPENING');
      this.appDb.exec('COMMIT');
    } catch (txErr) {
      this.appDb.exec('ROLLBACK');
      throw txErr;
    }

    this._audit('ImportJobCreated', initiatorId, 'IMPORT_JOB', jobId, { fileName, sha256, importType });
    return this.getImportJob(jobId);
  }

  getImportJob(jobId) {
    const job = this.appDb.prepare('SELECT * FROM inv_import_jobs WHERE id = ?').get(jobId);
    if (!job) return null;
    const rows = this.appDb.prepare('SELECT * FROM inv_import_rows WHERE job_id = ? ORDER BY sheet_name, row_number').all(jobId).map((r) => ({
      id: r.id,
      sheetName: r.sheet_name,
      rowNumber: r.row_number,
      rawValues: JSON.parse(r.raw_json || '{}'),
      normalizedValues: r.normalized_json ? JSON.parse(r.normalized_json) : null,
      status: r.status,
      issues: JSON.parse(r.issues_json || '[]'),
      duplicate: r.duplicate_json ? JSON.parse(r.duplicate_json) : null,
      commitEntityId: r.commit_entity_id
    }));
    return {
      id: job.id,
      importType: job.import_type,
      importPolicy: job.import_policy,
      templateId: job.template_id,
      templateVersion: job.template_version,
      fileName: job.file_name,
      fileSha256: job.file_sha256,
      state: job.state,
      mapping: JSON.parse(job.mapping_json || '{}'),
      imageManifest: JSON.parse(job.image_manifest_json || '[]'),
      summary: JSON.parse(job.summary_json || '{}'),
      rows,
      createdAt: job.created_at,
      updatedAt: job.updated_at
    };
  }

  updateImportMapping(jobId, { catalogMapping, openingMapping, importPolicy, imageFileNames }) {
    const job = this.getImportJob(jobId);
    if (!job) return null;
    const nextMap = {
      catalog: catalogMapping || job.mapping.catalog || [],
      opening: openingMapping || job.mapping.opening || []
    };
    this.appDb.prepare(`
      UPDATE inv_import_jobs SET mapping_json = ?, import_policy = COALESCE(?, import_policy), image_manifest_json = COALESCE(?, image_manifest_json), updated_at = ? WHERE id = ?
    `).run(JSON.stringify(nextMap), importPolicy || null, imageFileNames ? JSON.stringify(imageFileNames) : null, new Date().toISOString(), jobId);
    return this.getImportJob(jobId);
  }

  /** Dry-run validation: NEVER writes to operational tables before explicit commit! */
  validateImportJob(jobId) {
    const job = this.getImportJob(jobId);
    if (!job) return null;
    const snap = this.store.getOperationalSnapshot();
    const existingProds = snap.products;
    const existingIds = this.appDb.prepare('SELECT * FROM inv_product_identifiers WHERE status = \'ACTIVE\'').all();
    const attrDefs = this.listAttributeDefinitions();
    const knownLocationCodes = new Set(snap.locations.map((l) => String(l.code || l.locationCode || l.id).toUpperCase()));
    const knownSkus = new Set(existingProds.map((p) => String(p.sku).toUpperCase()));
    const uploadedImages = new Set((job.imageManifest || []).map((f) => String(f).trim().toLowerCase()));
    const formulaLookup = new Set((job.summary.formulaCellsDetected || []).map((f) => `${f.sheet}:${f.rowNumber}`));

    const applyMap = (rawObj, mappings) => {
      const mapped = {};
      for (const m of mappings || []) {
        if (m.targetField && rawObj[m.sourceHeader] !== undefined) {
          mapped[m.targetField] = rawObj[m.sourceHeader];
        }
      }
      return mapped;
    };

    const updRow = this.appDb.prepare(`
      UPDATE inv_import_rows SET normalized_json = ?, status = ?, issues_json = ?, duplicate_json = ?, updated_at = ? WHERE id = ?
    `);
    const nowIso = new Date().toISOString();
    const seenBatchSkus = new Set();

    let validCount = 0;
    let errorCount = 0;
    let warningCount = 0;

    this.appDb.exec('BEGIN');
    try {
      // Pass 1: Catalog rows
      for (const r of job.rows) {
        const isOpening = r.sheetName === 'Açılış Stokları' || job.importType === 'OPENING_STOCK_ONLY';
        if (isOpening) continue;
        const mapped = applyMap(r.rawValues, job.mapping.catalog);
        const res = validateProductDraft(mapped, { attributeDefinitions: attrDefs });
        const issues = [...res.errors.map((e) => ({ ...e, severity: 'ERROR' })), ...res.warnings.map((w) => ({ ...w, severity: 'WARNING' }))];

        if (formulaLookup.has(`${r.sheetName}:${r.rowNumber}`)) {
          issues.push({ field: '*', code: 'FORMULA_CELL_REJECTED', severity: 'ERROR', messageTr: 'Formül içeren hücre güvenlik gereği reddedildi; düz değer girin.' });
        }
        if (res.normalized.sku) {
          if (seenBatchSkus.has(res.normalized.sku)) {
            issues.push({ field: 'sku', code: 'DUPLICATE_IN_FILE', severity: 'ERROR', messageTr: `Dosya içinde yinelenen Stok Kodu: ${res.normalized.sku}` });
          }
          seenBatchSkus.add(res.normalized.sku);
          knownSkus.add(res.normalized.sku);
        }

        // Check image reference validity (Section 6.4: filename alone is NOT an uploaded image!)
        if (res.normalized.primaryImageFileName && !uploadedImages.has(res.normalized.primaryImageFileName.toLowerCase())) {
          issues.push({ field: 'primaryImageFileName', code: 'IMAGE_FILE_NOT_UPLOADED', severity: 'WARNING', messageTr: `Görsel dosyası yüklenmedi (yalnızca referans): ${res.normalized.primaryImageFileName}` });
        }

        const dup = resolveDuplicateCandidates(res.normalized, existingProds, existingIds);
        if (dup.hasExactDuplicate && job.importPolicy === 'CREATE_ONLY') {
          issues.push({ field: 'sku', code: 'EXACT_DUPLICATE_CONFLICT', severity: 'ERROR', messageTr: `Mevcut kayıtla çakışma (${dup.exactMatches[0].matchType}); CREATE_ONLY modunda atlanmalı veya politika değiştirilmeli.` });
        }

        const hasErr = issues.some((i) => i.severity === 'ERROR');
        if (hasErr) errorCount++; else validCount++;
        if (issues.some((i) => i.severity === 'WARNING')) warningCount++;

        updRow.run(JSON.stringify(res.normalized), hasErr ? 'ERROR' : 'VALID', JSON.stringify(issues), JSON.stringify(dup), nowIso, r.id);
      }

      // Pass 2: Opening stock rows
      for (const r of job.rows) {
        const isOpening = r.sheetName === 'Açılış Stokları' || job.importType === 'OPENING_STOCK_ONLY';
        if (!isOpening) continue;
        const mapped = applyMap(r.rawValues, job.mapping.opening);
        const res = validateOpeningStockRow(mapped, { knownSkus, knownLocationCodes });
        const issues = [...res.errors.map((e) => ({ ...e, severity: 'ERROR' })), ...res.warnings.map((w) => ({ ...w, severity: 'WARNING' }))];
        const hasErr = issues.some((i) => i.severity === 'ERROR');
        if (hasErr) errorCount++; else validCount++;
        updRow.run(JSON.stringify(res.normalized), hasErr ? 'ERROR' : 'VALID', JSON.stringify(issues), null, nowIso, r.id);
      }
      this.appDb.exec('COMMIT');
    } catch (txErr) {
      this.appDb.exec('ROLLBACK');
      throw txErr;
    }

    const nextState = validCount > 0 ? 'READY' : 'FAILED';
    const summary = {
      ...job.summary,
      totalRows: job.rows.length,
      validRows: validCount,
      errorRows: errorCount,
      warningRows: warningCount,
      dryRunCompletedAt: nowIso
    };
    this.appDb.prepare(`UPDATE inv_import_jobs SET state = ?, summary_json = ?, updated_at = ? WHERE id = ?`).run(nextState, JSON.stringify(summary), nowIso, jobId);
    this._audit('ImportRowValidated', job.initiatorId, 'IMPORT_JOB', jobId, summary);
    return this.getImportJob(jobId);
  }

  /** Idempotent staged commit with partial-failure tracking & safe retry (Section 5.6) */
  commitImportJob(jobId, { skipInvalidRows = true, actorId = 'usr_admin' } = {}) {
    const job = this.getImportJob(jobId);
    if (!job) return null;
    if (job.state === 'MAPPING' || job.state === 'PARSED') {
      this.validateImportJob(jobId);
    }
    const fresh = this.getImportJob(jobId);
    const snap = this.store.getOperationalSnapshot();
    const catByCode = new Map(snap.categories.map((c) => [String(c.code).toUpperCase(), c.id]));
    const locByCode = new Map(snap.locations.map((l) => [String(l.code || l.locationCode || l.id).toUpperCase(), l.id]));
    const nowIso = new Date().toISOString();

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    let openingMovementsPosted = 0;

    const updRowCommit = this.appDb.prepare(`UPDATE inv_import_rows SET status = ?, commit_entity_id = ?, updated_at = ? WHERE id = ?`);

    // Stage 1: Commit Catalog Rows in 250-row atomic chunks (Section 5.6 chunked idempotent commit)
    const catalogRows = fresh.rows.filter((r) => !(r.sheetName === 'Açılış Stokları' || fresh.importType === 'OPENING_STOCK_ONLY'));
    const insProdFast = this.appDb.prepare(`
      INSERT INTO products (
        part_id, sku, name, description, category_id, unit_id, primary_barcode, manufacturer,
        minimum_stock_milli, reorder_point_milli, target_stock_milli, maximum_stock_milli,
        reference_cost_minor, currency_code, preferred_supplier_id, aggregate_version, is_archived, updated_at_ms,
        brand, model, variant, short_description, long_description, tags_json,
        purchase_unit_code, purchase_to_base_factor, sale_unit_code, sale_to_base_factor,
        lifecycle_status, provenance_source, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'TRY', NULL, 1, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BULK_IMPORT', ?)
    `);
    const insIdFast = this.appDb.prepare(`
      INSERT OR IGNORE INTO inv_product_identifiers (id, part_id, identifier_type, raw_value, normalized_value, issuer_source, is_primary, is_verified, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
    `);
    const insAttrFast = this.appDb.prepare(`
      INSERT INTO inv_product_attributes (id, part_id, attribute_key, value_text, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(part_id, attribute_key) DO UPDATE SET value_text = excluded.value_text, updated_at = excluded.updated_at
    `);
    const selExisting = this.appDb.prepare('SELECT part_id FROM products WHERE UPPER(sku) = ?');

    const CHUNK_SIZE = 250;
    for (let offset = 0; offset < catalogRows.length; offset += CHUNK_SIZE) {
      const chunk = catalogRows.slice(offset, offset + CHUNK_SIZE);
      this.appDb.exec('BEGIN IMMEDIATE');
      try {
        for (const r of chunk) {
          if (r.status === 'COMMITTED') { skippedCount++; continue; }
          if (r.status === 'ERROR') {
            if (skipInvalidRows) { skippedCount++; continue; }
            failedCount++; continue;
          }
          const norm = r.normalizedValues;
          const existing = selExisting.get(norm.sku);
          if (existing && (fresh.importPolicy === 'UPDATE_SELECTED_FIELDS' || fresh.importPolicy === 'UPSERT_EXACT_KEY')) {
            this.patchProduct(existing.part_id, {
              name: norm.name,
              brand: norm.brand,
              manufacturer: norm.manufacturer,
              model: norm.model,
              variant: norm.variant,
              shortDescription: norm.shortDescription,
              longDescription: norm.longDescription,
              minimumStockMilli: Math.round(norm.minimumStock * 1000),
              reorderPointMilli: Math.round(norm.reorderPoint * 1000),
              targetStockMilli: Math.round(norm.targetStock * 1000),
              notes: norm.notes
            }, actorId);
            updRowCommit.run('COMMITTED', existing.part_id, nowIso, r.id);
            updatedCount++;
          } else if (existing && fresh.importPolicy === 'CREATE_MISSING') {
            updRowCommit.run('SKIPPED', existing.part_id, nowIso, r.id);
            skippedCount++;
          } else if (!existing) {
            const partId = `part_imp_${norm.sku.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${r.rowNumber}`;
            const nowMs = Date.now();
            insProdFast.run(
              partId,
              norm.sku,
              norm.name,
              norm.shortDescription || norm.longDescription || '',
              catByCode.get(norm.categoryCode) || 'cat_mech',
              norm.baseUnitCode === 'RULO' ? 'uom_roll' : 'uom_piece',
              norm.barcode || null,
              norm.manufacturer || '',
              Math.round((norm.minimumStock || 0) * 1000),
              Math.round((norm.reorderPoint || 0) * 1000),
              Math.round((norm.targetStock || 0) * 1000),
              nowMs,
              norm.brand || '',
              norm.model || '',
              norm.variant || '',
              norm.shortDescription || '',
              norm.longDescription || '',
              JSON.stringify(norm.tags || []),
              norm.purchaseUnitCode || 'ADET',
              norm.purchaseToBaseFactor || 1,
              norm.saleUnitCode || 'ADET',
              norm.saleToBaseFactor || 1,
              norm.isActive ? 'ACTIVE' : 'ARCHIVED',
              norm.notes || ''
            );
            insIdFast.run(`pid_sku_${partId}`, partId, 'INTERNAL_SKU', norm.sku, norm.sku.toUpperCase(), 'SYSTEM', 1, nowIso);
            if (norm.barcode) {
              insIdFast.run(`pid_bc_${partId}`, partId, norm.barcodeType || 'CODE_128', norm.barcode, norm.barcode.toUpperCase(), 'USER', 0, nowIso);
            }
            const qr = buildInternalZaikoQrPayload({ entityId: partId });
            insIdFast.run(`pid_qr_${partId}`, partId, 'INTERNAL_QR', qr, qr.toUpperCase(), 'SYSTEM', 0, nowIso);
            for (const a of norm.attributes || []) {
              insAttrFast.run(`pa_${partId}_${a.key}`, partId, a.key, a.value, nowIso);
            }
            updRowCommit.run('COMMITTED', partId, nowIso, r.id);
            createdCount++;
          } else {
            updRowCommit.run('SKIPPED', existing.part_id, nowIso, r.id);
            skippedCount++;
          }
        }
        this.appDb.exec('COMMIT');
      } catch (chunkErr) {
        this.appDb.exec('ROLLBACK');
        throw chunkErr;
      }
    }

    // Stage 1b: Attach validated ZIP images matched by exact filename (Section 6.4 — never partial match!)
    const zipImgMap = this.stagedZipImages.get(jobId);
    let imagesLinkedCount = 0;
    if (zipImgMap && zipImgMap.size > 0) {
      const committedRows = this.appDb.prepare(`SELECT normalized_json, commit_entity_id FROM inv_import_rows WHERE job_id = ? AND status = 'COMMITTED' AND commit_entity_id IS NOT NULL`).all(jobId);
      for (const cr of committedRows) {
        const norm = cr.normalized_json ? JSON.parse(cr.normalized_json) : null;
        if (!norm || !norm.primaryImageFileName) continue;
        const match = zipImgMap.get(String(norm.primaryImageFileName).trim().toLowerCase());
        if (match) {
          this.uploadProductMedia(cr.commit_entity_id, {
            fileName: match.fileName,
            base64Data: match.buffer.toString('base64'),
            role: 'PRIMARY',
            uploadedBy: actorId
          });
          imagesLinkedCount++;
        }
      }
      this.stagedZipImages.delete(jobId);
    }

    // Stage 2: Commit Opening Stock Rows as EXPLICIT OPENING_BALANCE Movements (never direct balance overwrite!)
    for (const r of fresh.rows) {
      const isOpening = r.sheetName === 'Açılış Stokları' || fresh.importType === 'OPENING_STOCK_ONLY';
      if (!isOpening) continue;
      if (r.status === 'COMMITTED') { skippedCount++; continue; }
      if (r.status === 'ERROR') {
        if (skipInvalidRows) { skippedCount++; continue; }
        failedCount++; continue;
      }

      const norm = r.normalizedValues;
      const prod = this.appDb.prepare('SELECT part_id FROM products WHERE UPPER(sku) = ?').get(norm.sku);
      const locId = locByCode.get(norm.locationCode) || 'loc_main_wh';
      if (!prod) {
        updRowCommit.run('FAILED', null, nowIso, r.id);
        failedCount++;
        continue;
      }

      const syncRes = this.store.executeSyncCommand({
        idempotencyKey: `imp_open_${jobId}_${r.rowNumber}`,
        deviceId: 'srv_import_orchestrator',
        clientPlatform: 'BACKEND',
        actorId,
        aggregateType: 'product',
        aggregateId: prod.part_id,
        commandType: 'STOCK_RECEIPT',
        payload: {
          partId: prod.part_id,
          locationId: locId,
          quantityMilli: norm.quantityMilli,
          unitCostMinor: norm.unitCostMinor,
          reason: `[OPENING_BALANCE] ${norm.referenceNo} — ${norm.description}`
        }
      });

      if (syncRes.outcome === 'ACCEPTED') {
        updRowCommit.run('COMMITTED', syncRes.movementId || prod.part_id, nowIso, r.id);
        openingMovementsPosted++;
      } else {
        updRowCommit.run('FAILED', null, nowIso, r.id);
        failedCount++;
      }
    }

    const finalState = failedCount > 0 || fresh.rows.some((x) => x.status === 'ERROR')
      ? (createdCount + updatedCount + openingMovementsPosted > 0 ? 'COMPLETED_WITH_ERRORS' : 'FAILED')
      : 'COMPLETED';

    const summary = {
      ...fresh.summary,
      createdCount,
      updatedCount,
      skippedCount,
      failedCount,
      openingMovementsPosted,
      imagesLinkedCount,
      committedAt: nowIso
    };
    this.appDb.prepare(`UPDATE inv_import_jobs SET state = ?, summary_json = ?, updated_at = ? WHERE id = ?`).run(finalState, JSON.stringify(summary), nowIso, jobId);
    this._audit('ImportJobCompleted', actorId, 'IMPORT_JOB', jobId, summary);
    return this.getImportJob(jobId);
  }

  /** Section 6.4: Stage a ZIP archive of product images for exact-filename matching */
  attachImportImageZip(jobId, { zipBase64, actorId = 'usr_admin' }) {
    const job = this.getImportJob(jobId);
    if (!job) return { ok: false, httpStatus: 404, code: 'IMPORT_JOB_NOT_FOUND' };
    const buf = Buffer.from(String(zipBase64 || ''), 'base64');
    const extracted = extractImageArchiveSafe(buf);
    const map = new Map();
    const names = [...new Set([...(job.imageManifest || []), ...extracted.images.map((i) => i.fileName)])];
    for (const img of extracted.images) {
      map.set(img.fileName.toLowerCase(), img);
    }
    this.stagedZipImages.set(jobId, map);
    this.appDb.prepare(`UPDATE inv_import_jobs SET image_manifest_json = ?, updated_at = ? WHERE id = ?`)
      .run(JSON.stringify(names), new Date().toISOString(), jobId);
    this._audit('ImportImageArchiveAttached', actorId, 'IMPORT_JOB', jobId, {
      acceptedCount: extracted.images.length,
      rejectedCount: extracted.rejected.length,
      duplicates: extracted.duplicates
    });
    return {
      ok: true,
      httpStatus: 200,
      acceptedImages: extracted.images.map((i) => ({ fileName: i.fileName, mimeType: i.mimeType, byteSize: i.byteSize })),
      rejected: extracted.rejected,
      duplicates: extracted.duplicates
    };
  }

  cancelImportJob(jobId, actorId = 'usr_admin') {
    const job = this.getImportJob(jobId);
    if (!job) return { ok: false, httpStatus: 404, code: 'IMPORT_JOB_NOT_FOUND' };
    if (job.state === 'COMPLETED') {
      return { ok: false, httpStatus: 409, code: 'JOB_ALREADY_COMPLETED', messageTr: 'Tamamlanmış aktarım işi iptal edilemez.' };
    }
    const nowIso = new Date().toISOString();
    this.stagedZipImages.delete(jobId);
    this.appDb.prepare(`UPDATE inv_import_jobs SET state = 'CANCELLED', updated_at = ? WHERE id = ?`).run(nowIso, jobId);
    this._audit('ImportJobCancelled', actorId, 'IMPORT_JOB', jobId, {});
    return { ok: true, httpStatus: 200, job: this.getImportJob(jobId) };
  }

  exportImportErrorReportCsv(jobId) {
    const job = this.getImportJob(jobId);
    if (!job) return null;
    const lines = ['Sayfa;Satır;Durum;Alan;Hata Kodu;Açıklama'];
    for (const r of job.rows) {
      if (r.issues.length === 0) continue;
      for (const iss of r.issues) {
        lines.push(`${r.sheetName};${r.rowNumber};${iss.severity};${iss.field};${iss.code};"${String(iss.messageTr || '').replace(/"/g, '""')}"`);
      }
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  exportImportResultReportCsv(jobId) {
    const job = this.getImportJob(jobId);
    if (!job) return null;
    const lines = ['Sayfa;Satır;Durum;SKU;Kayıt Kimliği;Sorun Sayısı'];
    for (const r of job.rows) {
      const sku = r.normalizedValues?.sku || r.rawValues?.['Stok Kodu*'] || r.rawValues?.['SKU'] || '';
      lines.push(`${r.sheetName};${r.rowNumber};${r.status};${sku};${r.commitEntityId || ''};${(r.issues || []).length}`);
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  // ==================== WORKSTREAMS C & D: RICH PRODUCT, IDENTIFIERS, MEDIA & ATTRIBUTES ====================
  listAttributeDefinitions() {
    return this.appDb.prepare('SELECT * FROM inv_attribute_definitions ORDER BY label_tr').all().map((r) => ({
      key: r.key,
      labelTr: r.label_tr,
      dataType: r.data_type,
      unit: r.unit,
      allowedValues: JSON.parse(r.allowed_values_json || '[]'),
      categoryCode: r.category_code,
      required: Boolean(r.required),
      isSearchable: Boolean(r.is_searchable)
    }));
  }

  createRichProduct(draft, actorId = 'usr_admin', { skipDetail = false } = {}) {
    const attrDefs = this.listAttributeDefinitions();
    const validation = validateProductDraft(draft, { attributeDefinitions: attrDefs });
    if (!validation.valid) {
      return { ok: false, httpStatus: 422, errors: validation.errors, warnings: validation.warnings };
    }
    const norm = validation.normalized;
    const cat = draft.categoryId
      ? { id: draft.categoryId }
      : this.appDb.prepare('SELECT id FROM categories WHERE UPPER(code) = ?').get(norm.categoryCode);
    const partId = draft.partId || `part_${norm.sku.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString(36).slice(-4)}`;

    // Delegate canonical product creation to core sync engine (zero balance mutation!)
    const syncRes = this.store.executeSyncCommand({
      idempotencyKey: draft.idempotencyKey || `prod_create_${norm.sku}_${Date.now()}`,
      deviceId: draft.deviceId || 'srv_catalog',
      clientPlatform: draft.clientPlatform || 'WEB',
      actorId,
      aggregateType: 'product',
      aggregateId: partId,
      commandType: 'PRODUCT_CREATE',
      payload: {
        partId,
        sku: norm.sku,
        name: norm.name,
        description: norm.shortDescription || norm.longDescription,
        categoryId: cat?.id || 'cat_mech',
        unitId: norm.baseUnitCode === 'RULO' ? 'uom_roll' : 'uom_piece',
        primaryBarcode: norm.barcode || null,
        manufacturer: norm.manufacturer,
        minimumStockMilli: Math.round(norm.minimumStock * 1000),
        reorderPointMilli: Math.round(norm.reorderPoint * 1000),
        targetStockMilli: Math.round(norm.targetStock * 1000),
        referenceCostMinor: draft.referenceCostMinor || 0
      }
    });

    if (syncRes.outcome !== 'ACCEPTED') {
      return { ok: false, httpStatus: syncRes.httpStatus || 409, syncResult: syncRes };
    }

    const createdPartId = syncRes.partId || partId;
    const nowIso = new Date().toISOString();
    this.appDb.prepare(`
      UPDATE products SET
        brand = ?, model = ?, variant = ?, short_description = ?, long_description = ?,
        tags_json = ?, purchase_unit_code = ?, purchase_to_base_factor = ?,
        sale_unit_code = ?, sale_to_base_factor = ?, weight_grams = ?,
        dimensions_mm_json = ?, lifecycle_status = ?, provenance_source = ?, notes = ?
      WHERE part_id = ?
    `).run(
      norm.brand, norm.model, norm.variant, norm.shortDescription, norm.longDescription,
      JSON.stringify(norm.tags), norm.purchaseUnitCode, norm.purchaseToBaseFactor,
      norm.saleUnitCode, norm.saleToBaseFactor, draft.weightGrams || null,
      draft.dimensionsMm ? JSON.stringify(draft.dimensionsMm) : null,
      norm.isActive ? 'ACTIVE' : 'ARCHIVED', draft.provenanceSource || 'MANUAL', norm.notes, createdPartId
    );

    // Register scoped identifiers (SKU + optional barcode + Internal Opaque QR)
    this.addProductIdentifier(createdPartId, { identifierType: 'INTERNAL_SKU', rawValue: norm.sku, isPrimary: true, issuerSource: 'SYSTEM' });
    if (norm.barcode) {
      this.addProductIdentifier(createdPartId, { identifierType: norm.barcodeType || 'CODE_128', rawValue: norm.barcode, isPrimary: false, issuerSource: 'USER' });
    }
    const qrPayload = buildInternalZaikoQrPayload({ entityId: createdPartId });
    this.addProductIdentifier(createdPartId, { identifierType: 'INTERNAL_QR', rawValue: qrPayload, isPrimary: false, issuerSource: 'SYSTEM' });

    // Persist validated typed attributes
    const insAttr = this.appDb.prepare(`
      INSERT INTO inv_product_attributes (id, part_id, attribute_key, value_text, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(part_id, attribute_key) DO UPDATE SET value_text = excluded.value_text, updated_at = excluded.updated_at
    `);
    for (const a of norm.attributes) {
      insAttr.run(`pa_${createdPartId}_${a.key}`, createdPartId, a.key, a.value, nowIso);
    }

    this._audit('ProductCreated', actorId, 'PRODUCT', createdPartId, { sku: norm.sku, provenance: draft.provenanceSource || 'MANUAL' });
    return { ok: true, httpStatus: 201, partId: createdPartId, product: skipDetail ? null : this.getRichProductDetail(createdPartId), qrPayload };
  }

  patchProduct(partId, updates, actorId = 'usr_admin') {
    const existing = this.appDb.prepare('SELECT * FROM products WHERE part_id = ?').get(partId);
    if (!existing) return { ok: false, httpStatus: 404, code: 'PRODUCT_NOT_FOUND' };
    this.appDb.prepare(`
      UPDATE products SET
        name = COALESCE(?, name),
        brand = COALESCE(?, brand),
        manufacturer = COALESCE(?, manufacturer),
        model = COALESCE(?, model),
        variant = COALESCE(?, variant),
        short_description = COALESCE(?, short_description),
        long_description = COALESCE(?, long_description),
        minimum_stock_milli = COALESCE(?, minimum_stock_milli),
        reorder_point_milli = COALESCE(?, reorder_point_milli),
        target_stock_milli = COALESCE(?, target_stock_milli),
        lifecycle_status = COALESCE(?, lifecycle_status),
        notes = COALESCE(?, notes),
        tags_json = COALESCE(?, tags_json)
      WHERE part_id = ?
    `).run(
      updates.name ?? null,
      updates.brand ?? null,
      updates.manufacturer ?? null,
      updates.model ?? null,
      updates.variant ?? null,
      updates.shortDescription ?? null,
      updates.longDescription ?? null,
      updates.minimumStockMilli ?? null,
      updates.reorderPointMilli ?? null,
      updates.targetStockMilli ?? null,
      updates.lifecycleStatus ?? null,
      updates.notes ?? null,
      updates.tags ? JSON.stringify(updates.tags) : null,
      partId
    );
    this._audit('ProductUpdated', actorId, 'PRODUCT', partId, updates);
    return { ok: true, httpStatus: 200, product: this.getRichProductDetail(partId) };
  }

  getRichProductDetail(partId) {
    const row = this.appDb.prepare('SELECT * FROM products WHERE part_id = ?').get(partId);
    if (!row) return null;
    const snap = this.store.getOperationalSnapshot();
    const live = snap.products.find((p) => p.partId === partId);
    const identifiers = this.appDb.prepare('SELECT * FROM inv_product_identifiers WHERE part_id = ? AND status = \'ACTIVE\'').all(partId);
    const media = this.appDb.prepare('SELECT * FROM inv_product_media WHERE owner_entity_id = ? ORDER BY display_order ASC, created_at ASC').all(partId);
    const attributes = this.appDb.prepare(`
      SELECT a.attribute_key, a.value_text, d.label_tr, d.data_type, d.unit
      FROM inv_product_attributes a
      LEFT JOIN inv_attribute_definitions d ON d.key = a.attribute_key
      WHERE a.part_id = ?
    `).all(partId);
    const qrRec = identifiers.find((i) => i.identifier_type === 'INTERNAL_QR');
    const qrPayload = qrRec?.raw_value || buildInternalZaikoQrPayload({ entityId: partId });

    // Calculate completeness % and missing critical fields across key rich fields (Section 7.2)
    const missingCriticalFields = [];
    if (!row.sku) missingCriticalFields.push('SKU');
    if (!row.name) missingCriticalFields.push('Ürün Adı');
    if (!row.brand) missingCriticalFields.push('Marka');
    if (!row.manufacturer) missingCriticalFields.push('Üretici');
    if (!row.short_description) missingCriticalFields.push('Kısa Açıklama');
    if (!row.primary_barcode) missingCriticalFields.push('Birincil Barkod');
    if (media.length === 0) missingCriticalFields.push('Ürün Görseli');
    if ((row.minimum_stock_milli || 0) <= 0) missingCriticalFields.push('Minimum Stok Eşiği');
    const completenessPct = Math.round(((8 - missingCriticalFields.length) / 8) * 100);

    const auditEvents = this.appDb.prepare(`
      SELECT audit_id, actor_id, action_type, outcome, detail_tr, created_at_ms
      FROM audit_events
      WHERE entity_uri LIKE ?
      ORDER BY created_at_ms DESC LIMIT 20
    `).all(`%/${partId}`);

    return {
      partId: row.part_id,
      sku: row.sku,
      name: row.name,
      categoryId: row.category_id,
      brand: row.brand,
      manufacturer: row.manufacturer,
      model: row.model,
      variant: row.variant,
      shortDescription: row.short_description,
      longDescription: row.long_description,
      tags: JSON.parse(row.tags_json || '[]'),
      purchaseUnitCode: row.purchase_unit_code,
      purchaseToBaseFactor: row.purchase_to_base_factor,
      saleUnitCode: row.sale_unit_code,
      saleToBaseFactor: row.sale_to_base_factor,
      minimumStockMilli: row.minimum_stock_milli,
      reorderPointMilli: row.reorder_point_milli,
      targetStockMilli: row.target_stock_milli,
      weightGrams: row.weight_grams,
      dimensionsMm: row.dimensions_mm_json ? JSON.parse(row.dimensions_mm_json) : null,
      lifecycleStatus: row.lifecycle_status,
      provenanceSource: row.provenance_source,
      notes: row.notes,
      completenessPct,
      missingCriticalFields,
      auditEvents,
      liveInventory: live ? { availableMilli: live.availableMilli, physicalMilli: live.physicalMilli, reservedMilli: live.reservedMilli, status: live.status } : null,
      identifiers,
      media,
      attributes,
      internalQrPayload: qrPayload,
      qrSvg: generateValidatedQrSvg(qrPayload, 140),
      barcodeSvg: row.primary_barcode ? generateValidatedBarcodeSvg(row.primary_barcode) : null
    };
  }

  /** Section 3.2: Multi-identifier registration with scoped uniqueness (INTERNAL_SKU per tenant; SUPPLIER_CODE per supplier) */
  addProductIdentifier(partId, { identifierType, rawValue, supplierId = null, isPrimary = false, issuerSource = 'MANUAL' }) {
    const norm = String(rawValue || '').trim().toUpperCase();
    const existingSamePart = this.appDb.prepare(`
      SELECT id FROM inv_product_identifiers WHERE part_id = ? AND identifier_type = ? AND normalized_value = ? AND COALESCE(supplier_id, '') = COALESCE(?, '') AND status = 'ACTIVE'
    `).get(partId, identifierType, norm, supplierId);
    if (existingSamePart) return { ok: true, httpStatus: 200, id: existingSamePart.id, deduplicated: true };

    // Scoped uniqueness guard against OTHER products
    if (identifierType === 'SUPPLIER_CODE') {
      const collision = this.appDb.prepare(`
        SELECT part_id FROM inv_product_identifiers
        WHERE part_id != ? AND identifier_type = 'SUPPLIER_CODE' AND normalized_value = ? AND COALESCE(supplier_id, '') = COALESCE(?, '') AND status = 'ACTIVE'
      `).get(partId, norm, supplierId);
      if (collision) {
        return {
          ok: false,
          httpStatus: 409,
          code: 'IDENTIFIER_SCOPE_CONFLICT',
          conflictingPartId: collision.part_id,
          messageTr: `Bu tedarikçi ürün kodu (${rawValue}) aynı tedarikçi kapsamında başka bir ürüne atanmış.`
        };
      }
    } else if (identifierType === 'INTERNAL_SKU' || identifierType === 'EAN_13' || identifierType === 'GTIN_14') {
      const collision = this.appDb.prepare(`
        SELECT part_id FROM inv_product_identifiers
        WHERE part_id != ? AND identifier_type = ? AND normalized_value = ? AND status = 'ACTIVE'
      `).get(partId, identifierType, norm);
      if (collision) {
        return {
          ok: false,
          httpStatus: 409,
          code: 'IDENTIFIER_SCOPE_CONFLICT',
          conflictingPartId: collision.part_id,
          messageTr: `${identifierType} tanımlayıcısı (${rawValue}) başka bir üründe kullanılıyor.`
        };
      }
    }

    const id = `pid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.appDb.prepare(`
      INSERT INTO inv_product_identifiers (id, part_id, identifier_type, raw_value, normalized_value, supplier_id, issuer_source, is_primary, is_verified, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
    `).run(id, partId, identifierType, rawValue, norm, supplierId, issuerSource, isPrimary ? 1 : 0, new Date().toISOString());
    this._audit('ProductIdentifierAdded', 'usr_admin', 'PRODUCT', partId, { identifierType, rawValue, supplierId });
    return { ok: true, httpStatus: 201, id, deduplicated: false, identifierType, rawValue, supplierId };
  }

  uploadProductMedia(partId, { fileName, base64Data, role = 'GALLERY', altText = '', uploadedBy = 'usr_admin' }) {
    const buf = Buffer.from(String(base64Data || ''), 'base64');
    if (buf.length === 0 || buf.length > 10 * 1024 * 1024) {
      return { ok: false, httpStatus: 400, code: 'INVALID_MEDIA_SIZE', messageTr: 'Medya boyutu 1 bayt – 10 MB aralığında olmalıdır.' };
    }
    const verifiedMime = detectVerifiedMime(buf);
    if (!verifiedMime) {
      return { ok: false, httpStatus: 415, code: 'INVALID_MEDIA_SIGNATURE', messageTr: 'Dosya imzası doğrulanamadı (yalnızca PNG, JPEG, WEBP, PDF kabul edilir).' };
    }
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const safeName = path.basename(String(fileName || 'asset.png')).replace(/[^a-zA-Z0-9._-]/g, '_');
    const id = `med_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const storageKey = `${partId}_${id}_${safeName}`;
    fs.writeFileSync(path.join(this.mediaRoot, storageKey), buf);

    const existingCount = this.appDb.prepare('SELECT COUNT(*) AS c FROM inv_product_media WHERE owner_entity_id = ?').get(partId).c;
    this.appDb.prepare(`
      INSERT INTO inv_product_media (id, owner_entity_type, owner_entity_id, role, storage_key, file_name, mime_type, byte_size, sha256_hash, alt_text, display_order, processing_status, uploaded_by, created_at)
      VALUES (?, 'PRODUCT', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'READY', ?, ?)
    `).run(id, partId, role, storageKey, safeName, verifiedMime, buf.length, sha256, altText, existingCount, uploadedBy, new Date().toISOString());
    this._audit('ProductMediaAttached', uploadedBy, 'PRODUCT', partId, { mediaId: id, role, sha256, verifiedMime });
    return { ok: true, httpStatus: 201, media: { id, fileName: safeName, mimeType: verifiedMime, byteSize: buf.length, sha256, role } };
  }

  /** Section 7.4 / Phase 2 Gate: Retrieve, set primary/reorder, and archive/delete media assets */
  getProductMediaFile(partId, mediaId) {
    const rec = this.appDb.prepare('SELECT * FROM inv_product_media WHERE id = ? AND owner_entity_id = ?').get(mediaId, partId);
    if (!rec) return null;
    const fullPath = path.join(this.mediaRoot, path.basename(rec.storage_key));
    if (!fs.existsSync(fullPath)) return null;
    return { record: rec, buffer: fs.readFileSync(fullPath), mimeType: rec.mime_type, fileName: rec.file_name };
  }

  updateProductMedia(partId, mediaId, { role, displayOrder, altText, actorId = 'usr_admin' }) {
    const rec = this.appDb.prepare('SELECT * FROM inv_product_media WHERE id = ? AND owner_entity_id = ?').get(mediaId, partId);
    if (!rec) return { ok: false, httpStatus: 404, code: 'MEDIA_NOT_FOUND' };
    if (role === 'PRIMARY') {
      this.appDb.prepare(`UPDATE inv_product_media SET role = 'GALLERY' WHERE owner_entity_id = ? AND role = 'PRIMARY'`).run(partId);
    }
    this.appDb.prepare(`
      UPDATE inv_product_media SET
        role = COALESCE(?, role),
        display_order = COALESCE(?, display_order),
        alt_text = COALESCE(?, alt_text)
      WHERE id = ? AND owner_entity_id = ?
    `).run(role ?? null, displayOrder ?? null, altText ?? null, mediaId, partId);
    this._audit('ProductMediaUpdated', actorId, 'PRODUCT', partId, { mediaId, role, displayOrder });
    return { ok: true, httpStatus: 200, media: this.appDb.prepare('SELECT * FROM inv_product_media WHERE id = ?').get(mediaId) };
  }

  deleteProductMedia(partId, mediaId, actorId = 'usr_admin') {
    const rec = this.appDb.prepare('SELECT * FROM inv_product_media WHERE id = ? AND owner_entity_id = ?').get(mediaId, partId);
    if (!rec) return { ok: false, httpStatus: 404, code: 'MEDIA_NOT_FOUND' };
    this.appDb.prepare('DELETE FROM inv_product_media WHERE id = ? AND owner_entity_id = ?').run(mediaId, partId);
    const fullPath = path.join(this.mediaRoot, path.basename(rec.storage_key));
    try { if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath); } catch {}
    this._audit('ProductMediaDeleted', actorId, 'PRODUCT', partId, { mediaId, fileName: rec.file_name });
    return { ok: true, httpStatus: 200, deleted: true, mediaId };
  }

  // ==================== WORKSTREAM E: SAVED VIEWS, NL SEARCH & BULK METADATA ====================
  listSavedViews() {
    return this.appDb.prepare('SELECT * FROM inv_stock_saved_views ORDER BY created_at DESC').all().map((v) => ({
      id: v.id,
      ownerUserId: v.owner_user_id,
      scope: v.scope,
      nameTr: v.name_tr,
      filters: JSON.parse(v.filters_json || '{}'),
      sort: JSON.parse(v.sort_json || '[]'),
      columns: JSON.parse(v.columns_json || '[]'),
      updatedAt: v.updated_at
    }));
  }

  saveStockView({ id, ownerUserId = 'usr_admin', scope = 'PERSONAL', nameTr, filters = {}, sort = [], columns = [] }) {
    const viewId = id || `view_${Date.now()}`;
    const nowIso = new Date().toISOString();
    this.appDb.prepare(`
      INSERT INTO inv_stock_saved_views (id, owner_user_id, scope, name_tr, filters_json, sort_json, columns_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name_tr = excluded.name_tr, filters_json = excluded.filters_json, sort_json = excluded.sort_json, columns_json = excluded.columns_json, updated_at = excluded.updated_at
    `).run(viewId, ownerUserId, scope, nameTr || 'Özel Görünüm', JSON.stringify(filters), JSON.stringify(sort), JSON.stringify(columns), nowIso, nowIso);
    return { id: viewId, nameTr, scope, filters, sort, columns };
  }

  deleteSavedView(viewId) {
    this.appDb.prepare('DELETE FROM inv_stock_saved_views WHERE id = ?').run(viewId);
    return { deleted: true, id: viewId };
  }

  /** Safe audited bulk metadata update (NEVER touches stock_balances or quantities!) */
  applyBulkMetadataUpdate({ partIds = [], categoryId, lifecycleStatus, addTag, actorId = 'usr_admin' }) {
    if (!Array.isArray(partIds) || partIds.length === 0) return { updatedCount: 0 };
    let updated = 0;
    for (const partId of partIds) {
      const row = this.appDb.prepare('SELECT tags_json FROM products WHERE part_id = ?').get(partId);
      if (!row) continue;
      const tags = JSON.parse(row.tags_json || '[]');
      if (addTag && !tags.includes(addTag)) tags.push(addTag);
      this.appDb.prepare(`
        UPDATE products SET
          category_id = COALESCE(?, category_id),
          lifecycle_status = COALESCE(?, lifecycle_status),
          tags_json = ?
        WHERE part_id = ?
      `).run(categoryId || null, lifecycleStatus || null, JSON.stringify(tags), partId);
      updated++;
    }
    this._audit('ProductBulkMetadataUpdated', actorId, 'PRODUCT_BATCH', `${updated}_items`, { partIds, categoryId, lifecycleStatus, addTag });
    return { updatedCount: updated };
  }

  queryStockItemsWithNl({ q = '', statusFilter, categoryCode }) {
    const nl = q ? translateNaturalLanguageStockQuery(q) : null;
    const snap = this.store.getOperationalSnapshot();
    const effectiveStatus = statusFilter || nl?.filters?.statusFilter || null;
    const effectiveCat = categoryCode || nl?.filters?.categoryCode || null;
    const catMap = new Map(snap.categories.map((c) => [c.id, String(c.code).toUpperCase()]));

    const items = snap.products.filter((p) => {
      if (effectiveStatus && p.status !== effectiveStatus) return false;
      if (effectiveCat && catMap.get(p.categoryId) !== effectiveCat) return false;
      if (q && !nl?.filters?.statusFilter && !nl?.filters?.categoryCode) {
        const hay = `${p.sku} ${p.name} ${p.primaryBarcode || ''} ${p.manufacturer || ''}`.toLocaleLowerCase('tr-TR');
        return hay.includes(q.toLocaleLowerCase('tr-TR'));
      }
      return true;
    });
    return { items, nlTranslation: nl, totalCount: items.length };
  }

  /** Workstream E (Section 9.3): Export filtered stock list to UTF-8 BOM CSV */
  exportStockListCsv({ q = '', statusFilter, categoryCode } = {}) {
    const { items } = this.queryStockItemsWithNl({ q, statusFilter, categoryCode });
    const lines = ['SKU;Ürün Adı;Kategori;Kullanılabilir;Fiziki;Rezerve;Birim;Durum;Birim Maliyet (TRY);Toplam Değer (TRY)'];
    for (const p of items) {
      const avail = ((p.availableMilli || 0) / 1000).toFixed(2).replace('.', ',');
      const phys = ((p.physicalMilli || 0) / 1000).toFixed(2).replace('.', ',');
      const resv = ((p.reservedMilli || 0) / 1000).toFixed(2).replace('.', ',');
      const unitC = ((p.referenceUnitCostMinor || 0) / 100).toFixed(2).replace('.', ',');
      const totV = ((p.totalValueMinor || 0) / 100).toFixed(2).replace('.', ',');
      lines.push(`${p.sku};"${String(p.name || '').replace(/"/g, '""')}";${p.categoryName || ''};${avail};${phys};${resv};${p.unitSymbol || 'ADET'};${p.status};${unitC};${totV}`);
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  /** Workstream E (Section 9.5): Evidence-backed deterministic + AI inventory insights with explicit timestamp & provenance */
  getInventoryAiInsights() {
    const snap = this.store.getOperationalSnapshot();
    const generatedAt = new Date().toISOString();
    const criticalItems = snap.products.filter((p) => p.status === 'CRITICAL' || p.status === 'OUT_OF_STOCK');
    const lowItems = snap.products.filter((p) => p.status === 'LOW');
    const insights = [];

    if (criticalItems.length > 0) {
      insights.push({
        id: 'ins_critical_replenish',
        severity: 'CRITICAL',
        titleTr: `${criticalItems.length} üründe kritik veya tükenmiş stok seviyesi`,
        summaryTr: `Öncelikli ikmal adayları: ${criticalItems.slice(0, 3).map((p) => `${p.sku} (${(p.availableMilli / 1000).toFixed(0)} ${p.unitSymbol})`).join(', ')}.`,
        isDeterministicRule: true,
        sourceType: 'DETERMINISTIC_THRESHOLD_RULE',
        evidenceUris: criticalItems.slice(0, 5).map((p) => p.globalUri || `zaiko://product/${p.partId}`),
        dataTimestamp: generatedAt,
        suggestedFilter: { statusFilter: 'CRITICAL' }
      });
    }
    if (lowItems.length > 0) {
      insights.push({
        id: 'ins_low_reorder',
        severity: 'WARNING',
        titleTr: `${lowItems.length} ürün yeniden sipariş noktasına yaklaştı`,
        summaryTr: 'Sipariş tedarik süreleri dikkate alınarak taslak satın alma talebi oluşturulması önerilir.',
        isDeterministicRule: false,
        sourceType: 'AI_REPLENISHMENT_HYPOTHESIS',
        evidenceUris: lowItems.slice(0, 5).map((p) => p.globalUri || `zaiko://product/${p.partId}`),
        dataTimestamp: generatedAt,
        suggestedFilter: { statusFilter: 'LOW' }
      });
    }
    return { generatedAt, totalAnalyzedProducts: snap.products.length, insights };
  }

  // ==================== WORKSTREAM F: UNIFIED MULTI-LINE MOVEMENT WIZARD & OCR ====================
  createOcrJob({ fileName, rawText, fileBase64, createdBy = 'usr_operator' }) {
    const buf = fileBase64 ? Buffer.from(fileBase64, 'base64') : Buffer.from(String(rawText || ''), 'utf8');
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const snap = this.store.getOperationalSnapshot();
    const barcodes = this.appDb.prepare('SELECT * FROM inv_product_identifiers WHERE status = \'ACTIVE\'').all().map((b) => ({
      stockItemId: b.part_id,
      rawValue: b.raw_value,
      normalizedValue: b.normalized_value,
      identifierType: b.identifier_type
    }));

    const jobId = `ocr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    // Section 10.4 Step 2: Preserve original document binary on controlled storage with SHA-256 checksum
    const safeFileName = path.basename(String(fileName || 'belge.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_');
    const originalStorageKey = `${jobId}_${sha256.slice(0, 12)}_${safeFileName}`;
    fs.writeFileSync(path.join(this.ocrDocsRoot, originalStorageKey), buf);

    const extracted = extractOcrDocumentCandidates({
      rawText: rawText || buf.toString('utf8'),
      fileName: safeFileName,
      fileSha256: sha256,
      products: snap.products,
      barcodes
    });

    const nowIso = new Date().toISOString();
    this.aiDb.prepare(`
      INSERT INTO ai_document_ocr_jobs (id, file_name, file_sha256, document_type_candidate, reference_no_candidate, document_date_candidate, prompt_injection_detected, prompt_injection_flags_json, lines_json, status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'READY_FOR_REVIEW', ?, ?)
    `).run(
      jobId,
      extracted.file_name,
      sha256,
      extracted.document_type_candidate,
      extracted.reference_no_candidate,
      extracted.document_date_candidate,
      extracted.prompt_injection_detected ? 1 : 0,
      JSON.stringify(extracted.prompt_injection_flags),
      JSON.stringify(extracted.lines),
      createdBy,
      nowIso
    );
    this._audit('DocumentOcrCompleted', createdBy, 'OCR_JOB', jobId, { fileName: safeFileName, sha256, originalStorageKey, lineCount: extracted.lines.length, promptInjectionDetected: extracted.prompt_injection_detected });
    return { jobId, originalStorageKey, ...extracted };
  }

  getOcrJob(jobId) {
    const row = this.aiDb.prepare('SELECT * FROM ai_document_ocr_jobs WHERE id = ?').get(jobId);
    if (!row) return null;
    return {
      jobId: row.id,
      fileName: row.file_name,
      fileSha256: row.file_sha256,
      documentTypeCandidate: row.document_type_candidate,
      referenceNoCandidate: row.reference_no_candidate,
      documentDateCandidate: row.document_date_candidate,
      promptInjectionDetected: Boolean(row.prompt_injection_detected),
      promptInjectionFlags: JSON.parse(row.prompt_injection_flags_json || '[]'),
      lines: JSON.parse(row.lines_json || '[]'),
      status: row.status,
      autoPosted: false,
      createdAt: row.created_at
    };
  }

  createMovementDraft({ movementType = 'STOCK_RECEIPT', effectiveAt, sourceLocationId, destinationLocationId, referenceNo = '', reason = '', sourceDocumentId = null, lines = [], createdBy = 'usr_operator', requireApproval = false }) {
    const id = `mdr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const initialStatus = requireApproval ? 'PENDING_APPROVAL' : 'DRAFT';
    this.appDb.prepare(`
      INSERT INTO inv_movement_drafts (id, movement_type, effective_at, source_location_id, destination_location_id, reference_no, reason, source_document_id, lines_json, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, movementType, effectiveAt || nowIso, sourceLocationId || null, destinationLocationId || 'loc_main_wh', referenceNo, reason, sourceDocumentId, JSON.stringify(lines), initialStatus, createdBy, nowIso, nowIso);
    return this.getMovementDraft(id);
  }

  getMovementDraft(id) {
    const r = this.appDb.prepare('SELECT * FROM inv_movement_drafts WHERE id = ?').get(id);
    if (!r) return null;
    return {
      id: r.id,
      movementType: r.movement_type,
      effectiveAt: r.effective_at,
      sourceLocationId: r.source_location_id,
      destinationLocationId: r.destination_location_id,
      referenceNo: r.reference_no,
      reason: r.reason,
      sourceDocumentId: r.source_document_id,
      lines: JSON.parse(r.lines_json || '[]'),
      status: r.status,
      approvedBy: r.approved_by || null,
      postedMovementIds: JSON.parse(r.posted_movement_ids_json || '[]'),
      createdBy: r.created_by,
      createdAt: r.created_at
    };
  }

  /** Workstream F Step 10 & Section 13: Explicit Approval Gate with Separation of Duties */
  approveMovementDraft(draftId, { approverId = 'usr_manager', approverRole = 'Manager' } = {}) {
    const perm = this.checkPermission(approverRole, 'inventory.stock.movement.approve');
    if (!perm.ok) return perm;
    const draft = this.getMovementDraft(draftId);
    if (!draft) return { ok: false, httpStatus: 404, code: 'DRAFT_NOT_FOUND' };
    if (draft.createdBy === approverId && approverRole !== 'Owner') {
      return {
        ok: false,
        httpStatus: 403,
        code: 'SEPARATION_OF_DUTIES_VIOLATION',
        messageTr: 'Görev ayrılığı kuralı: Taslağı oluşturan kullanıcı kendi hareketini onaylayamaz.'
      };
    }
    const nowIso = new Date().toISOString();
    this.appDb.prepare(`UPDATE inv_movement_drafts SET approved_by = ?, status = 'APPROVED', updated_at = ? WHERE id = ?`).run(approverId, nowIso, draftId);
    this._audit('StockMovementDraftApproved', approverId, 'MOVEMENT_DRAFT', draftId, { approverRole });
    return { ok: true, httpStatus: 200, draft: this.getMovementDraft(draftId) };
  }

  validateMovementDraft(draftId) {
    const draft = this.getMovementDraft(draftId);
    if (!draft) return { ok: false, httpStatus: 404 };
    const snap = this.store.getOperationalSnapshot();
    const prodMap = new Map(snap.products.map((p) => [p.partId, p]));
    const errors = [];

    if (!Array.isArray(draft.lines) || draft.lines.length === 0) {
      errors.push({ lineIndex: -1, code: 'EMPTY_LINES', messageTr: 'En az bir stok hareket satırı eklenmelidir.' });
    }
    draft.lines.forEach((line, idx) => {
      const p = prodMap.get(line.partId);
      if (!p) errors.push({ lineIndex: idx, code: 'UNKNOWN_PRODUCT', messageTr: `Satır ${idx + 1}: Geçersiz ürün kimliği.` });
      const factor = Number(line.unitFactorToBase || 1);
      if (factor <= 0) errors.push({ lineIndex: idx, code: 'INVALID_UNIT_FACTOR', messageTr: `Satır ${idx + 1}: Birim dönüşüm çarpanı geçersiz.` });
      const qtyMilli = Math.round(Number(line.quantity || 0) * factor * 1000);
      if (qtyMilli <= 0) errors.push({ lineIndex: idx, code: 'NON_POSITIVE_QTY', messageTr: `Satır ${idx + 1}: Miktar 0'dan büyük olmalıdır.` });
      if ((draft.movementType === 'STOCK_ISSUE' || draft.movementType === 'STOCK_TRANSFER') && p && qtyMilli > p.availableMilli) {
        errors.push({ lineIndex: idx, code: 'STOCK_INSUFFICIENT', messageTr: `Satır ${idx + 1} (${p.sku}): Yetersiz kullanılabilir stok.` });
      }
    });
    if (draft.movementType === 'STOCK_TRANSFER' && (!draft.sourceLocationId || !draft.destinationLocationId || draft.sourceLocationId === draft.destinationLocationId)) {
      errors.push({ lineIndex: -1, code: 'INVALID_TRANSFER_LOCATIONS', messageTr: 'Transfer için farklı kaynak ve hedef lokasyon seçilmelidir.' });
    }

    const valid = errors.length === 0;
    const preserveStatus = draft.status === 'PENDING_APPROVAL' || draft.status === 'APPROVED';
    const nextStatus = preserveStatus ? draft.status : (valid ? 'VALIDATED' : 'DRAFT');
    this.appDb.prepare('UPDATE inv_movement_drafts SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, new Date().toISOString(), draftId);
    return { ok: valid, httpStatus: valid ? 200 : 422, errors, draft: this.getMovementDraft(draftId) };
  }

  commitMovementDraft(draftId, { idempotencyKey, actorId = 'usr_operator' } = {}) {
    const draft = this.getMovementDraft(draftId);
    if (!draft) return { ok: false, httpStatus: 404, code: 'DRAFT_NOT_FOUND' };
    if (draft.status === 'POSTED') {
      return { ok: true, httpStatus: 200, idempotentReplay: true, draft };
    }
    if (draft.status === 'PENDING_APPROVAL' && !draft.approvedBy) {
      return {
        ok: false,
        httpStatus: 403,
        code: 'APPROVAL_REQUIRED',
        messageTr: 'Bu hareket taslağı kesinleştirilmeden önce yetkili onayı (Manager/Admin/Owner) gerektirir.'
      };
    }
    const val = this.validateMovementDraft(draftId);
    if (!val.ok) return val;

    const postedIds = [];
    const baseKey = idempotencyKey || `mdr_commit_${draftId}`;
    const cmdTypeMap = {
      STOCK_RECEIPT: 'STOCK_RECEIPT',
      OPENING_BALANCE: 'STOCK_RECEIPT',
      STOCK_RETURN: 'STOCK_RECEIPT',
      STOCK_ADJUSTMENT: 'STOCK_RECEIPT',
      STOCKTAKE_RECONCILIATION: 'STOCK_RECEIPT',
      STOCK_ISSUE: 'STOCK_ISSUE',
      STOCK_TRANSFER: 'STOCK_TRANSFER'
    };

    for (let i = 0; i < draft.lines.length; i++) {
      const line = draft.lines[i];
      const factor = Number(line.unitFactorToBase || 1);
      const qtyMilli = Math.round(Number(line.quantity) * factor * 1000);
      const commandType = cmdTypeMap[draft.movementType] || 'STOCK_RECEIPT';
      const syncRes = this.store.executeSyncCommand({
        idempotencyKey: `${baseKey}:line_${i}`,
        deviceId: 'srv_movement_wizard',
        clientPlatform: 'BACKEND',
        actorId,
        aggregateType: 'product',
        aggregateId: line.partId,
        commandType,
        payload: {
          partId: line.partId,
          locationId: commandType === 'STOCK_ISSUE' ? (draft.sourceLocationId || 'loc_main_wh') : (draft.destinationLocationId || 'loc_main_wh'),
          sourceLocationId: draft.sourceLocationId || 'loc_main_wh',
          destinationLocationId: draft.destinationLocationId || 'loc_a1',
          quantityMilli: qtyMilli,
          unitCostMinor: line.unitCostMajor ? Math.round(Number(line.unitCostMajor) * 100) : null,
          reason: `[${draft.movementType}] ${draft.referenceNo ? draft.referenceNo + ' — ' : ''}${draft.reason || 'Birleşik hareket sihirbazı'}`
        }
      });
      if (syncRes.outcome !== 'ACCEPTED') {
        return { ok: false, httpStatus: syncRes.httpStatus || 409, failedLineIndex: i, syncResult: syncRes };
      }
      postedIds.push(syncRes.movementId || `${baseKey}:line_${i}`);
    }

    const nowIso = new Date().toISOString();
    this.appDb.prepare(`UPDATE inv_movement_drafts SET status = 'POSTED', idempotency_key = ?, posted_movement_ids_json = ?, updated_at = ? WHERE id = ?`)
      .run(baseKey, JSON.stringify(postedIds), nowIso, draftId);
    this._audit('StockMovementPosted', actorId, 'MOVEMENT_DRAFT', draftId, { movementType: draft.movementType, lineCount: postedIds.length, postedMovementIds: postedIds });
    this._audit('StockBalanceProjectionUpdated', actorId, 'MOVEMENT_DRAFT', draftId, { postedMovementIds: postedIds });
    return { ok: true, httpStatus: 200, idempotentReplay: false, postedMovementIds: postedIds, draft: this.getMovementDraft(draftId) };
  }

  /** Core Data-Integrity Rule #5 & Phase 7 Gate: Immutable corrective reversal movement (NEVER deletes or mutates history!) */
  reverseStockMovement(movementId, { reason = 'Ters kayıt / düzeltme', actorId = 'usr_admin', idempotencyKey } = {}) {
    const orig = this.appDb.prepare('SELECT * FROM stock_movements WHERE id = ?').get(movementId);
    if (!orig) return { ok: false, httpStatus: 404, code: 'MOVEMENT_NOT_FOUND', messageTr: 'Ters kayıt yapılacak hareket bulunamadı.' };

    const isInbound = ['RECEIPT', 'STOCK_RECEIPT', 'STOCK_RECEIVED', 'OPENING_BALANCE'].includes(orig.movement_type);
    const isOutbound = ['ISSUE', 'STOCK_ISSUE', 'STOCK_ISSUED'].includes(orig.movement_type);
    const reverseCmd = isInbound ? 'STOCK_ISSUE' : isOutbound ? 'STOCK_RECEIPT' : 'STOCK_TRANSFER';
    const locId = orig.destination_location_id || orig.source_location_id || 'loc_main_wh';

    const syncRes = this.store.executeSyncCommand({
      idempotencyKey: idempotencyKey || `rev_${movementId}`,
      deviceId: 'srv_movement_reversal',
      clientPlatform: 'BACKEND',
      actorId,
      aggregateType: 'product',
      aggregateId: orig.part_id,
      commandType: reverseCmd,
      payload: {
        partId: orig.part_id,
        locationId: locId,
        sourceLocationId: orig.destination_location_id || locId,
        destinationLocationId: orig.source_location_id || locId,
        quantityMilli: Math.abs(orig.quantity_milli),
        unitCostMinor: orig.unit_cost_minor,
        reason: `[REVERSAL_OF:${movementId}] ${reason}`
      }
    });
    if (syncRes.outcome !== 'ACCEPTED') {
      return { ok: false, httpStatus: syncRes.httpStatus || 409, syncResult: syncRes };
    }
    this._audit('StockMovementReversed', actorId, 'STOCK_MOVEMENT', movementId, { reversalMovementId: syncRes.movementId, reason });
    return { ok: true, httpStatus: 201, originalMovementId: movementId, reversalMovementId: syncRes.movementId, reverseCommandType: reverseCmd };
  }

  // ==================== AI SUGGESTIONS (ISOLATED AI DB) ====================
  createProductAiSuggestions(draft, targetId = 'draft_new') {
    const suggestions = generateProductDraftSuggestions(draft, { targetId });
    const ins = this.aiDb.prepare(`
      INSERT OR REPLACE INTO ai_field_suggestions
      (suggestion_id, target_type, target_id, field_path, current_value_json, proposed_value_json, reason, evidence_refs_json, method, confidence, status, model_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of suggestions) {
      ins.run(s.suggestion_id, s.target_type, s.target_id, s.field_path, JSON.stringify(s.current_value), JSON.stringify(s.proposed_value), s.reason, JSON.stringify(s.evidence_refs), s.method, s.confidence, s.status, s.model_id, s.created_at);
    }
    return { suggestions };
  }

  reviewAiSuggestion(suggestionId, { decision = 'accepted', reviewerId = 'usr_admin' }) {
    const next = decision === 'rejected' ? 'rejected' : 'accepted';
    const nowIso = new Date().toISOString();
    this.aiDb.prepare(`UPDATE ai_field_suggestions SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE suggestion_id = ?`).run(next, reviewerId, nowIso, suggestionId);
    this._audit(next === 'accepted' ? 'AiSuggestionAccepted' : 'AiSuggestionRejected', reviewerId, 'AI_SUGGESTION', suggestionId, { decision: next });
    return { suggestionId, status: next, reviewedAt: nowIso };
  }
}
