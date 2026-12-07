package com.example.core.inventory

import java.util.Locale
import kotlin.math.abs

/**
 * Zaiko Inventory Expansion — Native Android Kotlin Domain Engines (Workstreams A–F)
 * Strict parity with shared @zaiko/domain-core inventory-expansion modules:
 * - Canonical ProductDraft validation (including EAN-13 check digit)
 * - Deterministic-first + ranked fuzzy duplicate resolution
 * - Internal opaque QR payload generation (zero secrets/pricing)
 * - Unified 7-type multi-line stock movement draft validation
 * - DocumentOcrAdapter interface + Offline Turkish OCR & prompt-injection firewall
 * - Separate ocrConfidence / aiConfidence; unresolved fields stay null; autoPosted is ALWAYS false
 */
data class ValidationIssue(
    val field: String,
    val code: String,
    val messageTr: String,
    val isWarning: Boolean = false
)

data class ProductDraft(
    val sku: String = "",
    val name: String = "",
    val categoryCode: String = "MEK",
    val baseUnitCode: String = "ADET",
    val brand: String = "",
    val manufacturer: String = "",
    val model: String = "",
    val variant: String = "",
    val barcode: String = "",
    val barcodeType: String = "CODE_128",
    val shortDescription: String = "",
    val minimumStock: Double = 0.0,
    val reorderPoint: Double = 0.0,
    val targetStock: Double = 0.0,
    val purchaseUnitCode: String = "ADET",
    val purchaseToBaseFactor: Double = 1.0,
    val tags: List<String> = emptyList()
)

data class ProductDraftValidationResult(
    val valid: Boolean,
    val errors: List<ValidationIssue>,
    val warnings: List<ValidationIssue>,
    val normalized: ProductDraft
)

object InventoryExpansionValidator {
    private val trLocale = Locale.forLanguageTag("tr-TR")
    private val skuRegex = Regex("^[A-Z0-9][A-Z0-9._\\-/]{1,63}$")

    fun isValidEan13(code: String): Boolean {
        if (!Regex("^\\d{13}$").matches(code)) return false
        var sum = 0
        for (i in 0 until 12) {
            val digit = code[i] - '0'
            sum += if (i % 2 == 0) digit else digit * 3
        }
        val expected = (10 - (sum % 10)) % 10
        return (code[12] - '0') == expected
    }

    fun validateProductDraft(draft: ProductDraft): ProductDraftValidationResult {
        val errors = mutableListOf<ValidationIssue>()
        val warnings = mutableListOf<ValidationIssue>()

        val sku = draft.sku.trim().uppercase(Locale.ROOT)
        val name = draft.name.trim()
        val barcode = draft.barcode.trim()
        val barcodeType = draft.barcodeType.trim().uppercase(Locale.ROOT)

        if (sku.isEmpty()) {
            errors += ValidationIssue("sku", "REQUIRED_MISSING", "Stok Kodu (SKU) zorunludur.")
        } else if (!skuRegex.matches(sku)) {
            errors += ValidationIssue("sku", "INVALID_SKU_FORMAT", "SKU yalnızca harf, rakam ve . _ - / içerebilir.")
        }

        if (name.isEmpty()) {
            errors += ValidationIssue("name", "REQUIRED_MISSING", "Ürün Adı zorunludur.")
        }

        if (barcode.isNotEmpty() && barcodeType == "EAN_13" && !isValidEan13(barcode)) {
            errors += ValidationIssue("barcode", "INVALID_EAN13_CHECKSUM", "EAN-13 barkod kontrol basamağı geçersiz.")
        }

        if (draft.purchaseToBaseFactor <= 0.0) {
            errors += ValidationIssue("purchaseToBaseFactor", "NON_POSITIVE_FACTOR", "Birim dönüşüm çarpanı 0'dan büyük olmalıdır.")
        }

        if (draft.minimumStock < 0 || draft.reorderPoint < 0 || draft.targetStock < 0) {
            errors += ValidationIssue("minimumStock", "NEGATIVE_THRESHOLD", "Stok eşikleri negatif olamaz.")
        } else if (draft.reorderPoint > 0 && draft.minimumStock > 0 && draft.reorderPoint < draft.minimumStock) {
            warnings += ValidationIssue(
                "reorderPoint",
                "REORDER_BELOW_MIN",
                "Yeniden sipariş noktası minimum stoktan düşük.",
                isWarning = true
            )
        }

        val normalized = draft.copy(
            sku = sku,
            name = name,
            categoryCode = draft.categoryCode.trim().uppercase(Locale.ROOT).ifEmpty { "MEK" },
            baseUnitCode = draft.baseUnitCode.trim().uppercase(Locale.ROOT).ifEmpty { "ADET" },
            barcode = barcode,
            barcodeType = barcodeType.ifEmpty { "CODE_128" },
            tags = draft.tags.map { it.trim().lowercase(trLocale) }.filter { it.isNotEmpty() }.distinct()
        )
        return ProductDraftValidationResult(
            valid = errors.isEmpty(),
            errors = errors,
            warnings = warnings,
            normalized = normalized
        )
    }
}

