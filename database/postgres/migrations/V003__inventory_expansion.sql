-- Zaiko Central Operational Database (PostgreSQL)
-- V003: Inventory Expansion (Workstreams A-F)
-- Strictly additive migration preserving all V001 & V002 operational records and ledger invariants.
-- AI OCR extractions & AI suggestions remain logically isolated in zaiko_ai schema.

BEGIN;

-- Workstream C: Rich product basic, detailed & advanced columns (additive)
ALTER TABLE products ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS model TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS variant TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS short_description TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS long_description TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS tags_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS purchase_unit_code TEXT NOT NULL DEFAULT 'ADET';
ALTER TABLE products ADD COLUMN IF NOT EXISTS purchase_to_base_factor NUMERIC(12,4) NOT NULL DEFAULT 1;
ALTER TABLE products ADD COLUMN IF NOT EXISTS sale_unit_code TEXT NOT NULL DEFAULT 'ADET';
ALTER TABLE products ADD COLUMN IF NOT EXISTS sale_to_base_factor NUMERIC(12,4) NOT NULL DEFAULT 1;
ALTER TABLE products ADD COLUMN IF NOT EXISTS weight_grams INTEGER;
ALTER TABLE products ADD COLUMN IF NOT EXISTS dimensions_mm_json JSONB;
ALTER TABLE products ADD COLUMN IF NOT EXISTS lifecycle_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (lifecycle_status IN ('DRAFT', 'ACTIVE', 'ARCHIVED'));
ALTER TABLE products ADD COLUMN IF NOT EXISTS provenance_source TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE products ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

-- Workstream C: Distinct StockItem inventory-tracked identity
CREATE TABLE IF NOT EXISTS stock_items (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
    part_id TEXT NOT NULL,
    location_id TEXT NOT NULL,
    supplier_id TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'QUARANTINED', 'DEPLETED')),
    tracking_policy TEXT NOT NULL DEFAULT 'STANDARD',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Workstream C: One-to-many Product Identifiers with scoped uniqueness
CREATE TABLE IF NOT EXISTS product_identifiers (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
    part_id TEXT NOT NULL,
    stock_item_id TEXT,
    identifier_type TEXT NOT NULL CHECK (identifier_type IN ('INTERNAL_SKU', 'SUPPLIER_PART_NO', 'EAN_13', 'EAN_8', 'UPC_A', 'GTIN_14', 'CODE_128', 'INTERNAL_QR', 'ALIAS')),
    raw_value TEXT NOT NULL,
    normalized_value TEXT NOT NULL,
    supplier_id TEXT,
    issuer_source TEXT NOT NULL DEFAULT 'MANUAL',
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    is_verified BOOLEAN NOT NULL DEFAULT TRUE,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_prod_id_tenant_type_val ON product_identifiers (tenant_id, identifier_type, normalized_value) WHERE identifier_type <> 'SUPPLIER_PART_NO' AND status = 'ACTIVE';
CREATE UNIQUE INDEX IF NOT EXISTS uq_prod_id_supplier_scope ON product_identifiers (tenant_id, supplier_id, normalized_value) WHERE identifier_type = 'SUPPLIER_PART_NO' AND supplier_id IS NOT NULL AND status = 'ACTIVE';

-- Workstream C: Product Media Metadata (binary stored in controlled object/file storage, never SQLite/PG BLOBs)
CREATE TABLE IF NOT EXISTS product_media (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
    owner_entity_type TEXT NOT NULL DEFAULT 'PRODUCT',
    owner_entity_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('PRIMARY', 'GALLERY', 'PACKAGING', 'LABEL', 'TECHNICAL_DOC', 'CERTIFICATE')),
    storage_key TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    byte_size BIGINT NOT NULL,
    width_px INTEGER,
    height_px INTEGER,
    sha256_hash TEXT NOT NULL,
    alt_text TEXT NOT NULL DEFAULT '',
    display_order INTEGER NOT NULL DEFAULT 0,
    processing_status TEXT NOT NULL DEFAULT 'READY',
    thumbnail_key TEXT,
    uploaded_by TEXT NOT NULL DEFAULT 'usr_admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Workstream C: Typed Custom Attribute Definitions & Values
CREATE TABLE IF NOT EXISTS attribute_definitions (
    key TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
    label_tr TEXT NOT NULL,
    data_type TEXT NOT NULL CHECK (data_type IN ('TEXT', 'INTEGER', 'DECIMAL', 'BOOLEAN', 'DATE', 'ENUM', 'MULTI_ENUM', 'MEASUREMENT')),
    unit TEXT NOT NULL DEFAULT '',
    allowed_values_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    category_code TEXT,
    required BOOLEAN NOT NULL DEFAULT FALSE,
    is_searchable BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_attributes (
    id TEXT PRIMARY KEY,
    part_id TEXT NOT NULL,
    attribute_key TEXT NOT NULL REFERENCES attribute_definitions(key),
    value_text TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (part_id, attribute_key)
);

-- Workstreams A & B: Bulk Import Staging Tables
CREATE TABLE IF NOT EXISTS import_jobs (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
    import_type TEXT NOT NULL CHECK (import_type IN ('CATALOG_ONLY', 'OPENING_STOCK_ONLY', 'COMBINED')),
    import_policy TEXT NOT NULL DEFAULT 'CREATE_ONLY' CHECK (import_policy IN ('CREATE_ONLY', 'UPDATE_SELECTED_FIELDS', 'CREATE_MISSING', 'UPSERT_EXACT_KEY')),
    template_id TEXT,
    template_version TEXT,
    file_name TEXT NOT NULL,
    file_sha256 TEXT NOT NULL,
    initiator_id TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('RECEIVED', 'SCANNING', 'PARSED', 'MAPPING', 'VALIDATING', 'READY', 'COMMITTING', 'PARTIALLY_COMMITTED', 'COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED', 'CANCELLED')),
    mapping_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS import_rows (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL REFERENCES import_jobs(id) ON DELETE CASCADE,
    sheet_name TEXT NOT NULL,
    row_number INTEGER NOT NULL,
    raw_json JSONB NOT NULL,
    normalized_json JSONB,
    status TEXT NOT NULL DEFAULT 'STAGED',
    issues_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    duplicate_json JSONB,
    idempotency_key TEXT NOT NULL UNIQUE,
    commit_entity_id TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Workstream E: Dynamic Stock List Saved Views
CREATE TABLE IF NOT EXISTS stock_saved_views (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
    owner_user_id TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT 'PERSONAL' CHECK (scope IN ('PERSONAL', 'TEAM')),
    name_tr TEXT NOT NULL,
    filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    sort_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    columns_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Workstream F: Unified Multi-Line Stock Movement Drafts
CREATE TABLE IF NOT EXISTS stock_movement_drafts (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
    movement_type TEXT NOT NULL CHECK (movement_type IN ('STOCK_RECEIPT', 'STOCK_ISSUE', 'STOCK_TRANSFER', 'STOCK_ADJUSTMENT', 'STOCK_RETURN', 'OPENING_BALANCE', 'STOCKTAKE_RECONCILIATION')),
    effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source_location_id TEXT,
    destination_location_id TEXT,
    reference_no TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    source_document_id TEXT,
    lines_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'VALIDATED', 'PENDING_APPROVAL', 'POSTED', 'REJECTED')),
    idempotency_key TEXT UNIQUE,
    created_by TEXT NOT NULL,
    approved_by TEXT,
    posted_movement_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
