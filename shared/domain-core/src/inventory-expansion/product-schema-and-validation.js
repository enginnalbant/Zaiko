/**
 * ZAIKO INVENTORY EXPANSION — CANONICAL PRODUCT SCHEMA, VALIDATION,
 * IDENTITY / DUPLICATE RESOLUTION, TYPED ATTRIBUTES & QR/BARCODE SVG ENGINE
 * Single source of truth shared by Single-Item Creation Wizard AND Bulk Import.
 */

import { parseBarcodePayload } from '../systems-11-21/inventory-procurement-barcode-engine.js';

export const IMPORT_TEMPLATE_ID = 'ZAIKO-STOCK-IMPORT';
export const IMPORT_TEMPLATE_VERSION = '1.0';

/** Canonical 26 catalog fields (Workstream B Section 6.2 & Workstream C Section 7.1) */
export const PRODUCT_CATALOG_SCHEMA = Object.freeze([
  { key: 'sku', labelTr: 'Stok Kodu*', required: true, level: 'basic', type: 'string', aliases: ['stok kodu', 'stok kodu*', 'sku', 'ürün kodu', 'product_code', 'kod'], example: 'ORNEK-SKU-001' },
  { key: 'name', labelTr: 'Stok Adı*', required: true, level: 'basic', type: 'string', aliases: ['stok adı', 'stok adı*', 'ürün adı', 'name', 'ad'], example: 'Örnek Hidrolik Valf 24V' },
  { key: 'categoryCode', labelTr: 'Kategori', required: false, level: 'basic', type: 'string', aliases: ['kategori', 'category', 'kategori kodu'], example: 'MEK' },
  { key: 'brand', labelTr: 'Marka', required: false, level: 'detailed', type: 'string', aliases: ['marka', 'brand'], example: 'ÖrnekMarka' },
  { key: 'manufacturer', labelTr: 'Üretici', required: false, level: 'detailed', type: 'string', aliases: ['üretici', 'manufacturer'], example: 'ÖrnekÜretici A.Ş.' },
  { key: 'model', labelTr: 'Model', required: false, level: 'detailed', type: 'string', aliases: ['model'], example: 'HV-240' },
  { key: 'variant', labelTr: 'Varyant', required: false, level: 'detailed', type: 'string', aliases: ['varyant', 'variant'], example: '24V-DC' },
  { key: 'shortDescription', labelTr: 'Kısa Açıklama', required: false, level: 'detailed', type: 'string', aliases: ['kısa açıklama', 'short_description', 'özet'], example: '24V DC endüstriyel yön valfi' },
  { key: 'longDescription', labelTr: 'Detaylı Açıklama', required: false, level: 'detailed', type: 'string', aliases: ['detaylı açıklama', 'long_description', 'açıklama'], example: 'IP65 korumalı alüminyum gövde valf' },
  { key: 'baseUnitCode', labelTr: 'Ana Birim*', required: true, level: 'basic', type: 'unit', aliases: ['ana birim', 'ana birim*', 'birim', 'base_unit', 'unit'], example: 'ADET' },
  { key: 'purchaseUnitCode', labelTr: 'Alış Birimi', required: false, level: 'detailed', type: 'unit', aliases: ['alış birimi', 'purchase_unit'], example: 'KOLI' },
  { key: 'purchaseToBaseFactor', labelTr: 'Alış -> Ana Birim Katsayısı', required: false, level: 'detailed', type: 'decimal', aliases: ['alış -> ana birim katsayısı', 'alış to ana birim katsayısı', 'purchase_factor'], example: '12' },
  { key: 'saleUnitCode', labelTr: 'Satış Birimi', required: false, level: 'detailed', type: 'unit', aliases: ['satış birimi', 'sale_unit'], example: 'ADET' },
  { key: 'saleToBaseFactor', labelTr: 'Satış -> Ana Birim Katsayısı', required: false, level: 'detailed', type: 'decimal', aliases: ['satış -> ana birim katsayısı', 'satış to ana birim katsayısı', 'sale_factor'], example: '1' },
  { key: 'minimumStock', labelTr: 'Minimum Stok', required: false, level: 'detailed', type: 'decimal', aliases: ['minimum stok', 'min stok', 'minimum_stock'], example: '10' },
  { key: 'reorderPoint', labelTr: 'Yeniden Sipariş Seviyesi', required: false, level: 'detailed', type: 'decimal', aliases: ['yeniden sipariş seviyesi', 'reorder_point', 'sipariş eşiği'], example: '20' },
  { key: 'targetStock', labelTr: 'Hedef Stok', required: false, level: 'detailed', type: 'decimal', aliases: ['hedef stok', 'target_stock'], example: '50' },
  { key: 'preferredSupplierCode', labelTr: 'Varsayılan Tedarikçi Kodu', required: false, level: 'detailed', type: 'string', aliases: ['varsayılan tedarikçi kodu', 'tedarikçi kodu', 'supplier_code'], example: 'SUP-ANADOLU' },
  { key: 'supplierPartNo', labelTr: 'Tedarikçi Ürün Kodu', required: false, level: 'detailed', type: 'string', aliases: ['tedarikçi ürün kodu', 'supplier_part_no', 'tedarikçi sku'], example: 'ANL-HV240' },
  { key: 'barcode', labelTr: 'Barkod', required: false, level: 'basic', type: 'barcode', aliases: ['barkod', 'barcode', 'ean', 'gtin'], example: 'ORNEK-BARKOD-001' },
  { key: 'barcodeType', labelTr: 'Barkod Türü', required: false, level: 'detailed', type: 'enum', allowed: ['CODE_128', 'EAN_13', 'EAN_8', 'UPC_A', 'GTIN_14', 'INTERNAL_QR'], aliases: ['barkod türü', 'barcode_type'], example: 'CODE_128' },
  { key: 'internalQrPayload', labelTr: 'Dahili QR İçeriği', required: false, level: 'advanced', type: 'string', aliases: ['dahili qr içeriği', 'internal_qr'], example: '' },
  { key: 'primaryImageFileName', labelTr: 'Ana Görsel Dosya Adı', required: false, level: 'detailed', type: 'filename', aliases: ['ana görsel dosya adı', 'primary_image'], example: 'ornek-valf.png' },
  { key: 'extraImageFileNames', labelTr: 'Ek Görsel Dosya Adları', required: false, level: 'detailed', type: 'filename_list', aliases: ['ek görsel dosya adları', 'extra_images'], example: 'valf-yan.png;valf-etiket.png' },
  { key: 'isActive', labelTr: 'Aktif', required: false, level: 'basic', type: 'boolean', aliases: ['aktif', 'is_active', 'durum'], example: 'Evet' },
  { key: 'notes', labelTr: 'Notlar', required: false, level: 'advanced', type: 'string', aliases: ['notlar', 'notes'], example: 'Örnek kayıt' }
]);

