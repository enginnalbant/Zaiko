import React, { useEffect, useMemo, useState } from 'react';
import {
  FixedQuantity,
  PRODUCT_CATALOG_SCHEMA,
  buildInternalZaikoQrPayload,
  generateProductDraftSuggestions,
  generateValidatedBarcodeSvg,
  generateValidatedQrSvg,
  resolveDuplicateCandidates,
  validateProductDraft
} from '@zaiko/domain-core';
import { SmartIdentifierInput } from './SmartIdentifierInput';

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
//    (Interactive Mapping Editor, ZIP Image Archive, Cancel, Error & Result CSV)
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
  const [zipReport, setZipReport] = useState<any>(null);
  const [job, setJob] = useState<any>(null);
  const [editableCatalogMap, setEditableCatalogMap] = useState<any[]>([]);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setBusy(true);
    setSelectedFileName(file.name);
    setZipReport(null);
    try {
      const isCsv = file.name.toLowerCase().endsWith('.csv');
      const payload: any = { fileName: file.name, importType, importPolicy, imageFileNames };
      if (isCsv) payload.rawCsvText = await file.text();
      else payload.fileBase64 = await readFileAsBase64(file);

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
        setEditableCatalogMap(data.mapping?.catalog || []);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'İçe aktarma dosyası yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleImageZipUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file || !job?.id) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const zipBase64 = await readFileAsBase64(file);
      const res = await fetch(`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/images-zip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zipBase64 })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message || 'ZIP görsel paketi doğrulanamadı.');
      } else {
        setZipReport(data);
        setImageFileNames((data.acceptedImages || []).map((i: any) => i.fileName));
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'ZIP yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleDryRunValidate = async () => {
    if (!job?.id) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await fetch(`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/mapping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ catalogMapping: editableCatalogMap, importPolicy, imageFileNames })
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
        `Toplu aktarım tamamlandı: ${data.summary?.createdCount || 0} yeni ürün, ${data.summary?.updatedCount || 0} güncelleme, ${data.summary?.openingMovementsPosted || 0} açılış hareketi, ${data.summary?.imagesLinkedCount || 0} görsel.`
      );
    } catch (e: any) {
      setErrorMsg(e?.message || 'Toplu aktarım işlenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelJob = async () => {
    if (!job?.id) return;
    setBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      const data = await res.json();
      if (data.job) setJob(data.job);
    } finally {
      setBusy(false);
    }
  };

  const visibleRows = useMemo(() => {
    const rows = job?.rows || [];
    return onlyErrors ? rows.filter((r: any) => r.status === 'ERROR' || (r.issues || []).length > 0) : rows.slice(0, 80);
  }, [job, onlyErrors]);

  return (
    <div className="zk-modal-backdrop" onClick={onClose}>
      <div className="zk-modal glass-liquid" data-liquid-surface="" role="dialog" aria-modal="true" style={{ maxWidth: 1080, width: '96vw', maxHeight: '92vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Akıllı Toplu Stok &amp; Excel İçe Aktarma Sihirbazı</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--zk-text-muted)' }}>
              Sürümlü Şablon (ZAIKO-STOCK-IMPORT v1.0 • Açılır Listeli) • Makro/Formül/Zip-Bomb Kalkanı • Sıfır Yazımlı Ön Doğrulama • İdempotent Kayıt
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
            <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>2. Opsiyonel Görsel ZIP Paketi (.zip — Tam Dosya Adı Eşleştirme)</div>
            <input type="file" accept=".zip" onChange={handleImageZipUpload} disabled={busy || !job?.id} />
            {zipReport && (
              <div style={{ fontSize: '0.75rem', color: 'var(--zk-text-muted)', marginTop: 4 }}>
                Doğrulanan: <strong>{zipReport.acceptedImages?.length || 0}</strong> • Reddedilen: <strong>{zipReport.rejected?.length || 0}</strong> • Tekrarlanan: <strong>{zipReport.duplicates?.length || 0}</strong>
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
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(260px, 0.9fr)', gap: 12 }}>
            {/* Center Pane: Stage Summary + Actionable Row Preview */}
            <div>
              <div className="zk-card" style={{ padding: 12, marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="zk-badge healthy">Durum: {job.state}</span>
                    <span className="zk-chip">Satır: {job.rows?.length || 0}</span>
                    {job.summary?.validRows !== undefined && <span className="zk-chip">Geçerli: {job.summary.validRows}</span>}
                    {job.summary?.errorRows > 0 && <span className="zk-badge critical">Hatalı: {job.summary.errorRows}</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="zk-btn sm" disabled={busy || job.state === 'CANCELLED'} onClick={handleDryRunValidate}>
                      Ön Doğrulama
                    </button>
                    <button
                      type="button"
                      className="zk-btn primary sm"
                      disabled={busy || (job.state !== 'READY' && job.state !== 'MAPPING')}
                      onClick={() => handleCommitOrRetry('commit')}
                    >
                      Onayla ve Aktar
                    </button>
                    {job.state === 'COMPLETED_WITH_ERRORS' && (
                      <button type="button" className="zk-btn ghost sm" disabled={busy} onClick={() => handleCommitOrRetry('retry')}>
                        Yeniden Dene
                      </button>
                    )}
                    {job.state !== 'COMPLETED' && job.state !== 'CANCELLED' && (
                      <button type="button" className="zk-btn ghost sm" disabled={busy} onClick={handleCancelJob}>
                        İptal Et
                      </button>
                    )}
                    {job.summary?.errorRows > 0 && (
                      <a href={`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/error-report.csv`} download="zaiko-import-hatalari.csv" className="zk-btn ghost sm" style={{ textDecoration: 'none' }}>
                        Hata CSV
                      </a>
                    )}
                    {(job.state === 'COMPLETED' || job.state === 'COMPLETED_WITH_ERRORS') && (
                      <a href={`${apiBaseUrl}/v1/inventory/import-jobs/${encodeURIComponent(job.id)}/result-report.csv`} download="zaiko-import-sonuclari.csv" className="zk-btn ghost sm" style={{ textDecoration: 'none' }}>
                        Sonuç Raporu CSV
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: '0.82rem' }}>Satır Bazlı Önizleme</strong>
                <label style={{ fontSize: '0.76rem', display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} />
                  Yalnızca Hatalı / Uyarılı Satırlar
                </label>
              </div>
              <div className="zk-table-wrap" style={{ maxHeight: 300, overflow: 'auto' }}>
                <table className="zk-table compact">
                  <thead>
                    <tr><th>Sayfa</th><th>Satır</th><th>Durum</th><th>SKU / Ad</th><th>Doğrulama Notları</th></tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((r: any) => (
                      <tr key={r.id}>
                        <td>{r.sheetName}</td>
                        <td className="zk-num">{r.rowNumber}</td>
                        <td><span className={`zk-badge ${r.status === 'ERROR' || r.status === 'FAILED' ? 'critical' : 'healthy'}`}>{r.status}</span></td>
                        <td className="zk-mono">
                          {r.normalizedValues?.sku || r.rawValues?.['Stok Kodu*'] || r.rawValues?.['SKU'] || '—'}{' '}
                          <span style={{ fontFamily: 'inherit', color: 'var(--zk-text-muted)' }}>{r.normalizedValues?.name || r.rawValues?.['Stok Adı*'] || ''}</span>
                        </td>
                        <td style={{ fontSize: '0.74rem' }}>
                          {(r.issues || []).length === 0 ? 'Sorun yok' : r.issues.map((iss: any, i: number) => (
                            <div key={i} style={{ color: iss.severity === 'ERROR' ? 'var(--zk-danger)' : 'var(--zk-warning)' }}>[{iss.code}] {iss.messageTr}</div>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Pane: Interactive Column Mapping Editor (Section 5.4 & 5.7) */}
            <div className="zk-card" style={{ padding: 12, maxHeight: 400, overflow: 'auto' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 8 }}>
                SÜTUN EŞLEŞTİRME EDİTÖRÜ (DETERMİNİSTİK + AI)
              </div>
              {editableCatalogMap.map((m: any, idx: number) => (
                <div key={idx} style={{ marginBottom: 8, paddingBottom: 6, borderBottom: '1px solid var(--zk-border)', fontSize: '0.76rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <strong>{m.sourceHeader}</strong>
                    <span style={{ color: 'var(--zk-text-muted)' }}>{m.method}</span>
                  </div>
                  <select
                    className="zk-select"
                    value={m.targetField || ''}
                    onChange={(e) => {
                      const val = e.target.value || null;
                      setEditableCatalogMap((prev) => prev.map((item, i) => (i === idx ? { ...item, targetField: val, method: 'manual_override' } : item)));
                    }}
                  >
                    <option value="">(Atla / Eşleştirme Yok)</option>
                    {PRODUCT_CATALOG_SCHEMA.map((f: any) => (
                      <option key={f.key} value={f.key}>{f.labelTr} ({f.key})</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. WORKSTREAM D: 9-STEP PROGRESSIVE SINGLE-ITEM CREATION WIZARD
//    (Shared Canonical Validation, SmartIdentifierInput Camera/HID, Supplier, AI Review)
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
      sku: '', name: '', categoryCode: 'MEK', baseUnitCode: 'ADET',
      brand: '', manufacturer: '', model: '', variant: '',
      shortDescription: '', longDescription: '',
      barcode: '', barcodeType: 'CODE_128',
      purchaseUnitCode: 'ADET', purchaseToBaseFactor: 1,
      saleUnitCode: 'ADET', saleToBaseFactor: 1,
      minimumStock: 5, reorderPoint: 10, targetStock: 25,
      preferredSupplierCode: '', supplierPartNo: '',
      weightGrams: '', tagsText: '', notes: '', attrIpClass: '', attrVoltage: ''
    };
  });
  const [mediaFiles, setMediaFiles] = useState<Array<{ fileName: string; base64Data: string; role: string }>>([]);
  const [aiSuggestions, setAiSuggestions] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    try { localStorage.setItem(SINGLE_DRAFT_KEY, JSON.stringify(draft)); } catch {}
  }, [draft]);

  const canonicalDraft = useMemo(() => {
    const attrs: Array<{ key: string; value: string }> = [];
    if (draft.attrIpClass) attrs.push({ key: 'ip_class', value: draft.attrIpClass });
    if (draft.attrVoltage) attrs.push({ key: 'voltage_v', value: String(draft.attrVoltage) });
    return {
      ...draft,
      tags: String(draft.tagsText || '').split(',').map((t: string) => t.trim()).filter(Boolean),
      weightGrams: draft.weightGrams ? Number(draft.weightGrams) : null,
      attributes: attrs
    };
  }, [draft]);

  const validation = useMemo(() => validateProductDraft(canonicalDraft, {}), [canonicalDraft]);
  const duplicates = useMemo(() => resolveDuplicateCandidates(validation.normalized, products, []), [validation.normalized, products]);
  const previewQrSvg = useMemo(() => generateValidatedQrSvg(buildInternalZaikoQrPayload({ entityId: draft.sku || 'ONIZLEME' }), 112), [draft.sku]);
  const previewBarcodeSvg = useMemo(() => (draft.barcode ? generateValidatedBarcodeSvg(draft.barcode) : null), [draft.barcode]);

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
        setErrMsg(data?.errors?.[0]?.messageTr || data?.messageTr || data?.error?.message || 'Ürün oluşturulamadı.');
        return;
      }
      if (draft.supplierPartNo && data.partId) {
        await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(data.partId)}/identifiers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifierType: 'SUPPLIER_CODE', rawValue: draft.supplierPartNo, supplierId: draft.preferredSupplierCode || null })
        });
      }
      for (let i = 0; i < mediaFiles.length; i++) {
        await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(data.partId)}/media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...mediaFiles[i], role: i === 0 ? 'PRIMARY' : 'GALLERY' })
        });
      }
      localStorage.removeItem(SINGLE_DRAFT_KEY);
      onSuccessRefresh(`Zengin ürün kartı oluşturuldu: ${canonicalDraft.sku} (${canonicalDraft.name})`);
      if (openStockAfter && onOpenOpeningStock && data.partId) onOpenOpeningStock(data.partId);
      else onClose();
    } catch (e: any) {
      setErrMsg(e?.message || 'Sunucu bağlantı hatası.');
    } finally {
      setBusy(false);
    }
  };

  const STEP_TITLES = ['1. Kimlik', '2. Marka & Açıklama', '3. Barkod & QR', '4. Birimler', '5. Stok Politikası', '6. Tedarik & Ölçü', '7. Nitelikler', '8. Çoklu Görsel', '9. AI & Onay'];

  return (
    <div className="zk-modal-backdrop" onClick={onClose}>
      <div className="zk-modal glass-liquid" data-liquid-surface="" role="dialog" aria-modal="true" style={{ maxWidth: 840, width: '95vw', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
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
            <button key={t} type="button" className={`zk-chip ${step === i + 1 ? 'active' : ''}`} onClick={() => setStep(i + 1)}>{t}</button>
          ))}
        </div>

        {duplicates.hasExactDuplicate && (
          <div className="zk-card" style={{ padding: 10, marginBottom: 10, borderColor: 'var(--zk-danger)', color: 'var(--zk-danger)', fontSize: '0.8rem' }}>
            Kesin çakışma tespit edildi: {duplicates.exactMatches[0].sku} — {duplicates.exactMatches[0].name} ({duplicates.exactMatches[0].matchType})
          </div>
        )}
        {!duplicates.hasExactDuplicate && duplicates.fuzzyCandidates.length > 0 && (
          <div className="zk-card" style={{ padding: 10, marginBottom: 10, borderColor: 'var(--zk-warning)', fontSize: '0.8rem' }}>
            Benzer mevcut kayıt: <strong>{duplicates.fuzzyCandidates[0].sku}</strong> — {duplicates.fuzzyCandidates[0].name} (Benzerlik: %{Math.round(duplicates.fuzzyCandidates[0].score * 100)})
          </div>
        )}

        <div className="zk-card" style={{ padding: 14, marginBottom: 12 }}>
          {step === 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label>SKU / Stok Kodu *<input className="zk-input" value={draft.sku} onChange={(e) => setDraft({ ...draft, sku: e.target.value })} placeholder="Örn: ZKO-SEN-204" /></label>
              <label>Ürün Adı *<input className="zk-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Örn: Endüstriyel Basınç Sensörü" /></label>
              <label>Kategori
                <select className="zk-select" value={draft.categoryCode} onChange={(e) => setDraft({ ...draft, categoryCode: e.target.value })}>
                  {(categories || []).map((c: any) => <option key={c.id} value={c.code}>{c.name} ({c.code})</option>)}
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
                <div style={{ fontSize: '0.76rem', color: 'var(--zk-text-muted)' }}>Kamera veya USB HID Barkod Okuyucu ile Mevcut Çakışma Kontrolü:</div>
                <SmartIdentifierInput
                  products={products}
                  apiBaseUrl={apiBaseUrl}
                  mode="LOOKUP"
                  placeholder="Kamera veya HID ile barkod okutun..."
                  onSelectCandidate={(cand) => setDraft((prev: any) => ({ ...prev, barcode: cand.sku }))}
                />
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
              <label>Varsayılan Tedarikçi Kodu<input className="zk-input" value={draft.preferredSupplierCode} onChange={(e) => setDraft({ ...draft, preferredSupplierCode: e.target.value })} placeholder="Örn: SUP-ANADOLU" /></label>
              <label>Tedarikçi Ürün Kodu (Kapsamlı Benzersiz)<input className="zk-input zk-mono" value={draft.supplierPartNo} onChange={(e) => setDraft({ ...draft, supplierPartNo: e.target.value })} placeholder="Örn: ANL-HV240" /></label>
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
              <label>Çalışma Gerilimi (V)<input className="zk-input zk-num" type="number" value={draft.attrVoltage} onChange={(e) => setDraft({ ...draft, attrVoltage: e.target.value })} placeholder="Örn: 24" /></label>
            </div>
          )}

          {step === 8 && (
            <div>
              <div style={{ fontSize: '0.82rem', marginBottom: 6 }}>Çoklu Ürün Görseli / Belge (PNG, JPEG, WEBP, PDF — Magic-Byte Doğrulamalı)</div>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                multiple
                onChange={async (ev) => {
                  const files = Array.from(ev.target.files || []);
                  const list = [];
                  for (let i = 0; i < files.length; i++) {
                    list.push({ fileName: files[i].name, base64Data: await readFileAsBase64(files[i]), role: i === 0 ? 'PRIMARY' : 'GALLERY' });
                  }
                  setMediaFiles(list);
                }}
              />
              {mediaFiles.map((m, idx) => (
                <div key={idx} className="zk-mono" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                  [{idx === 0 ? 'ANA GÖRSEL' : 'GALERİ'}] {m.fileName}
                </div>
              ))}
            </div>
          )}

          {step === 9 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.86rem' }}>AI Alan Önerileri (Yan Yana Kabul / Red — Otomatik Yazım Yok)</strong>
                <button type="button" className="zk-btn sm" onClick={() => setAiSuggestions(generateProductDraftSuggestions(canonicalDraft, { targetId: draft.sku || 'draft_new' }))}>
                  AI Önerisi Oluştur
                </button>
              </div>
              {aiSuggestions.map((s) => (
                <div key={s.suggestion_id} className="zk-card" style={{ padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div style={{ fontSize: '0.8rem' }}>
                    <strong>{s.field_path}</strong>: <span style={{ color: 'var(--zk-text-muted)' }}>{String(s.current_value ?? '—')}</span> → <strong>{String(s.proposed_value)}</strong>
                    <div style={{ fontSize: '0.74rem', color: 'var(--zk-text-muted)' }}>{s.reason} (Güven: %{Math.round(s.confidence * 100)})</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="zk-btn primary sm" disabled={s.status === 'accepted'} onClick={() => {
                      setDraft((prev: any) => ({ ...prev, [s.field_path]: s.proposed_value }));
                      setAiSuggestions((prev) => prev.map((x) => (x.suggestion_id === s.suggestion_id ? { ...x, status: 'accepted' } : x)));
                    }}>Kabul Et</button>
                    <button type="button" className="zk-btn ghost sm" disabled={s.status === 'rejected'} onClick={() => {
                      setAiSuggestions((prev) => prev.map((x) => (x.suggestion_id === s.suggestion_id ? { ...x, status: 'rejected' } : x)));
                    }}>Reddet</button>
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
            <button type="button" className="zk-btn sm" disabled={busy || !validation.valid} onClick={() => handleSave(false)}>Ürünü Kaydet (Stok 0)</button>
            <button type="button" className="zk-btn primary sm" disabled={busy || !validation.valid} onClick={() => handleSave(true)}>Kaydet ve Açılış Stoğu Gir</button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. WORKSTREAM C: 8-TAB RICH PRODUCT DETAIL MODAL (Live Media CRUD & Audit Trail)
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

  useEffect(() => { loadDetail(); }, [partId]);

  const handleAddIdentifier = async () => {
    if (!newIdVal.trim()) return;
    const res = await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(partId)}/identifiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifierType: newIdType, rawValue: newIdVal.trim() })
    });
    const d = await res.json();
    setMsg(res.ok ? 'Tanımlayıcı eklendi.' : d.messageTr || 'Tanımlayıcı çakışması.');
    if (res.ok) { setNewIdVal(''); loadDetail(); }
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

  const handleSetPrimaryMedia = async (mediaId: string) => {
    const res = await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(partId)}/media/${encodeURIComponent(mediaId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'PRIMARY', displayOrder: 0 })
    });
    if (res.ok) { setMsg('Ana görsel güncellendi.'); loadDetail(); }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    const res = await fetch(`${apiBaseUrl}/v1/products/${encodeURIComponent(partId)}/media/${encodeURIComponent(mediaId)}`, { method: 'DELETE' });
    if (res.ok) { setMsg('Görsel kaldırıldı.'); loadDetail(); }
  };

  const TABS = ['Genel Bakış', 'Barkod & QR', 'Stok Politikası', 'Birim & Paket', 'Tedarik', 'Görsel & Belge', 'Nitelikler', 'Denetim'];

  return (
    <div className="zk-modal-backdrop" onClick={onClose}>
      <div className="zk-modal glass-liquid" data-liquid-surface="" role="dialog" aria-modal="true" style={{ maxWidth: 880, width: '95vw', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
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
                {(detail.missingCriticalFields || []).length > 0 && (
                  <div style={{ gridColumn: '1 / -1', color: 'var(--zk-warning)', fontSize: '0.78rem' }}>
                    <strong>Eksik Kritik Alanlar:</strong> {detail.missingCriticalFields.join(', ')}
                  </div>
                )}
              </div>
            )}

            {tab === 1 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 14 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem', marginBottom: 6 }}>Kapsamlı Tanımlayıcılar ({(detail.identifiers || []).length})</div>
                  {(detail.identifiers || []).map((idRec: any) => (
                    <div key={idRec.id} className="zk-mono" style={{ fontSize: '0.78rem', padding: '4px 0', borderBottom: '1px solid var(--zk-border)' }}>
                      [{idRec.identifier_type}] {idRec.raw_value} {idRec.supplier_id ? `(Tedarikçi: ${idRec.supplier_id})` : ''}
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
                <div><strong>Canlı Kullanılabilir Bakiye (Salt Okunur):</strong> <span className="zk-num">{FixedQuantity.formatTurkish(detail.liveInventory?.availableMilli || 0)}</span></div>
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {detail.media.map((m: any) => (
                      <div key={m.id} className="zk-card" style={{ padding: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {String(m.mime_type || '').startsWith('image/') && (
                            <img
                              src={`${apiBaseUrl}/v1/products/${encodeURIComponent(partId)}/media/${encodeURIComponent(m.id)}`}
                              alt={m.alt_text || m.file_name}
                              style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 4, border: '1px solid var(--zk-border)' }}
                            />
                          )}
                          <div style={{ fontSize: '0.8rem' }}>
                            <strong>{m.file_name}</strong> <span className="zk-chip">{m.role}</span>
                            <div style={{ fontSize: '0.72rem', color: 'var(--zk-text-muted)' }}>{m.mime_type} • {Math.max(1, Math.round(m.byte_size / 1024))} KB</div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {m.role !== 'PRIMARY' && (
                            <button type="button" className="zk-btn sm" onClick={() => handleSetPrimaryMedia(m.id)}>Ana Görsel Yap</button>
                          )}
                          <button type="button" className="zk-btn ghost sm" onClick={() => handleDeleteMedia(m.id)}>Sil</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 6 && (
              <div>
                {(detail.attributes || []).length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--zk-text-muted)' }}>Özel teknik nitelik tanımlanmamış.</div>
                ) : detail.attributes.map((a: any) => (
                  <div key={a.attribute_key} style={{ fontSize: '0.82rem', padding: '4px 0' }}>
                    <strong>{a.label_tr || a.attribute_key}:</strong> {a.value_text} {a.unit || ''}
                  </div>
                ))}
              </div>
            )}

            {tab === 7 && (
              <div style={{ fontSize: '0.8rem' }}>
                <div style={{ marginBottom: 8, color: 'var(--zk-text-muted)' }}>
                  Kaynak: <strong>{detail.provenanceSource}</strong> • Notlar: {detail.notes || '—'}
                </div>
                {(detail.auditEvents || []).slice(0, 8).map((ev: any) => (
                  <div key={ev.audit_id} style={{ padding: '4px 0', borderBottom: '1px solid var(--zk-border)' }}>
                    <strong>{ev.action_type}</strong> — {ev.actor_id} ({new Date(ev.created_at_ms).toLocaleString('tr-TR')})
                  </div>
                ))}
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
// 4. WORKSTREAM F: UNIFIED MULTI-LINE MOVEMENT WIZARD + SPLIT OCR REVIEW + APPROVAL
// ============================================================================
export const UnifiedMovementAndOcrModal: React.FC<
  BaseModalProps & { initialPartId?: string; initialMovementType?: string }
> = ({ apiBaseUrl, products, locations, initialPartId, initialMovementType = 'STOCK_RECEIPT', onClose, onSuccessRefresh }) => {
  const [movementType, setMovementType] = useState(initialMovementType);
  const [sourceLocationId, setSourceLocationId] = useState(locations[0]?.id || 'loc_main_wh');
  const [destinationLocationId, setDestinationLocationId] = useState(locations[1]?.id || locations[0]?.id || 'loc_a1');
  const [referenceNo, setReferenceNo] = useState('');
  const [reason, setReason] = useState('');
  const [requireApproval, setRequireApproval] = useState(false);
  const [lines, setLines] = useState<Array<{ partId: string; quantity: number; unitFactorToBase: number; unitLabel: string; unitCostMajor: number }>>(() => [
    { partId: initialPartId || products[0]?.partId || '', quantity: 1, unitFactorToBase: 1, unitLabel: 'Temel Birim (×1)', unitCostMajor: 0 }
  ]);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrRawText, setOcrRawText] = useState('');
  const [ocrFileName, setOcrFileName] = useState('belge_ocr.txt');
  const [ocrResult, setOcrResult] = useState<any>(null);
  const [ocrOverrides, setOcrOverrides] = useState<Record<string, { partId: string; qty: number }>>({});
  const [draftObj, setDraftObj] = useState<any>(null);
  const [valErrors, setValErrors] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const handleOcrFilePick = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    setOcrFileName(f.name);
    if (f.type.startsWith('text/') || f.name.endsWith('.txt') || f.name.endsWith('.csv')) {
      setOcrRawText(await f.text());
    } else {
      const b64 = await readFileAsBase64(f);
      setBusy(true);
      try {
        const res = await fetch(`${apiBaseUrl}/v1/documents/ocr-jobs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: f.name, fileBase64: b64, rawText: ocrRawText })
        });
        const data = await res.json();
        setOcrResult(data);
        if (data.reference_no_candidate && !referenceNo) setReferenceNo(data.reference_no_candidate);
      } finally {
        setBusy(false);
      }
    }
  };

  const handleRunOcr = async () => {
    if (!ocrRawText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/documents/ocr-jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: ocrFileName, rawText: ocrRawText })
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
      .map((l: any) => {
        const ov = ocrOverrides[l.line_id];
        const partId = ov?.partId || l.matched_product_id;
        const qty = ov?.qty ?? l.extracted_quantity ?? l.quantity_candidate;
        if (!partId || !qty || qty <= 0) return null;
        return { partId, quantity: qty, unitFactorToBase: 1, unitLabel: l.extracted_unit || 'Temel Birim (×1)', unitCostMajor: l.extracted_unit_cost_major ?? 0 };
      })
      .filter(Boolean);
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
          movementType, sourceLocationId, destinationLocationId, referenceNo, reason,
          sourceDocumentId: ocrResult?.jobId || null,
          requireApproval,
          lines
        })
      });
      const created = await res.json();
      const valRes = await fetch(`${apiBaseUrl}/v1/stock-movement-drafts/${encodeURIComponent(created.id)}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      const valData = await valRes.json();
      setDraftObj(valData.draft || created);
      setValErrors(valData.errors || []);
    } finally {
      setBusy(false);
    }
  };

  const handleApproveDraft = async () => {
    if (!draftObj?.id) return;
    setBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/stock-movement-drafts/${encodeURIComponent(draftObj.id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'Manager' },
        body: JSON.stringify({ approverId: 'usr_manager_approver' })
      });
      const data = await res.json();
      if (data.draft) setDraftObj(data.draft);
      if (!res.ok) setValErrors([{ messageTr: data.messageTr || 'Onay reddedildi.' }]);
    } finally {
      setBusy(false);
    }
  };

  const handleCommitDraft = async () => {
    if (!draftObj?.id) return;
    setBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/v1/stock-movements/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftId: draftObj.id, idempotencyKey: `ui_commit_${draftObj.id}` })
      });
      const data = await res.json();
      if (data.ok) {
        onSuccessRefresh(`Birleşik hareket kesinleştirildi (${MOVEMENT_TYPE_LABELS[movementType]} • ${lines.length} satır).`);
        onClose();
      } else {
        setValErrors(data.errors || [{ messageTr: data.messageTr || 'Hareket kesinleştirilemedi.' }]);
      }
    } finally {
      setBusy(false);
    }
  };

  const resolvedOcrLines = (ocrResult?.lines || []).filter((l: any) => (l.unresolved_fields || []).length === 0);
  const unresolvedOcrLines = (ocrResult?.lines || []).filter((l: any) => (l.unresolved_fields || []).length > 0);

  return (
    <div className="zk-modal-backdrop" onClick={onClose}>
      <div className="zk-modal glass-liquid" data-liquid-surface="" role="dialog" aria-modal="true" style={{ maxWidth: 1020, width: '96vw', maxHeight: '92vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Birleşik Çok Satırlı Stok Hareket Sihirbazı &amp; Belge OCR</h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--zk-text-muted)' }}>
              7 Hareket Tipi • Kamera/HID Barkod Girişi • Birim Dönüşümü • OCR Otomatik Kayıt Yapmaz • Onay Kapısı
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="zk-btn sm" onClick={() => setOcrOpen((o) => !o)}>
              {ocrOpen ? 'OCR Panelini Gizle' : 'Belgeden OCR ile Doldur'}
            </button>
            <button type="button" className="zk-btn ghost sm" onClick={onClose}>Kapat</button>
          </div>
        </div>

        {/* Section 10.5 Split-Pane OCR Review Panel */}
        {ocrOpen && (
          <div className="zk-card" style={{ padding: 12, marginBottom: 12, borderColor: 'var(--zk-accent)', display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.82rem', marginBottom: 6 }}>1. Belge Önizleme &amp; Dosya Yükleme (Orijinal Saklanır)</div>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.csv" onChange={handleOcrFilePick} style={{ marginBottom: 6 }} />
              <textarea
                className="zk-input"
                rows={5}
                placeholder="İrsaliye / fatura metnini yapıştırın (--- SAYFA 2 --- destekli)..."
                value={ocrRawText}
                onChange={(e) => setOcrRawText(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" className="zk-btn primary sm" disabled={busy} onClick={handleRunOcr}>Belgeyi OCR ile Çözümle</button>
                {ocrResult?.lines?.length > 0 && (
                  <button type="button" className="zk-btn sm" onClick={handleImportOcrLines}>Onaylanan Satırları Taslağa Aktar</button>
                )}
              </div>
            </div>
            <div style={{ fontSize: '0.78rem' }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>2. Kanıt Tabanlı OCR İnceleme (Otomatik Kayıt: KAPALI)</div>
              {!ocrResult ? (
                <div style={{ color: 'var(--zk-text-muted)' }}>Belge çözümlendiğinde eşleşen ve çözümlenmemiş satırlar burada ayrı ayrı gösterilir.</div>
              ) : (
                <>
                  {ocrResult.prompt_injection_detected && (
                    <div style={{ color: 'var(--zk-danger)', fontWeight: 700, marginBottom: 6 }}>
                      GÜVENLİK UYARISI: Belge içinde komut enjeksiyonu tespit edildi ve etkisizleştirildi!
                    </div>
                  )}
                  <div style={{ marginBottom: 6 }}>
                    Tip: <strong>{ocrResult.document_type_candidate}</strong> • Ref: <strong>{ocrResult.reference_no_candidate || 'Çözümlenmedi'}</strong>
                  </div>
                  {resolvedOcrLines.map((l: any) => (
                    <div key={l.line_id} className="zk-card" style={{ padding: 6, marginBottom: 4 }}>
                      <strong>{l.extracted_code}</strong> • {l.extracted_quantity} {l.extracted_unit} ({l.bbox_or_line_ref}) •{' '}
                      <span className="zk-chip">OCR %{Math.round((l.ocr_confidence || 0) * 100)}</span>{' '}
                      <span className="zk-chip">AI %{Math.round((l.ai_confidence || 0) * 100)}</span>
                    </div>
                  ))}
                  {unresolvedOcrLines.length > 0 && (
                    <div style={{ marginTop: 8, padding: 8, border: '1px solid var(--zk-warning)', borderRadius: 6 }}>
                      <strong style={{ color: 'var(--zk-warning)' }}>Çözümlenmemiş / Eksik Alanlı Satırlar ({unresolvedOcrLines.length}) — Manuel Doğrulama Gerekir:</strong>
                      {unresolvedOcrLines.map((l: any) => (
                        <div key={l.line_id} style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                          <span className="zk-mono">{l.extracted_code || 'Kodsuz'}</span>
                          <select
                            className="zk-select"
                            style={{ width: 190 }}
                            value={ocrOverrides[l.line_id]?.partId || l.matched_product_id || ''}
                            onChange={(e) => setOcrOverrides((p) => ({ ...p, [l.line_id]: { partId: e.target.value, qty: p[l.line_id]?.qty ?? (l.extracted_quantity || 1) } }))}
                          >
                            <option value="">Ürün seçin...</option>
                            {products.map((p: any) => <option key={p.partId} value={p.partId}>{p.sku} — {p.name}</option>)}
                          </select>
                          <input
                            className="zk-input zk-num"
                            type="number"
                            min={0.001}
                            step="any"
                            style={{ width: 76 }}
                            placeholder="Miktar"
                            value={ocrOverrides[l.line_id]?.qty ?? (l.extracted_quantity ?? '')}
                            onChange={(e) => setOcrOverrides((p) => ({ ...p, [l.line_id]: { partId: p[l.line_id]?.partId || l.matched_product_id || '', qty: Number(e.target.value) } }))}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Section 21 SmartIdentifierInput Barcode / Camera Quick Line Adder */}
        <div className="zk-card" style={{ padding: 10, marginBottom: 12 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>Barkod / Kamera / HID ile Satır Ekle (Otomatik Kayıt Yapmaz)</div>
          <SmartIdentifierInput
            products={products}
            apiBaseUrl={apiBaseUrl}
            mode={movementType === 'STOCK_ISSUE' ? 'STOCK_OUT' : 'STOCK_IN'}
            onSelectCandidate={(cand) => {
              setLines((prev) => {
                const existsIdx = prev.findIndex((l) => l.partId === cand.stockItemId);
                if (existsIdx >= 0) {
                  return prev.map((l, i) => (i === existsIdx ? { ...l, quantity: l.quantity + 1 } : l));
                }
                return [...prev, { partId: cand.stockItemId, quantity: 1, unitFactorToBase: 1, unitLabel: 'Temel Birim (×1)', unitCostMajor: 0 }];
              });
            }}
          />
        </div>

        <div className="zk-card" style={{ padding: 12, marginBottom: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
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
          <label style={{ fontSize: '0.8rem' }}>Referans No<input className="zk-input" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="IRS-2026-..." /></label>
          <label style={{ fontSize: '0.8rem' }}>Açıklama<input className="zk-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="İşlem nedeni" /></label>
          <label style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6, marginTop: 18 }}>
            <input type="checkbox" checked={requireApproval} onChange={(e) => setRequireApproval(e.target.checked)} />
            Yönetici Onayı Gerektir (SoD)
          </label>
        </div>

        <div className="zk-table-wrap" style={{ marginBottom: 12 }}>
          <table className="zk-table compact">
            <thead>
              <tr><th>Ürün</th><th>Miktar</th><th>Birim &amp; Dönüşüm</th><th>Temel Birim Toplam</th><th>Birim Maliyet (TRY)</th><th></th></tr>
            </thead>
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx}>
                  <td>
                    <select className="zk-select" value={line.partId} onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, partId: e.target.value } : l)))}>
                      {products.map((p: any) => (
                        <option key={p.partId} value={p.partId}>{p.sku} — {p.name} (Mevcut: {FixedQuantity.formatTurkish(p.availableMilli)})</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input className="zk-input zk-num" type="number" min={0.001} step="any" style={{ width: 92 }} value={line.quantity} onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: Number(e.target.value) } : l)))} />
                  </td>
                  <td>
                    <select
                      className="zk-select"
                      value={line.unitFactorToBase}
                      onChange={(e) => {
                        const f = Number(e.target.value);
                        setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unitFactorToBase: f, unitLabel: f === 1 ? 'Temel Birim (×1)' : `Paket/Koli (×${f})` } : l)));
                      }}
                    >
                      <option value={1}>Temel Birim (×1)</option>
                      <option value={6}>Paket (×6)</option>
                      <option value={12}>Koli (×12)</option>
                      <option value={24}>Büyük Koli (×24)</option>
                    </select>
                  </td>
                  <td className="zk-num"><strong>{(line.quantity * line.unitFactorToBase).toLocaleString('tr-TR')}</strong></td>
                  <td>
                    <input className="zk-input zk-num" type="number" min={0} step="any" style={{ width: 104 }} value={line.unitCostMajor} onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unitCostMajor: Number(e.target.value) } : l)))} />
                  </td>
                  <td>
                    <button type="button" className="zk-btn ghost sm" disabled={lines.length <= 1} onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}>Sil</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ marginBottom: 12 }}>
          <button type="button" className="zk-btn ghost sm" onClick={() => setLines((prev) => [...prev, { partId: products[0]?.partId || '', quantity: 1, unitFactorToBase: 1, unitLabel: 'Temel Birim (×1)', unitCostMajor: 0 }])}>
            + Yeni Hareket Satırı Ekle
          </button>
        </div>

        {valErrors.length > 0 && (
          <div className="zk-card" style={{ padding: 10, marginBottom: 12, borderColor: 'var(--zk-danger)', color: 'var(--zk-danger)', fontSize: '0.8rem' }}>
            {valErrors.map((e, i) => <div key={i}>• {e.messageTr}</div>)}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--zk-text-muted)' }}>
            {draftObj ? `Taslak: ${draftObj.id} • Durum: ${draftObj.status}` : 'Önce taslağı oluşturup doğrulayın.'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="zk-btn sm" disabled={busy} onClick={handleCreateAndValidateDraft}>
              1. Taslak Oluştur ve Doğrula
            </button>
            {draftObj?.status === 'PENDING_APPROVAL' && (
              <button type="button" className="zk-btn sm" disabled={busy} onClick={handleApproveDraft}>
                2. Yönetici Onayı Ver (SoD)
              </button>
            )}
            <button
              type="button"
              className="zk-btn primary sm"
              disabled={busy || !draftObj?.id || valErrors.length > 0 || draftObj?.status === 'PENDING_APPROVAL'}
              onClick={handleCommitDraft}
            >
              Hareketi Kesinleştir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