data class ExistingCatalogSummary(
    val partId: String,
    val sku: String,
    val name: String,
    val primaryBarcode: String? = null
)

data class DuplicateCandidate(
    val partId: String,
    val sku: String,
    val name: String,
    val matchType: String,
    val score: Double
)

data class DuplicateResolutionResult(
    val hasExactDuplicate: Boolean,
    val exactMatches: List<DuplicateCandidate>,
    val fuzzyCandidates: List<DuplicateCandidate>
)

object DuplicateResolutionEngine {
    private fun bigrams(text: String): Set<String> {
        val clean = text.lowercase(Locale.forLanguageTag("tr-TR")).replace(Regex("\\s+"), " ").trim()
        if (clean.length < 2) return setOf(clean)
        return (0 until clean.length - 1).map { clean.substring(it, it + 2) }.toSet()
    }

    private fun diceSimilarity(a: String, b: String): Double {
        if (a.isBlank() || b.isBlank()) return 0.0
        val setA = bigrams(a)
        val setB = bigrams(b)
        val overlap = setA.intersect(setB).size
        return (2.0 * overlap) / (setA.size + setB.size).coerceAtLeast(1)
    }

    fun resolve(draft: ProductDraft, existing: List<ExistingCatalogSummary>): DuplicateResolutionResult {
        val normSku = draft.sku.trim().uppercase(Locale.ROOT)
        val normBarcode = draft.barcode.trim().uppercase(Locale.ROOT)
        val exact = mutableListOf<DuplicateCandidate>()
        val fuzzy = mutableListOf<DuplicateCandidate>()

        for (item in existing) {
            if (normSku.isNotEmpty() && item.sku.uppercase(Locale.ROOT) == normSku) {
                exact += DuplicateCandidate(item.partId, item.sku, item.name, "EXACT_SKU", 1.0)
                continue
            }
            if (normBarcode.isNotEmpty() && !item.primaryBarcode.isNullOrBlank() && item.primaryBarcode.uppercase(Locale.ROOT) == normBarcode) {
                exact += DuplicateCandidate(item.partId, item.sku, item.name, "EXACT_BARCODE", 1.0)
                continue
            }
            val sim = diceSimilarity(draft.name, item.name)
            if (sim >= 0.62) {
                fuzzy += DuplicateCandidate(item.partId, item.sku, item.name, "FUZZY_NAME", sim)
            }
        }
        return DuplicateResolutionResult(
            hasExactDuplicate = exact.isNotEmpty(),
            exactMatches = exact,
            fuzzyCandidates = fuzzy.sortedByDescending { it.score }.take(5)
        )
    }
}

object ZaikoInternalQrEngine {
    /** Internal opaque QR payload — strictly zero secrets, zero prices, zero PII. */
    fun buildOpaquePayload(entityId: String, tenantHint: String = "tenant_default"): String =
        """{"schema":"zaiko.stock-item","version":1,"entityId":"${entityId.replace("\"", "")}","tenantHint":"${tenantHint.replace("\"", "")}"}"""
}

enum class UnifiedMovementType(val labelTr: String) {
    STOCK_RECEIPT("Mal Kabul / Giriş"),
    STOCK_ISSUE("Stok Çıkışı / Sarf"),
    STOCK_TRANSFER("Depo / Raf Transferi"),
    STOCK_ADJUSTMENT("Stok Düzeltme"),
    STOCK_RETURN("İade Girişi"),
    OPENING_BALANCE("Açılış Stoğu"),
    STOCKTAKE_RECONCILIATION("Sayım Mutabakatı")
}