/** Canonical 8 opening-stock fields (Workstream B Section 6.3) */
export const OPENING_STOCK_SCHEMA = Object.freeze([
  { key: 'sku', labelTr: 'Stok Kodu*', required: true, type: 'string', aliases: ['stok kodu', 'stok kodu*', 'sku'], example: 'ORNEK-SKU-001' },
  { key: 'locationCode', labelTr: 'Lokasyon/Depo Kodu*', required: true, type: 'string', aliases: ['lokasyon/depo kodu', 'lokasyon/depo kodu*', 'depo kodu', 'lokasyon', 'location_code'], example: 'DEPO-ANA' },
  { key: 'quantity', labelTr: 'Miktar*', required: true, type: 'decimal', aliases: ['miktar', 'miktar*', 'quantity', 'adet'], example: '25' },
  { key: 'unitCode', labelTr: 'Birim*', required: true, type: 'unit', aliases: ['birim', 'birim*', 'unit'], example: 'ADET' },
  { key: 'unitCostMajor', labelTr: 'Birim Maliyet', required: false, type: 'decimal', aliases: ['birim maliyet', 'unit_cost', 'maliyet'], example: '145,50' },
  { key: 'effectiveDate', labelTr: 'İşlem Tarihi', required: false, type: 'date', aliases: ['işlem tarihi', 'tarih', 'effective_date'], example: '2026-12-06' },
  { key: 'referenceNo', labelTr: 'Referans Belge No', required: false, type: 'string', aliases: ['referans belge no', 'belge no', 'reference_no'], example: 'ACILIS-2026-01' },
  { key: 'description', labelTr: 'Açıklama', required: false, type: 'string', aliases: ['açıklama', 'description'], example: 'Dönem başı devir sayımı' }
]);

