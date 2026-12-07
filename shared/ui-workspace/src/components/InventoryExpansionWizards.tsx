import React, { useEffect, useMemo, useState } from 'react';
import {
  FixedQuantity,
  MinorMoney,
  buildInternalZaikoQrPayload,
  generateProductDraftSuggestions,
  generateValidatedBarcodeSvg,
  generateValidatedQrSvg,
  resolveDuplicateCandidates,
  validateProductDraft
} from '@zaiko/domain-core';

interface BaseModalProps {
  apiBaseUrl: string;
  products: any[];
  categories: any[];
  locations: any[];
  onClose: () => void;
  onSuccessRefresh: (toastMessage: string) => void;
}

const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  STOCK_RECEIPT: 'Mal Kabul / Giriş',
  STOCK_ISSUE: 'Stok Çıkışı / Sarf',
  STOCK_TRANSFER: 'Depo / Raf Transferi',
  STOCK_ADJUSTMENT: 'Stok Düzeltme',
  STOCK_RETURN: 'İade Girişi',
  OPENING_BALANCE: 'Açılış Stoğu',
  STOCKTAKE_RECONCILIATION: 'Sayım Mutabakatı'
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// 1. WORKSTREAMS A & B: SMART BULK STOCK INTAKE WIZARD + VERSIONED TEMPLATE
// ============================================================================
export const BulkIntakeWizardModal: React.FC<BaseModalProps> = ({
  apiBaseUrl,
  onClose,
  onSuccessRefresh
}) => {
  const [importType, setImportType] = useState<'CATALOG_ONLY' | 'OPENING_STOCK_ONLY' | 'COMBINED'>('COMBINED');
  const [importPolicy, setImportPolicy] = useState<'CREATE_ONLY' | 'CREATE_MISSING' | 'UPSERT_EXACT_KEY' | 'UPDATE_SELECTED_FIELDS'>('CREATE_ONLY');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [imageFileNames, setImageFileNames] = useState<string[]>([]);
  const [job, setJob] = useState<any>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setBusy(true);
    setSelectedFileName(file.name);
    try {
      const isCsv = file.name.toLowerCase().endsWith('.csv');
      const payload: any = {
        fileName: file.name,
        importType,
        importPolicy,
        imageFileNames
      };
      if (isCsv) {
        payload.rawCsvText = await file.text();
      } else {
        payload.fileBase64 = await readFileAsBase64(file);
      }
      const res = await fetch(`${apiBaseUrl}/v1/inventory/import-jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message || 'Dosya ayrıştırma veya güvenlik doğrulaması başarısız oldu.');
        setJob(null);
      } else {
        setJob(data);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'İçe aktarma dosyası yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleImageManifest = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(ev.target.files || []).map((f) => f.name);
    setImageFileNames(files);
  };

  const handleDryRunValidate = async () => {
    if (!job?.id) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await fetch(`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/mapping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ importPolicy, imageFileNames })
      });
      const res = await fetch(`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      const data = await res.json();
      setJob(data);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Ön doğrulama başarısız oldu.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommitOrRetry = async (mode: 'commit' | 'retry') => {
    if (!job?.id) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skipInvalidRows: true })
      });
      const data = await res.json();
      setJob(data);
      onSuccessRefresh(
        `Toplu aktarım tamamlandı: ${data.summary?.createdCount || 0} yeni ürün, ${data.summary?.updatedCount || 0} güncelleme, ${data.summary?.openingMovementsPosted || 0} açılış hareketi.`
      );
    } catch (e: any) {
      setErrorMsg(e?.message || 'Toplu aktarım işlenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const visibleRows = useMemo(() => {
    const rows = job?.rows || [];
    return onlyErrors ? rows.filter((r: any) => r.status === 'ERROR' || (r.issues || []).length > 0) : rows.slice(0, 60);
  }, [job, onlyErrors]);

  return (
    <div className="zk-modal-backdrop" onClick={onClose}>
      <div className="zk-modal" style={{ maxWidth: 960, width: '95vw', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Akıllı Toplu Stok &amp; Excel İçe Aktarma Sihirbazı</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--zk-text-muted)' }}>
              Sürümlü Şablon (ZAIKO-STOCK-IMPORT v1.0) • Makro/Formül Güvenlik Kalkanı • Sıfır Yazımlı Ön Doğrulama • İdempotent Kayıt
            </p>
          </div>
          <button type="button" className="zk-btn ghost sm" onClick={onClose}>Kapat</button>
        </div>

        <div className="zk-card" style={{ padding: 12, marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <label style={{ fontSize: '0.8rem' }}>
              Aktarım Türü:
              <select className="zk-select" style={{ marginLeft: 6, width: 'auto' }} value={importType} onChange={(e) => setImportType(e.target.value as any)}>
                <option value="COMBINED">Birleşik (Stok Kartları + Açılış Stokları)</option>
                <option value="CATALOG_ONLY">Yalnızca Stok Kartları</option>
                <option value="OPENING_STOCK_ONLY">Yalnızca Açılış Stokları</option>
              </select>
            </label>
            <label style={{ fontSize: '0.8rem' }}>
              Çakışma Politikası:
              <select className="zk-select" style={{ marginLeft: 6, width: 'auto' }} value={importPolicy} onChange={(e) => setImportPolicy(e.target.value as any)}>
                <option value="CREATE_ONLY">Yalnızca Yeni Oluştur (CREATE_ONLY)</option>
                <option value="CREATE_MISSING">Eksikleri Oluştur (CREATE_MISSING)</option>
                <option value="UPSERT_EXACT_KEY">Kesin Anahtarla Güncelle/Ekle</option>
                <option value="UPDATE_SELECTED_FIELDS">Seçili Alanları Güncelle</option>
              </select>
            </label>
          </div>
          <a
            href={`${apiBaseUrl}/v1/inventory/import-templates?format=xlsx`}
            download="Zaiko-Stok-Sablon-v1.0.xlsx"
            className="zk-btn primary sm"
            style={{ textDecoration: 'none' }}
          >
            Resmi Excel Şablonunu İndir (.xlsx)
          </a>
        </div>

        <div className="zk-card" style={{ padding: 12, marginBottom: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>1. Excel (.xlsx) veya CSV Dosyası Seçin</div>
            <input type="file" accept=".xlsx,.csv" onChange={handleFileUpload} disabled={busy} />
            {selectedFileName && <div className="zk-mono" style={{ fontSize: '0.75rem', marginTop: 4 }}>{selectedFileName}</div>}
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>2. Opsiyonel Görsel Dosya Eşleştirme Listesi</div>
            <input type="file" accept=".png,.jpg,.jpeg,.webp" multiple onChange={handleImageManifest} disabled={busy} />
            {imageFileNames.length > 0 && (
              <div style={{ fontSize: '0.75rem', color: 'var(--zk-text-muted)', marginTop: 4 }}>
                {imageFileNames.length} görsel dosya adı eşleştirme için hazırlandı.
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="zk-card" style={{ padding: 10, marginBottom: 12, borderColor: 'var(--zk-danger)', color: 'var(--zk-danger)', fontSize: '0.82rem' }}>
            {errorMsg}
          </div>
        )}

        {job && (
          <>
            <div className="zk-card" style={{ padding: 12, marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="zk-badge healthy">Durum: {job.state}</span>
                  <span className="zk-chip">Toplam Satır: {job.rows?.length || 0}</span>
                  {job.summary?.validRows !== undefined && <span className="zk-chip">Geçerli: {job.summary.validRows}</span>}
                  {job.summary?.errorRows > 0 && <span className="zk-badge critical">Hatalı: {job.summary.errorRows}</span>}
                  {job.templateId && <span className="zk-mono" style={{ fontSize: '0.75rem' }}>{job.templateId} v{job.templateVersion}</span>}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="zk-btn sm" disabled={busy} onClick={handleDryRunValidate}>
                    Ön Doğrulama (Dry-Run)
                  </button>
                  <button
                    type="button"
                    className="zk-btn primary sm"
                    disabled={busy || (job.state !== 'READY' && job.state !== 'MAPPING')}
                    onClick={() => handleCommitOrRetry('commit')}
                  >
                    Onayla ve İçe Aktar
                  </button>
                  {job.state === 'COMPLETED_WITH_ERRORS' && (
                    <button type="button" className="zk-btn ghost sm" disabled={busy} onClick={() => handleCommitOrRetry('retry')}>
                      Başarısızları Yeniden Dene
                    </button>
                  )}
                  {job.summary?.errorRows > 0 && (
                    <a
                      href={`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/error-report.csv`}
                      download="zaiko-import-hatalari.csv"
                      className="zk-btn ghost sm"
                      style={{ textDecoration: 'none' }}
                    >
                      Hata Raporu (.csv)
                    </a>
                  )}
                </div>
              </div>

              {(job.mapping?.catalog || []).length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--zk-text-secondary)', marginBottom: 4 }}>
                    SÜTUN EŞLEŞTİRME ÖNİZLEMESİ (DETERMİNİSTİK + AI)
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {job.mapping.catalog.slice(0, 14).map((m: any, idx: number) => (
                      <span key={idx} className="zk-chip" style={{ fontSize: '0.72rem' }}>
                        {m.sourceHeader} → <strong>{m.targetField || 'Eşleşmedi'}</strong> ({m.method})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <strong style={{ fontSize: '0.84rem' }}>Satır Bazlı Önizleme ve Doğrulama</strong>
              <label style={{ fontSize: '0.78rem', display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} />
                Yalnızca Hatalı / Uyarılı Satırları Göster
              </label>
            </div>
            <div className="zk-table-wrap" style={{ maxHeight: 260, overflow: 'auto' }}>
              <table className="zk-table compact">
                <thead>
                  <tr>
                    <th>Sayfa</th>
                    <th>Satır</th>
                    <th>Durum</th>
                    <th>SKU / Ad</th>
                    <th>Doğrulama Notları</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((r: any) => (
                    <tr key={r.id}>
                      <td>{r.sheetName}</td>
                      <td className="zk-num">{r.rowNumber}</td>
                      <td>
                        <span className={`zk-badge ${r.status === 'ERROR' || r.status === 'FAILED' ? 'critical' : 'healthy'}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="zk-mono">
                        {r.normalizedValues?.sku || r.rawValues?.['SKU'] || r.rawValues?.['Stok Kodu'] || '—'}{' '}
                        <span style={{ fontFamily: 'inherit', color: 'var(--zk-text-muted)' }}>
                          {r.normalizedValues?.name || r.rawValues?.['Ürün Adı'] || ''}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.75rem' }}>
                        {(r.issues || []).length === 0
                          ? 'Sorun yok'
                          : r.issues.map((iss: any, i: number) => (
                              <div key={i} style={{ color: iss.severity === 'ERROR' ? 'var(--zk-danger)' : 'var(--zk-warning)' }}>
                                [{iss.code}] {iss.messageTr}
                              </div>
                            ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. WORKSTREAM D: 9-STEP PROGRESSIVE SINGLE-ITEM CREATION WIZARD
// ============================================================================
const SINGLE_DRAFT_KEY = 'zaiko_single_item_draft_v1';

export const SingleItemCreationWizardModal: React.FC<
  BaseModalProps & { onOpenOpeningStock?: (partId: string) => void }
> = ({ apiBaseUrl, products, categories, onClose, onSuccessRefresh, onOpenOpeningStock }) => {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<any>(() => {
    try {
      const saved = localStorage.getItem(SINGLE_DRAFT_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      sku: '',
      name: '',
      categoryCode: 'MEK',
      baseUnitCode: 'ADET',
      brand: '',
      manufacturer: '',
      model: '',
      variant: '',
      shortDescription: '',
      longDescription: '',
      barcode: '',
      barcodeType: 'CODE_128',
      purchaseUnitCode: 'ADET',
      purchaseToBaseFactor: 1,
      saleUnitCode: 'ADET',
      saleToBaseFactor: 1,
      minimumStock: 5,
      reorderPoint: 10,
      targetStock: 25,
      weightGrams: '',
      tagsText: '',
      notes: '',
      attrIpClass: '',
      attrVoltage: ''
    };
  });
  const [mediaFile, setMediaFile] = useState<{ fileName: string; base64Data: string } | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SINGLE_DRAFT_KEY, JSON.stringify(draft));
    } catch {}
  }, [draft]);

  const canonicalDraft = useMemo(() => {
    const attrs: Array<{ key: string; value: string }> = [];
    if (draft.attrIpClass) attrs.push({ key: 'ip_class', value: draft.attrIpClass });
    if (draft.attrVoltage) attrs.push({ key: 'voltage_v', value: String(draft.attrVoltage) });
    return {
      ...draft,
      tags: String(draft.tagsText || '')
        .split(',')
        .map((t: string) => t.trim())
        .filter(Boolean),
      weightGrams: draft.weightGrams ? Number(draft.weightGrams) : null,
      attributes: attrs
    };
  }, [draft]);

  const validation = useMemo(() => validateProductDraft(canonicalDraft, {}), [canonicalDraft]);
  const duplicates = useMemo(() => resolveDuplicateCandidates(validation.normalized, products, []), [validation.normalized, products]);
  const previewQrSvg = useMemo(() => {
    const payload = buildInternalZaikoQrPayload({ entityId: draft.sku || 'ONIZLEME' });
    return generateValidatedQrSvg(payload, 112);
  }, [draft.sku]);
  const previewBarcodeSvg = useMemo(() => {
    return draft.barcode ? generateValidatedBarcodeSvg(draft.barcode) : null;
  }, [draft.barcode]);

  const handleFetchAiSuggestions = () => {
    const sugs = generateProductDraftSuggestions(canonicalDraft, { targetId: draft.sku || 'draft_new' });
    setAiSuggestions(sugs);
  };

  const applySuggestion = (sug: any) => {
    setDraft((prev: any) => ({ ...prev, [sug.field_path]: sug.proposed_value }));
    setAiSuggestions((prev) => prev.map((s) => (s.suggestion_id === sug.suggestion_id ? { ...s, status: 'accepted' } : s)));
  };

  const rejectSuggestion = (sugId: string) => {
    setAiSuggestions((prev) => prev.map((s) => (s.suggestion_id === sugId ? { ...s, status: 'rejected' } : s)));
  };

  const handleSave = async (openStockAfter: boolean) => {
    if (!validation.valid) {
      setErrMsg(validation.errors.map((e: any) => e.messageTr).join(' • '));
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(canonicalDraft)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrMsg(data?.errors?.[0]?.messageTr || data?.error?.message || 'Ürün oluşturulamadı.');
        return;
      }
      if (mediaFile && data.partId) {
        await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(data.partId)}/media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...mediaFile, role: 'PRIMARY' })
        });
      }
      localStorage.removeItem(SINGLE_DRAFT_KEY);
      onSuccessRefresh(`Zengin ürün kartı oluşturuldu: ${canonicalDraft.sku} (${canonicalDraft.name})`);
      if (openStockAfter && onOpenOpeningStock && data.partId) {
        onOpenOpeningStock(data.partId);
      } else {
        onClose();
      }
    } catch (e: any) {
      setErrMsg(e?.message || 'Sunucu bağlantı hatası.');
    } finally {
      setBusy(false);
    }
  };

  const STEP_TITLES = [
    '1. Temel Kimlik',
    '2. Marka & Açıklama',
    '3. Barkod & QR',
    '4. Birimler',
    '5. Stok Politikası',
    '6. Ölçü & Notlar',
    '7. Özel Nitelikler',
    '8. Görsel Ekle',
    '9. AI & Onay'
  ];

  return (
    <div className="zk-modal-backdrop" onClick={onClose}>
      <div className="zk-modal" style={{ maxWidth: 820, width: '95vw', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Yeni Stok Kartı Oluşturma Sihirbazı (9 Adım)</h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--zk-text-muted)' }}>
              Toplu içe aktarma ile ortak şema &amp; doğrulama motoru • Otomatik taslak kaydı aktif
            </p>
          </div>
          <button type="button" className="zk-btn ghost sm" onClick={onClose}>Kapat</button>
        </div>

        <div className="zk-chip-row" style={{ marginBottom: 12 }}>
          {STEP_TITLES.map((t, i) => (
            <button key={t} type="button" className={`zk-chip ${step === i + 1 ? 'active' : ''}`} onClick={() => setStep(i + 1)}>
              {t}
            </button>
          ))}
        </div>

        {duplicates.hasExactDuplicate && (
          <div className="zk-card" style={{ padding: 10, marginBottom: 10, borderColor: 'var(--zk-danger)', color: 'var(--zk-danger)', fontSize: '0.8rem' }}>
            Kesin çakışma tespit edildi: {duplicates.exactMatches[0].sku} — {duplicates.exactMatches[0].name} ({duplicates.exactMatches[0].matchType})
          </div>
        )}
        {!duplicates.hasExactDuplicate && duplicates.fuzzyCandidates.length > 0 && (
          <div className="zk-card" style={{ padding: 10, marginBottom: 10, borderColor: 'var(--zk-warning)', fontSize: '0.8rem' }}>
            Benzer mevcut kayıt bulundu: <strong>{duplicates.fuzzyCandidates[0].sku}</strong> — {duplicates.fuzzyCandidates[0].name} (Benzerlik: %{Math.round(duplicates.fuzzyCandidates[0].score * 100)})
          </div>
        )}

        <div className="zk-card" style={{ padding: 14, marginBottom: 12 }}>
          {step === 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label>SKU / Stok Kodu *<input className="zk-input" value={draft.sku} onChange={(e) => setDraft({ ...draft, sku: e.target.value })} placeholder="Örn: ZKO-SEN-204" /></label>
              <label>Ürün Adı *<input className="zk-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Örn: Endüstriyel Basınç Sensörü" /></label>
              <label>Kategori
                <select className="zk-select" value={draft.categoryCode} onChange={(e) => setDraft({ ...draft, categoryCode: e.target.value })}>
                  {(categories || []).map((c: any) => (
                    <option key={c.id} value={c.code}>{c.name} ({c.code})</option>
                  ))}
                  {(!categories || categories.length === 0) && <option value="MEK">Mekanik (MEK)</option>}
                </select>
              </label>
              <label>Temel Birim
                <select className="zk-select" value={draft.baseUnitCode} onChange={(e) => setDraft({ ...draft, baseUnitCode: e.target.value })}>
                  <option value="ADET">ADET</option><option value="KG">KG</option><option value="LT">LT</option><option value="M">M</option><option value="RULO">RULO</option><option value="KOLI">KOLI</option>
                </select>
              </label>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label>Marka<input className="zk-input" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} /></label>
              <label>Üretici<input className="zk-input" value={draft.manufacturer} onChange={(e) => setDraft({ ...draft, manufacturer: e.target.value })} /></label>
              <label>Model<input className="zk-input" value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} /></label>
              <label>Varyant<input className="zk-input" value={draft.variant} onChange={(e) => setDraft({ ...draft, variant: e.target.value })} /></label>
              <label style={{ gridColumn: '1 / -1' }}>Kısa Açıklama<input className="zk-input" value={draft.shortDescription} onChange={(e) => setDraft({ ...draft, shortDescription: e.target.value })} /></label>
              <label style={{ gridColumn: '1 / -1' }}>Etiketler (virgülle ayırın)<input className="zk-input" value={draft.tagsText} onChange={(e) => setDraft({ ...draft, tagsText: e.target.value })} placeholder="sensör, yedek-parça, kritik" /></label>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 14, alignItems: 'start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label>Barkod Tipi
                  <select className="zk-select" value={draft.barcodeType} onChange={(e) => setDraft({ ...draft, barcodeType: e.target.value })}>
                    <option value="CODE_128">CODE_128</option><option value="EAN_13">EAN_13 (Kontrol Basamağı Doğrulamalı)</option><option value="QR_CODE">QR_CODE</option>
                  </select>
                </label>
                <label>Birincil Barkod<input className="zk-input zk-mono" value={draft.barcode} onChange={(e) => setDraft({ ...draft, barcode: e.target.value })} placeholder="Örn: 8690009001003" /></label>
                {previewBarcodeSvg && <div dangerouslySetInnerHTML={{ __html: previewBarcodeSvg }} />}
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--zk-text-muted)', marginBottom: 4 }}>İç Opak Zaiko QR</div>
                <div dangerouslySetInnerHTML={{ __html: previewQrSvg }} />
              </div>
            </div>
          )}

          {step === 4 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label>Satın Alma Birimi<input className="zk-input" value={draft.purchaseUnitCode} onChange={(e) => setDraft({ ...draft, purchaseUnitCode: e.target.value })} /></label>
              <label>Satın Alma → Temel Çarpan<input className="zk-input zk-num" type="number" min={0.001} step="any" value={draft.purchaseToBaseFactor} onChange={(e) => setDraft({ ...draft, purchaseToBaseFactor: Number(e.target.value) })} /></label>
              <label>Satış Birimi<input className="zk-input" value={draft.saleUnitCode} onChange={(e) => setDraft({ ...draft, saleUnitCode: e.target.value })} /></label>
              <label>Satış → Temel Çarpan<input className="zk-input zk-num" type="number" min={0.001} step="any" value={draft.saleToBaseFactor} onChange={(e) => setDraft({ ...draft, saleToBaseFactor: Number(e.target.value) })} /></label>
            </div>
          )}

          {step === 5 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <label>Minimum Stok<input className="zk-input zk-num" type="number" min={0} value={draft.minimumStock} onChange={(e) => setDraft({ ...draft, minimumStock: Number(e.target.value) })} /></label>
              <label>Yeniden Sipariş Noktası<input className="zk-input zk-num" type="number" min={0} value={draft.reorderPoint} onChange={(e) => setDraft({ ...draft, reorderPoint: Number(e.target.value) })} /></label>
              <label>Hedef Stok<input className="zk-input zk-num" type="number" min={0} value={draft.targetStock} onChange={(e) => setDraft({ ...draft, targetStock: Number(e.target.value) })} /></label>
            </div>
          )}

          {step === 6 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label>Ağırlık (gram)<input className="zk-input zk-num" type="number" min={0} value={draft.weightGrams} onChange={(e) => setDraft({ ...draft, weightGrams: e.target.value })} /></label>
              <label>Operasyonel Notlar<input className="zk-input" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></label>
            </div>
          )}

          {step === 7 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label>IP Koruma Sınıfı (ENUM)
                <select className="zk-select" value={draft.attrIpClass} onChange={(e) => setDraft({ ...draft, attrIpClass: e.target.value })}>
                  <option value="">Seçilmedi</option><option value="IP20">IP20</option><option value="IP54">IP54</option><option value="IP65">IP65</option><option value="IP67">IP67</option><option value="IP68">IP68</option>
                </select>
              </label>
              <label>Çalışma Gerilimi (V)
                <input className="zk-input zk-num" type="number" value={draft.attrVoltage} onChange={(e) => setDraft({ ...draft, attrVoltage: e.target.value })} placeholder="Örn: 24" />
              </label>
            </div>
          )}

          {step === 8 && (
            <div>
              <div style={{ fontSize: '0.82rem', marginBottom: 6 }}>Birincil Ürün Görseli (PNG, JPEG, WEBP, PDF — Magic-Byte Doğrulamalı)</div>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                onChange={async (ev) => {
                  const f = ev.target.files?.[0];
                  if (!f) return;
                  const b64 = await readFileAsBase64(f);
                  setMediaFile({ fileName: f.name, base64Data: b64 });
                }}
              />
              {mediaFile && <div className="zk-mono" style={{ fontSize: '0.78rem', marginTop: 6 }}>Yüklemeye hazır: {mediaFile.fileName}</div>}
            </div>
          )}

          {step === 9 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.86rem' }}>AI Alan Önerileri (Yan Yana Kabul / Red — Otomatik Yazım Yok)</strong>
                <button type="button" className="zk-btn sm" onClick={handleFetchAiSuggestions}>AI Önerisi Oluştur</button>
              </div>
              {aiSuggestions.map((s) => (
                <div key={s.suggestion_id} className="zk-card" style={{ padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div style={{ fontSize: '0.8rem' }}>
                    <strong>{s.field_path}</strong>: <span style={{ color: 'var(--zk-text-muted)' }}>{String(s.current_value ?? '—')}</span> → <strong>{String(s.proposed_value)}</strong>
                    <div style={{ fontSize: '0.74rem', color: 'var(--zk-text-muted)' }}>{s.reason} (Güven: %{Math.round(s.confidence * 100)})</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="zk-btn primary sm" disabled={s.status === 'accepted'} onClick={() => applySuggestion(s)}>Kabul Et</button>
                    <button type="button" className="zk-btn ghost sm" disabled={s.status === 'rejected'} onClick={() => rejectSuggestion(s.suggestion_id)}>Reddet</button>
                  </div>
                </div>
              ))}
              {!validation.valid && (
                <div style={{ color: 'var(--zk-danger)', fontSize: '0.8rem' }}>
                  {validation.errors.map((e: any, idx: number) => <div key={idx}>• {e.messageTr}</div>)}
                </div>
              )}
            </div>
          )}
        </div>

        {errMsg && <div style={{ color: 'var(--zk-danger)', fontSize: '0.82rem', marginBottom: 10 }}>{errMsg}</div>}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="zk-btn ghost sm" disabled={step <= 1} onClick={() => setStep((s) => s - 1)}>Geri</button>
            <button type="button" className="zk-btn sm" disabled={step >= 9} onClick={() => setStep((s) => s + 1)}>İleri</button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="zk-btn sm" disabled={busy || !validation.valid} onClick={() => handleSave(false)}>
              Ürünü Kaydet (Stok 0)
            </button>
            <button type="button" className="zk-btn primary sm" disabled={busy || !validation.valid} onClick={() => handleSave(true)}>
              Kaydet ve Açılış Stoğu Gir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. WORKSTREAM C: 8-TAB RICH PRODUCT DETAIL MODAL
// ============================================================================
export const RichProductDetailModal: React.FC<{
  apiBaseUrl: string;
  partId: string;
  onClose: () => void;
  onOpenMovementWizard: (partId: string, movementType?: string) => void;
}> = ({ apiBaseUrl, partId, onClose, onOpenMovementWizard }) => {
  const [detail, setDetail] = useState<any>(null);
  const [tab, setTab] = useState(0);
  const [newIdType, setNewIdType] = useState('SUPPLIER_CODE');
  const [newIdVal, setNewIdVal] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const loadDetail = async () => {
    const res = await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(partId)}`);
    if (res.ok) setDetail(await res.json());
  };

  useEffect(() => {
    loadDetail();
  }, [partId]);

  const handleAddIdentifier = async () => {
    if (!newIdVal.trim()) return;
    const res = await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(partId)}/identifiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifierType: newIdType, rawValue: newIdVal.trim() })
    });
    if (res.ok) {
      setNewIdVal('');
      setMsg('Tanımlayıcı eklendi.');
      loadDetail();
    }
  };

  const handleUploadMedia = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    const b64 = await readFileAsBase64(f);
    const res = await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(partId)}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: f.name, base64Data: b64, role: 'GALLERY' })
    });
    const d = await res.json();
    setMsg(res.ok ? `Görsel doğrulandı ve eklendi (${d.media?.mimeType}).` : d.messageTr || 'Görsel reddedildi.');
    if (res.ok) loadDetail();
  };

  const TABS = ['Genel Bakış', 'Barkod & QR', 'Stok Politikası', 'Birim & Paket', 'Tedarik', 'Görsel & Belge', 'Nitelikler', 'Denetim'];

  return (
    <div className="zk-modal-backdrop" onClick={onClose}>
      <div className="zk-modal" style={{ maxWidth: 860, width: '95vw', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <span className="zk-mono" style={{ fontSize: '0.8rem', color: 'var(--zk-text-muted)' }}>{detail?.sku || partId}</span>
            <h2 style={{ margin: '2px 0 0', fontSize: '1.12rem' }}>{detail?.name || 'Yükleniyor...'}</h2>
          </div>
          <button type="button" className="zk-btn ghost sm" onClick={onClose}>Kapat</button>
        </div>

        <div className="zk-chip-row" style={{ marginBottom: 12 }}>
          {TABS.map((t, i) => (
            <button key={t} type="button" className={`zk-chip ${tab === i ? 'active' : ''}`} onClick={() => setTab(i)}>{t}</button>
          ))}
        </div>

        {detail && (
          <div className="zk-card" style={{ padding: 14 }}>
            {tab === 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: '0.84rem' }}>
                <div><strong>Kart Tamamlanma:</strong> %{detail.completenessPct}</div>
                <div><strong>Yaşam Döngüsü:</strong> {detail.lifecycleStatus} ({detail.provenanceSource})</div>
                <div><strong>Marka / Üretici:</strong> {detail.brand || '—'} / {detail.manufacturer || '—'}</div>
                <div><strong>Model / Varyant:</strong> {detail.model || '—'} / {detail.variant || '—'}</div>
                <div style={{ gridColumn: '1 / -1' }}><strong>Kısa Açıklama:</strong> {detail.shortDescription || '—'}</div>
                <div style={{ gridColumn: '1 / -1' }}><strong>Etiketler:</strong> {(detail.tags || []).join(', ') || '—'}</div>
              </div>
            )}

            {tab === 1 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 14 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem', marginBottom: 6 }}>Kapsamlı Tanımlayıcılar ({(detail.identifiers || []).length})</div>
                  {(detail.identifiers || []).map((idRec: any) => (
                    <div key={idRec.id} className="zk-mono" style={{ fontSize: '0.78rem', padding: '4px 0', borderBottom: '1px solid var(--zk-border)' }}>
                      [{idRec.identifier_type}] {idRec.raw_value}
                    </div>
                  ))}
                  <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                    <select className="zk-select" style={{ width: 'auto' }} value={newIdType} onChange={(e) => setNewIdType(e.target.value)}>
                      <option value="SUPPLIER_CODE">Tedarikçi Kodu</option><option value="MPN">Üretici Parça No</option><option value="EAN_13">EAN-13</option><option value="CODE_128">CODE-128</option>
                    </select>
                    <input className="zk-input" value={newIdVal} onChange={(e) => setNewIdVal(e.target.value)} placeholder="Yeni kod değeri" />
                    <button type="button" className="zk-btn primary sm" onClick={handleAddIdentifier}>Ekle</button>
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div dangerouslySetInnerHTML={{ __html: detail.qrSvg }} />
                  <a href={`${apiBaseUrl}/v1/products/${encodeURIComponent(partId)}/qr.svg`} download={`${detail.sku}-qr.svg`} className="zk-btn ghost sm" style={{ marginTop: 6, textDecoration: 'none' }}>
                    QR SVG İndir
                  </a>
                </div>
              </div>
            )}

            {tab === 2 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.84rem' }}>
                <div>
                  <strong>Canlı Kullanılabilir Bakiye (Salt Okunur):</strong>{' '}
                  <span className="zk-num">{FixedQuantity.formatTurkish(detail.liveInventory?.availableMilli || 0)}</span>
                </div>
                <div>Minimum: {FixedQuantity.formatTurkish(detail.minimumStockMilli || 0)} • Yeniden Sipariş: {FixedQuantity.formatTurkish(detail.reorderPointMilli || 0)} • Hedef: {FixedQuantity.formatTurkish(detail.targetStockMilli || 0)}</div>
                <div>
                  <button type="button" className="zk-btn primary sm" onClick={() => { onClose(); onOpenMovementWizard(partId, 'STOCK_RECEIPT'); }}>
                    Stok Hareket Sihirbazını Aç (Miktar Değişikliği İçin)
                  </button>
                </div>
              </div>
            )}

            {tab === 3 && (
              <div style={{ fontSize: '0.84rem' }}>
                Satın Alma: 1 {detail.purchaseUnitCode} = {detail.purchaseToBaseFactor} Temel Birim • Satış: 1 {detail.saleUnitCode} = {detail.saleToBaseFactor} Temel Birim • Ağırlık: {detail.weightGrams || '—'} g
              </div>
            )}

            {tab === 4 && <div style={{ fontSize: '0.84rem' }}>Tedarikçi kodları ve birim maliyetler satın alma teklif motoru ile senkronize çalışır.</div>}

            {tab === 5 && (
              <div>
                <div style={{ marginBottom: 10 }}>
                  <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleUploadMedia} />
                </div>
                {(detail.media || []).length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--zk-text-muted)' }}>Henüz görsel veya belge eklenmemiş.</div>
                ) : (
                  detail.media.map((m: any) => (
                    <div key={m.id} style={{ fontSize: '0.8rem', padding: '4px 0', borderBottom: '1px solid var(--zk-border)' }}>
                      <strong>{m.file_name}</strong> ({m.mime_type}, {Math.round(m.byte_size / 1024)} KB) — Rol: {m.role}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 6 && (
              <div>
                {(detail.attributes || []).length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--zk-text-muted)' }}>Özel teknik nitelik tanımlanmamış.</div>
                ) : (
                  detail.attributes.map((a: any) => (
                    <div key={a.attribute_key} style={{ fontSize: '0.82rem', padding: '4px 0' }}>
                      <strong>{a.label_tr || a.attribute_key}:</strong> {a.value_text} {a.unit || ''}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 7 && (
              <div style={{ fontSize: '0.82rem', color: 'var(--zk-text-muted)' }}>
                Kaynak: <strong>{detail.provenanceSource}</strong> • Notlar: {detail.notes || '—'} • Tüm hareketler eklemeli (append-only) stok defterinde denetlenir.
              </div>
            )}
          </div>
        )}
        {msg && <div style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--zk-accent)' }}>{msg}</div>}
      </div>
    </div>
  );
};

// ============================================================================
// 4. WORKSTREAM F: UNIFIED MULTI-LINE MOVEMENT WIZARD + OCR REVIEW PANEL
// ============================================================================
export const UnifiedMovementAndOcrModal: React.FC<
  BaseModalProps & { initialPartId?: string; initialMovementType?: string }
> = ({ apiBaseUrl, products, locations, initialPartId, initialMovementType = 'STOCK_RECEIPT', onClose, onSuccessRefresh }) => {
  const [movementType, setMovementType] = useState(initialMovementType);
  const [sourceLocationId, setSourceLocationId] = useState(locations[0]?.id || 'loc_main_wh');
  const [destinationLocationId, setDestinationLocationId] = useState(locations[1]?.id || locations[0]?.id || 'loc_a1');
  const [referenceNo, setReferenceNo] = useState('');
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState<Array<{ partId: string; quantity: number; unitCostMajor: number }>>(() => [
    { partId: initialPartId || products[0]?.partId || '', quantity: 1, unitCostMajor: 0 }
  ]);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrRawText, setOcrRawText] = useState('');
  const [ocrResult, setOcrResult] = useState<any>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [valErrors, setValErrors] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const handleRunOcr = async () => {
    if (!ocrRawText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/documents/ocr-jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: 'belge_ocr.txt', rawText: ocrRawText })
      });
      const data = await res.json();
      setOcrResult(data);
      if (data.reference_no_candidate && !referenceNo) setReferenceNo(data.reference_no_candidate);
    } finally {
      setBusy(false);
    }
  };

  const handleImportOcrLines = () => {
    if (!ocrResult?.lines?.length) return;
    const mapped = ocrResult.lines
      .filter((l: any) => l.matched_product_id)
      .map((l: any) => ({
        partId: l.matched_product_id,
        quantity: l.quantity_candidate ?? 1,
        unitCostMajor: l.unit_cost_candidate ?? 0
      }));
    if (mapped.length > 0) setLines(mapped);
  };

  const handleCreateAndValidateDraft = async () => {
    setBusy(true);
    setValErrors([]);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/stock-movement-drafts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          movementType,
          sourceLocationId,
          destinationLocationId,
          referenceNo,
          reason,
          sourceDocumentId: ocrResult?.jobId || null,
          lines
        })
      });
      const created = await res.json();
      setDraftId(created.id);

      const valRes = await fetch(`${apiBaseUrl}/v1/stock-movement-drafts/${encodeURIComponent(created.id)}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      const valData = await valRes.json();
      setValErrors(valData.errors || []);
    } finally {
      setBusy(false);
    }
  };

  const handleCommitDraft = async () => {
    if (!draftId) return;
    setBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/stock-movements/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftId, idempotencyKey: `ui_commit_${draftId}` })
      });
      const data = await res.json();
      if (data.ok) {
        onSuccessRefresh(`Birleşik hareket kesinleştirildi (${MOVEMENT_TYPE_LABELS[movementType]} • ${lines.length} satır).`);
        onClose();
      } else {
        setValErrors(data.errors || [{ messageTr: 'Hareket kesinleştirilemedi.' }]);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="zk-modal-backdrop" onClick={onClose}>
      <div className="zk-modal" style={{ maxWidth: 940, width: '95vw', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Birleşik Çok Satırlı Stok Hareket Sihirbazı &amp; Belge OCR</h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--zk-text-muted)' }}>
              7 Hareket Tipi • OCR Otomatik Kayıt Yapmaz • Ayrı Taslak Doğrulama ve Kesinleştirme
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="zk-btn sm" onClick={() => setOcrOpen((o) => !o)}>
              {ocrOpen ? 'OCR Panelini Gizle' : 'Belgeden OCR ile Doldur'}
            </button>
            <button type="button" className="zk-btn ghost sm" onClick={onClose}>Kapat</button>
          </div>
        </div>

        {ocrOpen && (
          <div className="zk-card" style={{ padding: 12, marginBottom: 12, borderColor: 'var(--zk-accent)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.82rem', marginBottom: 6 }}>Belge OCR &amp; Prompt-Injection Güvenlik Kalkanı</div>
            <textarea
              className="zk-input"
              rows={4}
              placeholder="İrsaliye / fatura metnini yapıştırın (Örn: SEVK İRSALİYESİ NO: IRS-2026-101 / HID-040 Hidrolik Pompa 10 adet)..."
              value={ocrRawText}
              onChange={(e) => setOcrRawText(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="button" className="zk-btn primary sm" disabled={busy} onClick={handleRunOcr}>Belgeyi OCR ile Çözümle</button>
              {ocrResult?.lines?.length > 0 && (
                <button type="button" className="zk-btn sm" onClick={handleImportOcrLines}>Eşleşen Satırları Taslağa Aktar</button>
              )}
            </div>

            {ocrResult && (
              <div style={{ marginTop: 10, fontSize: '0.8rem' }}>
                {ocrResult.prompt_injection_detected && (
                  <div style={{ color: 'var(--zk-danger)', fontWeight: 700, marginBottom: 6 }}>
                    GÜVENLİK UYARISI: Belge içinde komut enjeksiyonu (prompt-injection) tespit edildi ve etkisizleştirildi!
                  </div>
                )}
                <div>
                  Belge Tipi Adayı: <strong>{ocrResult.document_type_candidate}</strong> • Ref No: <strong>{ocrResult.reference_no_candidate || 'Çözümlenmedi'}</strong> • Otomatik Kayıt: <strong>KAPALI</strong>
                </div>
                <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {(ocrResult.lines || []).map((l: any, idx: number) => (
                    <div key={idx} className="zk-card" style={{ padding: 6, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <span>
                        <strong>{l.sku_or_barcode_candidate || 'Kodsuz'}</strong> — {l.description_candidate || '—'} | Miktar:{' '}
                        <strong>{l.quantity_candidate ?? 'Çözümlenmedi (null)'}</strong>
                      </span>
                      <span style={{ display: 'flex', gap: 6 }}>
                        <span className="zk-chip">OCR: %{Math.round((l.ocr_confidence || 0) * 100)}</span>
                        <span className="zk-chip">AI Eşleşme: %{Math.round((l.ai_confidence || 0) * 100)}</span>
                        <span className={`zk-badge ${l.matched_product_id ? 'healthy' : 'critical'}`}>
                          {l.matched_product_id ? 'Eşleşti' : 'Eşleşmedi'}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="zk-card" style={{ padding: 12, marginBottom: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <label style={{ fontSize: '0.8rem' }}>Hareket Tipi
            <select className="zk-select" value={movementType} onChange={(e) => setMovementType(e.target.value)}>
              {Object.entries(MOVEMENT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {(movementType === 'STOCK_ISSUE' || movementType === 'STOCK_TRANSFER') && (
            <label style={{ fontSize: '0.8rem' }}>Kaynak Lokasyon
              <select className="zk-select" value={sourceLocationId} onChange={(e) => setSourceLocationId(e.target.value)}>
                {locations.map((l: any) => <option key={l.id} value={l.id}>{l.name} ({l.code})</option>)}
              </select>
            </label>
          )}
          {movementType !== 'STOCK_ISSUE' && (
            <label style={{ fontSize: '0.8rem' }}>Hedef Lokasyon
              <select className="zk-select" value={destinationLocationId} onChange={(e) => setDestinationLocationId(e.target.value)}>
                {locations.map((l: any) => <option key={l.id} value={l.id}>{l.name} ({l.code})</option>)}
              </select>
            </label>
          )}
          <label style={{ fontSize: '0.8rem' }}>Belge / Referans No<input className="zk-input" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="IRS-2026-..." /></label>
          <label style={{ fontSize: '0.8rem' }}>Açıklama<input className="zk-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="İşlem nedeni" /></label>
        </div>

        <div className="zk-table-wrap" style={{ marginBottom: 12 }}>
          <table className="zk-table compact">
            <thead>
              <tr>
                <th>Ürün</th>
                <th>Miktar</th>
                <th>Birim Maliyet (TRY)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx}>
                  <td>
                    <select
                      className="zk-select"
                      value={line.partId}
                      onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, partId: e.target.value } : l)))}
                    >
                      {products.map((p: any) => (
                        <option key={p.partId} value={p.partId}>
                          {p.sku} — {p.name} (Mevcut: {FixedQuantity.formatTurkish(p.availableMilli)})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      className="zk-input zk-num"
                      type="number"
                      min={0.001}
                      step="any"
                      style={{ width: 110 }}
                      value={line.quantity}
                      onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: Number(e.target.value) } : l)))}
                    />
                  </td>
                  <td>
                    <input
                      className="zk-input zk-num"
                      type="number"
                      min={0}
                      step="any"
                      style={{ width: 120 }}
                      value={line.unitCostMajor}
                      onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unitCostMajor: Number(e.target.value) } : l)))}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="zk-btn ghost sm"
                      disabled={lines.length <= 1}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Sil
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ marginBottom: 12 }}>
          <button
            type="button"
            className="zk-btn ghost sm"
            onClick={() => setLines((prev) => [...prev, { partId: products[0]?.partId || '', quantity: 1, unitCostMajor: 0 }])}
          >
            + Yeni Hareket Satırı Ekle
          </button>
        </div>

        {valErrors.length > 0 && (
          <div className="zk-card" style={{ padding: 10, marginBottom: 12, borderColor: 'var(--zk-danger)', color: 'var(--zk-danger)', fontSize: '0.8rem' }}>
            {valErrors.map((e, i) => <div key={i}>• {e.messageTr}</div>)}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--zk-text-muted)' }}>
            {draftId ? `Taslak Hazır: ${draftId}` : 'Önce taslağı oluşturup doğrulayın.'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="zk-btn sm" disabled={busy} onClick={handleCreateAndValidateDraft}>
              1. Taslak Oluştur ve Doğrula
            </button>
            <button
              type="button"
              className="zk-btn primary sm"
              disabled={busy || !draftId || valErrors.length > 0}
              onClick={handleCommitDraft}
            >
              2. Hareketi Kesinleştir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