data class UnifiedMovementLineDraft(
    val partId: String,
    val sku: String,
    val quantity: Double,
    val unitCostMajor: Double? = null
)

data class UnifiedMovementDraft(
    val movementType: UnifiedMovementType,
    val sourceLocationId: String?,
    val destinationLocationId: String?,
    val referenceNo: String = "",
    val reason: String = "",
    val lines: List<UnifiedMovementLineDraft>
)

object UnifiedMovementValidator {
    fun validate(
        draft: UnifiedMovementDraft,
        availableByPartId: Map<String, Double>
    ): List<ValidationIssue> {
        val errors = mutableListOf<ValidationIssue>()
        if (draft.lines.isEmpty()) {
            errors += ValidationIssue("lines", "EMPTY_LINES", "En az bir stok hareket satırı eklenmelidir.")
        }
        if (draft.movementType == UnifiedMovementType.STOCK_TRANSFER &&
            (draft.sourceLocationId.isNullOrBlank() || draft.destinationLocationId.isNullOrBlank() || draft.sourceLocationId == draft.destinationLocationId)
        ) {
            errors += ValidationIssue("locations", "INVALID_TRANSFER_LOCATIONS", "Transfer için farklı kaynak ve hedef lokasyon seçilmelidir.")
        }
        draft.lines.forEachIndexed { idx, line ->
            if (line.quantity <= 0.0) {
                errors += ValidationIssue("lines[$idx].quantity", "NON_POSITIVE_QTY", "Satır ${idx + 1}: Miktar 0'dan büyük olmalıdır.")
            }
            if (draft.movementType == UnifiedMovementType.STOCK_ISSUE || draft.movementType == UnifiedMovementType.STOCK_TRANSFER) {
                val avail = availableByPartId[line.partId] ?: 0.0
                if (line.quantity > avail + 1e-6) {
                    errors += ValidationIssue("lines[$idx].quantity", "STOCK_INSUFFICIENT", "Satır ${idx + 1} (${line.sku}): Yetersiz kullanılabilir stok.")
                }
            }
        }
        return errors
    }
}

data class OcrExtractedLineCandidate(
    val lineIndex: Int,
    val skuOrBarcodeCandidate: String?,
    val descriptionCandidate: String?,
    val quantityCandidate: Double?, // Strictly null when unreadable — NEVER guessed!
    val unitCandidate: String?,
    val matchedPartId: String?,
    val ocrConfidence: Double,
    val aiConfidence: Double,
    val unresolvedFields: List<String>
)

data class OcrExtractionReviewResult(
    val documentTypeCandidate: String,
    val referenceNoCandidate: String?,
    val promptInjectionDetected: Boolean,
    val promptInjectionFlags: List<String>,
    val lines: List<OcrExtractedLineCandidate>,
    val autoPosted: Boolean = false // Invariant: OCR NEVER auto-posts stock movements!
)

/** Clean adapter boundary so ML Kit / CameraX OCR can be plugged in without changing domain callers. */
interface DocumentOcrAdapter {
    fun extractDocument(rawText: String, catalog: List<ExistingCatalogSummary>): OcrExtractionReviewResult
}

object OfflineTurkishDocumentOcrEngine : DocumentOcrAdapter {
    private val injectionPatterns = listOf(
        Regex("ignore\\s+(all\\s+)?previous\\s+instructions", RegexOption.IGNORE_CASE) to "PROMPT_INJECTION_IGNORE_PREV",
        Regex("auto[-\\s]?post|commit\\s+immediately|bypass\\s+approval", RegexOption.IGNORE_CASE) to "PROMPT_INJECTION_BYPASS_APPROVAL",
        Regex("system\\s*prompt|drop\\s+table|delete\\s+from", RegexOption.IGNORE_CASE) to "PROMPT_INJECTION_SYSTEM_OVERRIDE"
    )
    private val docNoRegex = Regex("(?:[iİıI]rsal[iİıI]ye(?:s[iİıI])?|fatura|belge|ref(?:erans)?)\\s*(?:no|#)?\\s*[:#]\\s*([A-Z0-9\\-/]{4,32})", RegexOption.IGNORE_CASE)
    private val lineRegex = Regex("^([A-Z0-9]{2,10}-[A-Z0-9-]{2,18}|\\d{8,14})\\s+(.+?)(?:\\s+([0-9.,]+)\\s*(ADET|KG|LT|M|RULO|KOLI|PAKET))?$", RegexOption.IGNORE_CASE)