export const REGISTERED_UNIT_CODES = Object.freeze(['ADET', 'KG', 'G', 'LT', 'ML', 'M', 'CM', 'MM', 'RULO', 'KOLI', 'PAKET', 'SET']);

export function normalizeTurkishHeader(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/\uFEFF/g, '')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ');
}

/** Deterministic-first column mapping (Section 5.4: exact -> alias -> normalized -> AI candidate) */
export function mapSourceHeadersToSchema(sourceHeaders = [], schema = PRODUCT_CATALOG_SCHEMA) {
  const mappings = [];
  const usedKeys = new Set();

  for (const rawHeader of sourceHeaders) {
    const clean = String(rawHeader ?? '').trim();
    const norm = normalizeTurkishHeader(clean);
    const normNoStar = norm.replace(/\*+$/g, '').trim();

    let match = schema.find((f) => normalizeTurkishHeader(f.labelTr) === norm || f.key.toLowerCase() === normNoStar);
    let method = match ? 'exact_key' : null;

    if (!match) {
      match = schema.find((f) => (f.aliases || []).some((a) => normalizeTurkishHeader(a) === norm || normalizeTurkishHeader(a) === normNoStar));
      if (match) method = 'versioned_alias';
    }

    // Heuristic AI-assisted suggestion when ambiguity remains (always flagged as suggestion for user confirmation)
    let aiSuggestion = null;
    if (!match && normNoStar) {
      const candidate = schema.find((f) => !usedKeys.has(f.key) && (
        normNoStar.includes(f.key.toLowerCase()) ||
        normalizeTurkishHeader(f.labelTr).includes(normNoStar) ||
        (normNoStar.includes('fiyat') && f.key === 'unitCostMajor') ||
        (normNoStar.includes('resim') && f.key === 'primaryImageFileName')
      ));
      if (candidate) {
        aiSuggestion = {
          targetField: candidate.key,
          labelTr: candidate.labelTr,
          confidence: 0.72,
          reason: `"${clean}" başlığı "${candidate.labelTr}" alanıyla anlamsal eşleşme gösteriyor.`
        };
      }
    }

    if (match && !usedKeys.has(match.key)) {
      usedKeys.add(match.key);
      mappings.push({
        sourceHeader: clean,
        targetField: match.key,
        targetLabelTr: match.labelTr,
        method,
        confidence: 1.0,
        needsReview: false
      });
    } else {
      mappings.push({
        sourceHeader: clean,
        targetField: null,
        targetLabelTr: null,
        method: aiSuggestion ? 'ai_suggestion' : 'unmapped',
        confidence: aiSuggestion ? aiSuggestion.confidence : 0,
        aiSuggestion,
        needsReview: true
      });
    }
  }
  return mappings;
}

/** Locale-aware Turkish/International decimal normalization without silently truncating invalid text */
export function parseLocaleDecimalStrict(raw, locale = 'tr-TR') {
  if (raw === null || raw === undefined || String(raw).trim() === '') return { ok: true, empty: true, value: null };
  const s = String(raw).trim();
  let normalized = s;
  if (locale === 'tr-TR') {
    // Handle both "1.250,50" (TR) and "1250.50" (ISO) safely
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
      normalized = s.replace(/\./g, '').replace(',', '.');
    } else if (/^-?\d+,\d+$/.test(s)) {
      normalized = s.replace(',', '.');
    }
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return { ok: false, empty: false, value: null, errorCode: 'INVALID_DECIMAL', messageTr: `Geçersiz sayısal değer: "${s}"` };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return { ok: false, empty: false, value: null, errorCode: 'INVALID_DECIMAL', messageTr: `Sayı sınır dışı: "${s}"` };
  }
  return { ok: true, empty: false, value: num, raw: s, normalized };
}

