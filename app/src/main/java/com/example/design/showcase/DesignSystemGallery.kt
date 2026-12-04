package com.example.design.showcase

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import com.example.design.components.badges.ZaikoBadge
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonState
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.buttons.ZaikoFab
import com.example.design.components.buttons.ZaikoIconButton
import com.example.design.components.cards.ZaikoAiInsightCard
import com.example.design.components.cards.ZaikoAlertCard
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.cards.ZaikoKpiCard
import com.example.design.components.cards.ZaikoStockRowCard
import com.example.design.components.charts.ConsumptionBarEntry
import com.example.design.components.charts.StatusSegment
import com.example.design.components.charts.TrendPoint
import com.example.design.components.charts.ZaikoHorizontalBarChart
import com.example.design.components.charts.ZaikoStockHealthGauge
import com.example.design.components.charts.ZaikoStockStatusDonutChart
import com.example.design.components.charts.ZaikoStockTrendChart
import com.example.design.components.dialogs.ZaikoConfirmationDialog
import com.example.design.components.dialogs.ZaikoModalBottomSheet
import com.example.design.components.inputs.ZaikoDropdownSelector
import com.example.design.components.inputs.ZaikoNumericInput
import com.example.design.components.inputs.ZaikoQuantityStepper
import com.example.design.components.inputs.ZaikoSearchInput
import com.example.design.components.inputs.ZaikoTextInput
import com.example.design.components.inputs.ZaikoToggleRow
import com.example.design.components.navigation.ZaikoBottomNavigationBar
import com.example.design.components.navigation.ZaikoNavigationRail
import com.example.design.components.navigation.ZaikoPrimaryDestination
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.icons.DemandTrendVectorIcon
import com.example.design.icons.StockCoverageVectorIcon
import com.example.design.icons.StockHealthVectorIcon
import com.example.design.icons.ZaikoBrandMark
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.patterns.ZaikoEmptyState
import com.example.design.patterns.ZaikoErrorState
import com.example.design.patterns.ZaikoLoadingSkeletonCard
import com.example.design.patterns.ZaikoOfflineStatusChip
import com.example.design.patterns.ZaikoSectionHeader
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.theme.ZaikoThemeMode
import com.example.design.theme.ZaikoUiPreferences
import com.example.design.tokens.ZaikoNumericTypography
import com.example.design.tokens.ZaikoPalette
import com.example.design.tokens.ZaikoWindowWidthClass
import kotlinx.coroutines.launch

