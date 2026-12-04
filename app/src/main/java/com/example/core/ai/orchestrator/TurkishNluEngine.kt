package com.example.core.ai.orchestrator

import com.example.core.ai.database.TurkishTextNormalizer
import java.util.Calendar
import java.util.TimeZone

/**
 * Thirteen operational Turkish intent categories from Blueprint Part VI (Turkish NLU).
 */
enum class TurkishAiIntent(val code: String, val labelTr: String) {
    INFORMATION("INFORMATION", "Bilgi Sorgusu"),
    SEARCH("SEARCH", "Arama ve Filtreleme"),
    ANALYSIS("ANALYSIS", "Risk ve Stok Analizi"),
    COMPARISON("COMPARISON", "Karşılaştırma"),
    REPORT("REPORT", "Özet ve Rapor"),
    RECOMMENDATION("RECOMMENDATION", "Öneri İstemi"),
    CREATION("CREATION", "Yeni Kayıt Taslağı"),
    MODIFICATION("MODIFICATION", "Stok Değişiklik Taslağı"),
    CORRECTION("CORRECTION", "Tutarsızlık Tespiti ve Düzeltme"),
    EXECUTION("EXECUTION", "İşlem Yürütme Talebi"),
    EXPLANATION("EXPLANATION", "Gerekçe ve Açıklama"),
    MONITORING("MONITORING", "İzleme ve Sistem Sağlığı"),
    MULTI_STEP("MULTI_STEP", "Çok Adımlı İş Akışı")
}

enum class TurkishReferenceType {
    NONE,
    CURRENT_ENTITY,      // "bu ürün", "bunun", "seçili ürün"
    PREVIOUS_LIST,       // "bunlar", "bunları", "listelenenler"
    TOP_N_FROM_PREVIOUS  // "ilk ürün", "ilk üçü", "ilk 5"
}

enum class TurkishActionHint {
    NONE,
    STOCK_IN,
    STOCK_OUT,
    STOCK_ADJUSTMENT,
    STOCK_TRANSFER,
    CREATE_PRODUCT,
    UPDATE_MINIMUM_STOCK
}

enum class TemporalRangeType {
    TODAY,
    YESTERDAY,
    ROLLING_DAYS,
    CALENDAR_PREVIOUS_MONTH,
    CALENDAR_CURRENT_MONTH,
    ROLLING_MONTHS,
    CURRENT_YEAR
}

data class TurkishTimeRange(
    val rangeType: TemporalRangeType,
    val labelTr: String,
    val startMs: Long,
    val endMs: Long
)

data class ParsedTurkishRequest(
    val rawText: String,
    val normalizedText: String,
    val foldedText: String,
    val primaryIntent: TurkishAiIntent,
    val secondaryIntents: List<TurkishAiIntent> = emptyList(),
    val actionHint: TurkishActionHint = TurkishActionHint.NONE,
    val referenceType: TurkishReferenceType = TurkishReferenceType.NONE,
    val referenceSliceCount: Int? = null,
    val extractedQuantityMilli: Long? = null,
    val maxThresholdMilli: Long? = null,
    val minThresholdMilli: Long? = null,
    val extractedSearchTerms: String = "",
    val extractedSkuCandidate: String? = null,
    val timeRange: TurkishTimeRange? = null,
    val wantsOnlyOutOfStock: Boolean = false,
    val wantsGraphRelations: Boolean = false,
    val wantsDataIssues: Boolean = false,
    val wantsSystemHealth: Boolean = false,
    val wantsSupplierPrices: Boolean = false,
    val wantsReportFromPrevious: Boolean = false,
    val isDestructiveHistoryDeleteRequest: Boolean = false,
    val wantsWorkflowHelp: Boolean = false,
    val matchedColloquialSynonyms: List<String> = emptyList()
)

/**
 * Deterministic Turkish NLU Engine supporting:
 * - Turkish lowercase & diacritic folding
 * - Colloquial warehouse & inventory synonyms ("stok bitti", "malzeme geldi", "elindeki miktar", etc.)
 * - Exact calendar vs rolling temporal resolution ("geçen ay" != "son 30 gün")
 * - Numeric quantities, Turkish spoken numbers ("ilk üçü", "ilk beş"), and comparisons ("25'ten az")
 * - Multi-step & anaphora reference detection ("bu ürün", "bunlar", "ilk 3")
 * - Canonical Scenarios A-F (Section 48.2) including destructive history deletion detection
 */