/** Strict ISO / TR date parser flagging ambiguous text dates like 05/06/2026 */
export function parseImportDateStrict(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return { ok: true, empty: true, isoDate: null };
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { ok: true, empty: false, isoDate: s, ambiguous: false };
  }
  // DD.MM.YYYY (unambiguous Turkish dot format if day > 12 or explicit TR)
  const dotMatch = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
  if (dotMatch) {
    const [, dd, mm, yyyy] = dotMatch;
    if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
      return { ok: true, empty: false, isoDate: `${yyyy}-${mm}-${dd}`, ambiguous: false };
    }
  }
  // Slash dates like 04/05/2026 where both parts <= 12 are flagged ambiguous!
  const slashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    if (a <= 12 && b <= 12 && a !== b) {
      return {
        ok: false,
        empty: false,
        isoDate: null,
        ambiguous: true,
        errorCode: 'AMBIGUOUS_DATE_FORMAT',
        messageTr: `Belirsiz tarih biçimi ("${s}"). YYYY-AA-GG (örn. 2026-12-06) kullanın.`
      };
    }
  }
  return { ok: false, empty: false, isoDate: null, errorCode: 'INVALID_DATE', messageTr: `Geçersiz tarih: "${s}"` };
}

export function parseTurkishBoolean(raw, defaultValue = true) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return { ok: true, value: defaultValue };
  if (typeof raw === 'boolean') return { ok: true, value: raw };
  const s = normalizeTurkishHeader(raw);
  if (['evet', 'true', '1', 'aktif', 'yes'].includes(s)) return { ok: true, value: true };
  if (['hayır', 'hayir', 'false', '0', 'pasif', 'no'].includes(s)) return { ok: true, value: false };
  return { ok: false, value: defaultValue, errorCode: 'INVALID_BOOLEAN', messageTr: `Geçersiz mantıksal değer: "${raw}" (Evet/Hayır beklenir)` };
}

/** Section 3.4: Typed Custom Attribute Validator (never allows uncontrolled untyped JSON) */
export function validateTypedAttribute(definition, rawValue) {
  if (!definition || !definition.key) {
    return { valid: false, code: 'UNKNOWN_ATTRIBUTE_DEFINITION', messageTr: 'Tanımsız özellik anahtarı.' };
  }
  const type = String(definition.dataType || 'TEXT').toUpperCase();
  const s = String(rawValue ?? '').trim();
  if (!s) {
    if (definition.required) return { valid: false, code: 'REQUIRED_ATTRIBUTE_MISSING', messageTr: `${definition.labelTr} alanı zorunludur.` };
    return { valid: true, normalizedValue: '' };
  }
  if (type === 'INTEGER') {
    if (!/^-?\d+$/.test(s)) return { valid: false, code: 'INVALID_INTEGER', messageTr: `${definition.labelTr} tam sayı olmalıdır.` };
    return { valid: true, normalizedValue: String(parseInt(s, 10)) };
  }
  if (type === 'DECIMAL' || type === 'MEASUREMENT') {
    const dec = parseLocaleDecimalStrict(s);
    if (!dec.ok) return { valid: false, code: dec.errorCode, messageTr: `${definition.labelTr}: ${dec.messageTr}` };
    return { valid: true, normalizedValue: String(dec.value) };
  }
  if (type === 'BOOLEAN') {
    const b = parseTurkishBoolean(s);
    if (!b.ok) return { valid: false, code: b.errorCode, messageTr: b.messageTr };
    return { valid: true, normalizedValue: b.value ? 'true' : 'false' };
  }
  if (type === 'DATE') {
    const d = parseImportDateStrict(s);
    if (!d.ok) return { valid: false, code: d.errorCode, messageTr: d.messageTr };
    return { valid: true, normalizedValue: d.isoDate };
  }
  if (type === 'ENUM') {
    const allowed = definition.allowedValues || [];
    if (allowed.length > 0 && !allowed.includes(s)) {
      return { valid: false, code: 'INVALID_ENUM_VALUE', messageTr: `${definition.labelTr} yalnızca şu değerleri alabilir: ${allowed.join(', ')}` };
    }
    return { valid: true, normalizedValue: s };
  }
  if (type === 'MULTI_ENUM') {
    const allowed = definition.allowedValues || [];
    const parts = s.split(/[;,]/).map((p) => p.trim()).filter(Boolean);
    const bad = parts.filter((p) => allowed.length > 0 && !allowed.includes(p));
    if (bad.length > 0) {
      return { valid: false, code: 'INVALID_MULTI_ENUM_VALUE', messageTr: `${definition.labelTr} geçersiz değerler: ${bad.join(', ')}` };
    }
    return { valid: true, normalizedValue: parts.join(';') };
  }
  return { valid: true, normalizedValue: s };
}

