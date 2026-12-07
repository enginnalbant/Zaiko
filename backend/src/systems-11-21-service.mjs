/**
 * ZAIKO CENTRAL BACKEND — SYSTEMS 11–21 MODULAR SERVICE LAYER
 * Uses the authoritative SQLite WAL operational database (zaiko_central_app.db)
 * with transactional outbox/audit logging and zero direct AI writes.
 */
import {
  authorizeCapability,
  createEventEnvelope,
  createNotificationWithDeliveries,
  evaluateNotificationDispatch,
  buildNotificationDigest,
  detectCalendarConflicts,
  expandRecurringEvent,
  exportCalendarToIcs,
  evaluateReminderCondition,
  computeReminderSnooze,
  hasTaskDependencyCycle,
  transitionTaskState,
  SMART_WIDGET_CATALOG,
  WIDGET_ROLE_PRESETS,
  projectSmartWidgets,
  createCalculationEnvelope,
  computeKdvBreakdown,
  allocateLandedCosts,
  computeMarginAndMarkup,
  computeWeightedAverageCost,
  computeInventoryMath,
  convertUnit,
  evaluateSafeExpression,
  transitionFinancialTransaction,
  allocatePaymentToDocument,
  buildCashflowForecast,
  validateJournalEntry,
  createReversalJournalEntry,
  buildJournalFromBusinessDocument,
  computeCariBalance,
  computeCariAgingBuckets,
  computeCashflowSummary,
  computeStockAvailability,
  classifyAbcInventory,
  reconcileStockCount,
  normalizeAndCompareSupplierQuotes,
  validateProcurementApproval,
  evaluateThreeWayMatch,
  computeSupplierScorecard,
  resolveBarcodeIdentifier
} from '@zaiko/domain-core';

export class Systems11To21Service {
  constructor(store) {
    this.store = store;
    this.db = store.appDb;
    this._initSchema();
    this._seedIfEmpty();
    this._attachCrossSystemEventBridge();
  }

  /**
   * Guide Section 11.7, 22 & 36:
   * Listens to committed stock transactions and triggers cross-system reactions:
   * Inventory threshold reached -> Notification (System 11) + Reminder (System 13) + Draft Purchase Request (System 20)
   */
  _attachCrossSystemEventBridge() {
    if (typeof this.store.onCommit !== 'function') return;
    this._unsubCommit = this.store.onCommit((delta) => {
      try {
        if (!delta || !delta.entityId) return;
        const et = String(delta.entityType || '').toLowerCase();
        if (et !== 'product' && et !== 'stock_movement') return;
        const snap = this.store.getOperationalSnapshot();
        const part = snap.products.find((p) => (p.partId || p.id) === delta.entityId);
        if (!part) return;
        const onHand = part.availableMilli ?? part.physicalMilli ?? part.onHandMilli ?? 0;
        const threshold = Math.max(part.minimumStockMilli ?? 0, part.reorderPointMilli ?? 0);
        if (threshold > 0 && onHand <= threshold) {
          const partId = part.partId || part.id;
          // 1. Deduplicated System 11 Notification
          this.createNotification({
            category: 'inventory',
            type: 'stock.reorder.critical',
            priority: onHand <= (part.minimumStockMilli ?? 0) ? 'CRITICAL' : 'HIGH',
            titleParams: {
              sku: part.sku,
              name: part.name,
              qty: `${(onHand / 1000).toFixed(1)} ${part.unitSymbol || 'adet'}`,
              minStock: `${(threshold / 1000).toFixed(1)} ${part.unitSymbol || 'adet'}`
            },
            sourceEventId: delta.cursor || null,
            relatedEntityType: 'PRODUCT',
            relatedEntityId: partId,
            deduplicationKey: `reorder_bridge:${partId}:${delta.cursor || 'low'}`
          });

          // 2. System 13 Threshold Reminder (only if not already active for this product)
          const existingRem = this.db.prepare(`SELECT id FROM sys13_reminders WHERE source_entity_id = ? AND status = 'ACTIVE'`).get(partId);
          if (!existingRem) {
            this.createReminder({
              title: `Yeniden Sipariş Kontrolü: ${part.sku}`,
              description: `${part.name} stoğu yeniden sipariş eşiğinin altına düştü.`,
              reminderType: 'THRESHOLD',
              sourceEntityType: 'PRODUCT',
              sourceEntityId: partId,
              condition: { schemaVersion: 1, field: 'stockQty', operator: 'LTE', threshold: threshold / 1000 }
            });
          }

          // 3. System 20 Draft Purchase Request suggestion (only if no open request exists)
          const existingPr = this.db.prepare(`SELECT id FROM sys20_purchase_requests WHERE part_id = ? AND status = 'OPEN'`).get(partId);
          if (!existingPr) {
            const suggestedQty = Math.max(1, Math.ceil(((part.targetStockMilli || threshold * 2) - onHand) / 1000));
            this.createPurchaseRequest({
              partId,
              quantity: suggestedQty,
              requesterId: 'usr_reorder_bridge',
              notes: `Otomatik yeniden sipariş önerisi (Olay: inventory.stock.reorder_required.v1, Mevcut: ${onHand / 1000})`
            });
          }

          this._recordAudit('inventory.stock.reorder_required.v1', 'sys_event_bridge', 'PRODUCT', partId, {
            onHandMilli: onHand,
            thresholdMilli: threshold,
            cursor: delta.cursor
          });
        }
      } catch {
        // Event consumers must never abort committed operational transactions
      }
    });
  }