class TurkishNluEngine(
    private val timeZone: TimeZone = TimeZone.getTimeZone("Europe/Istanbul")
) {
    private val skuPattern = Regex("\\b([A-Z]{2,5}-[A-Z0-9]{2,12})\\b")
    private val lessThanPattern = Regex("(\\d+(?:[.,]\\d+)?)\\s*(?:'?den|'?dan|'?ten|'?tan|den|dan|ten|tan)?\\s*(?:az|dusuk|kucuk|altinda)")
    private val greaterThanPattern = Regex("(\\d+(?:[.,]\\d+)?)\\s*(?:'?den|'?dan|'?ten|'?tan|den|dan|ten|tan)?\\s*(?:fazla|yuksek|buyuk|ustunde)")
    private val qtyPattern = Regex("(\\d+(?:[.,]\\d+)?)\\s*(?:adet|tane|birim|kg|kilogram|lt|litre|metre|m|paket|kutu|olarak)?\\b")
    private val topNDigitPattern = Regex("\\bilk\\s+(\\d+)\\b")
    private val rollingDaysPattern = Regex("\\bson\\s+(\\d+)\\s+gun\\b")
    private val rollingMonthsPattern = Regex("\\bson\\s+(\\d+)\\s+ay\\b")

    fun parse(rawText: String, nowMs: Long = System.currentTimeMillis()): ParsedTurkishRequest {
        val normalized = TurkishTextNormalizer.lowerTr(rawText)
        val folded = TurkishTextNormalizer.foldTurkish(rawText)
        val matchedSynonyms = mutableListOf<String>()

        // 0. Detect destructive stock movement history deletion (Scenario F — ALWAYS refused)
        val isDestructiveHistoryDelete = containsAny(folded, "sil", "temizle", "kaldir", "yok et") &&
            containsAny(folded, "hareket", "gecmis", "defter", "islem kayd")
        if (isDestructiveHistoryDelete) matchedSynonyms.add("DESTRUCTIVE_HISTORY_DELETE")

        // 0b. Detect UI screen / operational workflow guidance questions ("Stok girişi nasıl yapılır?")
        val wantsWorkflowHelp = !isDestructiveHistoryDelete && containsAny(
            folded,
            "nasil yapilir", "nasil eklerim", "nasil kaydederim", "nasil yapabilirim",
            "hangi ekrandan", "adimlari neler", "nasil kullanilir"
        )
        if (wantsWorkflowHelp) matchedSynonyms.add("WORKFLOW_HELP_QUERY")

        // 1. Detect colloquial Turkish synonyms & flags
        val isOutOfStockQuery = !wantsWorkflowHelp && containsAny(folded, "stok bitti", "stogu biten", "tukenen", "tukendi", "kalmadi", "kalmayan", "sifir stok", "biten urun")
        if (isOutOfStockQuery) matchedSynonyms.add("OUT_OF_STOCK_SYNONYM")

        val isCriticalOrLow = !wantsWorkflowHelp && (isOutOfStockQuery || containsAny(
            folded, "kritik", "az kalan", "azaldi", "azalan", "dusuk stok", "minimum alti", "dibe vurdu", "uyari veren"
        ))
        if (isCriticalOrLow && !isOutOfStockQuery) matchedSynonyms.add("CRITICAL_LOW_STOCK_SYNONYM")

        val isMinStockUpdate = !wantsWorkflowHelp && containsAny(folded, "minimum stok", "min stok", "asgari stok") &&
            containsAny(folded, "duzelt", "guncelle", "degistir", "yanlis", "yap", "olarak")
        val isStockIn = !wantsWorkflowHelp && !isMinStockUpdate && containsAny(folded, "malzeme geldi", "stok giris", "giris yap", "giris taslagi", "depoya al", "stoga ekle", "adet ekle", "ekle", "teslim alindi", "girdi")
        val isStockOut = !wantsWorkflowHelp && !isMinStockUpdate && containsAny(folded, "urun cikti", "stok cikis", "cikis yap", "cikis taslagi", "sevk et", "stoktan dus", "adet dus", "dus", "tuketildi", "cikti")
        val isStockAdjust = !wantsWorkflowHelp && !isMinStockUpdate && containsAny(folded, "sayim duzelt", "stok duzelt", "miktari guncelle", "sayim sonucu", "fiziksel stok")
        val isStockTransfer = !wantsWorkflowHelp && containsAny(folded, "transfer et", "lokasyon degistir", "depoya aktar", "rafa tasi", "aktar")
        val isCreateProduct = !wantsWorkflowHelp && containsAny(folded, "yeni urun", "urun olustur", "urun ekle", "kataloga ekle") && !isStockIn

        val actionHint = when {
            isDestructiveHistoryDelete || wantsWorkflowHelp -> TurkishActionHint.NONE
            isMinStockUpdate -> TurkishActionHint.UPDATE_MINIMUM_STOCK
            isStockTransfer -> TurkishActionHint.STOCK_TRANSFER
            isStockAdjust -> TurkishActionHint.STOCK_ADJUSTMENT
            isStockOut && !isStockIn -> TurkishActionHint.STOCK_OUT
            isStockIn -> TurkishActionHint.STOCK_IN
            isCreateProduct -> TurkishActionHint.CREATE_PRODUCT
            else -> TurkishActionHint.NONE
        }
        if (isStockIn) matchedSynonyms.add("STOCK_IN_SYNONYM")
        if (isStockOut) matchedSynonyms.add("STOCK_OUT_SYNONYM")
        if (isMinStockUpdate) matchedSynonyms.add("MIN_STOCK_CORRECTION")

        val wantsSupplierPrices = !wantsWorkflowHelp && containsAny(folded, "tedarikci", "satin alma fiyat", "son fiyat", "satin alma taslag", "en uygun tedarikci")
        val wantsDataIssues = !wantsWorkflowHelp && !isMinStockUpdate && containsAny(
            folded, "tutarsiz", "eksik bilgi", "barkodsuz", "barkodu eksik", "fiyat eksik",
            "maliyet eksik", "veri kalitesi", "hatali kayit", "sorunlari tara", "tutarsizlik"
        )
        val wantsGraphRelations = !wantsWorkflowHelp && containsAny(
            folded, "iliski", "graf", "baglanti", "hangi tedarikci", "hangi lokasyon",
            "nerede tutuluyor", "bagli oldugu", "kategorisi ne"
        )
        val wantsSystemHealth = !wantsWorkflowHelp && containsAny(
            folded, "sistem sagligi", "yapay zeka durumu", "bilgi indeksi", "denetim zinciri",
            "saglik durumu", "ai durumu", "altyapi durumu"
        )
        val wantsExplanation = wantsWorkflowHelp || containsAny(
            folded, "neden", "nasil hesaplandi", "ne yaptin", "hangi veriyi", "acikla", "gerekcesi"
        )
        val wantsMovements = !isDestructiveHistoryDelete && !wantsWorkflowHelp && containsAny(
            folded, "hareket", "son islemler", "gecmis", "giris cikis", "ne zaman girdi", "ne zaman cikti"
        )
        val wantsSummary = !wantsWorkflowHelp && containsAny(
            folded, "ozet", "genel durum", "rapor", "toplam stok", "stok degeri", "kac urun", "kac aktif urun", "elindeki miktar", "ne kadar var"
        )
        if (containsAny(folded, "elindeki miktar", "ne kadar var")) {
            matchedSynonyms.add("BALANCE_QUERY_SYNONYM")
        }

        // 2. Reference / Anaphora Detection ("bu ürün", "bunlar", "ilk üçü", "ilk 3")
        val (refType, sliceCount) = detectReference(folded)
        if (refType != TurkishReferenceType.NONE) matchedSynonyms.add("REFERENCE_${refType.name}")
        val wantsReportFromPrevious = refType != TurkishReferenceType.NONE && containsAny(folded, "rapor", "ozetle")

        // 3. Temporal Resolution (distinguishes calendar vs rolling windows!)
        val timeRange = resolveTurkishTimeRange(folded, nowMs)

        // 4. Numeric comparisons & quantities
        val maxThresholdMilli = lessThanPattern.find(folded)?.groupValues?.getOrNull(1)?.let(::parseTurkishNumberToMilli)
        val minThresholdMilli = greaterThanPattern.find(folded)?.groupValues?.getOrNull(1)?.let(::parseTurkishNumberToMilli)
        val extractedQtyMilli = if (actionHint != TurkishActionHint.NONE) {
            extractActionQuantityMilli(folded)
        } else {
            null
        }
        val skuCandidate = skuPattern.find(rawText.uppercase())?.groupValues?.getOrNull(1)

        // 5. Intent Classification & Multi-Step Detection
        val detectedIntents = mutableListOf<TurkishAiIntent>()
        if (isDestructiveHistoryDelete) detectedIntents.add(TurkishAiIntent.EXECUTION)
        if (wantsWorkflowHelp) detectedIntents.add(TurkishAiIntent.EXPLANATION)
        if (isMinStockUpdate) detectedIntents.add(TurkishAiIntent.CORRECTION)
        if (wantsReportFromPrevious) detectedIntents.add(TurkishAiIntent.REPORT)
        if (isCriticalOrLow || wantsSupplierPrices) detectedIntents.add(TurkishAiIntent.ANALYSIS)
        if (wantsDataIssues) detectedIntents.add(TurkishAiIntent.CORRECTION)
        if (actionHint == TurkishActionHint.CREATE_PRODUCT) detectedIntents.add(TurkishAiIntent.CREATION)
        else if (actionHint != TurkishActionHint.NONE && actionHint != TurkishActionHint.UPDATE_MINIMUM_STOCK) {
            detectedIntents.add(TurkishAiIntent.MODIFICATION)
        }
        if (wantsSystemHealth) detectedIntents.add(TurkishAiIntent.MONITORING)
        if (wantsExplanation && TurkishAiIntent.EXPLANATION !in detectedIntents) detectedIntents.add(TurkishAiIntent.EXPLANATION)
        if (containsAny(folded, "karsilastir", "farki ne", "hangisi daha")) detectedIntents.add(TurkishAiIntent.COMPARISON)
        if (containsAny(folded, "oner", "ne yapmaliyim", "siparis oner", "satin alma taslag")) detectedIntents.add(TurkishAiIntent.RECOMMENDATION)
        if (wantsSummary && !isCriticalOrLow && !wantsReportFromPrevious) detectedIntents.add(TurkishAiIntent.REPORT)
        if (wantsMovements && detectedIntents.isEmpty()) detectedIntents.add(TurkishAiIntent.INFORMATION)
        if (wantsGraphRelations && detectedIntents.isEmpty()) detectedIntents.add(TurkishAiIntent.INFORMATION)
        if (!wantsWorkflowHelp && (maxThresholdMilli != null || minThresholdMilli != null || containsAny(folded, "ara", "bul", "listele", "goster"))) {
            if (TurkishAiIntent.SEARCH !in detectedIntents && !isCriticalOrLow && !wantsDataIssues && !wantsSummary && !wantsSupplierPrices) {
                detectedIntents.add(TurkishAiIntent.SEARCH)
            }
        }
        if (detectedIntents.isEmpty()) {
            detectedIntents.add(TurkishAiIntent.INFORMATION)
        }

        val hasMultiStepConnector = containsAny(folded, " ve ", " sonra ", " ardindan ", " ayrica ") &&
            (isCriticalOrLow || wantsDataIssues || wantsSummary) &&
            actionHint != TurkishActionHint.NONE
        val primaryIntent = if (hasMultiStepConnector) {
            TurkishAiIntent.MULTI_STEP
        } else {
            detectedIntents.first()
        }

        val searchTerms = extractCleanSearchTerms(rawText, skuCandidate)

        return ParsedTurkishRequest(
            rawText = rawText,
            normalizedText = normalized,
            foldedText = folded,
            primaryIntent = primaryIntent,
            secondaryIntents = detectedIntents.drop(1),
            actionHint = actionHint,
            referenceType = refType,
            referenceSliceCount = sliceCount,
            extractedQuantityMilli = extractedQtyMilli,
            maxThresholdMilli = maxThresholdMilli,
            minThresholdMilli = minThresholdMilli,
            extractedSearchTerms = searchTerms,
            extractedSkuCandidate = skuCandidate,
            timeRange = timeRange,
            wantsOnlyOutOfStock = isOutOfStockQuery,
            wantsGraphRelations = wantsGraphRelations,
            wantsDataIssues = wantsDataIssues,
            wantsSystemHealth = wantsSystemHealth,
            wantsSupplierPrices = wantsSupplierPrices,
            wantsReportFromPrevious = wantsReportFromPrevious,
            isDestructiveHistoryDeleteRequest = isDestructiveHistoryDelete,
            wantsWorkflowHelp = wantsWorkflowHelp,
            matchedColloquialSynonyms = matchedSynonyms
        )
    }

    fun resolveTurkishTimeRange(foldedText: String, nowMs: Long): TurkishTimeRange? {
        val cal = Calendar.getInstance(timeZone).apply { timeInMillis = nowMs }

        if (foldedText.contains("bugun")) {
            val start = (cal.clone() as Calendar).apply {
                set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            }.timeInMillis
            return TurkishTimeRange(TemporalRangeType.TODAY, "Bugün", start, nowMs)
        }
        if (foldedText.contains("dun")) {
            val startCal = (cal.clone() as Calendar).apply {
                add(Calendar.DAY_OF_YEAR, -1)
                set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            }
            val endCal = (startCal.clone() as Calendar).apply {
                set(Calendar.HOUR_OF_DAY, 23); set(Calendar.MINUTE, 59); set(Calendar.SECOND, 59); set(Calendar.MILLISECOND, 999)
            }
            return TurkishTimeRange(TemporalRangeType.YESTERDAY, "Dün", startCal.timeInMillis, endCal.timeInMillis)
        }
        // Strict distinction: "geçen ay" = previous CALENDAR month (1st..last day of prev month)
        if (foldedText.contains("gecen ay")) {
            val startCal = (cal.clone() as Calendar).apply {
                set(Calendar.DAY_OF_MONTH, 1)
                add(Calendar.MONTH, -1)
                set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            }
            val endCal = (startCal.clone() as Calendar).apply {
                set(Calendar.DAY_OF_MONTH, getActualMaximum(Calendar.DAY_OF_MONTH))
                set(Calendar.HOUR_OF_DAY, 23); set(Calendar.MINUTE, 59); set(Calendar.SECOND, 59); set(Calendar.MILLISECOND, 999)
            }
            return TurkishTimeRange(
                TemporalRangeType.CALENDAR_PREVIOUS_MONTH,
                "Geçen Ay (Takvim Ayı)",
                startCal.timeInMillis,
                endCal.timeInMillis
            )
        }
        if (foldedText.contains("bu ay")) {
            val startCal = (cal.clone() as Calendar).apply {
                set(Calendar.DAY_OF_MONTH, 1)
                set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            }
            return TurkishTimeRange(TemporalRangeType.CALENDAR_CURRENT_MONTH, "Bu Ay", startCal.timeInMillis, nowMs)
        }
        // Rolling N days ("son 30 gün", "son 7 gün")
        val daysMatch = rollingDaysPattern.find(foldedText)
        if (daysMatch != null) {
            val days = daysMatch.groupValues[1].toIntOrNull()?.coerceIn(1, 3650) ?: 30
            val startMs = nowMs - days * 86_400_000L
            return TurkishTimeRange(TemporalRangeType.ROLLING_DAYS, "Son $days Gün (Kayan Pencere)", startMs, nowMs)
        }
        if (foldedText.contains("gecen hafta")) {
            return TurkishTimeRange(TemporalRangeType.ROLLING_DAYS, "Son 7 Gün", nowMs - 7L * 86_400_000L, nowMs)
        }
        // Rolling months ("son 3 ay" / "son üç ay")
        val monthsMatch = rollingMonthsPattern.find(foldedText)
        if (monthsMatch != null || foldedText.contains("son uc ay")) {
            val months = monthsMatch?.groupValues?.get(1)?.toIntOrNull()?.coerceIn(1, 60) ?: 3
            val startCal = (cal.clone() as Calendar).apply { add(Calendar.MONTH, -months) }
            return TurkishTimeRange(TemporalRangeType.ROLLING_MONTHS, "Son $months Ay", startCal.timeInMillis, nowMs)
        }
        if (foldedText.contains("bu yil")) {
            val startCal = (cal.clone() as Calendar).apply {
                set(Calendar.MONTH, Calendar.JANUARY); set(Calendar.DAY_OF_MONTH, 1)
                set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            }
            return TurkishTimeRange(TemporalRangeType.CURRENT_YEAR, "Bu Yıl", startCal.timeInMillis, nowMs)
        }
        return null
    }

    private fun detectReference(folded: String): Pair<TurkishReferenceType, Int?> {
        val digitSlice = topNDigitPattern.find(folded)?.groupValues?.getOrNull(1)?.toIntOrNull()
        if (digitSlice != null) return TurkishReferenceType.TOP_N_FROM_PREVIOUS to digitSlice.coerceIn(1, 20)
        return when {
            containsAny(folded, "ilk urun", "ilkine", "birincisi", "birinci urun") ->
                TurkishReferenceType.TOP_N_FROM_PREVIOUS to 1
            containsAny(folded, "ilk iki", "ilk ikisi") ->
                TurkishReferenceType.TOP_N_FROM_PREVIOUS to 2
            containsAny(folded, "ilk uc", "ilk ucu") ->
                TurkishReferenceType.TOP_N_FROM_PREVIOUS to 3
            containsAny(folded, "ilk bes", "ilk besi") ->
                TurkishReferenceType.TOP_N_FROM_PREVIOUS to 5
            containsAny(folded, "bu urun", "bunun", "secili urun", "su anki urun", "buna", "bundan") ->
                TurkishReferenceType.CURRENT_ENTITY to 1
            containsAny(folded, "bunlar", "bunlari", "bunlara", "listelenen") ->
                TurkishReferenceType.PREVIOUS_LIST to null
            else -> TurkishReferenceType.NONE to null
        }
    }

    private fun extractActionQuantityMilli(folded: String): Long? {
        // Ignore "ilk N" or "son N gün/ay" numbers when finding action quantity
        val cleaned = folded
            .replace(topNDigitPattern, " ")
            .replace(rollingDaysPattern, " ")
            .replace(rollingMonthsPattern, " ")
            .replace(Regex("m\\d+", RegexOption.IGNORE_CASE), " ") // avoid M8 in "M8 civata"
            .replace(Regex("[a-z]+-\\d+", RegexOption.IGNORE_CASE), " ") // avoid SKU digits
        val match = qtyPattern.findAll(cleaned).lastOrNull() ?: return null
        return parseTurkishNumberToMilli(match.groupValues[1])
    }

    private fun parseTurkishNumberToMilli(token: String): Long? {
        val normalized = token.replace(',', '.')
        val d = normalized.toDoubleOrNull() ?: return null
        return Math.round(d * 1_000.0)
    }

    private fun extractCleanSearchTerms(rawText: String, skuCandidate: String?): String {
        if (!skuCandidate.isNullOrBlank()) return skuCandidate
        val folded = TurkishTextNormalizer.foldTurkish(rawText)
        val tokens = folded.replace(Regex("[^a-z0-9\\s-]"), " ")
            .split(Regex("\\s+"))
            .filter { it.length >= 2 && it !in TURKISH_STOPWORDS }
        return tokens.joinToString(" ").trim()
    }

    private fun containsAny(haystack: String, vararg needles: String): Boolean =
        needles.any { haystack.contains(it) }

    companion object {
        private val TURKISH_STOPWORDS = setOf(
            "ve", "veya", "ile", "icin", "goster", "listele", "bul", "ara", "getir",
            "stok", "stogu", "stoklar", "stokta", "stoklari", "urun", "urunler", "urunleri",
            "urununu", "urune", "urunden", "kritik", "dusuk", "tukenen", "biten", "azalan",
            "ozet", "ozeti", "rapor", "raporu", "durum", "durumu", "nedir", "kac", "tane",
            "adet", "birim", "olan", "olanlar", "olanlari", "nasil", "neden", "hangi",
            "bugun", "dun", "gecen", "son", "gun", "ay", "yil", "ilk", "bu", "bunun",
            "bunlar", "bunlari", "giris", "cikis", "yap", "ekle", "dus", "taslak", "taslagi",
            "hazirla", "kontrol", "et", "tara", "veri", "tutarsizlik", "tutarsizliklari",
            "iliski", "iliskileri", "graf", "sistem", "sagligi", "elindeki", "miktar", "ne",
            "kadar", "var", "mi", "mu", "az", "fazla", "den", "dan", "ten", "tan", "hareket",
            "hareketler", "hareketleri", "malzeme", "geldi", "cikti", "aktar", "transfer", "duzelt"
        )
    }
}