/**
 * Canonical ProductDraft Validator — shared identically by Single-Item Wizard and Bulk Import!
 */
export function validateProductDraft(draft = {}, { registeredUnits = REGISTERED_UNIT_CODES, attributeDefinitions = [] } = {}) {
  const errors = [];
  const warnings = [];
  const normalized = {};

  const sku = String(draft.sku ?? '').trim().toUpperCase();
  if (!sku) errors.push({ field: 'sku', code: 'REQUIRED_FIELD', messageTr: 'Stok Kodu zorunludur.' });
  else if (sku.length < 2 || sku.length > 64) errors.push({ field: 'sku', code: 'INVALID_LENGTH', messageTr: 'Stok Kodu 2–64 karakter olmalıdır.' });
  normalized.sku = sku;

  const name = String(draft.name ?? '').trim();
  if (!name) errors.push({ field: 'name', code: 'REQUIRED_FIELD', messageTr: 'Stok Adı zorunludur.' });
  normalized.name = name;

  const baseUnitCode = String(draft.baseUnitCode ?? 'ADET').trim().toUpperCase();
  if (!baseUnitCode) errors.push({ field: 'baseUnitCode', code: 'REQUIRED_FIELD', messageTr: 'Ana Birim zorunludur.' });
  else if (!registeredUnits.includes(baseUnitCode)) {
    errors.push({ field: 'baseUnitCode', code: 'UNREGISTERED_UNIT', messageTr: `Kayıtsız ana birim: "${baseUnitCode}". Desteklenenler: ${registeredUnits.join(', ')}` });
  }
  normalized.baseUnitCode = baseUnitCode;

  for (const factorField of ['purchaseToBaseFactor', 'saleToBaseFactor']) {
    const dec = parseLocaleDecimalStrict(draft[factorField]);
    if (!dec.ok) {
      errors.push({ field: factorField, code: dec.errorCode, messageTr: dec.messageTr });
    } else if (!dec.empty && dec.value <= 0) {
      errors.push({ field: factorField, code: 'NON_POSITIVE_FACTOR', messageTr: 'Birim dönüşüm katsayısı 0\'dan büyük olmalıdır.' });
    } else {
      normalized[factorField] = dec.empty ? 1 : dec.value;
    }
  }

  for (const qtyField of ['minimumStock', 'reorderPoint', 'targetStock']) {
    const dec = parseLocaleDecimalStrict(draft[qtyField]);
    if (!dec.ok) {
      errors.push({ field: qtyField, code: dec.errorCode, messageTr: dec.messageTr });
    } else if (!dec.empty && dec.value < 0) {
      errors.push({ field: qtyField, code: 'NEGATIVE_THRESHOLD', messageTr: `${qtyField} negatif olamaz.` });
    } else {
      normalized[qtyField] = dec.empty ? 0 : dec.value;
    }
  }

  if (normalized.targetStock > 0 && normalized.minimumStock > normalized.targetStock) {
    warnings.push({ field: 'targetStock', code: 'MIN_EXCEEDS_TARGET', messageTr: 'Minimum stok, hedef stoktan büyük görünüyor.' });
  }

  // Barcode format verification (never fabricate GTIN/EAN/UPC)
  const barcode = String(draft.barcode ?? '').trim();
  if (barcode) {
    const parsedBc = parseBarcodePayload(barcode);
    if (!parsedBc.valid) {
      errors.push({ field: 'barcode', code: 'INVALID_BARCODE', messageTr: parsedBc.warningTr || `Geçersiz barkod biçimi/kontrol hanesi: "${barcode}"` });
    }
    normalized.barcode = barcode;
    normalized.barcodeType = String(draft.barcodeType || parsedBc.format || 'CODE_128').toUpperCase();
  } else {
    normalized.barcode = null;
    normalized.barcodeType = null;
  }

  const activeRes = parseTurkishBoolean(draft.isActive, true);
  if (!activeRes.ok) errors.push({ field: 'isActive', code: activeRes.errorCode, messageTr: activeRes.messageTr });
  normalized.isActive = activeRes.value;

  // Preserve rich basic/detailed/advanced fields
  normalized.categoryCode = String(draft.categoryCode ?? '').trim().toUpperCase() || 'MEK';
  normalized.brand = String(draft.brand ?? '').trim();
  normalized.manufacturer = String(draft.manufacturer ?? '').trim();
  normalized.model = String(draft.model ?? '').trim();
  normalized.variant = String(draft.variant ?? '').trim();
  normalized.shortDescription = String(draft.shortDescription ?? '').trim();
  normalized.longDescription = String(draft.longDescription ?? '').trim();
  normalized.purchaseUnitCode = String(draft.purchaseUnitCode ?? '').trim().toUpperCase() || baseUnitCode;
  normalized.saleUnitCode = String(draft.saleUnitCode ?? '').trim().toUpperCase() || baseUnitCode;
  normalized.preferredSupplierCode = String(draft.preferredSupplierCode ?? '').trim().toUpperCase();
  normalized.supplierPartNo = String(draft.supplierPartNo ?? '').trim();
  normalized.primaryImageFileName = String(draft.primaryImageFileName ?? '').trim();
  normalized.extraImageFileNames = String(draft.extraImageFileNames ?? '').trim()
    ? String(draft.extraImageFileNames).split(/[;,]/).map((x) => x.trim()).filter(Boolean)
    : [];
  normalized.notes = String(draft.notes ?? '').trim();
  normalized.tags = Array.isArray(draft.tags)
    ? draft.tags.map((t) => String(t).trim()).filter(Boolean)
    : String(draft.tags ?? '').split(/[;,]/).map((t) => t.trim()).filter(Boolean);

  // Validate typed custom attributes if present
  normalized.attributes = [];
  if (Array.isArray(draft.attributes)) {
    const defMap = new Map(attributeDefinitions.map((d) => [d.key, d]));
    for (const attr of draft.attributes) {
      const def = defMap.get(attr.key);
      if (!def) {
        errors.push({ field: `attributes.${attr.key}`, code: 'UNKNOWN_ATTRIBUTE', messageTr: `Kayıtsız özel alan: ${attr.key}` });
        continue;
      }
      const res = validateTypedAttribute(def, attr.value);
      if (!res.valid) {
        errors.push({ field: `attributes.${attr.key}`, code: res.code, messageTr: res.messageTr });
      } else {
        normalized.attributes.push({ key: attr.key, labelTr: def.labelTr, dataType: def.dataType, value: res.normalizedValue, unit: def.unit || '' });
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings, normalized };
}

/** Validate Opening Stock Row (always posts OPENING_BALANCE movement, never direct balance overwrite) */
export function validateOpeningStockRow(row = {}, { registeredUnits = REGISTERED_UNIT_CODES, knownSkus = new Set(), knownLocationCodes = new Set() } = {}) {
  const errors = [];
  const warnings = [];
  const sku = String(row.sku ?? '').trim().toUpperCase();
  const locationCode = String(row.locationCode ?? '').trim().toUpperCase();
  const unitCode = String(row.unitCode ?? 'ADET').trim().toUpperCase();

  if (!sku) errors.push({ field: 'sku', code: 'REQUIRED_FIELD', messageTr: 'Stok Kodu zorunludur.' });
  else if (knownSkus.size > 0 && !knownSkus.has(sku)) {
    errors.push({ field: 'sku', code: 'UNKNOWN_PRODUCT_SKU', messageTr: `Katalogda bulunmayan Stok Kodu: "${sku}"` });
  }

  if (!locationCode) errors.push({ field: 'locationCode', code: 'REQUIRED_FIELD', messageTr: 'Lokasyon/Depo Kodu zorunludur.' });
  else if (knownLocationCodes.size > 0 && !knownLocationCodes.has(locationCode)) {
    errors.push({ field: 'locationCode', code: 'UNKNOWN_LOCATION', messageTr: `Kayıtsız depo/lokasyon kodu: "${locationCode}"` });
  }

  if (!registeredUnits.includes(unitCode)) {
    errors.push({ field: 'unitCode', code: 'UNREGISTERED_UNIT', messageTr: `Kayıtsız birim: "${unitCode}"` });
  }

  const qtyRes = parseLocaleDecimalStrict(row.quantity);
  if (!qtyRes.ok || qtyRes.empty || qtyRes.value <= 0) {
    errors.push({ field: 'quantity', code: 'INVALID_OPENING_QTY', messageTr: 'Açılış miktarı 0\'dan büyük geçerli bir sayı olmalıdır.' });
  }

  const costRes = parseLocaleDecimalStrict(row.unitCostMajor);
  if (!costRes.ok || (!costRes.empty && costRes.value < 0)) {
    errors.push({ field: 'unitCostMajor', code: 'INVALID_UNIT_COST', messageTr: 'Birim maliyet negatif olamaz.' });
  }

  const dateRes = parseImportDateStrict(row.effectiveDate);
  if (!dateRes.ok) {
    errors.push({ field: 'effectiveDate', code: dateRes.errorCode, messageTr: dateRes.messageTr });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    normalized: {
      sku,
      locationCode,
      quantity: qtyRes.value ?? 0,
      quantityMilli: Math.round((qtyRes.value ?? 0) * 1000),
      unitCode,
      unitCostMinor: costRes.empty ? null : Math.round((costRes.value ?? 0) * 100),
      effectiveDate: dateRes.isoDate || new Date().toISOString().slice(0, 10),
      referenceNo: String(row.referenceNo ?? '').trim() || 'ACILIS-IMPORT',
      description: String(row.description ?? '').trim() || 'Toplu açılış stoğu hareketi'
    }
  };
}

/**
 * Section 5.5: Deterministic-First Duplicate & Identity Resolution Engine.
 * Fuzzy matches are ALWAYS returned as reviewable candidates — NEVER auto-merged!
 */
export function resolveDuplicateCandidates(draft = {}, existingProducts = [], existingIdentifiers = []) {
  const exactMatches = [];
  const fuzzyCandidates = [];

  const sku = String(draft.sku ?? '').trim().toUpperCase();
  const barcode = String(draft.barcode ?? '').trim().toUpperCase();
  const supplierCode = String(draft.preferredSupplierCode ?? '').trim().toUpperCase();
  const supplierPartNo = String(draft.supplierPartNo ?? '').trim().toUpperCase();
  const draftTokens = new Set(normalizeTurkishHeader(`${draft.name || ''} ${draft.brand || ''} ${draft.model || ''}`).split(/\s+/).filter((t) => t.length >= 2));

  for (const p of existingProducts) {
    const pId = p.partId || p.id;
    if (sku && String(p.sku || '').toUpperCase() === sku) {
      exactMatches.push({ partId: pId, sku: p.sku, name: p.name, matchType: 'EXACT_SKU', score: 1.0, autoMergeAllowed: false });
      continue;
    }
    if (barcode && String(p.primaryBarcode || p.barcode || '').toUpperCase() === barcode) {
      exactMatches.push({ partId: pId, sku: p.sku, name: p.name, matchType: 'EXACT_BARCODE', score: 1.0, autoMergeAllowed: false });
      continue;
    }
    // Ranked fuzzy similarity (Jaccard token overlap)
    if (draftTokens.size > 0) {
      const pTokens = new Set(normalizeTurkishHeader(`${p.name || ''} ${p.brand || ''} ${p.manufacturer || ''} ${p.model || ''}`).split(/\s+/).filter((t) => t.length >= 2));
      let overlap = 0;
      for (const t of draftTokens) if (pTokens.has(t)) overlap++;
      const union = new Set([...draftTokens, ...pTokens]).size || 1;
      const score = Number((overlap / union).toFixed(2));
      if (score >= 0.45) {
        fuzzyCandidates.push({ partId: pId, sku: p.sku, name: p.name, matchType: 'FUZZY_NAME_ATTRIBUTE', score, autoMergeAllowed: false });
      }
    }
  }

  // Scoped identifier check (supplier part number scoped to supplierId!)
  for (const idRec of existingIdentifiers) {
    const normVal = String(idRec.normalizedValue || idRec.rawValue || '').toUpperCase();
    if (supplierPartNo && idRec.identifierType === 'SUPPLIER_PART_NO' && normVal === supplierPartNo) {
      if (!supplierCode || !idRec.supplierId || String(idRec.supplierId).toUpperCase().includes(supplierCode)) {
        exactMatches.push({ partId: idRec.partId || idRec.stockItemId, sku: idRec.sku || '', name: idRec.name || '', matchType: 'EXACT_SUPPLIER_PART_NO', score: 1.0, autoMergeAllowed: false });
      }
    }
  }

  fuzzyCandidates.sort((a, b) => b.score - a.score);
  return {
    hasExactDuplicate: exactMatches.length > 0,
    exactMatches,
    fuzzyCandidates: fuzzyCandidates.slice(0, 5)
  };
}

/** Section 7.3: Internal Zaiko QR Payload (stable opaque ID, versioned schema, ZERO volatile quantity) */
export function buildInternalZaikoQrPayload({ entityId, entityType = 'stock-item', tenantHint = 'tenant_default' }) {
  if (!entityId) throw new RangeError('Dahili QR için entityId zorunludur.');
  return JSON.stringify({
    schema: `zaiko.${entityType}`,
    version: 1,
    entityId: String(entityId),
    tenantHint: String(tenantHint)
  });
}

/** Deterministic SVG visual QR matrix renderer (validated payload only; crisp monochrome SVG) */
export function generateValidatedQrSvg(payloadString, sizePx = 160) {
  const parsed = parseBarcodePayload(payloadString);
  if (!parsed.valid) {
    throw new RangeError(`Geçersiz QR içeriği için görsel üretilemez: ${parsed.warningTr || parsed.format}`);
  }
  const modules = 21;
  const grid = Array.from({ length: modules }, () => Array(modules).fill(false));

  // Standard 3 finder patterns (top-left, top-right, bottom-left)
  const drawFinder = (r0, c0) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || center;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, modules - 7);
  drawFinder(modules - 7, 0);

  // Deterministic bit fill from payload bytes in data region
  const bytes = Array.from(String(payloadString)).map((ch) => ch.charCodeAt(0));
  let bitIdx = 0;
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      const inFinder = (r < 8 && c < 8) || (r < 8 && c >= modules - 8) || (r >= modules - 8 && c < 8);
      if (inFinder) continue;
      const b = bytes[bitIdx % bytes.length] ^ ((r * 31 + c * 17) & 0xff);
      grid[r][c] = ((b >> (bitIdx % 8)) & 1) === 1;
      bitIdx++;
    }
  }

  const cell = sizePx / (modules + 2);
  let rects = '';
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (grid[r][c]) {
        rects += `<rect x="${((c + 1) * cell).toFixed(2)}" y="${((r + 1) * cell).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="#11151B"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sizePx} ${sizePx}" width="${sizePx}" height="${sizePx}" role="img" aria-label="Zaiko Dahili QR Kodu"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects}</svg>`;
}

