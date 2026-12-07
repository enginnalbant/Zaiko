package com.example.features.inventory.presentation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.core.inventory.DuplicateResolutionEngine
import com.example.core.inventory.ExistingCatalogSummary
import com.example.core.inventory.InventoryExpansionValidator
import com.example.core.inventory.NaturalLanguageStockFilterEngine
import com.example.core.inventory.OfflineTurkishDocumentOcrEngine
import com.example.core.inventory.ProductDraft
import com.example.core.inventory.UnifiedMovementDraft
import com.example.core.inventory.UnifiedMovementLineDraft
import com.example.core.inventory.UnifiedMovementType
import com.example.core.inventory.UnifiedMovementValidator
import com.example.core.inventory.ZaikoInternalQrEngine
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.icons.ZaikoIcons
import com.example.design.patterns.ZaikoSectionHeader
import com.example.design.theme.ZaikoThemeAccess

/**
 * Native Android Compose Hub for Zaiko Inventory Expansion (Workstreams A–F):
 * - Tab 0: Tekil Ürün Sihirbazı (Ortak Şema, EAN-13 Kontrolü, Çakışma Tespiti, Opak QR)
 * - Tab 1: Toplu Excel / CSV İçe Aktarım & Şablon (ZAIKO-STOCK-IMPORT v1.0)
 * - Tab 2: Akıllı Doğal Dil Arama & Kayıtlı Görünümler
 * - Tab 3: Birleşik 7 Tipli Hareket & Belge OCR (Prompt-Injection Kalkanı, Otomatik Kayıt Kapalı)
 */
@Composable
fun InventoryExpansionHubScreen(
    existingCatalog: List<ExistingCatalogSummary>,
    onBack: () -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    var activeTab by remember { mutableIntStateOf(0) }
    val tabs = listOf("Yeni Kart", "Toplu Aktarım", "Akıllı Liste", "Hareket & OCR")

    Column(modifier = Modifier.fillMaxSize()) {
        ZaikoTopAppBar(
            title = "Gelişmiş Stok & OCR Merkezi",
            subtitle = "Workstreams A–F • Excel v1.0 • 9 Adım Kart • Birleşik Hareket",
            navigationIcon = ZaikoIcons.Back,
            navigationContentDescription = "Geri",
            onNavigationClick = onBack
        )

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = tokens.spacing.md, vertical = tokens.spacing.xs),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            tabs.forEachIndexed { idx, label ->
                ZaikoButton(
                    text = label,
                    onClick = { activeTab = idx },
                    variant = if (activeTab == idx) ZaikoButtonVariant.PRIMARY else ZaikoButtonVariant.SECONDARY,
                    size = ZaikoButtonSize.SMALL,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(tokens.spacing.md),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.md)
        ) {
            when (activeTab) {
                0 -> SingleItemWizardTab(existingCatalog)
                1 -> BulkImportTemplateTab()
                2 -> SmartListAndSavedViewsTab(existingCatalog)
                3 -> UnifiedMovementAndOcrTab(existingCatalog)
            }
        }
    }
}

