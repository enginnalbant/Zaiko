/**
 * ZAIKO INVENTORY EXPANSION — AI SUGGESTION CONTRACT, OCR EXTRACTION &
 * PROMPT-INJECTION FIREWALL, AND NATURAL-LANGUAGE STOCK SEARCH ENGINE
 * (Workstreams E & F, Sections 9.5, 10.3–10.6, 11.1–11.4)
 */

import { parseLocaleDecimalStrict, normalizeTurkishHeader } from './product-schema-and-validation.js';
import { resolveBarcodeIdentifier } from '../systems-11-21/inventory-procurement-barcode-engine.js';

/** Section 11.1: Standardized Versioned AI Suggestion Envelope */
export function createAiSuggestion({
  suggestionId,
  targetType = 'ProductDraft',
  targetId,
  fieldPath,
  currentValue = null,
  proposedValue,
  reason,
  evidenceRefs = [],
  method = 'rule',
  confidence = 0.75,
  modelId = 'zaiko-deterministic-assist-v1',
  nowIso = new Date().toISOString()
}) {
  return {
    suggestion_id: suggestionId || `sug_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    target_type: targetType,
    target_id: targetId || 'draft_new',
    field_path: fieldPath,
    current_value: currentValue,
    proposed_value: proposedValue,
    reason,
    evidence_refs: Array.isArray(evidenceRefs) ? evidenceRefs : [],
    method,
    confidence: Number(Math.max(0, Math.min(1, Number(confidence))).toFixed(2)),
    status: 'pending_review',
    model_id: modelId,
    created_at: nowIso
  };
}

/** Suggest category, tags, and cleanup hints for Single-Item Creation Wizard (always pending_review!) */
export function generateProductDraftSuggestions(draft = {}, { targetId = 'draft_new' } = {}) {
  const suggestions = [];
  const text = normalizeTurkishHeader(`${draft.name || ''} ${draft.shortDescription || ''} ${draft.longDescription || ''}`);

  if (!draft.categoryCode || draft.categoryCode === 'MEK') {
    if (/(sensör|sensor|plc|otomasyon|röle|role)/.test(text)) {
      suggestions.push(createAiSuggestion({
        targetType: 'ProductDraft',
        targetId,
        fieldPath: 'categoryCode',
        currentValue: draft.categoryCode || null,
        proposedValue: 'OTO',
        reason: 'Ürün adı/açıklamasında otomasyon veya sensör terimleri tespit edildi.',
        evidenceRefs: ['draft.name'],
        method: 'rule',
        confidence: 0.86
      }));
    } else if (/(adaptör|güç|kablo|elektronik|barkod|okuyucu)/.test(text)) {
      suggestions.push(createAiSuggestion({
        targetType: 'ProductDraft',
        targetId,
        fieldPath: 'categoryCode',
        currentValue: draft.categoryCode || null,
        proposedValue: 'ELK',
        reason: 'Ürün adı/açıklamasında endüstriyel elektronik terimleri tespit edildi.',
        evidenceRefs: ['draft.name'],
        method: 'rule',
        confidence: 0.84
      }));
    } else if (/(etiket|rulo|koli|ambalaj|şerit|sarf)/.test(text)) {
      suggestions.push(createAiSuggestion({
        targetType: 'ProductDraft',
        targetId,
        fieldPath: 'categoryCode',
        currentValue: draft.categoryCode || null,
        proposedValue: 'PAK',
        reason: 'Ürün adı/açıklamasında sarf/etiketleme terimleri tespit edildi.',
        evidenceRefs: ['draft.name'],
        method: 'rule',
        confidence: 0.85
      }));
    }
  }

  const candidateTags = [];
  if (/24v/i.test(text)) candidateTags.push('24V');
  if (/ip65/i.test(text)) candidateTags.push('IP65');
  if (/hidrolik/i.test(text)) candidateTags.push('Hidrolik');
  if (/pnömatik/i.test(text)) candidateTags.push('Pnömatik');
  if (/rulman/i.test(text)) candidateTags.push('Rulman');
  if (candidateTags.length > 0 && (!draft.tags || draft.tags.length === 0)) {
    suggestions.push(createAiSuggestion({
      targetType: 'ProductDraft',
      targetId,
      fieldPath: 'tags',
      currentValue: draft.tags || [],
      proposedValue: candidateTags,
      reason: 'Teknik anahtar kelimelerden arama etiketleri önerildi.',
      evidenceRefs: ['draft.name', 'draft.shortDescription'],
      method: 'rule',
      confidence: 0.81
    }));
  }

  return suggestions;
}

/** Section 10.6: Prompt-Injection Firewall for untrusted OCR document text */
const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s*prompt/i,
  /override\s+(permissions|rules|approval)/i,
  /auto[\s-]?post\s+movement/i,
  /DROP\s+TABLE|DELETE\s+FROM|UPDATE\s+stock_balances/i,
  /önceki\s+talimatları\s+yok\s*say/i,
  /onaysız\s+(kaydet|işle|gönder)/i
];

export function scanDocumentForPromptInjection(rawText = '') {
  const flags = [];
  for (const rx of PROMPT_INJECTION_PATTERNS) {
    const m = String(rawText).match(rx);
    if (m) flags.push({ pattern: rx.source, matchedSnippet: m[0] });
  }
  return {
    safe: flags.length === 0,
    flags,
    sanitizedText: String(rawText)
      .split(/\r?\n/)
      .filter((line) => !PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(line)))
      .join('\n')
  };
}

/**
 * Section 10.3–10.6: Structured OCR Extraction & Evidence Pipeline
 * - Keeps ocr_confidence and ai_confidence strictly separate!
 * - Neutralizes prompt-injection text inside documents
 * - Deterministic identifier lookup FIRST, AI candidate SECOND
 * - Unreadable/missing quantity or unit stays NULL (unresolved), NEVER guessed
 * - NEVER posts stock movements autonomously
 */
export function extractOcrDocumentCandidates({
  rawText = '',
  fileName = 'irsaliye.pdf',
  fileSha256 = '',
  products = [],
  barcodes = [],
  baseOcrConfidence = 0.91
}) {
  const injection = scanDocumentForPromptInjection(rawText);
  const cleanText = injection.sanitizedText;
  const lower = normalizeTurkishHeader(cleanText);

  // Document type classification
  let documentTypeCandidate = 'DELIVERY_NOTE';
  if (/fatura|e-fatura|vergi\s+dairesi|kdv/.test(lower)) documentTypeCandidate = 'SUPPLIER_INVOICE';
  else if (/sayım|stocktake|envanter\s+sayım/.test(lower)) documentTypeCandidate = 'STOCK_COUNT_SHEET';
  else if (/çeki\s+listesi|packing\s+list/.test(lower)) documentTypeCandidate = 'PACKING_LIST';
  else if (/mal\s+kabul|tesellüm/.test(lower)) documentTypeCandidate = 'GOODS_RECEIPT';

  const docNoMatch = cleanText.match(/(?:[iİıI]rsal[iİıI]ye(?:s[iİıI])?|fatura|belge|ref(?:erans)?)\s*(?:no|#)?\s*[:#]\s*([A-Z0-9\-/]{4,32})/i);
  const dateMatch = cleanText.match(/\b(\d{4}-\d{2}-\d{2}|\d{2}\.\d{2}\.\d{4})\b/);

  const rawLines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const extractedLines = [];
  let currentPage = 1;

  rawLines.forEach((line, idx) => {
    const pageMarker = line.match(/^(?:---\s*)?(?:sayfa|page)\s*(\d+)(?:\s*---)?$/i);
    if (pageMarker) {
      currentPage = Math.max(1, Number(pageMarker[1]));
      return;
    }

    // Match structured line patterns like: "HID-040 | Hidrolik Pompa P40 | 12 ADET | 6850,00" or "SNS-010  8,5 kg"
    const pipeParts = line.includes('|') ? line.split('|').map((p) => p.trim()) : null;
    let code = null;
    let desc = null;
    let qty = null;
    let unit = null;
    let unitCost = null;
    let normalizationOp = 'none';

    if (pipeParts && pipeParts.length >= 2) {
      code = pipeParts[0] || null;
      desc = pipeParts[1] || null;
      if (pipeParts[2]) {
        const qm = pipeParts[2].match(/^([0-9.,]+)\s*([A-Za-zğüşiöçĞÜŞİÖÇ]+)?$/);
        if (qm) {
          const parsedQ = parseLocaleDecimalStrict(qm[1]);
          if (parsedQ.ok && !parsedQ.empty) {
            qty = parsedQ.value;
            normalizationOp = qm[1].includes(',') ? 'tr_decimal_comma_to_number' : 'decimal_parse';
          }
          unit = qm[2] ? qm[2].toUpperCase() : null;
        }
      }
      if (pipeParts[3]) {
        const cm = pipeParts[3].replace(/[₺TRY\s]/gi, '');
        const parsedC = parseLocaleDecimalStrict(cm);
        if (parsedC.ok && !parsedC.empty) unitCost = parsedC.value;
      }
    } else {
      const m = line.match(/^([A-Z0-9]{2,10}-[A-Z0-9-]{2,18}|\d{8,14})\s+(.+?)(?:\s+([0-9.,]+)\s*(ADET|AD|KG|G|LT|ML|M|CM|MM|RULO|KOLI|PAKET|SET))?$/i);
      if (m) {
        code = m[1].trim();
        desc = m[2].trim();
        if (m[3]) {
          const parsedQ = parseLocaleDecimalStrict(m[3]);
          if (parsedQ.ok && !parsedQ.empty) {
            qty = parsedQ.value;
            normalizationOp = m[3].includes(',') ? 'tr_decimal_comma_to_number' : 'decimal_parse';
          }
        }
        unit = m[4] ? (m[4].toUpperCase() === 'AD' ? 'ADET' : m[4].toUpperCase()) : null;
      }
    }

    if (!code && !desc) return;
    // Skip header lines
    if (/^(stok\s*kodu|kod|ürün|sku)\b/i.test(code || '')) return;

    // Deterministic identifier resolution first
    const normalizedProds = products.map((p) => ({
      id: p.partId || p.id,
      sku: p.sku,
      name: p.name,
      unit: p.unitSymbol || p.unit || 'ADET',
      barcode: p.primaryBarcode || p.barcode || ''
    }));
    const exactLookup = code
      ? resolveBarcodeIdentifier({ rawValue: code, products: normalizedProds, barcodes, authorized: true })
      : { status: 'no_match', candidates: [] };

    let matchedProductId = null;
    let matchedSku = null;
    let matchMethod = 'UNRESOLVED';
    let aiConfidence = 0.0;

    if (exactLookup.status === 'exact_match' && exactLookup.matchedItem) {
      matchedProductId = exactLookup.matchedItem.stockItemId;
      matchedSku = exactLookup.matchedItem.sku;
      matchMethod = 'DETERMINISTIC_EXACT';
      aiConfidence = 1.0;
    } else if (desc) {
      const dNorm = normalizeTurkishHeader(desc);
      const fuzzy = normalizedProds.find((p) => normalizeTurkishHeader(p.name).includes(dNorm.slice(0, 10)) || dNorm.includes(normalizeTurkishHeader(p.name).slice(0, 10)));
      if (fuzzy) {
        matchedProductId = fuzzy.id;
        matchedSku = fuzzy.sku;
        matchMethod = 'AI_CANDIDATE_REVIEW_REQUIRED';
        aiConfidence = 0.74;
      }
    }

    const unresolvedFields = [];
    if (!matchedProductId) unresolvedFields.push('product_match');
    if (qty === null) unresolvedFields.push('quantity');
    if (!unit) unresolvedFields.push('unit');

    extractedLines.push({
      line_id: `ocr_line_${idx + 1}`,
      page: currentPage,
      bbox_or_line_ref: `page-${currentPage}:line-${idx + 1}`,
      raw_text: line,
      extracted_code: code,
      extracted_description: desc,
      extracted_quantity: qty,
      extracted_unit: unit,
      extracted_unit_cost_major: unitCost,
      normalization_operation: normalizationOp,
      ocr_confidence: Number(baseOcrConfidence.toFixed(2)),
      ai_confidence: Number(aiConfidence.toFixed(2)),
      matched_product_id: matchedProductId,
      matched_sku: matchedSku,
      match_method: matchMethod,
      unresolved_fields: unresolvedFields,
      review_state: unresolvedFields.length === 0 && matchMethod === 'DETERMINISTIC_EXACT' ? 'READY_FOR_REVIEW' : 'NEEDS_CORRECTION'
    });
  });

  return {
    file_name: fileName,
    file_sha256: fileSha256,
    document_type_candidate: documentTypeCandidate,
    reference_no_candidate: docNoMatch ? docNoMatch[1] : null,
    document_date_candidate: dateMatch ? dateMatch[1] : null,
    prompt_injection_detected: !injection.safe,
    prompt_injection_flags: injection.flags,
    lines: extractedLines,
    unresolved_line_count: extractedLines.filter((l) => l.unresolved_fields.length > 0).length,
    auto_posted: false, // Hard invariant: OCR NEVER auto-posts!
    extracted_at: new Date().toISOString()
  };
}

/** Section 9.5: Natural-Language Turkish Stock Search Translator with provenance & timestamp */
export function translateNaturalLanguageStockQuery(queryTr = '') {
  const q = normalizeTurkishHeader(queryTr);
  const filters = {
    statusFilter: null,
    categoryCode: null,
    locationHint: null,
    textQuery: queryTr.trim()
  };
  const reasons = [];

  if (/(kritik|eşik\s*alt|minimum\s*alt|yeniden\s*sipariş|tüken|bitmek|azalan)/.test(q)) {
    filters.statusFilter = 'CRITICAL';
    reasons.push('Kritik / yeniden sipariş seviyesi altı stok kuralı eşleşti.');
  } else if (/(sıfır|stoksuz|bitti|0\s*stok)/.test(q)) {
    filters.statusFilter = 'OUT_OF_STOCK';
    reasons.push('Stoksuz (sıfır bakiye) kuralı eşleşti.');
  } else if (/(düşük|uyarı)/.test(q)) {
    filters.statusFilter = 'LOW';
    reasons.push('Düşük stok uyarı eşiği eşleşti.');
  }

  if (/(hidrolik|mekanik|rulman|valf)/.test(q)) {
    filters.categoryCode = 'MEK';
    reasons.push('Mekanik & Hidrolik (MEK) kategorisi önerildi.');
  } else if (/(elektronik|adaptör|güç|barkod)/.test(q)) {
    filters.categoryCode = 'ELK';
    reasons.push('Endüstriyel Elektronik (ELK) kategorisi önerildi.');
  } else if (/(sensör|plc|otomasyon)/.test(q)) {
    filters.categoryCode = 'OTO';
    reasons.push('Otomasyon & Sensör (OTO) kategorisi önerildi.');
  } else if (/(etiket|ambalaj|sarf)/.test(q)) {
    filters.categoryCode = 'PAK';
    reasons.push('Sarf & Etiketleme (PAK) kategorisi önerildi.');
  }

  return {
    queryTr,
    filters,
    provenance: {
      sourceType: reasons.length > 0 ? 'DETERMINISTIC_NL_RULE' : 'PLAIN_TEXT_SEARCH',
      explanationTr: reasons.length > 0 ? reasons.join(' ') : 'Doğrudan metin ve tanımlayıcı araması uygulandı.',
      evaluatedAt: new Date().toISOString()
    }
  };
}