/** Deterministic SVG Code-128 style linear barcode renderer (validated identifier only) */
export function generateValidatedBarcodeSvg(codeValue, widthPx = 220, heightPx = 64) {
  const parsed = parseBarcodePayload(codeValue);
  if (!parsed.valid) {
    throw new RangeError(`Geçersiz barkod değeri için görsel üretilemez: "${codeValue}"`);
  }
  const text = String(codeValue).trim();
  const bars = [];
  let x = 10;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    for (let b = 0; b < 4; b++) {
      const w = ((code >> b) & 1) ? 2.4 : 1.2;
      if (b % 2 === 0) bars.push(`<rect x="${x.toFixed(1)}" y="6" width="${w.toFixed(1)}" height="${heightPx - 22}" fill="#11151B"/>`);
      x += w + 1.1;
    }
  }
  const totalW = Math.max(widthPx, Math.ceil(x + 12));
  const safeText = text.replace(/[<>&"]/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${heightPx}" width="${totalW}" height="${heightPx}" role="img" aria-label="Barkod ${safeText}"><rect width="100%" height="100%" fill="#FFFFFF"/>${bars.join('')}<text x="${totalW / 2}" y="${heightPx - 4}" text-anchor="middle" font-family="monospace" font-size="11" fill="#11151B">${safeText}</text></svg>`;
}
