-- Zaiko Central Operational Database (PostgreSQL)
-- V002: Systems 11-21 Tables (Notifications, Calendar, Reminders, Tasks, Widgets, Calculations, Finance, Accounting/Cari, Reservations, Procurement, Stock Barcodes, Audit)
-- Authoritative operational records only. AI memory/embeddings remain isolated in zaiko_ai schema.

BEGIN;

-- System 11: Notifications & Delivery Attempts (separated)
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    recipient_user_id TEXT NOT NULL,
    category TEXT NOT NULL,
    type TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'CRITICAL')),
    title_key TEXT NOT NULL,
    body_key TEXT NOT NULL,
    source_event_id TEXT,
    related_entity_type TEXT,
    related_entity_id TEXT,
    deduplication_key TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'UNREAD',
    read_at TIMESTAMPTZ,
    archived_at TIMESTAMPTZ,
    acknowledged_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, deduplication_key)
);

CREATE TABLE IF NOT EXISTS notification_deliveries (
    id TEXT PRIMARY KEY,
    notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('in_app', 'android_push', 'web_push', 'windows_native', 'email')),
    provider_message_id TEXT,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    delivery_status TEXT NOT NULL CHECK (delivery_status IN ('pending', 'accepted_by_provider', 'failed', 'expired', 'unknown')),
    failure_code TEXT,
    retry_after TIMESTAMPTZ
);