  _initSchema() {
    this.db.exec(`
      -- System 11: Notifications & Deliveries (strictly separated)
      CREATE TABLE IF NOT EXISTS sys11_notifications (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
        recipient_user_id TEXT NOT NULL DEFAULT 'usr_admin',
        category TEXT NOT NULL,
        type TEXT NOT NULL,
        priority TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        source_event_id TEXT,
        related_entity_type TEXT,
        related_entity_id TEXT,
        deduplication_key TEXT UNIQUE,
        status TEXT NOT NULL DEFAULT 'UNREAD',
        read_at TEXT,
        archived_at TEXT,
        acknowledged_at TEXT,
        snoozed_until TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sys11_notification_deliveries (
        id TEXT PRIMARY KEY,
        notification_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        attempt_number INTEGER NOT NULL DEFAULT 1,
        attempted_at TEXT NOT NULL,
        delivery_status TEXT NOT NULL,
        failure_code TEXT
      );

      CREATE TABLE IF NOT EXISTS sys11_notification_preferences (
        user_id TEXT PRIMARY KEY,
        quiet_start_hour INTEGER NOT NULL DEFAULT 22,
        quiet_end_hour INTEGER NOT NULL DEFAULT 7,
        time_zone TEXT NOT NULL DEFAULT 'Europe/Istanbul',
        allow_critical_bypass INTEGER NOT NULL DEFAULT 1,
        muted_categories_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sys11_device_endpoints (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        channel TEXT NOT NULL,
        endpoint_token TEXT NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      -- System 12: Calendar
      CREATE TABLE IF NOT EXISTS sys12_calendar_events (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
        calendar_id TEXT NOT NULL DEFAULT 'cal_ops',
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        all_day INTEGER NOT NULL DEFAULT 0,
        start_local_date TEXT,
        local_time TEXT DEFAULT '09:00',
        duration_minutes INTEGER DEFAULT 60,
        start_at TEXT NOT NULL,
        end_at TEXT NOT NULL,
        time_zone TEXT NOT NULL DEFAULT 'Europe/Istanbul',
        recurrence_rule TEXT,
        source_entity_type TEXT,
        source_entity_id TEXT,
        status TEXT NOT NULL DEFAULT 'SCHEDULED',
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      -- System 13: Reminders & Occurrences
      CREATE TABLE IF NOT EXISTS sys13_reminders (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
        owner_user_id TEXT NOT NULL DEFAULT 'usr_admin',
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        reminder_type TEXT NOT NULL DEFAULT 'TIME',
        source_entity_type TEXT,
        source_entity_id TEXT,
        trigger_at TEXT NOT NULL,
        trigger_time_zone TEXT NOT NULL DEFAULT 'Europe/Istanbul',
        recurrence_rule TEXT,
        condition_json TEXT,
        snooze_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        last_triggered_at TEXT,
        next_trigger_at TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sys13_reminder_occurrences (
        id TEXT PRIMARY KEY,
        reminder_id TEXT NOT NULL,
        scheduled_for TEXT NOT NULL,
        triggered_at TEXT NOT NULL,
        outcome TEXT NOT NULL,
        notification_id TEXT
      );

      -- System 14: Tasks, Checklists & Dependencies
      CREATE TABLE IF NOT EXISTS sys14_tasks (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL DEFAULT 'tenant_default',
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'READY',
        priority TEXT NOT NULL DEFAULT 'NORMAL',
        assignee_id TEXT DEFAULT 'usr_operator',
        due_at TEXT,
        source_entity_type TEXT,
        source_entity_id TEXT,
        checklist_json TEXT NOT NULL DEFAULT '[]',
        depends_on_json TEXT NOT NULL DEFAULT '[]',
        version INTEGER NOT NULL DEFAULT 1,
        completed_at TEXT,
        created_at TEXT NOT NULL
      );

      -- System 15: Smart Widget Layouts
      CREATE TABLE IF NOT EXISTS sys15_widget_layouts (
        user_id TEXT PRIMARY KEY,
        role TEXT NOT NULL DEFAULT 'Owner',
        widget_types_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- System 17: Finance Accounts, Transactions & Payment Allocations
      CREATE TABLE IF NOT EXISTS sys17_financial_accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        account_type TEXT NOT NULL,
        currency_code TEXT NOT NULL DEFAULT 'TRY',
        opening_balance_minor INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS sys17_financial_transactions (
        id TEXT PRIMARY KEY,
        transaction_type TEXT NOT NULL,
        account_id TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        currency_code TEXT NOT NULL DEFAULT 'TRY',
        counterparty_id TEXT,
        source_document_type TEXT,
        source_document_id TEXT,
        description TEXT NOT NULL,
        category TEXT DEFAULT 'Genel',
        status TEXT NOT NULL DEFAULT 'draft',
        created_by TEXT NOT NULL,
        approved_by TEXT,
        posted_at TEXT,
        idempotency_key TEXT UNIQUE,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sys17_payment_allocations (
        id TEXT PRIMARY KEY,
        payment_transaction_id TEXT NOT NULL,
        target_document_id TEXT NOT NULL,
        allocated_minor INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      -- System 18: Accounting & Cari
      CREATE TABLE IF NOT EXISTS sys18_business_partners (
        id TEXT PRIMARY KEY,
        legal_name TEXT NOT NULL,
        display_name TEXT NOT NULL,
        roles_json TEXT NOT NULL DEFAULT '["SUPPLIER"]',
        currency_code TEXT NOT NULL DEFAULT 'TRY',
        credit_limit_minor INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE'
      );

      CREATE TABLE IF NOT EXISTS sys18_partner_ledger_entries (
        id TEXT PRIMARY KEY,
        partner_id TEXT NOT NULL,
        document_type TEXT NOT NULL,
        document_id TEXT NOT NULL,
        debit_minor INTEGER NOT NULL DEFAULT 0,
        credit_minor INTEGER NOT NULL DEFAULT 0,
        currency_code TEXT NOT NULL DEFAULT 'TRY',
        due_at TEXT NOT NULL,
        journal_entry_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sys18_accounting_periods (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'OPEN',
        closed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS sys18_journal_entries (
        id TEXT PRIMARY KEY,
        journal_number TEXT NOT NULL UNIQUE,
        period_id TEXT NOT NULL,
        source_document_type TEXT,
        source_document_id TEXT,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'DRAFT',
        reversal_of_id TEXT,
        lines_json TEXT NOT NULL,
        posted_at TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      -- System 19 & 21: Stock Reservations & Stock Barcodes
      CREATE TABLE IF NOT EXISTS sys19_stock_reservations (
        id TEXT PRIMARY KEY,
        part_id TEXT NOT NULL,
        location_id TEXT NOT NULL DEFAULT 'loc_a1',
        quantity_millis INTEGER NOT NULL,
        reference_id TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sys21_stock_barcodes (
        id TEXT PRIMARY KEY,
        stock_item_id TEXT NOT NULL,
        raw_value TEXT NOT NULL,
        normalized_value TEXT NOT NULL,
        format TEXT NOT NULL,
        identifier_type TEXT NOT NULL,
        supplier_id TEXT,
        is_primary INTEGER NOT NULL DEFAULT 0,
        is_verified INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL
      );

      -- System 20: Purchase Requests, RFQs & Goods Receipts
      CREATE TABLE IF NOT EXISTS sys20_purchase_requests (
        id TEXT PRIMARY KEY,
        request_number TEXT NOT NULL,
        part_id TEXT NOT NULL,
        quantity_millis INTEGER NOT NULL,
        requester_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'OPEN',
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sys20_goods_receipts (
        id TEXT PRIMARY KEY,
        po_id TEXT NOT NULL,
        part_id TEXT NOT NULL,
        received_qty_millis INTEGER NOT NULL,
        location_id TEXT NOT NULL DEFAULT 'loc_a1',
        movement_id TEXT,
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL
      );

      -- Section 25.4: Append-Only Audit Log
      CREATE TABLE IF NOT EXISTS sys_audit_events (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        detail_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  _seedIfEmpty() {
    const nowIso = new Date().toISOString();
    const ntfCount = this.db.prepare('SELECT COUNT(*) AS c FROM sys11_notifications').get().c;
    if (ntfCount === 0) {
      this.db.prepare(`
        INSERT INTO sys11_notification_preferences (user_id, quiet_start_hour, quiet_end_hour, time_zone, allow_critical_bypass, muted_categories_json, updated_at)
        VALUES ('usr_admin', 22, 7, 'Europe/Istanbul', 1, '[]', ?)
      `).run(nowIso);

      const seeds = [
        createNotificationWithDeliveries({
          id: 'ntf_seed_1',
          category: 'inventory',
          type: 'stock.reorder.critical',
          priority: 'HIGH',
          titleParams: { sku: 'ZKO-4040', name: 'Hidrolik Valf 24V DC', qty: '4 adet', minStock: '12 adet' },
          relatedEntityType: 'PRODUCT',
          relatedEntityId: 'part_hid_040',
          deduplicationKey: 'stock.reorder.critical:part_hid_040',
          eligibleDevices: [{ deviceId: 'dev_android_phone', platform: 'android', pushEnabled: true }]
        }),
        createNotificationWithDeliveries({
          id: 'ntf_seed_2',
          category: 'procurement',
          type: 'procurement.approval.needed',
          priority: 'NORMAL',
          titleParams: { orderNo: 'PO-2026-084', supplier: 'Anadolu Rulman A.Ş.', totalFormatted: '42.600,00 ₺' },
          relatedEntityType: 'PURCHASE_ORDER',
          relatedEntityId: 'po_084',
          deduplicationKey: 'procurement.approval.needed:po_084'
        }),
        createNotificationWithDeliveries({
          id: 'ntf_seed_3',
          category: 'finance',
          type: 'finance.payment.due',
          priority: 'HIGH',
          titleParams: { invoiceNo: 'FAT-2026-912', partnerName: 'Marmara Endüstri Ltd.', dueDate: '2026-12-08' },
          relatedEntityType: 'INVOICE',
          relatedEntityId: 'inv_912',
          deduplicationKey: 'finance.payment.due:inv_912'
        })
      ];
      const insNtf = this.db.prepare(`
        INSERT INTO sys11_notifications (id, category, type, priority, title, body, related_entity_type, related_entity_id, deduplication_key, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNREAD', ?)
      `);
      const insDlv = this.db.prepare(`
        INSERT INTO sys11_notification_deliveries (id, notification_id, device_id, channel, attempt_number, attempted_at, delivery_status, failure_code)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const { notification, deliveries } of seeds) {
        insNtf.run(notification.id, notification.category, notification.type, notification.priority, notification.renderedTitle, notification.renderedBody, notification.relatedEntityType, notification.relatedEntityId, notification.deduplicationKey, nowIso);
        for (const d of deliveries) {
          insDlv.run(d.id, d.notificationId, d.deviceId, d.channel, d.attemptNumber, d.attemptedAt, d.deliveryStatus, d.failureCode);
        }
      }
    }

    const calCount = this.db.prepare('SELECT COUNT(*) AS c FROM sys12_calendar_events').get().c;
    if (calCount === 0) {
      const insCal = this.db.prepare(`
        INSERT INTO sys12_calendar_events (id, title, description, all_day, start_local_date, local_time, duration_minutes, start_at, end_at, time_zone, recurrence_rule, source_entity_type, source_entity_id, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Europe/Istanbul', ?, ?, ?, 'SCHEDULED', ?)
      `);
      insCal.run('cal_ev_1', 'PO-2026-084 Beklenen Teslimat', 'Anadolu Rulman hidrolik valf sevkiyatı', 0, '2026-12-07', '10:00', 60, '2026-12-07T07:00:00.000Z', '2026-12-07T08:00:00.000Z', null, 'PURCHASE_ORDER', 'po_084', nowIso);
      insCal.run('cal_ev_2', 'Haftalık Ana Depo Sayım Kontrolü', 'A-1 ve B-2 rafları döngüsel sayım', 0, '2026-12-08', '09:00', 90, '2026-12-08T06:00:00.000Z', '2026-12-08T07:30:00.000Z', 'FREQ=WEEKLY;INTERVAL=1', 'STOCKTAKE', 'st_weekly', nowIso);
      insCal.run('cal_ev_3', 'Marmara Endüstri Fatura Vadesi', 'FAT-2026-912 son ödeme günü', 1, '2026-12-10', '00:00', 1440, '2026-12-10', '2026-12-10', null, 'INVOICE', 'inv_912', nowIso);
    }

    const remCount = this.db.prepare('SELECT COUNT(*) AS c FROM sys13_reminders').get().c;
    if (remCount === 0) {
      const insRem = this.db.prepare(`
        INSERT INTO sys13_reminders (id, title, description, reminder_type, source_entity_type, source_entity_id, trigger_at, recurrence_rule, condition_json, status, next_trigger_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
      `);
      insRem.run('rem_1', 'Hidrolik Valf Kritik Eşik Kontrolü', 'Stok 12 adet altına indiğinde satın alma ekibini uyar', 'THRESHOLD', 'PRODUCT', 'part_hid_040', '2026-12-05T06:00:00.000Z', 'FREQ=DAILY;INTERVAL=1', JSON.stringify({ schemaVersion: 1, field: 'stockQty', operator: 'LTE', threshold: 12 }), '2026-12-05T06:00:00.000Z', nowIso);
      insRem.run('rem_2', 'FAT-2026-912 Ödeme Onayı', 'Vadeden 48 saat önce finans onayı al', 'DEADLINE', 'INVOICE', 'inv_912', '2026-12-08T08:00:00.000Z', null, null, '2026-12-08T08:00:00.000Z', nowIso);
    }

    const taskCount = this.db.prepare('SELECT COUNT(*) AS c FROM sys14_tasks').get().c;
    if (taskCount === 0) {
      const insTask = this.db.prepare(`
        INSERT INTO sys14_tasks (id, title, description, status, priority, assignee_id, due_at, source_entity_type, source_entity_id, checklist_json, depends_on_json, version, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `);
      insTask.run('tsk_1', 'Hidrolik Valf 24V DC Fiziki Sayım', 'Raf A-1 sayımı ve seri no doğrulaması', 'IN_PROGRESS', 'HIGH', 'usr_operator', '2026-12-06T15:00:00.000Z', 'PRODUCT', 'part_hid_040', JSON.stringify([{ id: 'ck_1', label: 'Raf A-1 barkodları okutuldu', done: true, mandatory: true }, { id: 'ck_2', label: 'Sayım farkı onaylandı', done: false, mandatory: true }]), '[]', nowIso);
      insTask.run('tsk_2', 'PO-2026-084 Tedarikçi Teklif Karşılaştırma & Onay', '3 teklif normalize edilip yönetici onayına sunulacak', 'READY', 'HIGH', 'usr_manager', '2026-12-07T12:00:00.000Z', 'PURCHASE_ORDER', 'po_084', JSON.stringify([{ id: 'ck_3', label: 'Navlun ve KDV dahil birim maliyet doğrulandı', done: true, mandatory: true }]), '["tsk_1"]', nowIso);
    }

    const finCount = this.db.prepare('SELECT COUNT(*) AS c FROM sys17_financial_accounts').get().c;
    if (finCount === 0) {
      this.db.prepare(`INSERT INTO sys17_financial_accounts (id, name, account_type, currency_code, opening_balance_minor) VALUES (?, ?, ?, ?, ?)`).run('acc_try_main', 'Merkez TL Ticari Banka', 'BANK', 'TRY', 48_500_000);
      this.db.prepare(`INSERT INTO sys17_financial_accounts (id, name, account_type, currency_code, opening_balance_minor) VALUES (?, ?, ?, ?, ?)`).run('acc_try_cash', 'Merkez Kasa TL', 'CASH', 'TRY', 3_250_000);
      this.db.prepare(`
        INSERT INTO sys17_financial_transactions (id, transaction_type, account_id, amount_minor, currency_code, counterparty_id, source_document_type, source_document_id, description, category, status, created_by, approved_by, posted_at, idempotency_key, created_at)
        VALUES ('ftx_1', 'INFLOW', 'acc_try_main', 14_800_000, 'TRY', 'bp_kuzey', 'CUSTOMER_INVOICE', 'SLS-2026-401', 'Kuzey Makina A.Ş. tahsilatı', 'Satış', 'posted', 'usr_finance', 'usr_owner', ?, 'idem_ftx_1', ?)
      `).run(nowIso, nowIso);
      this.db.prepare(`
        INSERT INTO sys17_financial_transactions (id, transaction_type, account_id, amount_minor, currency_code, counterparty_id, source_document_type, source_document_id, description, category, status, created_by, approved_by, posted_at, idempotency_key, created_at)
        VALUES ('ftx_2', 'OUTFLOW', 'acc_try_main', 4_260_000, 'TRY', 'bp_anadolu', 'SUPPLIER_INVOICE', 'INV-2026-084', 'Anadolu Rulman tedarik ödemesi', 'Tedarik', 'approved', 'usr_finance', 'usr_owner', NULL, 'idem_ftx_2', ?)
      `).run(nowIso);
    }

    const bpCount = this.db.prepare('SELECT COUNT(*) AS c FROM sys18_business_partners').get().c;
    if (bpCount === 0) {
      const insBp = this.db.prepare(`INSERT INTO sys18_business_partners (id, legal_name, display_name, roles_json, currency_code, credit_limit_minor) VALUES (?, ?, ?, ?, 'TRY', ?)`);
      insBp.run('bp_anadolu', 'Anadolu Rulman ve Hidrolik A.Ş.', 'Anadolu Rulman A.Ş.', '["SUPPLIER","CUSTOMER"]', 25_000_000);
      insBp.run('bp_marmara', 'Marmara Endüstriyel Otomasyon Ltd. Şti.', 'Marmara Endüstri Ltd.', '["SUPPLIER"]', 15_000_000);
      insBp.run('bp_kuzey', 'Kuzey Makina İmalat Sanayi A.Ş.', 'Kuzey Makina A.Ş.', '["CUSTOMER"]', 30_000_000);

      const insLedger = this.db.prepare(`INSERT INTO sys18_partner_ledger_entries (id, partner_id, document_type, document_id, debit_minor, credit_minor, due_at, journal_entry_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      insLedger.run('ple_1', 'bp_anadolu', 'SUPPLIER_INVOICE', 'INV-2026-084', 0, 4_260_000, '2026-12-12T00:00:00.000Z', 'jrn_seed_1', nowIso);
      insLedger.run('ple_2', 'bp_marmara', 'SUPPLIER_INVOICE', 'FAT-2026-912', 0, 2_850_000, '2026-11-20T00:00:00.000Z', 'jrn_seed_2', nowIso);
      insLedger.run('ple_3', 'bp_kuzey', 'CUSTOMER_INVOICE', 'SLS-2026-401', 18_400_000, 0, '2026-12-01T00:00:00.000Z', null, nowIso);
      insLedger.run('ple_4', 'bp_kuzey', 'CUSTOMER_RECEIPT', 'ftx_1', 0, 14_800_000, '2026-12-01T00:00:00.000Z', null, nowIso);

      this.db.prepare(`INSERT INTO sys18_accounting_periods (id, name, status) VALUES ('2026-11', 'Kasım 2026', 'CLOSED')`).run();
      this.db.prepare(`INSERT INTO sys18_accounting_periods (id, name, status) VALUES ('2026-12', 'Aralık 2026', 'OPEN')`).run();

      const j1 = buildJournalFromBusinessDocument({ documentType: 'SUPPLIER_INVOICE', documentId: 'INV-2026-084', netMinor: 3_550_000, vatMinor: 710_000, partnerId: 'bp_anadolu', periodId: '2026-12' });
      this.db.prepare(`
        INSERT INTO sys18_journal_entries (id, journal_number, period_id, source_document_type, source_document_id, description, status, lines_json, posted_at, created_by, created_at)
        VALUES ('jrn_seed_1', 'YEV-2026-0001', '2026-12', 'SUPPLIER_INVOICE', 'INV-2026-084', ?, 'POSTED', ?, ?, 'usr_accountant', ?)
      `).run(j1.description, JSON.stringify(j1.lines), nowIso, nowIso);
    }

    const bcCount = this.db.prepare('SELECT COUNT(*) AS c FROM sys21_stock_barcodes').get().c;
    if (bcCount === 0) {
      const products = this.db.prepare('SELECT part_id AS id, sku, primary_barcode AS barcode FROM products').all();
      const insBc = this.db.prepare(`
        INSERT INTO sys21_stock_barcodes (id, stock_item_id, raw_value, normalized_value, format, identifier_type, is_primary, is_verified, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
      `);
      for (const p of products) {
        insBc.run(`bc_sku_${p.id}`, p.id, p.sku, p.sku.toUpperCase(), 'CODE_128', 'stock_code', 1, nowIso);
        if (p.barcode) {
          insBc.run(`bc_ean_${p.id}`, p.id, p.barcode, p.barcode.toUpperCase(), 'EAN_13', 'gtin', 0, nowIso);
        }
      }
    }

    const layCount = this.db.prepare('SELECT COUNT(*) AS c FROM sys15_widget_layouts').get().c;
    if (layCount === 0) {
      this.db.prepare(`INSERT INTO sys15_widget_layouts (user_id, role, widget_types_json, updated_at) VALUES ('usr_admin', 'Owner', ?, ?)`).run(JSON.stringify(WIDGET_ROLE_PRESETS.Owner), nowIso);
    }
  }

  _recordAudit(eventType, actorId, entityType, entityId, detail) {
    const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.db.prepare(`
      INSERT INTO sys_audit_events (id, event_type, actor_id, entity_type, entity_id, detail_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, eventType, actorId || 'usr_admin', entityType, entityId, JSON.stringify(detail || {}), new Date().toISOString());
    return id;
  }

  // ==================== SYSTEM 11: NOTIFICATIONS ====================
  listNotifications({ status, limit = 50 } = {}) {
    const rows = status === 'unread'
      ? this.db.prepare(`SELECT * FROM sys11_notifications WHERE read_at IS NULL AND archived_at IS NULL ORDER BY created_at DESC LIMIT ?`).all(limit)
      : this.db.prepare(`SELECT * FROM sys11_notifications WHERE archived_at IS NULL ORDER BY created_at DESC LIMIT ?`).all(limit);
    const deliveries = this.db.prepare(`SELECT * FROM sys11_notification_deliveries`).all();
    const byNtf = new Map();
    for (const d of deliveries) {
      if (!byNtf.has(d.notification_id)) byNtf.set(d.notification_id, []);
      byNtf.get(d.notification_id).push(d);
    }
    const items = rows.map((r) => ({
      id: r.id,
      category: r.category,
      type: r.type,
      priority: r.priority,
      title: r.title,
      body: r.body,
      relatedEntityType: r.related_entity_type,
      relatedEntityId: r.related_entity_id,
      deduplicationKey: r.deduplication_key,
      status: r.status,
      readAt: r.read_at,
      archivedAt: r.archived_at,
      acknowledgedAt: r.acknowledged_at,
      snoozedUntil: r.snoozed_until,
      createdAt: r.created_at,
      deliveries: byNtf.get(r.id) || []
    }));
    const prefs = this.getNotificationPreferences();
    return { items, unreadCount: items.filter((i) => !i.readAt).length, digest: buildNotificationDigest(items), preferences: prefs };
  }

  createNotification(input) {
    const prefs = this.getNotificationPreferences();
    const existing = input.deduplicationKey
      ? this.db.prepare('SELECT id FROM sys11_notifications WHERE deduplication_key = ?').get(input.deduplicationKey)
      : null;
    if (existing) {
      return { deduplicated: true, notificationId: existing.id };
    }
    const decision = evaluateNotificationDispatch({
      priority: input.priority || 'NORMAL',
      category: input.category || 'general',
      mutedCategories: prefs.mutedCategories,
      quietStartHour: prefs.quietStartHour,
      quietEndHour: prefs.quietEndHour,
      allowCriticalQuietHoursBypass: prefs.allowCriticalBypass,
      hourOfDay: input.hourOfDay ?? new Date().getHours()
    });
    const endpoints = this.db.prepare('SELECT * FROM sys11_device_endpoints WHERE revoked = 0').all();
    const { notification, deliveries } = createNotificationWithDeliveries({
      ...input,
      eligibleDevices: endpoints.map((e) => ({ deviceId: e.device_id, platform: e.platform, channel: e.channel, pushEnabled: decision.deliver }))
    });
    this.db.prepare(`
      INSERT INTO sys11_notifications (id, category, type, priority, title, body, source_event_id, related_entity_type, related_entity_id, deduplication_key, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNREAD', ?)
    `).run(notification.id, notification.category, notification.type, notification.priority, notification.renderedTitle, notification.renderedBody, notification.sourceEventId, notification.relatedEntityType, notification.relatedEntityId, notification.deduplicationKey, notification.createdAt);

    const insDlv = this.db.prepare(`INSERT INTO sys11_notification_deliveries (id, notification_id, device_id, channel, attempt_number, attempted_at, delivery_status, failure_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const d of deliveries) {
      insDlv.run(d.id, d.notificationId, d.deviceId, d.channel, d.attemptNumber, d.attemptedAt, d.deliveryStatus, d.failureCode);
    }
    return { deduplicated: false, decision, notification, deliveries };
  }

  mutateNotification(id, action, payload = {}) {
    const nowIso = new Date().toISOString();
    if (action === 'read') {
      this.db.prepare(`UPDATE sys11_notifications SET read_at = ?, status = 'READ' WHERE id = ?`).run(nowIso, id);
    } else if (action === 'archive') {
      this.db.prepare(`UPDATE sys11_notifications SET archived_at = ?, status = 'ARCHIVED' WHERE id = ?`).run(nowIso, id);
    } else if (action === 'acknowledge') {
      this.db.prepare(`UPDATE sys11_notifications SET acknowledged_at = ?, read_at = COALESCE(read_at, ?), status = 'ACKNOWLEDGED' WHERE id = ?`).run(nowIso, nowIso, id);
    } else if (action === 'snooze') {
      const until = new Date(Date.now() + Number(payload.minutes || 30) * 60_000).toISOString();
      this.db.prepare(`UPDATE sys11_notifications SET snoozed_until = ?, status = 'SNOOZED' WHERE id = ?`).run(until, id);
    }
    return this.db.prepare('SELECT * FROM sys11_notifications WHERE id = ?').get(id);
  }

  getNotificationPreferences(userId = 'usr_admin') {
    const row = this.db.prepare('SELECT * FROM sys11_notification_preferences WHERE user_id = ?').get(userId);
    if (!row) return { userId, quietStartHour: 22, quietEndHour: 7, timeZone: 'Europe/Istanbul', allowCriticalBypass: true, mutedCategories: [] };
    return {
      userId: row.user_id,
      quietStartHour: row.quiet_start_hour,
      quietEndHour: row.quiet_end_hour,
      timeZone: row.time_zone,
      allowCriticalBypass: Boolean(row.allow_critical_bypass),
      mutedCategories: JSON.parse(row.muted_categories_json || '[]')
    };
  }

  updateNotificationPreferences(body, userId = 'usr_admin') {
    const nowIso = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO sys11_notification_preferences (user_id, quiet_start_hour, quiet_end_hour, time_zone, allow_critical_bypass, muted_categories_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        quiet_start_hour = excluded.quiet_start_hour,
        quiet_end_hour = excluded.quiet_end_hour,
        time_zone = excluded.time_zone,
        allow_critical_bypass = excluded.allow_critical_bypass,
        muted_categories_json = excluded.muted_categories_json,
        updated_at = excluded.updated_at
    `).run(userId, Number(body.quietStartHour ?? 22), Number(body.quietEndHour ?? 7), body.timeZone || 'Europe/Istanbul', body.allowCriticalBypass === false ? 0 : 1, JSON.stringify(body.mutedCategories || []), nowIso);
    this._recordAudit('notifications.preferences.updated', userId, 'USER', userId, body);
    return this.getNotificationPreferences(userId);
  }

  registerNotificationEndpoint(deviceId, body) {
    const id = `ep_${deviceId}_${Date.now()}`;
    const nowIso = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO sys11_device_endpoints (id, device_id, platform, channel, endpoint_token, revoked, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `).run(id, deviceId, body.platform || 'web', body.channel || 'web_push', body.endpointToken || `tok_${id}`, nowIso);
    this._recordAudit('notifications.device.registered', body.actorId || 'usr_admin', 'DEVICE', deviceId, { endpointId: id });
    return { id, deviceId, platform: body.platform || 'web', channel: body.channel || 'web_push', revoked: false };
  }

  revokeNotificationEndpoint(deviceId, endpointId) {
    this.db.prepare(`UPDATE sys11_device_endpoints SET revoked = 1 WHERE id = ? AND device_id = ?`).run(endpointId, deviceId);
    this._recordAudit('notifications.device.revoked', 'usr_admin', 'DEVICE', deviceId, { endpointId });
    return { revoked: true, deviceId, endpointId };
  }

  // ==================== SYSTEM 12: CALENDAR ====================
  listCalendarEvents() {
    const rows = this.db.prepare('SELECT * FROM sys12_calendar_events ORDER BY start_at ASC').all();
    const events = rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      allDay: Boolean(r.all_day),
      startLocalDate: r.start_local_date,
      localTime: r.local_time,
      durationMinutes: r.duration_minutes,
      startAt: r.start_at,
      endAt: r.end_at,
      timeZone: r.time_zone,
      recurrenceRule: r.recurrence_rule,
      sourceEntityType: r.source_entity_type,
      sourceEntityId: r.source_entity_id,
      status: r.status,
      version: r.version
    }));
    const conflicts = detectCalendarConflicts(events);
    return { events, conflicts };
  }

  createCalendarEvent(body) {
    const id = `cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const startAt = body.startAt || nowIso;
    const endAt = body.endAt || new Date(Date.parse(startAt) + Number(body.durationMinutes || 60) * 60_000).toISOString();
    this.db.prepare(`
      INSERT INTO sys12_calendar_events (id, title, description, all_day, start_local_date, local_time, duration_minutes, start_at, end_at, time_zone, recurrence_rule, source_entity_type, source_entity_id, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?)
    `).run(id, body.title, body.description || '', body.allDay ? 1 : 0, body.startLocalDate || startAt.slice(0, 10), body.localTime || '09:00', Number(body.durationMinutes || 60), startAt, endAt, body.timeZone || 'Europe/Istanbul', body.recurrenceRule || null, body.sourceEntityType || null, body.sourceEntityId || null, nowIso);
    this._recordAudit('calendar.event.created.v1', body.actorId || 'usr_admin', 'CALENDAR_EVENT', id, { title: body.title });
    const previewOccurrences = body.recurrenceRule ? expandRecurringEvent({ id, title: body.title, startLocalDate: body.startLocalDate || startAt.slice(0, 10), localTime: body.localTime || '09:00', allDay: Boolean(body.allDay), timeZone: body.timeZone || 'Europe/Istanbul', recurrenceRule: body.recurrenceRule }, 4) : [];
    return { id, title: body.title, startAt, endAt, previewOccurrences, ...this.listCalendarEvents() };
  }

  cancelCalendarEvent(id) {
    this.db.prepare(`UPDATE sys12_calendar_events SET status = 'CANCELLED', version = version + 1 WHERE id = ?`).run(id);
    this._recordAudit('calendar.event.cancelled.v1', 'usr_admin', 'CALENDAR_EVENT', id, {});
    return { id, status: 'CANCELLED' };
  }

  exportCalendarIcs() {
    const { events } = this.listCalendarEvents();
    return exportCalendarToIcs(events);
  }

  // ==================== SYSTEM 13: REMINDERS ====================
  listReminders() {
    const rows = this.db.prepare('SELECT * FROM sys13_reminders ORDER BY next_trigger_at ASC').all();
    const occs = this.db.prepare('SELECT * FROM sys13_reminder_occurrences ORDER BY triggered_at DESC LIMIT 30').all();
    return {
      items: rows.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        reminderType: r.reminder_type,
        sourceEntityType: r.source_entity_type,
        sourceEntityId: r.source_entity_id,
        triggerAt: r.trigger_at,
        timeZone: r.trigger_time_zone,
        recurrenceRule: r.recurrence_rule,
        condition: r.condition_json ? JSON.parse(r.condition_json) : null,
        snoozeCount: r.snooze_count,
        status: r.status,
        nextTriggerAt: r.next_trigger_at,
        version: r.version
      })),
      occurrences: occs
    };
  }

  createReminder(body) {
    if (body.condition) {
      // Validate allowlisted DSL immediately
      evaluateReminderCondition(body.condition, { stockQty: 0 });
    }
    const id = `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const triggerAt = body.triggerAt || new Date(Date.now() + 3600_000).toISOString();
    this.db.prepare(`
      INSERT INTO sys13_reminders (id, title, description, reminder_type, source_entity_type, source_entity_id, trigger_at, trigger_time_zone, recurrence_rule, condition_json, status, next_trigger_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
    `).run(id, body.title, body.description || '', body.reminderType || 'TIME', body.sourceEntityType || null, body.sourceEntityId || null, triggerAt, body.timeZone || 'Europe/Istanbul', body.recurrenceRule || null, body.condition ? JSON.stringify(body.condition) : null, triggerAt, nowIso);
    this._recordAudit('reminder.created', body.actorId || 'usr_admin', 'REMINDER', id, { title: body.title });
    return { id, status: 'ACTIVE', nextTriggerAt: triggerAt };
  }

  snoozeReminder(id, minutes = 30) {
    const row = this.db.prepare('SELECT * FROM sys13_reminders WHERE id = ?').get(id);
    if (!row) return { error: 'REMINDER_NOT_FOUND' };
    const snoozed = computeReminderSnooze({ id: row.id, snoozeCount: row.snooze_count, recurrenceRule: row.recurrence_rule }, minutes);
    this.db.prepare(`UPDATE sys13_reminders SET status = 'SNOOZED', snooze_count = ?, next_trigger_at = ?, version = version + 1 WHERE id = ?`).run(snoozed.snoozeCount, snoozed.nextTriggerAt, id);
    return snoozed;
  }

  triggerReminder(id) {
    const row = this.db.prepare('SELECT * FROM sys13_reminders WHERE id = ?').get(id);
    if (!row) return { error: 'REMINDER_NOT_FOUND' };
    const nowIso = new Date().toISOString();
    const ntfRes = this.createNotification({
      category: 'reminders',
      type: 'reminder.fired',
      priority: 'HIGH',
      titleParams: { title: row.title, entityLabel: row.source_entity_id || '' },
      relatedEntityType: row.source_entity_type || 'REMINDER',
      relatedEntityId: row.source_entity_id || row.id,
      deduplicationKey: `reminder.fired:${row.id}:${row.next_trigger_at}`
    });
    const occId = `rocc_${Date.now()}`;
    this.db.prepare(`INSERT INTO sys13_reminder_occurrences (id, reminder_id, scheduled_for, triggered_at, outcome, notification_id) VALUES (?, ?, ?, ?, 'fired', ?)`).run(occId, row.id, row.next_trigger_at, nowIso, ntfRes.notification?.id || ntfRes.notificationId);
    this.db.prepare(`UPDATE sys13_reminders SET last_triggered_at = ?, version = version + 1 WHERE id = ?`).run(nowIso, row.id);
    return { occurrenceId: occId, outcome: 'fired', notification: ntfRes };
  }

  // ==================== SYSTEM 14: TASKS ====================
  listTasks() {
    const rows = this.db.prepare('SELECT * FROM sys14_tasks ORDER BY created_at DESC').all();
    return {
      items: rows.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        status: r.status,
        priority: r.priority,
        assigneeId: r.assignee_id,
        dueAt: r.due_at,
        sourceEntityType: r.source_entity_type,
        sourceEntityId: r.source_entity_id,
        checklist: JSON.parse(r.checklist_json || '[]'),
        dependsOnIds: JSON.parse(r.depends_on_json || '[]'),
        version: r.version,
        completedAt: r.completed_at,
        createdAt: r.created_at
      }))
    };
  }

  createTask(body) {
    const id = `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const dependsOnIds = Array.isArray(body.dependsOnIds) ? body.dependsOnIds : [];
    const allTasks = this.listTasks().items;
    for (const depId of dependsOnIds) {
      if (hasTaskDependencyCycle(allTasks, id, depId)) {
        return { httpStatus: 409, ok: false, code: 'DEPENDENCY_CYCLE_REJECTED', reason: 'Görev bağımlılık döngüsü engellendi.' };
      }
    }
    const checklist = Array.isArray(body.checklist) ? body.checklist : [];
    this.db.prepare(`
      INSERT INTO sys14_tasks (id, title, description, status, priority, assignee_id, due_at, source_entity_type, source_entity_id, checklist_json, depends_on_json, version, created_at)
      VALUES (?, ?, ?, 'READY', ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, body.title, body.description || '', body.priority || 'NORMAL', body.assigneeId || 'usr_operator', body.dueAt || null, body.sourceEntityType || null, body.sourceEntityId || null, JSON.stringify(checklist), JSON.stringify(dependsOnIds), nowIso);
    this._recordAudit('task.created.v1', body.actorId || 'usr_admin', 'TASK', id, { title: body.title });
    return { httpStatus: 201, ok: true, id, status: 'READY', version: 1 };
  }

  transitionTask(id, body) {
    const all = this.listTasks().items;
    const map = new Map(all.map((t) => [t.id, t]));
    const target = map.get(id);
    if (!target) return { httpStatus: 404, ok: false, code: 'TASK_NOT_FOUND' };
    const result = transitionTaskState(target, body.targetStatus, { allTasksById: map, expectedVersion: body.expectedVersion });
    if (!result.ok) {
      return { httpStatus: result.conflict ? 409 : 422, ...result };
    }
    this.db.prepare(`UPDATE sys14_tasks SET status = ?, version = ?, completed_at = ? WHERE id = ?`).run(result.task.status, result.task.version, result.task.completedAt, id);
    this._recordAudit('task.transitioned', body.actorId || 'usr_admin', 'TASK', id, { to: result.task.status });
    return { httpStatus: 200, ok: true, task: result.task };
  }

  addTaskDependency(id, dependsOnId) {
    const all = this.listTasks().items;
    const target = all.find((t) => t.id === id);
    if (!target) return { httpStatus: 404, ok: false, code: 'TASK_NOT_FOUND' };
    if (hasTaskDependencyCycle(all, id, dependsOnId)) {
      return { httpStatus: 409, ok: false, code: 'DEPENDENCY_CYCLE_REJECTED', reason: `Döngüsel bağımlılık reddedildi: ${id} -> ${dependsOnId}` };
    }
    const nextDeps = Array.from(new Set([...target.dependsOnIds, dependsOnId]));
    this.db.prepare(`UPDATE sys14_tasks SET depends_on_json = ?, version = version + 1 WHERE id = ?`).run(JSON.stringify(nextDeps), id);
    return { httpStatus: 200, ok: true, id, dependsOnIds: nextDeps };
  }

  toggleTaskChecklistItem(taskId, itemId) {
    const row = this.db.prepare('SELECT checklist_json FROM sys14_tasks WHERE id = ?').get(taskId);
    if (!row) return { httpStatus: 404, ok: false };
    const items = JSON.parse(row.checklist_json || '[]').map((c) => c.id === itemId ? { ...c, done: !c.done } : c);
    this.db.prepare('UPDATE sys14_tasks SET checklist_json = ?, version = version + 1 WHERE id = ?').run(JSON.stringify(items), taskId);
    return { httpStatus: 200, ok: true, checklist: items };
  }

  // ==================== SYSTEM 15: SMART WIDGETS ====================
  getSmartWidgetDashboard({ role = 'Owner', userId = 'usr_admin' } = {}) {
    const snap = this.store.getOperationalSnapshot();
    const ntfs = this.listNotifications().items;
    const tasks = this.listTasks().items;
    const reminders = this.listReminders().items;
    const fin = this.getFinanceOverview();
    const acct = this.getAccountingOverview();
    const layoutRow = this.db.prepare('SELECT * FROM sys15_widget_layouts WHERE user_id = ?').get(userId);
    const activeLayout = layoutRow ? JSON.parse(layoutRow.widget_types_json) : (WIDGET_ROLE_PRESETS[role] || WIDGET_ROLE_PRESETS.Operator);

    const projected = projectSmartWidgets({
      role,
      products: snap.products,
      notifications: ntfs,
      tasks,
      reminders,
      orders: snap.purchaseOrders || [],
      cashflow: fin.cashflow,
      cariSummary: acct.summary
    });

    const permittedCatalog = SMART_WIDGET_CATALOG.filter((w) =>
      w.requiredPermissions.every((perm) => authorizeCapability({ capabilityId: perm, role }).allowed)
    );

    return {
      role,
      activeLayout,
      widgets: projected,
      catalog: permittedCatalog,
      rolePresets: WIDGET_ROLE_PRESETS
    };
  }

  saveWidgetLayout(userId = 'usr_admin', body) {
    const allowedIds = new Set(SMART_WIDGET_CATALOG.map((w) => w.widgetType));
    const filtered = (body.widgetTypes || []).filter((id) => allowedIds.has(id));
    this.db.prepare(`
      INSERT INTO sys15_widget_layouts (user_id, role, widget_types_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, widget_types_json = excluded.widget_types_json, updated_at = excluded.updated_at
    `).run(userId, body.role || 'Owner', JSON.stringify(filtered), new Date().toISOString());
    return { userId, activeLayout: filtered };
  }

  // ==================== SYSTEM 16: CALCULATIONS ====================
  evaluateCalculation(body) {
    const type = String(body.calculationType || 'KDV').toUpperCase();
    if (type === 'KDV') {
      const res = computeKdvBreakdown(body.inputs || body);
      return createCalculationEnvelope({ calculationType: 'KDV', normalizedInputs: body.inputs || body, result: res, trace: res.trace });
    }
    if (type === 'MARGIN') {
      const { costMinor, sellMinor } = body.inputs || body;
      const res = computeMarginAndMarkup(costMinor, sellMinor);
      return createCalculationEnvelope({ calculationType: 'MARGIN', normalizedInputs: { costMinor, sellMinor }, result: res, trace: [`Kâr: ${res.profitMinor} kuruş`, `Marj: %${res.marginPct}`, `Markup: %${res.markupPct}`] });
    }
    if (type === 'WAC') {
      const i = body.inputs || body;
      const wacMinor = computeWeightedAverageCost(i.existingQty, i.existingUnitCostMinor, i.incomingQty, i.incomingUnitCostMinor);
      return createCalculationEnvelope({ calculationType: 'WAC', normalizedInputs: i, result: { wacMinor }, trace: [`Ağırlıklı Ortalama Maliyet: ${wacMinor} kuruş`] });
    }
    if (type === 'INVENTORY_MATH') {
      const i = body.inputs || body;
      const res = computeInventoryMath(i);
      return createCalculationEnvelope({ calculationType: 'INVENTORY_MATH', normalizedInputs: i, result: res, trace: [`EOQ: ${res.eoq}`, `Güvenlik Stoğu: ${res.safetyStock}`, `Yeniden Sipariş Noktası (ROP): ${res.reorderPoint}`, `Stok Yeterlilik Günü: ${res.daysOfCover}`] });
    }
    if (type === 'LANDED_COST') {
      const res = allocateLandedCosts(body.inputs || body);
      return createCalculationEnvelope({ calculationType: 'LANDED_COST', normalizedInputs: body.inputs || body, result: res, trace: [`Toplam ek maliyet (${res.totalExtraMinor} kuruş) ${res.basis} bazında dağıtıldı.`] });
    }
    if (type === 'UNIT_CONVERT') {
      const i = body.inputs || body;
      const converted = convertUnit(i.value, i.fromUnit, i.toUnit, { supplierPackSize: i.supplierPackSize });
      return createCalculationEnvelope({ calculationType: 'UNIT_CONVERT', normalizedInputs: i, result: { converted, toUnit: i.toUnit }, trace: [`${i.value} ${i.fromUnit} = ${converted} ${i.toUnit}`] });
    }
    if (type === 'EXPRESSION') {
      const expr = (body.inputs || body).expression;
      const value = evaluateSafeExpression(expr);
      return createCalculationEnvelope({ calculationType: 'EXPRESSION', normalizedInputs: { expression: expr }, result: { value }, trace: [`Güvenli AST çözümlemesi: ${expr} = ${value}`] });
    }
    throw new RangeError(`Bilinmeyen hesaplama türü: ${type}`);
  }

  // ==================== SYSTEM 17: FINANCE ====================
  getFinanceOverview() {
    const accounts = this.db.prepare('SELECT * FROM sys17_financial_accounts').all();
    const transactions = this.db.prepare('SELECT * FROM sys17_financial_transactions ORDER BY created_at DESC').all();
    const allocations = this.db.prepare('SELECT * FROM sys17_payment_allocations ORDER BY created_at DESC').all();
    const postedEntries = transactions
      .filter((t) => t.status === 'posted' || t.status === 'reconciled')
      .map((t) => ({ type: t.transaction_type, amountMinor: t.amount_minor, category: t.category }));
    const cashflow = computeCashflowSummary(postedEntries);
    const totalOpening = accounts.reduce((s, a) => s + a.opening_balance_minor, 0);
    const currentBalanceMinor = totalOpening + cashflow.netCashflowMinor;
    const pendingOutflows = transactions.filter((t) => t.status === 'approved' && t.transaction_type === 'OUTFLOW').map((t) => ({ amountMinor: t.amount_minor }));
    const forecast = buildCashflowForecast({ currentBalanceMinor, scheduledInflows: [], scheduledOutflows: pendingOutflows });
    return {
      accounts,
      transactions,
      allocations,
      cashflow,
      currentBalanceMinor,
      forecast
    };
  }

  createPaymentDraft(body) {
    const idempotencyKey = body.idempotencyKey || `idem_pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const existing = this.db.prepare('SELECT * FROM sys17_financial_transactions WHERE idempotency_key = ?').get(idempotencyKey);
    if (existing) return { httpStatus: 200, idempotentReplay: true, transaction: existing };

    const id = `ftx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO sys17_financial_transactions (id, transaction_type, account_id, amount_minor, currency_code, counterparty_id, source_document_type, source_document_id, description, category, status, created_by, idempotency_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)
    `).run(id, body.transactionType || 'OUTFLOW', body.accountId || 'acc_try_main', Number(body.amountMinor), body.currencyCode || 'TRY', body.counterpartyId || null, body.sourceDocumentType || 'SUPPLIER_INVOICE', body.sourceDocumentId || null, body.description || 'Ödeme Taslağı', body.category || 'Tedarik', body.actorId || 'usr_finance', idempotencyKey, nowIso);
    this._recordAudit('finance.payment.drafted', body.actorId || 'usr_finance', 'FINANCE_TX', id, { amountMinor: body.amountMinor });
    return { httpStatus: 201, idempotentReplay: false, transaction: this.db.prepare('SELECT * FROM sys17_financial_transactions WHERE id = ?').get(id) };
  }

  transitionPayment(id, nextStatus, body = {}) {
    const row = this.db.prepare('SELECT * FROM sys17_financial_transactions WHERE id = ?').get(id);
    if (!row) return { httpStatus: 404, ok: false, code: 'PAYMENT_NOT_FOUND' };
    const res = transitionFinancialTransaction({ ...row, status: row.status, version: row.version }, nextStatus, { actorId: body.actorId || 'usr_owner' });
    if (!res.ok) return { httpStatus: 409, ...res };

    this.db.prepare(`UPDATE sys17_financial_transactions SET status = ?, approved_by = COALESCE(?, approved_by), posted_at = COALESCE(?, posted_at), version = ? WHERE id = ?`)
      .run(res.transaction.status, res.transaction.approvedBy || null, res.transaction.postedAt || null, res.transaction.version, id);

    // Cross-system integration (Section 18.7 & 22): Posting a payment creates Cari entry + Balanced Journal Entry!
    let generatedJournal = null;
    if (res.transaction.status === 'posted' && row.counterparty_id) {
      const nowIso = new Date().toISOString();
      const docType = row.transaction_type === 'INFLOW' ? 'CUSTOMER_RECEIPT' : 'SUPPLIER_PAYMENT';
      const jDraft = buildJournalFromBusinessDocument({
        documentType: docType,
        documentId: row.id,
        netMinor: row.amount_minor,
        vatMinor: 0,
        partnerId: row.counterparty_id,
        periodId: '2026-12'
      });
      const postedJ = this.createAndPostJournal(jDraft, { autoPost: true, actorId: body.actorId || 'usr_finance' });
      generatedJournal = postedJ.journal || null;

      this.db.prepare(`
        INSERT INTO sys18_partner_ledger_entries (id, partner_id, document_type, document_id, debit_minor, credit_minor, due_at, journal_entry_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(`ple_${row.id}`, row.counterparty_id, docType, row.id, row.transaction_type === 'OUTFLOW' ? row.amount_minor : 0, row.transaction_type === 'INFLOW' ? row.amount_minor : 0, nowIso, generatedJournal?.id || null, nowIso);

      if (body.targetDocumentTotalMinor && row.source_document_id) {
        const already = this.db.prepare('SELECT COALESCE(SUM(allocated_minor), 0) AS s FROM sys17_payment_allocations WHERE target_document_id = ?').get(row.source_document_id).s;
        const alloc = allocatePaymentToDocument({
          paymentTransaction: { status: 'posted' },
          targetDocumentTotalMinor: body.targetDocumentTotalMinor,
          alreadyAllocatedMinor: already,
          requestedAllocationMinor: row.amount_minor
        });
        if (alloc.ok) {
          this.db.prepare('INSERT INTO sys17_payment_allocations (id, payment_transaction_id, target_document_id, allocated_minor, created_at) VALUES (?, ?, ?, ?, ?)').run(`alloc_${Date.now()}`, row.id, row.source_document_id, row.amount_minor, nowIso);
        }
      }
    }

    this._recordAudit(`finance.payment.${nextStatus}`, body.actorId || 'usr_owner', 'FINANCE_TX', id, { journalId: generatedJournal?.id });
    return { httpStatus: 200, ok: true, transaction: this.db.prepare('SELECT * FROM sys17_financial_transactions WHERE id = ?').get(id), generatedJournal };
  }

  // ==================== SYSTEM 18: ACCOUNTING & CARİ ====================
  getAccountingOverview() {
    const partners = this.db.prepare('SELECT * FROM sys18_business_partners').all();
    const entries = this.db.prepare('SELECT * FROM sys18_partner_ledger_entries ORDER BY created_at DESC').all();
    const periods = this.db.prepare('SELECT * FROM sys18_accounting_periods ORDER BY id DESC').all();
    const journals = this.db.prepare('SELECT * FROM sys18_journal_entries ORDER BY created_at DESC').all().map((j) => ({
      ...j,
      lines: JSON.parse(j.lines_json || '[]')
    }));

    let receivableMinor = 0;
    let payableMinor = 0;
    const partnerBalances = partners.map((p) => {
      const pEntries = entries.filter((e) => e.partner_id === p.id);
      const bal = computeCariBalance(pEntries.map((e) => ({ debitMinor: e.debit_minor, creditMinor: e.credit_minor })));
      if (bal.netBalanceMinor > 0) receivableMinor += bal.netBalanceMinor;
      else payableMinor += Math.abs(bal.netBalanceMinor);
      const openInvoices = pEntries
        .filter((e) => e.document_type.includes('INVOICE'))
        .map((e) => ({ totalMinor: Math.max(e.debit_minor, e.credit_minor), paidMinor: 0, dueAt: e.due_at }));
      return {
        ...p,
        roles: JSON.parse(p.roles_json || '[]'),
        balance: bal,
        aging: computeCariAgingBuckets(openInvoices)
      };
    });

    return {
      partners: partnerBalances,
      periods,
      journals,
      summary: { receivableMinor, payableMinor, netPartnerPositionMinor: receivableMinor - payableMinor }
    };
  }

  createAndPostJournal(body, { autoPost = false, actorId = 'usr_accountant' } = {}) {
    const period = this.db.prepare('SELECT * FROM sys18_accounting_periods WHERE id = ?').get(body.periodId || '2026-12');
    const validation = validateJournalEntry(body, { periodStatus: period?.status || 'OPEN' });
    if (!validation.valid) {
      return { httpStatus: 422, ok: false, validation };
    }
    const id = `jrn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const journalNumber = `YEV-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const nowIso = new Date().toISOString();
    const status = autoPost ? 'POSTED' : 'DRAFT';
    this.db.prepare(`
      INSERT INTO sys18_journal_entries (id, journal_number, period_id, source_document_type, source_document_id, description, status, lines_json, posted_at, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, journalNumber, body.periodId || '2026-12', body.sourceDocumentType || 'MANUAL', body.sourceDocumentId || null, body.description || 'Yevmiye Fişi', status, JSON.stringify(body.lines), autoPost ? nowIso : null, actorId, nowIso);
    this._recordAudit(autoPost ? 'accounting.journal.posted.v1' : 'accounting.journal.drafted', actorId, 'JOURNAL', id, { journalNumber, debitTotal: validation.debitTotal });
    return {
      httpStatus: 201,
      ok: true,
      validation,
      journal: { id, journalNumber, periodId: body.periodId || '2026-12', status, lines: body.lines, postedAt: autoPost ? nowIso : null }
    };
  }

  postJournal(id, actorId = 'usr_accountant') {
    const row = this.db.prepare('SELECT * FROM sys18_journal_entries WHERE id = ?').get(id);
    if (!row) return { httpStatus: 404, ok: false, code: 'JOURNAL_NOT_FOUND' };
    if (row.status === 'POSTED') return { httpStatus: 200, ok: true, idempotentReplay: true, journal: { ...row, lines: JSON.parse(row.lines_json) } };
    const period = this.db.prepare('SELECT * FROM sys18_accounting_periods WHERE id = ?').get(row.period_id);
    const lines = JSON.parse(row.lines_json);
    const validation = validateJournalEntry({ lines }, { periodStatus: period?.status || 'OPEN' });
    if (!validation.valid) return { httpStatus: 422, ok: false, validation };
    const nowIso = new Date().toISOString();
    this.db.prepare(`UPDATE sys18_journal_entries SET status = 'POSTED', posted_at = ? WHERE id = ?`).run(nowIso, id);
    this._recordAudit('accounting.journal.posted.v1', actorId, 'JOURNAL', id, { journalNumber: row.journal_number });
    return { httpStatus: 200, ok: true, journal: { ...row, status: 'POSTED', posted_at: nowIso, lines } };
  }

  reverseJournal(id, body = {}) {
    const row = this.db.prepare('SELECT * FROM sys18_journal_entries WHERE id = ?').get(id);
    if (!row) return { httpStatus: 404, ok: false, code: 'JOURNAL_NOT_FOUND' };
    if (row.status !== 'POSTED') return { httpStatus: 409, ok: false, code: 'ONLY_POSTED_REVERSIBLE' };
    const period = this.db.prepare('SELECT * FROM sys18_accounting_periods WHERE id = ?').get(row.period_id);
    if (period?.status === 'CLOSED') return { httpStatus: 422, ok: false, code: 'ACCOUNTING_PERIOD_CLOSED' };

    const rev = createReversalJournalEntry({
      id: row.id,
      journalNumber: row.journal_number,
      periodId: row.period_id,
      sourceDocumentType: row.source_document_type,
      sourceDocumentId: row.source_document_id,
      status: row.status,
      lines: JSON.parse(row.lines_json)
    }, { reason: body.reason || 'Ters Kayıt', actorId: body.actorId || 'usr_accountant' });

    this.db.prepare(`
      INSERT INTO sys18_journal_entries (id, journal_number, period_id, source_document_type, source_document_id, description, status, reversal_of_id, lines_json, posted_at, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'POSTED', ?, ?, ?, ?, ?)
    `).run(rev.id, rev.journalNumber, rev.periodId, rev.sourceDocumentType, rev.sourceDocumentId, rev.description, rev.reversalOfId, JSON.stringify(rev.lines), rev.postedAt, rev.createdBy, rev.postedAt);
    this._recordAudit('accounting.journal.reversed', rev.createdBy, 'JOURNAL', rev.id, { reversalOfId: row.id });
    return { httpStatus: 201, ok: true, reversalJournal: rev };
  }

  closeAccountingPeriod(periodId, actorId = 'usr_accountant') {
    const nowIso = new Date().toISOString();
    this.db.prepare(`UPDATE sys18_accounting_periods SET status = 'CLOSED', closed_at = ? WHERE id = ?`).run(nowIso, periodId);
    this._recordAudit('accounting.period.closed.v1', actorId, 'PERIOD', periodId, { closedAt: nowIso });
    return { periodId, status: 'CLOSED', closedAt: nowIso };
  }

  // ==================== SYSTEM 19, 20 & 21: INVENTORY EXT, PROCUREMENT & BARCODE ====================
  getInventoryAnalytics() {
    const snap = this.store.getOperationalSnapshot();
    const reservations = this.db.prepare(`SELECT * FROM sys19_stock_reservations WHERE status = 'ACTIVE'`).all();
    const resByPart = new Map();
    for (const r of reservations) {
      resByPart.set(r.part_id, (resByPart.get(r.part_id) || 0) + r.quantity_millis);
    }
    const abc = classifyAbcInventory(snap.products.map((p) => ({
      id: p.partId || p.id,
      sku: p.sku,
      name: p.name,
      quantity: (p.onHandMilli ?? p.stockMillis ?? 0) / 1000,
      unitCostMinor: p.referenceCostMinor ?? p.unitPriceMinor ?? 0
    })));
    const availability = snap.products.map((p) => {
      const pid = p.partId || p.id;
      return {
        partId: pid,
        sku: p.sku,
        name: p.name,
        ...computeStockAvailability({
          onHandMillis: p.onHandMilli ?? p.stockMillis ?? 0,
          reservedMillis: resByPart.get(pid) || 0,
          incomingMillis: 0
        })
      };
    });
    return { abc, availability, activeReservations: reservations };
  }

  reserveStock(body) {
    const id = `rsv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const qtyMillis = Math.round(Number(body.quantity || 1) * 1000);
    this.db.prepare(`
      INSERT INTO sys19_stock_reservations (id, part_id, location_id, quantity_millis, reference_id, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?)
    `).run(id, body.partId, body.locationId || 'loc_a1', qtyMillis, body.referenceId || null, nowIso);
    this._recordAudit('inventory.stock.reserved.v1', body.actorId || 'usr_operator', 'STOCK_RESERVATION', id, { partId: body.partId, qtyMillis });
    return { id, partId: body.partId, quantityMillis: qtyMillis, status: 'ACTIVE' };
  }

  reconcileStocktake(body) {
    const rec = reconcileStockCount(Number(body.expectedQty), Number(body.countedQty), Number(body.unitCostMinor || 0));
    this._recordAudit('inventory.stocktake.evaluated', body.actorId || 'usr_operator', 'PRODUCT', body.partId || 'unknown', rec);
    return rec;
  }

  getProcurementOverview() {
    const requests = this.db.prepare('SELECT * FROM sys20_purchase_requests ORDER BY created_at DESC').all();
    const receipts = this.db.prepare('SELECT * FROM sys20_goods_receipts ORDER BY created_at DESC').all();
    const snap = this.store.getOperationalSnapshot();
    return {
      requests,
      receipts,
      suppliers: snap.suppliers || [],
      purchaseOrders: snap.purchaseOrders || [],
      quotations: snap.quotations || []
    };
  }

  createPurchaseRequest(body) {
    const id = `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const reqNo = `TLP-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const nowIso = new Date().toISOString();
    const qtyMillis = Math.round(Number(body.quantity || 1) * 1000);
    this.db.prepare(`
      INSERT INTO sys20_purchase_requests (id, request_number, part_id, quantity_millis, requester_id, status, notes, created_at)
      VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?)
    `).run(id, reqNo, body.partId, qtyMillis, body.requesterId || 'usr_operator', body.notes || '', nowIso);
    this._recordAudit('procurement.request.created', body.requesterId || 'usr_operator', 'PURCHASE_REQUEST', id, { reqNo });
    return { id, requestNumber: reqNo, status: 'OPEN' };
  }

  compareQuotes(body) {
    return normalizeAndCompareSupplierQuotes(body.quotes || [], { requestedBaseQty: Number(body.requestedBaseQty || 10) });
  }

  evaluateProcurementApproval(body) {
    return validateProcurementApproval(body);
  }

  acceptGoodsReceipt(body) {
    const idem = body.idempotencyKey || `idem_grn_${Date.now()}`;
    const existing = this.db.prepare('SELECT * FROM sys20_goods_receipts WHERE idempotency_key = ?').get(idem);
    if (existing) return { httpStatus: 200, idempotentReplay: true, receipt: existing };

    // Atomically create authoritative stock receipt via core Sync command engine!
    const syncRes = this.store.executeSyncCommand({
      idempotencyKey: `mov_${idem}`,
      deviceId: body.deviceId || 'srv_procurement',
      platform: 'BACKEND',
      actorId: body.actorId || 'usr_operator',
      commandType: 'STOCK_RECEIPT',
      aggregateType: 'product',
      aggregateId: body.partId,
      payload: {
        partId: body.partId,
        locationId: body.locationId || 'loc_a1',
        quantityMilli: Math.round(Number(body.receivedQty || 1) * 1000),
        reason: `Mal Kabul (${body.poId || 'PO'})`
      }
    });
    const grnId = `grn_${Date.now()}`;
    const nowIso = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO sys20_goods_receipts (id, po_id, part_id, received_qty_millis, location_id, movement_id, idempotency_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(grnId, body.poId || 'PO-MANUAL', body.partId, Math.round(Number(body.receivedQty || 1) * 1000), body.locationId || 'loc_a1', syncRes.movementId || null, idem, nowIso);
    this._recordAudit('procurement.receipt.accepted.v1', body.actorId || 'usr_operator', 'GOODS_RECEIPT', grnId, { poId: body.poId, syncStatus: syncRes.status });
    return { httpStatus: 201, idempotentReplay: false, receiptId: grnId, stockSync: syncRes };
  }

  evaluateInvoiceMatch(body) {
    const match = evaluateThreeWayMatch(body);
    const scorecard = body.scorecardInput ? computeSupplierScorecard(body.scorecardInput) : null;
    return { match, scorecard };
  }

  resolveBarcode(body) {
    const role = body.role || 'Operator';
    const auth = authorizeCapability({ capabilityId: 'inventory.barcode.resolve', role });
    const snap = this.store.getOperationalSnapshot();
    const products = snap.products.map((p) => ({
      id: p.partId || p.id,
      sku: p.sku,
      name: p.name,
      unit: p.unitSymbol || p.unit || 'adet',
      barcode: p.primaryBarcode || p.barcode || '',
      stock_millis: p.onHandMilli ?? p.stockMillis ?? 0
    }));
    const barcodes = this.db.prepare('SELECT * FROM sys21_stock_barcodes').all().map((b) => ({
      id: b.id,
      stockItemId: b.stock_item_id,
      rawValue: b.raw_value,
      normalizedValue: b.normalized_value,
      format: b.format,
      identifierType: b.identifier_type,
      supplierId: b.supplier_id,
      status: b.status
    }));
    const result = resolveBarcodeIdentifier({
      rawValue: body.rawValue,
      products,
      barcodes,
      supplierContextId: body.supplierContextId || null,
      authorized: auth.allowed
    });
    const enrichedCandidates = (result.candidates || []).map((c) => {
      const p = products.find((x) => x.id === c.stockItemId);
      const resRow = this.db.prepare(`SELECT COALESCE(SUM(quantity_millis), 0) AS s FROM sys19_stock_reservations WHERE part_id = ? AND status = 'ACTIVE'`).get(c.stockItemId);
      const avail = computeStockAvailability({ onHandMillis: p?.stock_millis ?? 0, reservedMillis: resRow?.s ?? 0 });
      return { ...c, ...avail };
    });
    return {
      ...result,
      candidates: enrichedCandidates,
      matchedItem: enrichedCandidates.length === 1 ? enrichedCandidates[0] : null,
      autoCommittedTransaction: false
    };
  }

  assignBarcode(body) {
    const id = `bc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const norm = String(body.rawValue || '').trim().toUpperCase();
    this.db.prepare(`
      INSERT INTO sys21_stock_barcodes (id, stock_item_id, raw_value, normalized_value, format, identifier_type, supplier_id, is_primary, is_verified, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
    `).run(id, body.stockItemId, body.rawValue, norm, body.format || 'EAN_13', body.identifierType || 'gtin', body.supplierId || null, body.isPrimary ? 1 : 0, new Date().toISOString());
    this._recordAudit('barcode.assigned', body.actorId || 'usr_operator', 'STOCK_BARCODE', id, { stockItemId: body.stockItemId, rawValue: body.rawValue });
    return { id, stockItemId: body.stockItemId, rawValue: body.rawValue, normalizedValue: norm };
  }

  // ==================== SECTION 29 COMPLETENESS METHODS ====================
  updateCalendarEvent(eventId, body) {
    const existing = this.db.prepare('SELECT * FROM sys12_calendar_events WHERE id = ?').get(eventId);
    if (!existing) return { ok: false, httpStatus: 404, code: 'EVENT_NOT_FOUND' };
    this.db.prepare(`
      UPDATE sys12_calendar_events SET
        title = COALESCE(?, title),
        start_local_date = COALESCE(?, start_local_date),
        local_time = COALESCE(?, local_time),
        start_at = COALESCE(?, start_at),
        end_at = COALESCE(?, end_at),
        version = version + 1
      WHERE id = ?
    `).run(body.title ?? null, body.startLocalDate ?? null, body.localTime ?? null, body.startAt ?? null, body.endAt ?? null, eventId);
    this._recordAudit('calendar.event.updated.v1', body.actorId || 'usr_admin', 'CALENDAR_EVENT', eventId, body);
    return { ok: true, httpStatus: 200, event: this.db.prepare('SELECT * FROM sys12_calendar_events WHERE id = ?').get(eventId) };
  }

  assignTask(taskId, { assigneeId, actorId = 'usr_admin' }) {
    const existing = this.db.prepare('SELECT * FROM sys14_tasks WHERE id = ?').get(taskId);
    if (!existing) return { ok: false, httpStatus: 404, code: 'TASK_NOT_FOUND' };
    this.db.prepare('UPDATE sys14_tasks SET assignee_id = ?, version = version + 1, updated_at = ? WHERE id = ?')
      .run(assigneeId || 'usr_operator', new Date().toISOString(), taskId);
    this._recordAudit('task.assigned.v1', actorId, 'TASK', taskId, { previousAssignee: existing.assignee_id, assigneeId });
    return { ok: true, httpStatus: 200, task: this.db.prepare('SELECT * FROM sys14_tasks WHERE id = ?').get(taskId) };
  }

  validateJournalById(journalId) {
    const jrn = this.db.prepare('SELECT * FROM sys18_journal_entries WHERE id = ?').get(journalId);
    if (!jrn) return { ok: false, httpStatus: 404, code: 'JOURNAL_NOT_FOUND' };
    const lines = this.db.prepare('SELECT * FROM sys18_journal_lines WHERE journal_id = ?').all(journalId).map((l) => ({
      accountId: l.account_id,
      debitMinor: l.debit_minor,
      creditMinor: l.credit_minor
    }));
    const period = this.db.prepare('SELECT status FROM sys18_accounting_periods WHERE id = ?').get(jrn.period_id);
    const val = validateJournalEntry({ lines }, { periodStatus: period?.status || 'OPEN' });
    return { ok: val.valid, httpStatus: val.valid ? 200 : 422, journalId, validation: val };
  }

  createRfq({ title, partId, quantity = 10, invitedSuppliers = [], deadlineAt, actorId = 'usr_buyer' }) {
    const id = `rfq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    this._recordAudit('procurement.rfq.sent.v1', actorId, 'RFQ', id, { title, partId, quantity, invitedSuppliers, deadlineAt });
    return { ok: true, httpStatus: 201, rfq: { id, title: title || 'Teklif Talebi', partId, quantity, invitedSuppliers, deadlineAt: deadlineAt || nowIso, status: 'SENT', createdAt: nowIso } };
  }

  releasePurchaseOrder(orderId, { actorId = 'usr_manager', actorRole = 'Manager' } = {}) {
    const po = this.db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(orderId);
    if (!po) return { ok: false, httpStatus: 404, code: 'PO_NOT_FOUND' };
    const approval = validateProcurementApproval({
      requesterId: po.created_by,
      approverId: actorId,
      approverRole: actorRole,
      totalMinor: po.total_minor
    });
    if (!approval.allowed) {
      return { ok: false, httpStatus: 403, code: 'APPROVAL_REJECTED', approval };
    }
    this.db.prepare(`UPDATE purchase_orders SET status = 'RELEASED', aggregate_version = aggregate_version + 1, updated_at_ms = ? WHERE po_id = ?`)
      .run(Date.now(), orderId);
    this._recordAudit('procurement.order.released.v1', actorId, 'PURCHASE_ORDER', orderId, { poNumber: po.po_number });
    return { ok: true, httpStatus: 200, orderId, status: 'RELEASED' };
  }

  getFullSystemsSnapshot(role = 'Owner') {
    const auditEvents = this.db.prepare('SELECT * FROM sys_audit_events ORDER BY created_at DESC LIMIT 25').all();
    return {
      notifications: this.listNotifications(),
      calendar: this.listCalendarEvents(),
      reminders: this.listReminders(),
      tasks: this.listTasks(),
      widgets: this.getSmartWidgetDashboard({ role }),
      finance: this.getFinanceOverview(),
      accounting: this.getAccountingOverview(),
      inventoryAnalytics: this.getInventoryAnalytics(),
      procurement: this.getProcurementOverview(),
      auditEvents,
      eventEnvelopeSample: createEventEnvelope({
        eventType: 'inventory.stock.received.v1',
        aggregateType: 'StockItem',
        aggregateId: 'part_hid_040',
        aggregateVersion: 1,
        payload: { source: 'central_snapshot' }
      })
    };
  }
}