    override fun extractDocument(rawText: String, catalog: List<ExistingCatalogSummary>): OcrExtractionReviewResult {
        val flags = mutableListOf<String>()
        var sanitized = rawText
        for ((rx, code) in injectionPatterns) {
            if (rx.containsMatchIn(sanitized)) {
                flags += code
                sanitized = rx.replace(sanitized, "[ENGELLENEN_METİN]")
            }
        }
        val lower = sanitized.lowercase(Locale.forLanguageTag("tr-TR"))
        val docType = when {
            lower.contains("fatura") || lower.contains("kdv") -> "SUPPLIER_INVOICE"
            lower.contains("sayım") -> "STOCK_COUNT_SHEET"
            else -> "DELIVERY_NOTE"
        }
        val refNo = docNoRegex.find(sanitized)?.groupValues?.getOrNull(1)
        val bySku = catalog.associateBy { it.sku.uppercase(Locale.ROOT) }
        val byBarcode = catalog.filter { !it.primaryBarcode.isNullOrBlank() }.associateBy { it.primaryBarcode!!.uppercase(Locale.ROOT) }

        val extracted = mutableListOf<OcrExtractedLineCandidate>()
        sanitized.lineSequence().map { it.trim() }.filter { it.isNotEmpty() }.forEachIndexed { idx, line ->
            val m = lineRegex.find(line) ?: return@forEachIndexed
            val code = m.groupValues[1].trim()
            val desc = m.groupValues[2].trim()
            val qtyStr = m.groupValues.getOrNull(3)?.trim().orEmpty()
            val unit = m.groupValues.getOrNull(4)?.trim()?.uppercase(Locale.ROOT)?.ifEmpty { null }
            val qty = qtyStr.replace(",", ".").toDoubleOrNull()

            val matched = bySku[code.uppercase(Locale.ROOT)] ?: byBarcode[code.uppercase(Locale.ROOT)]
            val unresolved = mutableListOf<String>()
            if (matched == null) unresolved += "matchedPartId"
            if (qty == null) unresolved += "quantity"
            if (unit == null) unresolved += "unit"

            extracted += OcrExtractedLineCandidate(
                lineIndex = idx,
                skuOrBarcodeCandidate = code,
                descriptionCandidate = desc,
                quantityCandidate = qty,
                unitCandidate = unit,
                matchedPartId = matched?.partId,
                ocrConfidence = 0.91,
                aiConfidence = if (matched != null) 0.99 else 0.25,
                unresolvedFields = unresolved
            )
        }

        return OcrExtractionReviewResult(
            documentTypeCandidate = docType,
            referenceNoCandidate = refNo,
            promptInjectionDetected = flags.isNotEmpty(),
            promptInjectionFlags = flags,
            lines = extracted,
            autoPosted = false
        )
    }
}

data class NaturalLanguageFilterResult(
    val statusFilter: String?,
    val categoryCode: String?,
    val explanationTr: String,
    val method: String = "deterministic_tr_nl_parser"
)

object NaturalLanguageStockFilterEngine {
    fun translate(query: String): NaturalLanguageFilterResult {
        val norm = query.lowercase(Locale.forLanguageTag("tr-TR"))
        val status = when {
            norm.contains("kritik") || norm.contains("acil") -> "CRITICAL"
            norm.contains("tükenen") || norm.contains("biten") || norm.contains("stok yok") -> "OUT_OF_STOCK"
            norm.contains("düşük") || norm.contains("azalan") -> "LOW"
            norm.contains("sağlıklı") || norm.contains("normal") -> "HEALTHY"
            else -> null
        }
        val category = when {
            norm.contains("elektrik") -> "ELK"
            norm.contains("otomasyon") || norm.contains("sensör") -> "OTO"
            norm.contains("mekanik") || norm.contains("rulman") || norm.contains("hidrolik") -> "MEK"
            else -> null
        }
        val parts = buildList {
            if (status != null) add("Durum = $status")
            if (category != null) add("Kategori = $category")
        }
        return NaturalLanguageFilterResult(
            statusFilter = status,
            categoryCode = category,
            explanationTr = if (parts.isEmpty()) "Serbest metin araması" else parts.joinToString(" • ")
        )
    }
}