-- System 12: Calendar
CREATE TABLE IF NOT EXISTS calendar_events (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    calendar_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    all_day BOOLEAN NOT NULL DEFAULT FALSE,
    start_local_date DATE,
    local_time TEXT,
    start_at TIMESTAMPTZ,
    end_at TIMESTAMPTZ,
    time_zone TEXT NOT NULL DEFAULT 'Europe/Istanbul',
    recurrence_rule TEXT,
    source_entity_type TEXT,
    source_entity_id TEXT,
    status TEXT NOT NULL DEFAULT 'SCHEDULED',
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- System 13: Reminders & Occurrences
CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    owner_user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    reminder_type TEXT NOT NULL,
    source_entity_type TEXT,
    source_entity_id TEXT,
    trigger_at TIMESTAMPTZ NOT NULL,
    trigger_time_zone TEXT NOT NULL DEFAULT 'Europe/Istanbul',
    recurrence_rule TEXT,
    condition_definition JSONB,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    next_trigger_at TIMESTAMPTZ NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reminder_occurrences (
    id TEXT PRIMARY KEY,
    reminder_id TEXT NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
    scheduled_for TIMESTAMPTZ NOT NULL,
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    outcome TEXT NOT NULL CHECK (outcome IN ('fired', 'suppressed', 'skipped', 'failed')),
    notification_id TEXT REFERENCES notifications(id),
    attempt_count INTEGER NOT NULL DEFAULT 1
);

-- System 14: Tasks, Checklists & Dependencies
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('BACKLOG', 'READY', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED', 'ARCHIVED', 'REJECTED')),
    priority TEXT NOT NULL DEFAULT 'NORMAL',
    assignee_id TEXT,
    due_at TIMESTAMPTZ,
    due_time_zone TEXT NOT NULL DEFAULT 'Europe/Istanbul',
    source_entity_type TEXT,
    source_entity_id TEXT,
    checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
    depends_on_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    version INTEGER NOT NULL DEFAULT 1,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- System 15: Dashboard Widget Layouts
CREATE TABLE IF NOT EXISTS dashboard_widget_layouts (
    tenant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    widget_types JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, user_id)
);

-- System 17: Finance Accounts, Transactions & Payment Allocations
CREATE TABLE IF NOT EXISTS financial_accounts (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    account_type TEXT NOT NULL,
    currency_code CHAR(3) NOT NULL DEFAULT 'TRY',
    opening_balance_minor BIGINT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS financial_transactions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('INFLOW', 'OUTFLOW', 'TRANSFER')),
    account_id TEXT NOT NULL REFERENCES financial_accounts(id),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency_code CHAR(3) NOT NULL DEFAULT 'TRY',
    counterparty_id TEXT,
    source_document_type TEXT,
    source_document_id TEXT,
    description TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending', 'approved', 'posted', 'reconciled', 'cancelled')),
    created_by TEXT NOT NULL,
    approved_by TEXT,
    posted_at TIMESTAMPTZ,
    idempotency_key TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS payment_allocations (
    id TEXT PRIMARY KEY,
    payment_transaction_id TEXT NOT NULL REFERENCES financial_transactions(id),
    target_document_type TEXT NOT NULL,
    target_document_id TEXT NOT NULL,
    allocated_minor BIGINT NOT NULL CHECK (allocated_minor > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- System 18: Accounting & Cari Subledger
CREATE TABLE IF NOT EXISTS business_partners (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    legal_name TEXT NOT NULL,
    display_name TEXT NOT NULL,
    partner_roles JSONB NOT NULL DEFAULT '["SUPPLIER"]'::jsonb,
    default_currency_code CHAR(3) NOT NULL DEFAULT 'TRY',
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS accounting_periods (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('OPEN', 'CLOSED')),
    closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    journal_number TEXT NOT NULL,
    period_id TEXT NOT NULL REFERENCES accounting_periods(id),
    source_document_type TEXT,
    source_document_id TEXT,
    description TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('DRAFT', 'POSTED')),
    reversal_of_id TEXT REFERENCES journal_entries(id),
    policy_version TEXT NOT NULL DEFAULT 'zaiko.acct.v1',
    created_by TEXT NOT NULL,
    posted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, journal_number)
);

CREATE TABLE IF NOT EXISTS journal_lines (
    id TEXT PRIMARY KEY,
    journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    line_number INTEGER NOT NULL,
    account_code TEXT NOT NULL,
    debit_minor BIGINT NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
    credit_minor BIGINT NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
    currency_code CHAR(3) NOT NULL DEFAULT 'TRY',
    partner_id TEXT REFERENCES business_partners(id),
    CHECK (NOT (debit_minor > 0 AND credit_minor > 0))
);

CREATE TABLE IF NOT EXISTS partner_ledger_entries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    partner_id TEXT NOT NULL REFERENCES business_partners(id),
    document_type TEXT NOT NULL,
    document_id TEXT NOT NULL,
    debit_minor BIGINT NOT NULL DEFAULT 0,
    credit_minor BIGINT NOT NULL DEFAULT 0,
    currency_code CHAR(3) NOT NULL DEFAULT 'TRY',
    due_at TIMESTAMPTZ NOT NULL,
    journal_entry_id TEXT REFERENCES journal_entries(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Systems 19, 20 & 21: Stock Reservations, Purchase Requests, Goods Receipts & Barcodes
CREATE TABLE IF NOT EXISTS stock_reservations (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    part_id TEXT NOT NULL,
    location_id TEXT NOT NULL,
    quantity_millis BIGINT NOT NULL CHECK (quantity_millis > 0),
    reference_id TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_barcodes (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    stock_item_id TEXT NOT NULL,
    raw_value TEXT NOT NULL,
    normalized_value TEXT NOT NULL,
    format TEXT NOT NULL,
    identifier_type TEXT NOT NULL CHECK (identifier_type IN ('internal_qr', 'stock_code', 'gtin', 'supplier_code', 'alias')),
    supplier_id TEXT,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    is_verified BOOLEAN NOT NULL DEFAULT TRUE,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_barcodes_lookup ON stock_barcodes (tenant_id, normalized_value);
CREATE INDEX IF NOT EXISTS idx_notifications_inbox ON notifications (tenant_id, recipient_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (tenant_id, status, due_at);
CREATE INDEX IF NOT EXISTS idx_partner_ledger_partner ON partner_ledger_entries (tenant_id, partner_id, created_at DESC);

-- Append-Only Audit Log (Section 25.4)
CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