@Composable
private fun SingleItemWizardTab(existingCatalog: List<ExistingCatalogSummary>) {
    val tokens = ZaikoThemeAccess.tokens
    var sku by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var barcode by remember { mutableStateOf("") }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    val draft = remember(sku, name, barcode) {
        ProductDraft(
            sku = sku,
            name = name,
            barcode = barcode,
            barcodeType = if (barcode.length == 13 && barcode.all { it.isDigit() }) "EAN_13" else "CODE_128"
        )
    }
    val validation = remember(draft) { InventoryExpansionValidator.validateProductDraft(draft) }
    val duplicates = remember(draft, existingCatalog) { DuplicateResolutionEngine.resolve(draft, existingCatalog) }
    val qrPayload = remember(sku) { ZaikoInternalQrEngine.buildOpaquePayload(sku.ifBlank { "ONIZLEME" }) }

    ZaikoCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ZaikoSectionHeader(
                title = "Tekil Stok Kartı Sihirbazı (Ortak Şema)",
                subtitle = "Toplu içe aktarma ile birebir aynı doğrulama, EAN-13 ve çakışma motoru"
            )
            OutlinedTextField(
                value = sku,
                onValueChange = { sku = it },
                label = { Text("SKU / Stok Kodu *") },
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Ürün Adı *") },
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = barcode,
                onValueChange = { barcode = it },
                label = { Text("Birincil Barkod (EAN-13 / CODE-128)") },
                modifier = Modifier.fillMaxWidth()
            )
            if (duplicates.hasExactDuplicate) {
                Text(
                    text = "Kesin Çakışma: ${duplicates.exactMatches.first().sku} (${duplicates.exactMatches.first().matchType})",
                    color = tokens.colors.critical
                )
            }
            validation.errors.forEach { err ->
                Text(text = "• ${err.messageTr}", color = tokens.colors.critical)
            }
            Text(text = "İç Opak Zaiko QR: $qrPayload", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ZaikoButton(
                    text = "Ürünü Kaydet (Stok 0)",
                    onClick = {
                        statusMessage = if (validation.valid) {
                            "Ürün kartı doğrulandı ve yerel taslağa alındı: ${validation.normalized.sku}"
                        } else {
                            "Lütfen zorunlu alanları ve barkod kontrol basamağını düzeltin."
                        }
                    },
                    variant = ZaikoButtonVariant.SECONDARY,
                    size = ZaikoButtonSize.SMALL,
                    modifier = Modifier.weight(1f)
                )
                ZaikoButton(
                    text = "Kaydet + Açılış Stoğu",
                    onClick = {
                        statusMessage = if (validation.valid) {
                            "Açılış stoğu OPENING_BALANCE hareketi olarak hazırlanıyor: ${validation.normalized.sku}"
                        } else {
                            "Doğrulama hataları giderilmeden devam edilemez."
                        }
                    },
                    variant = ZaikoButtonVariant.PRIMARY,
                    size = ZaikoButtonSize.SMALL,
                    modifier = Modifier.weight(1f)
                )
            }
            statusMessage?.let { Text(text = it, color = tokens.colors.brandPrimary) }
        }
    }
}

