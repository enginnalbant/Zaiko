-- Zaiko Central PostgreSQL 18+ Dual-Schema Migration Baseline (Guide Section 8)
-- Enforces strict logical/role separation between zaiko_app (Source of Truth) and zaiko_ai (Derived Intelligence),
-- integer minor-unit money & milli-unit stock quantities, immutable stock movements, and idempotent sync.

CREATE SCHEMA IF NOT EXISTS zaiko_app;
CREATE SCHEMA IF NOT EXISTS zaiko_ai;

CREATE TABLE IF NOT EXISTS zaiko_app.tenants (
    tenant_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    locale TEXT NOT NULL DEFAULT 'tr-TR',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS zaiko_app.devices (
    device_id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES zaiko_app.tenants(tenant_id),
    platform TEXT NOT NULL CHECK (platform IN ('ANDROID', 'WEB', 'WINDOWS')),
    device_name TEXT NOT NULL,
    app_version TEXT NOT NULL,
    form_factor TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
    last_acked_cursor TEXT NOT NULL DEFAULT 'cur_0',
    registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS zaiko_app.products (
    part_id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES zaiko_app.tenants(tenant_id),
    sku TEXT NOT NULL,
    name TEXT NOT NULL,
    category_id TEXT NOT NULL,
    unit_id TEXT NOT NULL,
    primary_barcode TEXT,
    minimum_stock_milli BIGINT NOT NULL DEFAULT 0,
    reorder_point_milli BIGINT NOT NULL DEFAULT 0,
    target_stock_milli BIGINT NOT NULL DEFAULT 0,
    maximum_stock_milli BIGINT NOT NULL DEFAULT 0,
    reference_cost_minor BIGINT NOT NULL DEFAULT 0,
    currency_code CHAR(3) NOT NULL DEFAULT 'TRY',
    aggregate_version BIGINT NOT NULL DEFAULT 1,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, sku)
);

CREATE TABLE IF NOT EXISTS zaiko_app.stock_balances (
    tenant_id TEXT NOT NULL REFERENCES zaiko_app.tenants(tenant_id),
    part_id TEXT NOT NULL REFERENCES zaiko_app.products(part_id),
    location_id TEXT NOT NULL,
    on_hand_milli BIGINT NOT NULL DEFAULT 0 CHECK (on_hand_milli >= 0),
    reserved_milli BIGINT NOT NULL DEFAULT 0 CHECK (reserved_milli >= 0),
    incoming_milli BIGINT NOT NULL DEFAULT 0 CHECK (incoming_milli >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, part_id, location_id)
);

CREATE TABLE IF NOT EXISTS zaiko_app.stock_movements (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES zaiko_app.tenants(tenant_id),
    part_id TEXT NOT NULL REFERENCES zaiko_app.products(part_id),
    movement_type TEXT NOT NULL CHECK (movement_type IN ('STOCK_RECEIVED', 'STOCK_ISSUED', 'STOCK_TRANSFERRED', 'STOCK_ADJUSTED')),
    quantity_milli BIGINT NOT NULL,
    source_location_id TEXT,
    destination_location_id TEXT,
    unit_cost_minor BIGINT,
    currency_code CHAR(3) NOT NULL DEFAULT 'TRY',
    reason TEXT NOT NULL,
    created_by TEXT NOT NULL,
    source_device_id TEXT NOT NULL,
    source_platform TEXT NOT NULL,
    correlation_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS zaiko_app.server_idempotency_registry (
    tenant_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    command_id TEXT NOT NULL,
    command_type TEXT NOT NULL,
    payload_hash TEXT NOT NULL,
    status TEXT NOT NULL,
    result_json JSONB NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS zaiko_app.server_change_feed (
    seq BIGSERIAL PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    operation_type TEXT NOT NULL,
    server_version BIGINT NOT NULL,
    source_device_id TEXT NOT NULL,
    source_platform TEXT NOT NULL,
    correlation_id TEXT NOT NULL,
    summary_tr TEXT NOT NULL,
    payload_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Isolated AI Schema (Never stores authoritative stock balances)
CREATE TABLE IF NOT EXISTS zaiko_ai.ai_knowledge_documents (
    doc_id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    source_uri TEXT NOT NULL,
    source_version BIGINT NOT NULL,
    title TEXT NOT NULL,
    normalized_text TEXT NOT NULL,
    indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS zaiko_ai.ai_graph_candidates (
    candidate_id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    source_node_id TEXT NOT NULL,
    target_node_id TEXT NOT NULL,
    proposed_relation TEXT NOT NULL,
    confidence DOUBLE PRECISION NOT NULL,
    rationale_tr TEXT NOT NULL,
    validation_state TEXT NOT NULL DEFAULT 'UNVERIFIED_CANDIDATE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
