import React, { useEffect, useState } from 'react';
import {
  computeKdvBreakdown,
  computeMarginAndMarkup,
  computeInventoryMath,
  convertUnit,
  evaluateSafeExpression,
  evaluateThreeWayMatch,
  SMART_WIDGET_CATALOG,
  projectSmartWidgets
} from '@zaiko/domain-core';
import { SmartIdentifierInput, SmartIdentifierCandidate } from './SmartIdentifierInput';

interface SystemsPanelsProps {
  apiBaseUrl: string;
  products: any[];
  onNotify?: (msg: string) => void;
}

const fmtTry = (minor: number) =>
  `${(Number(minor || 0) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;

/**
 * SYSTEMS 16, 17 & 18 PANEL:
 * - Smart Finance (Accounts, Cashflow Forecast with assumptions, Payment Draft -> Approve -> Post)
 * - Smart Accounting & Cari (Partners, Aging Buckets, Accounting Periods, Double-Entry Journal + Reversal)
 * - Smart Calculation & Mathematics Studio (KDV, Margin/Markup, EOQ/ROP, Unit Conversion, Safe Expression + Audit Trace)
 */
export const FinanceAccountingCalcPanel: React.FC<SystemsPanelsProps> = ({ apiBaseUrl, onNotify }) => {
  const [subTab, setSubTab] = useState<'finance' | 'accounting' | 'calc'>('finance');
  const [finance, setFinance] = useState<any>(null);
  const [accounting, setAccounting] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  // Payment Draft Form
  const [payAmountTry, setPayAmountTry] = useState('1250');
  const [payDesc, setPayDesc] = useState('Tedarikçi fatura ödemesi');
  const [payPartner, setPayPartner] = useState('bp_anadolu');

  // Double-entry Journal Form
  const [jPeriod, setJPeriod] = useState('2026-12');
  const [jDesc, setJDesc] = useState('Depo sarf malzeme tahakkuku');
  const [jDebitAcc, setJDebitAcc] = useState('153');
  const [jCreditAcc, setJCreditAcc] = useState('320');
  const [jAmountTry, setJAmountTry] = useState('2500');
  const [jFeedback, setJFeedback] = useState('');

  // System 16 Calculator State
  const [calcNetTry, setCalcNetTry] = useState('1000');
  const [calcVatPct, setCalcVatPct] = useState('20');
  const [calcDiscPct, setCalcDiscPct] = useState('5');
  const [calcInclusive, setCalcInclusive] = useState(false);
  const [calcExpr, setCalcExpr] = useState('(1250 + 350) * 1.20 / 4');
  const [calcUnitVal, setCalcUnitVal] = useState('3');
  const [calcPackSize, setCalcPackSize] = useState('24');

  const refreshData = async () => {
    setLoading(true);
    try {
      const [fRes, aRes] = await Promise.all([
        fetch(`${apiBaseUrl}/v1/finance/overview`),
        fetch(`${apiBaseUrl}/v1/accounting/overview`)
      ]);
      if (fRes.ok) setFinance(await fRes.json());
      if (aRes.ok) setAccounting(await aRes.json());
    } catch {
      // Offline graceful state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refreshData(); }, [apiBaseUrl]);

  const kdvResult = computeKdvBreakdown({
    netMinor: Math.round(Number(calcNetTry || 0) * 100),
    vatRateBps: Math.round(Number(calcVatPct || 20) * 100),
    discountBps: Math.round(Number(calcDiscPct || 0) * 100),
    taxInclusive: calcInclusive
  });
  const marginResult = computeMarginAndMarkup(Math.round(Number(calcNetTry || 0) * 80), Math.round(Number(calcNetTry || 0) * 100));
  const invMathResult = computeInventoryMath({ annualDemand: 1440, orderCostMinor: 45_000, holdingCostMinorPerUnitYear: 2400, avgDailyDemand: 4, demandStdDev: 1.4, leadTimeDays: 7, currentAvailableQty: 32 });
  let safeExprOut = '';
  try { safeExprOut = String(evaluateSafeExpression(calcExpr)); } catch (e: any) { safeExprOut = e.message; }
  let packConvertOut = '';
  try { packConvertOut = `${convertUnit(Number(calcUnitVal || 0), 'koli', 'adet', { supplierPackSize: Number(calcPackSize || 1) })} adet`; } catch (e: any) { packConvertOut = e.message; }

  const handleCreatePaymentDraft = async () => {
    const res = await fetch(`${apiBaseUrl}/v1/finance/payments/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transactionType: 'OUTFLOW',
        amountMinor: Math.round(Number(payAmountTry || 0) * 100),
        counterpartyId: payPartner,
        description: payDesc,
        idempotencyKey: `ui_pay_${Date.now()}`
      })
    });
    if (res.ok) {
      onNotify?.('Ödeme taslağı oluşturuldu (onay bekliyor).');
      await refreshData();
    }
  };

  const handlePaymentAction = async (id: string, action: 'approve' | 'post') => {
    const res = await fetch(`${apiBaseUrl}/v1/finance/payments/${id}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorId: 'usr_owner' })
    });
    if (res.ok) {
      onNotify?.(action === 'approve' ? 'Ödeme onaylandı.' : 'Ödeme kesinleşti, Cari & Yevmiye otomatik işlendi.');
      await refreshData();
    }
  };

  const handleCreateJournal = async () => {
    setJFeedback('');
    const amt = Math.round(Number(jAmountTry || 0) * 100);
    const res = await fetch(`${apiBaseUrl}/v1/accounting/journals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        periodId: jPeriod,
        description: jDesc,
        autoPost: true,
        lines: [
          { lineNumber: 1, accountCode: jDebitAcc, accountName: 'Borç Hesabı', debitMinor: amt, creditMinor: 0, currencyCode: 'TRY' },
          { lineNumber: 2, accountCode: jCreditAcc, accountName: 'Alacak Hesabı', debitMinor: 0, creditMinor: amt, currencyCode: 'TRY' }
        ]
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setJFeedback(data?.validation?.reason || 'Yevmiye kaydı reddedildi.');
    } else {
      setJFeedback(`Kesinleşti: ${data.journal.journalNumber} (Borç = Alacak dengeli)`);
      onNotify?.(`Yevmiye fişi kesinleşti: ${data.journal.journalNumber}`);
      await refreshData();
    }
  };

  const handleReverseJournal = async (id: string) => {
    const res = await fetch(`${apiBaseUrl}/v1/accounting/journals/${id}/reverse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Kullanıcı düzeltme ters kaydı' })
    });
    if (res.ok) {
      onNotify?.('Değiştirilemez ters yevmiye kaydı (reversal) oluşturuldu.');
      await refreshData();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className={`zk-btn sm ${subTab === 'finance' ? 'primary' : 'secondary'}`} onClick={() => setSubTab('finance')}>
            Sistem 17 • Akıllı Finans & Nakit
          </button>
          <button type="button" className={`zk-btn sm ${subTab === 'accounting' ? 'primary' : 'secondary'}`} onClick={() => setSubTab('accounting')}>
            Sistem 18 • Muhasebe & Cari
          </button>
          <button type="button" className={`zk-btn sm ${subTab === 'calc' ? 'primary' : 'secondary'}`} onClick={() => setSubTab('calc')}>
            Sistem 16 • Hesaplama & Matematik Motoru
          </button>
        </div>
        <button type="button" className="zk-btn sm ghost" onClick={() => void refreshData()}>
          {loading ? 'Yükleniyor...' : 'Verileri Yenile'}
        </button>
      </div>

      {subTab === 'finance' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Kasa & Banka Hesapları + Nakit Tahmini</h3>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginBottom: 8 }}>
              {fmtTry(finance?.currentBalanceMinor ?? 51_750_000)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
              {finance?.forecast?.labelTr || 'Tahmin (Garanti Edilen Bakiye Değildir)'} • Güven: %{finance?.forecast?.confidencePct ?? 78} •
              Öngörülen Bakiye: <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtTry(finance?.forecast?.projectedBalanceMinor ?? 47_490_000)}</strong>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(finance?.accounts || []).map((a: any) => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-subtle)' }}>
                  <span><strong>{a.name}</strong> ({a.account_type})</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtTry(a.opening_balance_minor)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Yeni Ödeme Taslağı (Taslak → Onay → Kesinleştirme)</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input className="zk-input" value={payDesc} onChange={(e) => setPayDesc(e.target.value)} placeholder="Açıklama" />
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="zk-input" type="number" value={payAmountTry} onChange={(e) => setPayAmountTry(e.target.value)} placeholder="Tutar (TL)" style={{ flex: 1 }} />
                <select className="zk-input" value={payPartner} onChange={(e) => setPayPartner(e.target.value)} style={{ flex: 1 }}>
                  <option value="bp_anadolu">Anadolu Rulman A.Ş.</option>
                  <option value="bp_marmara">Marmara Endüstri Ltd.</option>
                </select>
              </div>
              <button type="button" className="zk-btn sm primary" onClick={() => void handleCreatePaymentDraft()}>
                İdempotent Ödeme Taslağı Oluştur
              </button>
            </div>
          </div>

          <div className="zk-card" style={{ padding: 16, gridColumn: '1 / -1' }}>
            <h3 style={{ marginTop: 0 }}>Finans İşlemleri (Kesinleşen İşlemler Silinemez)</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(finance?.transactions || []).map((tx: any) => (
                <div key={tx.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: 10, border: '1px solid var(--border-subtle)', borderRadius: 8 }}>
                  <div>
                    <strong>{tx.description}</strong>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {tx.transaction_type === 'INFLOW' ? 'Giriş' : 'Çıkış'} • Durum: <code>{tx.status}</code> • {tx.source_document_id || '-'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtTry(tx.amount_minor)}</strong>
                    {tx.status === 'draft' && (
                      <button type="button" className="zk-btn sm secondary" onClick={() => void handlePaymentAction(tx.id, 'approve')}>Onayla</button>
                    )}
                    {tx.status === 'approved' && (
                      <button type="button" className="zk-btn sm primary" onClick={() => void handlePaymentAction(tx.id, 'post')}>Kesinleştir & Cari İşle</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'accounting' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Cari Hesaplar & Vade Yaşlandırma</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(accounting?.partners || []).map((p: any) => (
                <div key={p.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{p.display_name}</strong>
                    <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{fmtTry(Math.abs(p.balance.netBalanceMinor))}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Roller: {(p.roles || []).join(', ')} • Yön: <code>{p.balance.direction}</code> • Açık Vade: {fmtTry(p.aging.totalOpenMinor)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Çift Taraflı Yevmiye Fişi (Borç = Alacak + Dönem Kilidi)</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <select className="zk-input" value={jPeriod} onChange={(e) => setJPeriod(e.target.value)}>
                {(accounting?.periods || [{ id: '2026-12', name: 'Aralık 2026', status: 'OPEN' }, { id: '2026-11', name: 'Kasım 2026', status: 'CLOSED' }]).map((per: any) => (
                  <option key={per.id} value={per.id}>{per.name} ({per.status})</option>
                ))}
              </select>
              <input className="zk-input" value={jDesc} onChange={(e) => setJDesc(e.target.value)} placeholder="Yevmiye açıklaması" />
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="zk-input" value={jDebitAcc} onChange={(e) => setJDebitAcc(e.target.value)} placeholder="Borç Hesap (153)" style={{ flex: 1 }} />
                <input className="zk-input" value={jCreditAcc} onChange={(e) => setJCreditAcc(e.target.value)} placeholder="Alacak Hesap (320)" style={{ flex: 1 }} />
                <input className="zk-input" type="number" value={jAmountTry} onChange={(e) => setJAmountTry(e.target.value)} placeholder="TL" style={{ flex: 1 }} />
              </div>
              <button type="button" className="zk-btn sm primary" onClick={() => void handleCreateJournal()}>
                Doğrula ve Yevmiye Kesinleştir
              </button>
              {jFeedback && <div style={{ fontSize: 12, fontWeight: 600 }}>{jFeedback}</div>}
            </div>
          </div>

          <div className="zk-card" style={{ padding: 16, gridColumn: '1 / -1' }}>
            <h3 style={{ marginTop: 0 }}>Kesinleşmiş Yevmiye Defteri (Değiştirilemez — Ters Kayıt Destekli)</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(accounting?.journals || []).map((j: any) => (
                <div key={j.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: 10, borderRadius: 8, background: 'var(--bg-subtle)' }}>
                  <div>
                    <strong>{j.journal_number}</strong> — {j.description}
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Dönem: {j.period_id} • Durum: <code>{j.status}</code> • Satır: {(j.lines || []).length}
                    </div>
                  </div>
                  {j.status === 'POSTED' && !j.reversal_of_id && (
                    <button type="button" className="zk-btn sm secondary" onClick={() => void handleReverseJournal(j.id)}>
                      Ters Kayıt Oluştur
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'calc' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Deterministik KDV, İskonto & Marj (BigInt Kuruş)</h3>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input className="zk-input" type="number" value={calcNetTry} onChange={(e) => setCalcNetTry(e.target.value)} placeholder="Net TL" style={{ flex: 1 }} />
              <input className="zk-input" type="number" value={calcVatPct} onChange={(e) => setCalcVatPct(e.target.value)} placeholder="KDV %" style={{ width: 80 }} />
              <input className="zk-input" type="number" value={calcDiscPct} onChange={(e) => setCalcDiscPct(e.target.value)} placeholder="İsk %" style={{ width: 80 }} />
            </div>
            <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <input type="checkbox" checked={calcInclusive} onChange={(e) => setCalcInclusive(e.target.checked)} />
              KDV Dahil Fiyat Modu
            </label>
            <div style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div>İskonto: <strong>{fmtTry(kdvResult.discountMinor)}</strong></div>
              <div>KDV: <strong>{fmtTry(kdvResult.vatMinor)}</strong></div>
              <div>Genel Toplam: <strong style={{ fontSize: 16 }}>{fmtTry(kdvResult.grossMinor)}</strong></div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Örnek Marj: %{marginResult.marginPct} • Markup: %{marginResult.markupPct} • Politika: <code>{kdvResult.policyVersion}</code></div>
            </div>
          </div>

          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Stok Planlama (EOQ/ROP), Koli Dönüşümü & Güvenli İfade</h3>
            <div style={{ fontSize: 13, marginBottom: 10, fontVariantNumeric: 'tabular-nums' }}>
              EOQ: <strong>{invMathResult.eoq}</strong> • Güvenlik Stoğu: <strong>{invMathResult.safetyStock}</strong> • ROP: <strong>{invMathResult.reorderPoint}</strong> • Yeterlilik: <strong>{invMathResult.daysOfCover} gün</strong>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input className="zk-input" type="number" value={calcUnitVal} onChange={(e) => setCalcUnitVal(e.target.value)} placeholder="Koli" style={{ width: 80 }} />
              <input className="zk-input" type="number" value={calcPackSize} onChange={(e) => setCalcPackSize(e.target.value)} placeholder="Koli içi adet" style={{ width: 110 }} />
              <span style={{ alignSelf: 'center', fontWeight: 600 }}>= {packConvertOut}</span>
            </div>
            <input className="zk-input" value={calcExpr} onChange={(e) => setCalcExpr(e.target.value)} style={{ width: '100%', fontFamily: 'var(--font-mono)', marginBottom: 6 }} />
            <div style={{ fontSize: 13 }}>AST Sonucu (eval yok): <strong>{safeExprOut}</strong></div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * SYSTEMS 11, 12, 13, 14, 15, 20 & 21 WORKSPACE PANEL:
 * - Notifications Inbox + Preferences
 * - Smart Calendar + ICS Export
 * - Smart Reminders (Snooze / Trigger)
 * - Smart Tasks (Checklists + Dependency Guard)
 * - Smart Widget Permission Sandbox (Owner vs Viewer)
 * - System 21 SmartIdentifierInput Barcode/QR Wizard & System 20 3-Way Match
 */
export const WorkNotifCalendarPanel: React.FC<SystemsPanelsProps> = ({ apiBaseUrl, products, onNotify }) => {
  const [subTab, setSubTab] = useState<'inbox' | 'work' | 'widgets_barcode'>('inbox');
  const [sysData, setSysData] = useState<any>(null);
  const [roleView, setRoleView] = useState<'Owner' | 'Manager' | 'Operator' | 'Finance' | 'Viewer'>('Owner');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState('2026-12-14');
  const [newEventAllDay, setNewEventAllDay] = useState(false);
  const [newEventRrule, setNewEventRrule] = useState<string>('');
  const [selectedWidgetIds, setSelectedWidgetIds] = useState<string[]>([
    'inventory.stock_value',
    'inventory.low_stock',
    'finance.cashflow_summary',
    'work.overdue_tasks_reminders'
  ]);
  const [selectedBarcodeItem, setSelectedBarcodeItem] = useState<SmartIdentifierCandidate | null>(null);
  const [matchResult, setMatchResult] = useState<any>(() =>
    evaluateThreeWayMatch({ poQty: 20, poUnitMinor: 125_000, grnQty: 20, invoiceQty: 20, invoiceUnitMinor: 126_000 })
  );

  const loadSnapshot = async (role = roleView) => {
    try {
      const res = await fetch(`${apiBaseUrl}/v1/systems/snapshot?role=${encodeURIComponent(role)}`);
      if (res.ok) {
        const json = await res.json();
        setSysData(json);
        if (Array.isArray(json?.widgets?.activeLayout)) {
          setSelectedWidgetIds(json.widgets.activeLayout);
        }
      }
    } catch {}
  };

  useEffect(() => { void loadSnapshot(roleView); }, [apiBaseUrl, roleView]);

  const projectedLocalWidgets = projectSmartWidgets({
    role: roleView,
    products,
    notifications: sysData?.notifications?.items || [],
    tasks: sysData?.tasks?.items || [],
    reminders: sysData?.reminders?.items || [],
    cashflow: sysData?.finance?.cashflow || { netCashflowMinor: 10_540_000 }
  });

  const handleMarkRead = async (id: string) => {
    await fetch(`${apiBaseUrl}/v1/notifications/${id}/read`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    await loadSnapshot();
  };

  const handleSnoozeReminder = async (id: string) => {
    await fetch(`${apiBaseUrl}/v1/reminders/${id}/snooze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ minutes: 30 }) });
    onNotify?.('Hatırlatıcı 30 dk ertelendi (ana tekrar kuralı korundu).');
    await loadSnapshot();
  };

  const handleTriggerReminder = async (id: string) => {
    await fetch(`${apiBaseUrl}/v1/reminders/${id}/trigger`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    onNotify?.('Hatırlatıcı tetiklendi ve tekilleştirilmiş bildirim oluşturuldu.');
    await loadSnapshot();
  };

  const handleCreateCalendarEvent = async () => {
    if (!newEventTitle.trim()) return;
    await fetch(`${apiBaseUrl}/v1/calendar/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newEventTitle.trim(),
        allDay: newEventAllDay,
        startLocalDate: newEventDate,
        localTime: '09:30',
        startAt: newEventAllDay ? newEventDate : `${newEventDate}T06:30:00.000Z`,
        endAt: newEventAllDay ? newEventDate : `${newEventDate}T07:30:00.000Z`,
        timeZone: 'Europe/Istanbul',
        recurrenceRule: newEventRrule || null
      })
    });
    setNewEventTitle('');
    onNotify?.('DST-güvenli takvim etkinliği oluşturuldu.');
    await loadSnapshot();
  };

  const handleToggleWidget = async (widgetType: string) => {
    const next = selectedWidgetIds.includes(widgetType)
      ? selectedWidgetIds.filter((id) => id !== widgetType)
      : [...selectedWidgetIds, widgetType];
    setSelectedWidgetIds(next);
    await fetch(`${apiBaseUrl}/v1/widgets/layout`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: roleView, widgetTypes: next })
    });
    onNotify?.('Dashboard widget yerleşimi tüm istemciler için kaydedildi.');
  };

  const handleCreateTask = async () => {
    if (!newTaskTitle.trim()) return;
    await fetch(`${apiBaseUrl}/v1/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTaskTitle.trim(),
        checklist: [{ id: 'ck_auto_1', label: 'Fiziki doğrulama tamamlandı', done: false, mandatory: true }]
      })
    });
    setNewTaskTitle('');
    await loadSnapshot();
  };

  const handleToggleChecklist = async (taskId: string, itemId: string) => {
    await fetch(`${apiBaseUrl}/v1/tasks/${taskId}/checklist/${itemId}/toggle`, { method: 'POST' });
    await loadSnapshot();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className={`zk-btn sm ${subTab === 'inbox' ? 'primary' : 'secondary'}`} onClick={() => setSubTab('inbox')}>
          Sistem 11 & 13 • Bildirim Merkezi & Hatırlatıcılar
        </button>
        <button type="button" className={`zk-btn sm ${subTab === 'work' ? 'primary' : 'secondary'}`} onClick={() => setSubTab('work')}>
          Sistem 12 & 14 • Akıllı Takvim & Görevler
        </button>
        <button type="button" className={`zk-btn sm ${subTab === 'widgets_barcode' ? 'primary' : 'secondary'}`} onClick={() => setSubTab('widgets_barcode')}>
          Sistem 15, 20 & 21 • Widgetlar, 3'lü Eşleştirme & Barkod/QR
        </button>
      </div>

      {subTab === 'inbox' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Birleşik Bildirim Kutusu (Okunmamış: {sysData?.notifications?.unreadCount ?? 0})</h3>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
              Sessiz Saatler: {sysData?.notifications?.preferences?.quietStartHour ?? 22}:00 – {sysData?.notifications?.preferences?.quietEndHour ?? 7}:00 ({sysData?.notifications?.preferences?.timeZone ?? 'Europe/Istanbul'})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(sysData?.notifications?.items || []).map((n: any) => (
                <div key={n.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-subtle)', opacity: n.readAt ? 0.7 : 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong>{n.title}</strong>
                    <span style={{ fontSize: 11, fontWeight: 700 }}>{n.priority}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0' }}>{n.body}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                    <span>Teslimat Kayıtları: {(n.deliveries || []).length} kanal</span>
                    {!n.readAt && (
                      <button type="button" className="zk-btn sm ghost" onClick={() => void handleMarkRead(n.id)}>Okundu İşaretle</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Akıllı Hatırlatıcılar (Bildirim & Görevden Ayrık)</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(sysData?.reminders?.items || []).map((r: any) => (
                <div key={r.id} style={{ padding: 10, borderRadius: 8, background: 'var(--bg-subtle)' }}>
                  <strong>{r.title}</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0' }}>
                    Tür: <code>{r.reminderType}</code> • Durum: <code>{r.status}</code> • Erteleme: {r.snoozeCount}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                    <button type="button" className="zk-btn sm secondary" onClick={() => void handleSnoozeReminder(r.id)}>30 dk Ertele</button>
                    <button type="button" className="zk-btn sm primary" onClick={() => void handleTriggerReminder(r.id)}>Şimdi Tetikle</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'work' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
          <div className="zk-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Operasyon Takvimi (Kaynak Bağlantılı)</h3>
              <a className="zk-btn sm secondary" href={`${apiBaseUrl}/v1/calendar/export.ics`} target="_blank" rel="noreferrer">
                ICS Dışa Aktar
              </a>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="zk-input" value={newEventTitle} onChange={(e) => setNewEventTitle(e.target.value)} placeholder="Yeni takvim etkinliği..." style={{ flex: 1 }} />
                <input className="zk-input" type="date" value={newEventDate} onChange={(e) => setNewEventDate(e.target.value)} style={{ width: 138 }} />
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ fontSize: 12, display: 'flex', gap: 4, alignItems: 'center' }}>
                  <input type="checkbox" checked={newEventAllDay} onChange={(e) => setNewEventAllDay(e.target.checked)} />
                  Tüm Gün
                </label>
                <select className="zk-input" value={newEventRrule} onChange={(e) => setNewEventRrule(e.target.value)} style={{ width: 130 }}>
                  <option value="">Tek Sefer</option>
                  <option value="FREQ=DAILY;INTERVAL=1">Her Gün</option>
                  <option value="FREQ=WEEKLY;INTERVAL=1">Her Hafta</option>
                </select>
                <button type="button" className="zk-btn sm primary" onClick={() => void handleCreateCalendarEvent()}>Etkinlik Ekle</button>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(sysData?.calendar?.events || []).map((ev: any) => (
                <div key={ev.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <strong>{ev.title}</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {ev.allDay ? `Tüm Gün: ${ev.startLocalDate}` : `${ev.startLocalDate} ${ev.localTime} (${ev.timeZone})`}
                    {ev.recurrenceRule ? ` • Tekrar: ${ev.recurrenceRule}` : ''}
                    {ev.sourceEntityType ? ` • Kaynak: ${ev.sourceEntityType}:${ev.sourceEntityId}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Görev & Kontrol Listesi (Döngü Korumalı)</h3>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input className="zk-input" value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Yeni operasyon görevi..." style={{ flex: 1 }} />
              <button type="button" className="zk-btn sm primary" onClick={() => void handleCreateTask()}>Ekle</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(sysData?.tasks?.items || []).map((t: any) => (
                <div key={t.id} style={{ padding: 10, borderRadius: 8, background: 'var(--bg-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{t.title}</strong>
                    <code>{t.status}</code>
                  </div>
                  {(t.checklist || []).map((c: any) => (
                    <label key={c.id} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, marginTop: 4 }}>
                      <input type="checkbox" checked={Boolean(c.done)} onChange={() => void handleToggleChecklist(t.id, c.id)} />
                      <span>{c.label} {c.mandatory ? '(Zorunlu)' : ''}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'widgets_barcode' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
          <div className="zk-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Sistem 15 • Yetki Kapsamlı Akıllı Widgetlar</h3>
              <select className="zk-input" value={roleView} onChange={(e) => setRoleView(e.target.value as any)} style={{ width: 130 }}>
                <option value="Owner">Owner</option>
                <option value="Manager">Manager</option>
                <option value="Operator">Operator</option>
                <option value="Finance">Finance</option>
                <option value="Viewer">Viewer</option>
              </select>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
              Katalog: {SMART_WIDGET_CATALOG.length} bildirimli widget • <strong>{roleView}</strong> rolüne izinli aktif kart: {projectedLocalWidgets.length}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
              {projectedLocalWidgets.map((w: any) => (
                <div key={w.widgetId} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{w.titleTr}</div>
                  <div style={{ fontSize: 17, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{w.primaryValue}</div>
                  <div style={{ fontSize: 11 }}>{w.badgeTr}</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {SMART_WIDGET_CATALOG.slice(0, 6).map((cw: any) => {
                const active = selectedWidgetIds.includes(cw.widgetType);
                return (
                  <button
                    key={cw.widgetType}
                    type="button"
                    className={`zk-btn sm ${active ? 'primary' : 'ghost'}`}
                    onClick={() => void handleToggleWidget(cw.widgetType)}
                    style={{ fontSize: 11 }}
                  >
                    {active ? '✓ ' : '+ '}{cw.titleTr}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="zk-card" style={{ padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Sistem 21 • SmartIdentifierInput (Stok Barkod / QR Sihirbazı)</h3>
            <SmartIdentifierInput
              products={products}
              apiBaseUrl={apiBaseUrl}
              mode="STOCK_IN"
              onSelectCandidate={(cand, src) => {
                setSelectedBarcodeItem(cand);
                onNotify?.(`Ürün çözümlendi (${src}): ${cand.sku} — miktar girişi için hazır.`);
              }}
            />
            {selectedBarcodeItem && (
              <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: 'var(--bg-subtle)', fontSize: 13 }}>
                <strong>Seçilen Ürün:</strong> {selectedBarcodeItem.sku} — {selectedBarcodeItem.name}
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Mevcut: {((selectedBarcodeItem.onHandMillis ?? 0) / 1000).toFixed(2)} • Rezerve: {((selectedBarcodeItem.reservedMillis ?? 0) / 1000).toFixed(2)} • Kullanılabilir: {((selectedBarcodeItem.availableMillis ?? 0) / 1000).toFixed(2)}
                </div>
              </div>
            )}
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
              <strong>Sistem 20 • 3'lü Eşleştirme (PO / İrsaliye / Fatura):</strong>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                Durum: <code>{matchResult.status}</code> • Fiyat Sapması: %{matchResult.priceDiffPct}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="zk-btn sm secondary"
                  onClick={() => setMatchResult(evaluateThreeWayMatch({ poQty: 20, poUnitMinor: 125_000, grnQty: 20, invoiceQty: 20, invoiceUnitMinor: 126_000 }))}
                >
                  Tolerans İçi Test (%0.8)
                </button>
                <button
                  type="button"
                  className="zk-btn sm ghost"
                  onClick={() => setMatchResult(evaluateThreeWayMatch({ poQty: 20, poUnitMinor: 125_000, grnQty: 18, invoiceQty: 20, invoiceUnitMinor: 135_000 }))}
                >
                  Uyumsuzluk Testi (Beklet)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