@Composable
private fun BulkImportTemplateTab() {
    val tokens = ZaikoThemeAccess.tokens
    ZaikoCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ZaikoSectionHeader(
                title = "Sürümlü Excel Şablonu (ZAIKO-STOCK-IMPORT v1.0)",
                subtitle = "5 Sayfa • Makrosuz (.xlsx/.csv) • Formül & Zip-Bomb Kalkanı"
            )
            Text(
                text = "Sayfalar: Nasıl Kullanılır, Stok Kartları (26 alan), Açılış Stokları (8 alan), Alan Sözlüğü, Listeler.",
                style = MaterialTheme.typography.bodyMedium
            )
            Text(
                text = "Güvenlik Kuralları: .xlsm makroları, harici bağlantılar, path-traversal arşiv yolları ve formül hücreleri reddedilir. Ön doğrulama (dry-run) sırasında operasyonel tablolara sıfır yazım yapılır.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun SmartListAndSavedViewsTab(existingCatalog: List<ExistingCatalogSummary>) {
    val tokens = ZaikoThemeAccess.tokens
    var nlQuery by remember { mutableStateOf("kritik elektrik stokları") }
    val nlResult = remember(nlQuery) { NaturalLanguageStockFilterEngine.translate(nlQuery) }

    ZaikoCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ZaikoSectionHeader(
                title = "Doğal Dil Arama & Kayıtlı Görünümler",
                subtitle = "Salt okunur bakiye kuralı • Güvenli denetimli toplu metadata güncelleme"
            )
            OutlinedTextField(
                value = nlQuery,
                onValueChange = { nlQuery = it },
                label = { Text("Doğal Dil Filtre Sorgusu") },
                modifier = Modifier.fillMaxWidth()
            )
            Text(
                text = "Çevrilen Filtre: ${nlResult.explanationTr} (${nlResult.method})",
                style = MaterialTheme.typography.bodyMedium,
                color = tokens.colors.brandPrimary
            )
            Text(
                text = "Aktif Katalog Kaydı: ${existingCatalog.size} ürün • Kayıtlı Takım Görünümleri: Kritik Stoklar, A Sınıfı Yüksek Değer.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun UnifiedMovementAndOcrTab(existingCatalog: List<ExistingCatalogSummary>) {
    val tokens = ZaikoThemeAccess.tokens
    var ocrText by remember {
        mutableStateOf(
            "SEVK İRSALİYESİ NO: IRS-2026-4412\nHID-040 Hidrolik Pompa 10 ADET\nTANIMSIZ-999 Bilinmeyen Parça"
        )
    }
    var selectedType by remember { mutableStateOf(UnifiedMovementType.STOCK_RECEIPT) }
    val ocrReview = remember(ocrText, existingCatalog) {
        OfflineTurkishDocumentOcrEngine.extractDocument(ocrText, existingCatalog)
    }
    val draftErrors = remember(selectedType, ocrReview) {
        val validLines = ocrReview.lines.mapNotNull { line ->
            val pid = line.matchedPartId ?: return@mapNotNull null
            val qty = line.quantityCandidate ?: return@mapNotNull null
            UnifiedMovementLineDraft(pid, line.skuOrBarcodeCandidate ?: "", qty)
        }
        UnifiedMovementValidator.validate(
            UnifiedMovementDraft(
                movementType = selectedType,
                sourceLocationId = "loc_main_wh",
                destinationLocationId = "loc_a1",
                referenceNo = ocrReview.referenceNoCandidate.orEmpty(),
                lines = validLines
            ),
            availableByPartId = existingCatalog.associate { it.partId to 100.0 }
        )
    }

    ZaikoCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ZaikoSectionHeader(
                title = "Birleşik Stok Hareketi & Belge OCR İnceleme",
                subtitle = "7 Hareket Tipi • OCR Otomatik Kayıt Yapmaz (autoPosted = false)"
            )
            OutlinedTextField(
                value = ocrText,
                onValueChange = { ocrText = it },
                label = { Text("Belge / İrsaliye OCR Metni") },
                modifier = Modifier.fillMaxWidth()
            )
            if (ocrReview.promptInjectionDetected) {
                Text(
                    text = "GÜVENLİK UYARISI: Prompt-injection tespit edildi ve etkisizleştirildi (${ocrReview.promptInjectionFlags.joinToString()})",
                    color = tokens.colors.critical
                )
            }
            Text(
                text = "Belge: ${ocrReview.documentTypeCandidate} • Ref: ${ocrReview.referenceNoCandidate ?: "—"} • Satırlar: ${ocrReview.lines.size} • Otomatik Kayıt: KAPALI",
                style = MaterialTheme.typography.bodySmall
            )
            ocrReview.lines.forEach { line ->
                Text(
                    text = "• ${line.skuOrBarcodeCandidate} | Miktar: ${line.quantityCandidate ?: "Çözümlenmedi (null)"} | OCR: %${(line.ocrConfidence * 100).toInt()} | AI: %${(line.aiConfidence * 100).toInt()}",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (line.unresolvedFields.isEmpty()) MaterialTheme.colorScheme.onSurface else tokens.colors.warning
                )
            }
            draftErrors.forEach { e ->
                Text(text = "Taslak Uyarısı: ${e.messageTr}", color = tokens.colors.critical)
            }
            ZaikoButton(
                text = "Hareket Tipini Değiştir (${selectedType.labelTr})",
                onClick = {
                    val values = UnifiedMovementType.entries
                    selectedType = values[(selectedType.ordinal + 1) % values.size]
                },
                variant = ZaikoButtonVariant.SECONDARY,
                size = ZaikoButtonSize.SMALL,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}