/**
 * Zaiko Precision Commerce Design System Gallery (UI/UX Blueprint Section 30.3 & Final Decision).
 * Internal design-system verification environment showcasing colors, typography, icons, buttons,
 * cards, inputs, charts, dialogs, bottom sheets, navigation, states, themes, density, reduced
 * motion, and large font scaling prior to building Dashboard & Inventory feature screens.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DesignSystemGalleryScreen(
    preferences: ZaikoUiPreferences,
    onThemeModeChange: (ZaikoThemeMode) -> Unit,
    onReducedMotionChange: (Boolean) -> Unit,
    onDensityChange: (ZaikoListDensity) -> Unit,
    onFontScaleChange: (Float?) -> Unit,
    onOpenCoreConsole: () -> Unit
) {
    val baseDensity = LocalDensity.current
    val effectiveDensity = remember(baseDensity, preferences.fontScaleOverride) {
        if (preferences.fontScaleOverride != null) {
            Density(density = baseDensity.density, fontScale = preferences.fontScaleOverride)
        } else {
            baseDensity
        }
    }

    CompositionLocalProvider(LocalDensity provides effectiveDensity) {
        val tokens = ZaikoThemeAccess.tokens
        val snackbarHostState = remember { SnackbarHostState() }
        val scope = rememberCoroutineScope()

        var selectedDestination by remember { mutableStateOf(ZaikoPrimaryDestination.ANA_SAYFA) }
        var showConfirmDialog by remember { mutableStateOf(false) }
        var showFilterSheet by remember { mutableStateOf(false) }
        var previewButtonLoading by remember { mutableStateOf(false) }
        var selectedRowSku by remember { mutableStateOf<String?>("ZA-1001") }

        // Interactive form preview state
        var sampleSku by remember { mutableStateOf("ZA-1042") }
        var samplePrice by remember { mutableStateOf("1250,00") }
        var sampleSearch by remember { mutableStateOf("") }
        var sampleQuantity by remember { mutableIntStateOf(25) }
        var sampleCategory by remember { mutableStateOf("Elektronik Bileşenler") }
        var sampleSwitch by remember { mutableStateOf(true) }

        fun notify(msg: String) {
            scope.launch { snackbarHostState.showSnackbar(msg) }
        }

        BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
            val widthClass = tokens.adaptive.widthClassFor(maxWidth)
            val useRail = widthClass == ZaikoWindowWidthClass.EXPANDED

            Row(modifier = Modifier.fillMaxSize()) {
                if (useRail) {
                    ZaikoNavigationRail(
                        selected = selectedDestination,
                        onSelect = {
                            selectedDestination = it
                            notify("Gezinme önizlemesi: ${it.labelTr}")
                        },
                        modifier = Modifier.fillMaxHeight()
                    )
                }

                Scaffold(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .testTag("design_system_gallery_screen"),
                    containerColor = MaterialTheme.colorScheme.background,
                    contentWindowInsets = WindowInsets.safeDrawing,
                    snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
                    topBar = {
                        ZaikoTopAppBar(
                            title = "Zaiko Tasarım Sistemi",
                            subtitle = "Precision Commerce • Bileşen Galerisi",
                            showBrandMark = true,
                            actions = {
                                ZaikoButton(
                                    text = "Çekirdek",
                                    onClick = onOpenCoreConsole,
                                    variant = ZaikoButtonVariant.OUTLINED,
                                    size = ZaikoButtonSize.SMALL,
                                    leadingIcon = ZaikoIcons.Tune,
                                    modifier = Modifier.testTag("switch_to_core_console_button")
                                )
                            }
                        )
                    },
                    bottomBar = {
                        if (!useRail) {
                            ZaikoBottomNavigationBar(
                                selected = selectedDestination,
                                onSelect = {
                                    selectedDestination = it
                                    notify("Gezinme önizlemesi: ${it.labelTr}")
                                },
                                badgeCounts = mapOf(ZaikoPrimaryDestination.STOKLAR to 4)
                            )
                        }
                    },
                    floatingActionButton = {
                        ZaikoFab(
                            icon = ZaikoIcons.Add,
                            contentDescriptionText = "Örnek yeni kayıt eylemi",
                            onClick = { showFilterSheet = true }
                        )
                    }
                ) { innerPadding ->
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding),
                        contentAlignment = Alignment.TopCenter
                    ) {
                        LazyColumn(
                            modifier = Modifier
                                .fillMaxSize()
                                .widthIn(max = tokens.adaptive.maxSingleColumnContentWidth),
                            contentPadding = PaddingValues(
                                horizontal = tokens.spacing.screenHorizontal,
                                vertical = tokens.spacing.space4
                            ),
                            verticalArrangement = Arrangement.spacedBy(tokens.spacing.sectionGap)
                        ) {
                            // 0. Theme, Accessibility & Preview Controls
                            item(key = "controls") {
                                ZaikoCard(elevated = true) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        ZaikoSectionHeader(
                                            title = "Canlı Tema ve Erişilebilirlik Kontrolleri",
                                            subtitle = "Açık/Koyu tema, yoğunluk, hareket ve yazı tipi ölçeği",
                                            modifier = Modifier.weight(1f)
                                        )
                                    }

                                    ZaikoOfflineStatusChip()

                                    Text(
                                        text = "Tema Modu",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2),
                                        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space1)
                                    ) {
                                        FilterChip(
                                            selected = preferences.themeMode == ZaikoThemeMode.LIGHT,
                                            onClick = { onThemeModeChange(ZaikoThemeMode.LIGHT) },
                                            label = { Text("Açık") },
                                            modifier = Modifier.testTag("theme_light_chip")
                                        )
                                        FilterChip(
                                            selected = preferences.themeMode == ZaikoThemeMode.DARK,
                                            onClick = { onThemeModeChange(ZaikoThemeMode.DARK) },
                                            label = { Text("Koyu") },
                                            modifier = Modifier.testTag("theme_dark_chip")
                                        )
                                        FilterChip(
                                            selected = preferences.themeMode == ZaikoThemeMode.FOLLOW_SYSTEM,
                                            onClick = { onThemeModeChange(ZaikoThemeMode.FOLLOW_SYSTEM) },
                                            label = { Text("Sistem") },
                                            modifier = Modifier.testTag("theme_system_chip")
                                        )
                                    }

                                    Text(
                                        text = "Liste Yoğunluğu ve Yazı Tipi Ölçeği",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2),
                                        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space1)
                                    ) {
                                        FilterChip(
                                            selected = preferences.listDensity == ZaikoListDensity.COMFORTABLE,
                                            onClick = { onDensityChange(ZaikoListDensity.COMFORTABLE) },
                                            label = { Text("Rahat") }
                                        )
                                        FilterChip(
                                            selected = preferences.listDensity == ZaikoListDensity.COMPACT,
                                            onClick = { onDensityChange(ZaikoListDensity.COMPACT) },
                                            label = { Text("Kompakt") }
                                        )
                                        FilterChip(
                                            selected = preferences.fontScaleOverride == null,
                                            onClick = { onFontScaleChange(null) },
                                            label = { Text("1.0x") }
                                        )
                                        FilterChip(
                                            selected = preferences.fontScaleOverride == 1.25f,
                                            onClick = { onFontScaleChange(1.25f) },
                                            label = { Text("1.25x") }
                                        )
                                        FilterChip(
                                            selected = preferences.fontScaleOverride == 1.5f,
                                            onClick = { onFontScaleChange(1.5f) },
                                            label = { Text("1.5x") }
                                        )
                                    }

                                    ZaikoToggleRow(
                                        title = "Azaltılmış Hareket",
                                        subtitle = "Dekoratif geçişleri ve grafik animasyonlarını kapatır",
                                        checked = preferences.reducedMotion,
                                        onCheckedChange = onReducedMotionChange
                                    )
                                }
                            }

                            // 1. Brand & Semantic Color Palette
                            item(key = "colors") {
                                ZaikoCard {
                                    ZaikoSectionHeader(
                                        title = "1. Marka ve Anlamsal Renk Paleti",
                                        subtitle = "Sabit kurumsal palet • Liquid Glass ve duvar kağıdı renk ezmesi yok"
                                    )
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2),
                                        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                                    ) {
                                        ColorSwatch("Zaiko Red", "#8E1823", ZaikoPalette.ZaikoRed)
                                        ColorSwatch("Action Red", "#B82A35", ZaikoPalette.ActionRed)
                                        ColorSwatch("Graphite", "#171C25", ZaikoPalette.Neutral900)
                                        ColorSwatch("Slate", "#252D39", ZaikoPalette.Neutral800)
                                        ColorSwatch("Porcelain", "#F4F5F7", ZaikoPalette.Neutral100, darkLabel = true)
                                        ColorSwatch("Başarılı", "#18794E", tokens.semantic.success)
                                        ColorSwatch("Uyarı", "#B7791F", tokens.semantic.warning)
                                        ColorSwatch("Kritik", "#B4232E", tokens.semantic.critical)
                                        ColorSwatch("Bilgi", "#2463A6", tokens.semantic.info)
                                    }
                                }
                            }

                            // 2. Typography & Turkish Tabular Numerals
                            item(key = "typography") {
                                ZaikoCard {
                                    ZaikoSectionHeader(
                                        title = "2. Tipografi Ölçeği (Inter + Roboto Mono)",
                                        subtitle = "sp tabanlı erişilebilir ölçek ve Türkçe glif desteği"
                                    )
                                    Text("Display 32sp • 12.480", style = MaterialTheme.typography.displayLarge)
                                    Text("Headline 22sp • Stok ve Tedarik Özeti", style = MaterialTheme.typography.headlineMedium)
                                    Text("Title 18sp • Endüstriyel Konnektör Şasesi", style = MaterialTheme.typography.titleLarge)
                                    Text(
                                        text = "Body 14sp • Türkçe glif testi: İ/I ı/i Ş/ş Ğ/ğ Ç/ç Ö/ö Ü/ü",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    HorizontalDivider(color = tokens.semantic.divider)
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text("SKU: ZA-1042-TR", style = ZaikoNumericTypography.skuCode)
                                        Text("1.250,00 ₺ • %98,6", style = ZaikoNumericTypography.metricValue)
                                    }
                                }
                            }

                            // 3. Icon System
                            item(key = "icons") {
                                ZaikoCard {
                                    ZaikoSectionHeader(
                                        title = "3. İkon Sistemi (Material Symbols Rounded + Özel Vektör)",
                                        subtitle = "Tutarlı optik ağırlık ve özel Zaiko vektör varlıkları"
                                    )
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space4),
                                        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
                                    ) {
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            ZaikoBrandMark(size = 24.dp)
                                            Text("Marka", style = MaterialTheme.typography.labelSmall)
                                        }
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            StockHealthVectorIcon(tint = tokens.semantic.success, size = ZaikoIconSizes.nav)
                                            Text("Sağlık", style = MaterialTheme.typography.labelSmall)
                                        }
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            StockCoverageVectorIcon(tint = tokens.semantic.info, size = ZaikoIconSizes.nav)
                                            Text("Kapsam", style = MaterialTheme.typography.labelSmall)
                                        }
                                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                            DemandTrendVectorIcon(tint = tokens.semantic.brandPrimary, size = ZaikoIconSizes.nav)
                                            Text("Talep", style = MaterialTheme.typography.labelSmall)
                                        }
                                        listOf(
                                            "Stok" to ZaikoIcons.Inventory,
                                            "Giriş" to ZaikoIcons.StockIn,
                                            "Çıkış" to ZaikoIcons.StockOut,
                                            "Transfer" to ZaikoIcons.Transfer,
                                            "Barkod" to ZaikoIcons.Barcode,
                                            "Depo" to ZaikoIcons.Warehouse,
                                            "YZ" to ZaikoIcons.Ai,
                                            "Filtre" to ZaikoIcons.Filter
                                        ).forEach { (label, icon) ->
                                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                                Icon(
                                                    imageVector = icon,
                                                    contentDescription = label,
                                                    tint = MaterialTheme.colorScheme.onSurface,
                                                    modifier = Modifier.size(ZaikoIconSizes.nav)
                                                )
                                                Text(label, style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                    }
                                }
                            }

                            // 4. Button System
                            item(key = "buttons") {
                                ZaikoCard {
                                    ZaikoSectionHeader(
                                        title = "4. Düğme Sistemi ve Durumlar",
                                        subtitle = "Minimum 48dp dokunma alanı • Yükleme sırasında sabit genişlik"
                                    )
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2),
                                        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                                    ) {
                                        ZaikoButton(
                                            text = "Ürün Ekle",
                                            onClick = { previewButtonLoading = !previewButtonLoading },
                                            variant = ZaikoButtonVariant.PRIMARY,
                                            state = if (previewButtonLoading) ZaikoButtonState.LOADING else ZaikoButtonState.DEFAULT,
                                            leadingIcon = ZaikoIcons.Add
                                        )
                                        ZaikoButton(
                                            text = "Filtrele",
                                            onClick = { showFilterSheet = true },
                                            variant = ZaikoButtonVariant.SECONDARY,
                                            leadingIcon = ZaikoIcons.Filter
                                        )
                                        ZaikoButton(
                                            text = "Dışa Aktar",
                                            onClick = { notify("Örnek dışa aktarım eylemi") },
                                            variant = ZaikoButtonVariant.OUTLINED,
                                            leadingIcon = ZaikoIcons.Export
                                        )
                                        ZaikoButton(
                                            text = "Ayrıntılar",
                                            onClick = { notify("Ayrıntı eylemi") },
                                            variant = ZaikoButtonVariant.TEXT
                                        )
                                        ZaikoButton(
                                            text = "Arşivle",
                                            onClick = { showConfirmDialog = true },
                                            variant = ZaikoButtonVariant.DESTRUCTIVE,
                                            leadingIcon = ZaikoIcons.Delete
                                        )
                                        ZaikoButton(
                                            text = "Devre Dışı",
                                            onClick = {},
                                            variant = ZaikoButtonVariant.PRIMARY,
                                            enabled = false
                                        )
                                        ZaikoIconButton(
                                            icon = ZaikoIcons.History,
                                            contentDescriptionText = "Stok hareket geçmişini aç",
                                            onClick = { notify("Stok hareket geçmişi önizlemesi") }
                                        )
                                    }
                                }
                            }

                            // 5. Badges & Alert Cards
                            item(key = "badges_alerts") {
                                ZaikoCard {
                                    ZaikoSectionHeader(
                                        title = "5. Durum Rozetleri ve Uyarı Kartları",
                                        subtitle = "Renk + ikon + metin birlikte kullanılır (renk bağımsız erişilebilirlik)"
                                    )
                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2),
                                        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                                    ) {
                                        ZaikoBadge("Normal", ZaikoBadgeVariant.SUCCESS)
                                        ZaikoBadge("Düşük Stok", ZaikoBadgeVariant.WARNING)
                                        ZaikoBadge("Kritik", ZaikoBadgeVariant.CRITICAL)
                                        ZaikoBadge("Yoldaki Stok", ZaikoBadgeVariant.INFO)
                                        ZaikoBadge("Arşivli", ZaikoBadgeVariant.NEUTRAL)
                                    }
                                    ZaikoAlertCard(
                                        title = "Stok tükenme riski (Örnek)",
                                        description = "Elektronik Konnektör A için mevcut stok, tahmini tedarik süresinden önce yetersiz kalabilir.",
                                        severityLabel = "Kritik",
                                        variant = ZaikoBadgeVariant.CRITICAL,
                                        actionLabel = "Öneriyi İncele",
                                        onActionClick = { showConfirmDialog = true }
                                    )
                                }
                            }

                            // 6. KPI Cards, AI Insight Card & Density-Aware Stock Rows
                            item(key = "cards_preview") {
                                Column(verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)) {
                                    ZaikoSectionHeader(
                                        title = "6. Kart Ailesi ve Liste Yoğunluğu",
                                        subtitle = "Tasarım doğrulaması için örnek veriler • Üretim ekranı değildir",
                                        badgeText = "Örnek Veri"
                                    )
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
                                    ) {
                                        ZaikoKpiCard(
                                            label = "Toplam Stok",
                                            value = "12.480",
                                            icon = ZaikoIcons.Inventory,
                                            statusText = "Normal",
                                            statusVariant = ZaikoBadgeVariant.SUCCESS,
                                            modifier = Modifier.weight(1f),
                                            onClick = { notify("KPI önizleme: Toplam Stok") }
                                        )
                                        ZaikoKpiCard(
                                            label = "Kritik Stok",
                                            value = "08",
                                            icon = ZaikoIcons.Warning,
                                            statusText = "Dikkat",
                                            statusVariant = ZaikoBadgeVariant.CRITICAL,
                                            modifier = Modifier.weight(1f),
                                            onClick = { notify("KPI önizleme: Kritik Stok") }
                                        )
                                    }

                                    ZaikoAiInsightCard(
                                        title = "4 ürün için stok riski tespit edildi (Örnek)",
                                        summary = "Son 30 günlük tüketim ve tedarik sürelerine göre yenileme önerisi hazırlanabilir.",
                                        freshnessLabel = "Örnek veri • Son analiz: 09:42",
                                        priorityLabel = "Öncelikli",
                                        priorityVariant = ZaikoBadgeVariant.WARNING,
                                        metrics = listOf(
                                            "4" to "Riskli ürün",
                                            "3" to "Önerilen sipariş",
                                            "30" to "Analiz günü"
                                        ),
                                        actionLabel = "Önerileri İncele",
                                        onActionClick = { showFilterSheet = true }
                                    )

                                    ZaikoStockRowCard(
                                        productName = "Endüstriyel Konnektör 12-Pin",
                                        sku = "ZA-1001",
                                        category = "Elektronik",
                                        availableText = "24 adet",
                                        physicalText = "30 adet",
                                        statusLabel = "Normal",
                                        statusVariant = ZaikoBadgeVariant.SUCCESS,
                                        selected = selectedRowSku == "ZA-1001",
                                        onClick = { selectedRowSku = "ZA-1001" }
                                    )
                                    ZaikoStockRowCard(
                                        productName = "Paslanmaz M6 Civata Seti",
                                        sku = "ZA-1002",
                                        category = "Bağlantı Elemanı",
                                        availableText = "3 kutu",
                                        physicalText = "5 kutu",
                                        statusLabel = "Düşük Stok",
                                        statusVariant = ZaikoBadgeVariant.WARNING,
                                        selected = selectedRowSku == "ZA-1002",
                                        onClick = { selectedRowSku = "ZA-1002" }
                                    )
                                }
                            }

                            // 7. Inputs & Forms
                            item(key = "inputs") {
                                ZaikoCard {
                                    ZaikoSectionHeader(
                                        title = "7. Form ve Giriş Bileşenleri",
                                        subtitle = "Birim etiketli sayısal giriş, miktar artırıcı, arama ve doğrulama"
                                    )
                                    ZaikoSearchInput(
                                        query = sampleSearch,
                                        onQueryChange = { sampleSearch = it },
                                        placeholder = "Ürün adı, SKU veya barkod ara…",
                                        onBarcodeClick = { notify("Barkod tarayıcı sonraki fazda bağlanacak") }
                                    )
                                    ZaikoTextInput(
                                        value = sampleSku,
                                        onValueChange = { sampleSku = it },
                                        label = "Stok Kodu (SKU)",
                                        errorMessage = if (sampleSku.isBlank()) "Stok kodu boş bırakılamaz." else null,
                                        supportingMessage = "Benzersiz kurumsal tanımlayıcı"
                                    )
                                    ZaikoNumericInput(
                                        value = samplePrice,
                                        onValueChange = { samplePrice = it },
                                        label = "Birim Alış Fiyatı",
                                        unitLabel = "₺",
                                        allowDecimal = true
                                    )
                                    ZaikoDropdownSelector(
                                        label = "Ürün Kategorisi",
                                        selectedOption = sampleCategory,
                                        options = listOf("Elektronik Bileşenler", "Bağlantı Elemanı", "Ambalaj"),
                                        onOptionSelected = { sampleCategory = it }
                                    )
                                    ZaikoQuantityStepper(
                                        quantity = sampleQuantity,
                                        onQuantityChange = { sampleQuantity = it },
                                        unitLabel = "adet"
                                    )
                                    ZaikoToggleRow(
                                        title = "Kritik stok uyarısı etkin",
                                        subtitle = "Sipariş eşiğinin altına düştüğünde bildirim üret",
                                        checked = sampleSwitch,
                                        onCheckedChange = { sampleSwitch = it }
                                    )
                                }
                            }

                            // 8. Charts & Infographics
                            item(key = "charts") {
                                ZaikoCard {
                                    ZaikoSectionHeader(
                                        title = "8. Vektör Grafikler ve Stok Sağlık Göstergesi",
                                        subtitle = "Çözünürlükten bağımsız Compose Canvas çizimi",
                                        badgeText = "Örnek Veri"
                                    )
                                    ZaikoStockHealthGauge(
                                        physical = 30,
                                        reserved = 6,
                                        available = 24,
                                        reorderPoint = 12,
                                        targetStock = 40,
                                        coverageLabel = "Kapsam: 18 gün",
                                        unitLabel = "adet"
                                    )
                                    HorizontalDivider(color = tokens.semantic.divider)
                                    ZaikoStockTrendChart(
                                        points = listOf(
                                            TrendPoint("Pzt", 45f, 30f),
                                            TrendPoint("Sal", 62f, 40f),
                                            TrendPoint("Çar", 28f, 52f),
                                            TrendPoint("Per", 74f, 38f),
                                            TrendPoint("Cum", 55f, 48f),
                                            TrendPoint("Cmt", 32f, 22f),
                                            TrendPoint("Paz", 40f, 18f)
                                        ),
                                        unitLabel = "adet"
                                    )
                                    HorizontalDivider(color = tokens.semantic.divider)
                                    ZaikoStockStatusDonutChart(
                                        segments = listOf(
                                            StatusSegment("Normal", 184, tokens.semantic.success),
                                            StatusSegment("Düşük", 38, tokens.semantic.warning),
                                            StatusSegment("Kritik", 18, tokens.semantic.critical),
                                            StatusSegment("Tükendi", 8, ZaikoPalette.Neutral500)
                                        ),
                                        centerValue = "248",
                                        centerLabel = "ürün"
                                    )
                                    HorizontalDivider(color = tokens.semantic.divider)
                                    ZaikoHorizontalBarChart(
                                        entries = listOf(
                                            ConsumptionBarEntry("Konnektör 12-Pin", 240, "adet"),
                                            ConsumptionBarEntry("M6 Civata Seti", 185, "kutu"),
                                            ConsumptionBarEntry("Kablo Bağı 200mm", 130, "paket")
                                        )
                                    )
                                }
                            }

                            // 9. Universal UI States & Interactive Dialog / BottomSheet Triggers
                            item(key = "states") {
                                Column(verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)) {
                                    ZaikoSectionHeader(
                                        title = "9. Evrensel Sayfa Durumları ve Modallar",
                                        subtitle = "İskelet yükleme, boş durum, anlaşılır hata durumu, diyalog ve alt sayfa"
                                    )
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                                    ) {
                                        ZaikoButton(
                                            text = "Onay Diyalogu",
                                            onClick = { showConfirmDialog = true },
                                            variant = ZaikoButtonVariant.SECONDARY,
                                            modifier = Modifier.weight(1f).testTag("open_confirm_dialog_btn")
                                        )
                                        ZaikoButton(
                                            text = "Filtre Alt Sayfası",
                                            onClick = { showFilterSheet = true },
                                            variant = ZaikoButtonVariant.PRIMARY,
                                            modifier = Modifier.weight(1f).testTag("open_filter_sheet_btn")
                                        )
                                    }
                                    ZaikoLoadingSkeletonCard()
                                    ZaikoEmptyState(
                                        title = "Henüz stok kaydı bulunmuyor.",
                                        description = "İlk ürününüzü tanımlayarak çevrimdışı stok takibini başlatabilirsiniz.",
                                        actionLabel = "İlk Ürünü Ekle",
                                        onActionClick = { notify("Ürün formu sonraki fazda etkinleşecek") }
                                    )
                                    ZaikoErrorState(
                                        title = "İşlem tamamlanamadı",
                                        message = "Stok miktarı değiştirilmedi. Lütfen verileri kontrol ederek tekrar deneyin.",
                                        retryLabel = "Tekrar Dene",
                                        onRetry = { notify("Yeniden deneme tetiklendi") }
                                    )
                                    Spacer(modifier = Modifier.height(tokens.spacing.space8))
                                }
                            }
                        }
                    }
                }
            }
        }

        if (showConfirmDialog) {
            ZaikoConfirmationDialog(
                title = "Stok düzeltmesini onaylıyor musunuz?",
                message = "Bu işlem geri alınamaz bir düzeltme hareketi oluşturur. Mevcut stok kaydı denetim iziyle güncellenecektir.",
                confirmLabel = "Onayla",
                dismissLabel = "Vazgeç",
                destructive = true,
                onConfirm = {
                    showConfirmDialog = false
                    notify("Örnek onay diyalogu doğrulandı")
                },
                onDismiss = { showConfirmDialog = false }
            )
        }

        if (showFilterSheet) {
            ZaikoModalBottomSheet(
                title = "Stok Filtreleri (Önizleme)",
                subtitle = "Alt sayfa düzeni, güvenli kenar boşlukları ve tek elle kullanım",
                onDismiss = { showFilterSheet = false }
            ) {
                Text(
                    text = "Stok Durumu",
                    style = MaterialTheme.typography.titleSmall
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ZaikoBadge("Tümü", ZaikoBadgeVariant.NEUTRAL)
                    ZaikoBadge("Normal", ZaikoBadgeVariant.SUCCESS)
                    ZaikoBadge("Düşük", ZaikoBadgeVariant.WARNING)
                    ZaikoBadge("Kritik", ZaikoBadgeVariant.CRITICAL)
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ZaikoButton(
                        text = "Sıfırla",
                        onClick = { showFilterSheet = false },
                        variant = ZaikoButtonVariant.OUTLINED,
                        modifier = Modifier.weight(1f)
                    )
                    ZaikoButton(
                        text = "Uygula",
                        onClick = {
                            showFilterSheet = false
                            notify("Filtre alt sayfası doğrulandı")
                        },
                        variant = ZaikoButtonVariant.PRIMARY,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

@Composable
private fun ColorSwatch(
    name: String,
    hex: String,
    color: Color,
    darkLabel: Boolean = false
) {
    val tokens = ZaikoThemeAccess.tokens
    Surface(
        shape = tokens.shapes.small,
        border = BorderStroke(1.dp, tokens.semantic.subtleBorder),
        color = color
    ) {
        Column(
            modifier = Modifier
                .widthIn(min = 96.dp)
                .padding(horizontal = 10.dp, vertical = 8.dp)
        ) {
            Text(
                text = name,
                style = MaterialTheme.typography.labelMedium,
                color = if (darkLabel) ZaikoPalette.PrimaryTextLight else ZaikoPalette.PureWhite
            )
            Text(
                text = hex,
                style = ZaikoNumericTypography.skuCode,
                color = (if (darkLabel) ZaikoPalette.PrimaryTextLight else ZaikoPalette.PureWhite).copy(alpha = 0.85f)
            )
        }
    }
}
