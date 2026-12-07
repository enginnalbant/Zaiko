package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.bootstrap.DependencyContainer
import com.example.bootstrap.ZaikoApplication
import com.example.core.ai.access.ScreenContext
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.buttons.ZaikoIconButton
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.cards.ZaikoKpiCard
import com.example.design.components.inputs.ZaikoToggleRow
import com.example.design.components.navigation.ZaikoBottomNavigationBar
import com.example.design.components.navigation.ZaikoNavigationRail
import com.example.design.components.navigation.ZaikoPrimaryDestination
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.icons.ZaikoIcons
import com.example.design.patterns.ZaikoEmptyState
import com.example.design.patterns.ZaikoOfflineStatusChip
import com.example.design.patterns.ZaikoSectionHeader
import com.example.design.showcase.DesignSystemGalleryScreen
import com.example.design.theme.ThemeController
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.theme.ZaikoThemeMode
import com.example.design.theme.ZaikoUiPreferences
import com.example.design.tokens.ZaikoWindowWidthClass
import com.example.features.ai.presentation.AiAssistantScreen
import com.example.features.ai.presentation.AiControlCenterScreen
import com.example.features.ai.presentation.AiModelAndPerformanceScreen
import com.example.features.ai.presentation.AiViewModel
import com.example.features.ai.presentation.DatabaseAndGraphControlScreen
import com.example.features.ai.presentation.KnowledgeCoverageScreen
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.presentation.InventorySheetState
import com.example.features.inventory.presentation.InventoryViewModel
import com.example.features.inventory.presentation.InventoryWorkspaceScreen
import com.example.ui.foundation.FoundationHostScreen
import com.example.ui.foundation.FoundationViewModel
import com.example.ui.theme.ZaikoTheme

private enum class FullScreenToolOverlay {
    NONE,
    DESIGN_SYSTEM_GALLERY,
    CORE_INFRASTRUCTURE_CONSOLE,
    AI_ASSISTANT,
    AI_CONTROL_CENTER,
    AI_KNOWLEDGE_COVERAGE,
    AI_MODEL_AND_PERFORMANCE,
    DATABASE_AND_GRAPH_CONTROL,
    MULTIPLATFORM_STUDIO,
    SYSTEMS_11_21_HUB,
    INVENTORY_EXPANSION_HUB
}

/**
 * Zaiko Main Activity hosting the adaptive Precision Commerce Navigation Shell:
 * Ana Sayfa • Stoklar (Live Inventory Stage 1) • Satın Alma (Staged) • Diğer (AI Control Center, Knowledge Coverage, Settings, Gallery & Core Console).
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        runCatching { window.colorMode = android.content.pm.ActivityInfo.COLOR_MODE_WIDE_COLOR_GAMUT }
        val container = (application as ZaikoApplication).container
        val themeController = ThemeController()

        setContent {
            ZaikoAppRoot(container = container, themeController = themeController)
        }
    }

    /** Section 21.2 & 21.6: Foreground-only physical KEYCODE_CAMERA shortcut when SmartIdentifierInput is focused. */
    override fun onKeyDown(keyCode: Int, event: android.view.KeyEvent?): Boolean {
        if (com.example.features.systems.presentation.ZaikoHardwareCameraKeyCoordinator.handleForegroundKeyDown(keyCode)) {
            return true
        }
        return super.onKeyDown(keyCode, event)
    }
}

@Composable
private fun ZaikoAppRoot(
    container: DependencyContainer,
    themeController: ThemeController
) {
    val uiPrefs by themeController.preferences.collectAsStateWithLifecycle()
    var activeDestination by rememberSaveable { mutableStateOf(ZaikoPrimaryDestination.STOKLAR) }
    var activeOverlay by rememberSaveable { mutableStateOf(FullScreenToolOverlay.NONE) }

    val inventoryViewModel: InventoryViewModel = viewModel(
        factory = InventoryViewModel.Factory(container)
    )
    val aiViewModel: AiViewModel = viewModel(
        factory = AiViewModel.Factory(container)
    )
    val inventoryState by inventoryViewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    // Publish live structured screen context to Zaiko Intelligence (never pixel scraping)
    androidx.compose.runtime.LaunchedEffect(
        activeDestination,
        inventoryState.selectedPartId,
        inventoryState.selectedProductDetail?.summary?.name,
        inventoryState.filter.searchQuery,
        inventoryState.products.size
    ) {
        val selectedSummary = inventoryState.selectedProductDetail?.summary
        val screenContext = when {
            activeDestination == ZaikoPrimaryDestination.STOKLAR && selectedSummary != null -> ScreenContext(
                screenId = "inventory_product_detail",
                moduleId = "inventory",
                screenTitleTr = "Ürün Detayı",
                selectedEntityType = "PRODUCT",
                selectedEntityId = selectedSummary.partId,
                selectedEntityLabel = "${selectedSummary.name} (${selectedSummary.sku})",
                visibleEntityIds = listOf(selectedSummary.partId)
            )
            activeDestination == ZaikoPrimaryDestination.STOKLAR -> ScreenContext(
                screenId = "inventory_overview",
                moduleId = "inventory",
                screenTitleTr = "Stok Yönetimi",
                activeSearchQuery = inventoryState.filter.searchQuery,
                activeFilterSummaryTr = if (inventoryState.filter.activeFilterCount > 0) {
                    "${inventoryState.filter.activeFilterCount} filtre etkin"
                } else {
                    "Tüm aktif ürünler"
                },
                visibleEntityIds = inventoryState.products.take(20).map { it.partId }
            )
            activeDestination == ZaikoPrimaryDestination.ANA_SAYFA -> ScreenContext(
                screenId = "home_dashboard",
                moduleId = "inventory",
                screenTitleTr = "Ana Sayfa Özeti",
                visibleEntityIds = inventoryState.products.take(10).map { it.partId }
            )
            activeDestination == ZaikoPrimaryDestination.SATIN_ALMA -> ScreenContext(
                screenId = "procurement_staged",
                moduleId = "procurement",
                screenTitleTr = "Satın Alma"
            )
            else -> ScreenContext(
                screenId = "more_tools",
                moduleId = "inventory",
                screenTitleTr = "Sistem Araçları"
            )
        }
        container.screenContextRegistry.update(screenContext)
    }

    ZaikoTheme(
        themeMode = uiPrefs.themeMode,
        colorGamutMode = uiPrefs.colorGamutMode,
        highContrast = uiPrefs.highContrast,
        fontTreePreset = uiPrefs.fontTreePreset,
        fontScaleOverride = uiPrefs.fontScaleOverride,
        reducedMotion = uiPrefs.reducedMotion,
        listDensity = uiPrefs.listDensity
    ) {
        when (activeOverlay) {
            FullScreenToolOverlay.AI_ASSISTANT -> {
                AiAssistantScreen(
                    viewModel = aiViewModel,
                    onBack = { activeOverlay = FullScreenToolOverlay.NONE },
                    onOpenControlCenter = { activeOverlay = FullScreenToolOverlay.AI_CONTROL_CENTER },
                    onOpenKnowledgeCoverage = { activeOverlay = FullScreenToolOverlay.AI_KNOWLEDGE_COVERAGE },
                    onSelectProduct = { partId ->
                        activeOverlay = FullScreenToolOverlay.NONE
                        activeDestination = ZaikoPrimaryDestination.STOKLAR
                        inventoryViewModel.openProductDetails(partId)
                    }
                )
            }

            FullScreenToolOverlay.AI_CONTROL_CENTER -> {
                AiControlCenterScreen(
                    viewModel = aiViewModel,
                    onBack = { activeOverlay = FullScreenToolOverlay.NONE }
                )
            }

            FullScreenToolOverlay.AI_KNOWLEDGE_COVERAGE -> {
                KnowledgeCoverageScreen(
                    viewModel = aiViewModel,
                    onBack = { activeOverlay = FullScreenToolOverlay.NONE }
                )
            }

            FullScreenToolOverlay.AI_MODEL_AND_PERFORMANCE -> {
                AiModelAndPerformanceScreen(
                    viewModel = aiViewModel,
                    onBack = { activeOverlay = FullScreenToolOverlay.NONE }
                )
            }

            FullScreenToolOverlay.DATABASE_AND_GRAPH_CONTROL -> {
                DatabaseAndGraphControlScreen(
                    viewModel = aiViewModel,
                    onBack = { activeOverlay = FullScreenToolOverlay.NONE }
                )
            }

            FullScreenToolOverlay.DESIGN_SYSTEM_GALLERY -> {
                DesignSystemGalleryScreen(
                    preferences = uiPrefs,
                    onThemeModeChange = themeController::setThemeMode,
                    onReducedMotionChange = themeController::setReducedMotion,
                    onDensityChange = themeController::setListDensity,
                    onFontScaleChange = themeController::setFontScaleOverride,
                    onOpenCoreConsole = { activeOverlay = FullScreenToolOverlay.CORE_INFRASTRUCTURE_CONSOLE }
                )
                Box(modifier = Modifier.fillMaxSize()) {
                    ZaikoButton(
                        text = "Stoklara Dön",
                        onClick = { activeOverlay = FullScreenToolOverlay.NONE },
                        variant = ZaikoButtonVariant.SECONDARY,
                        size = ZaikoButtonSize.SMALL,
                        leadingIcon = ZaikoIcons.Back,
                        modifier = Modifier
                            .align(Alignment.BottomStart)
                            .safeDrawingPadding()
                            .padding(16.dp)
                    )
                }
            }

            FullScreenToolOverlay.MULTIPLATFORM_STUDIO -> {
                com.example.features.sync.presentation.MultiPlatformStudioScreen(
                    container = container,
                    themeController = themeController,
                    onBack = { activeOverlay = FullScreenToolOverlay.NONE }
                )
            }

            FullScreenToolOverlay.SYSTEMS_11_21_HUB -> {
                com.example.features.systems.presentation.Systems11To21HubScreen(
                    onBack = { activeOverlay = FullScreenToolOverlay.NONE }
                )
            }

            FullScreenToolOverlay.INVENTORY_EXPANSION_HUB -> {
                com.example.features.inventory.presentation.InventoryExpansionHubScreen(
                    existingCatalog = inventoryState.products.map { item ->
                        com.example.core.inventory.ExistingCatalogSummary(
                            partId = item.partId,
                            sku = item.sku,
                            name = item.name,
                            primaryBarcode = item.primaryBarcode
                        )
                    },
                    onBack = { activeOverlay = FullScreenToolOverlay.NONE }
                )
            }

            FullScreenToolOverlay.CORE_INFRASTRUCTURE_CONSOLE -> {
                val foundationViewModel: FoundationViewModel = viewModel(
                    factory = FoundationViewModel.Factory(container)
                )
                Box(modifier = Modifier.fillMaxSize()) {
                    FoundationHostScreen(viewModel = foundationViewModel)
                    ZaikoButton(
                        text = "Uygulamaya Dön",
                        onClick = { activeOverlay = FullScreenToolOverlay.NONE },
                        variant = ZaikoButtonVariant.PRIMARY,
                        size = ZaikoButtonSize.SMALL,
                        leadingIcon = ZaikoIcons.Back,
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .safeDrawingPadding()
                            .padding(16.dp)
                    )
                }
            }

            FullScreenToolOverlay.NONE -> {
                val tokens = ZaikoThemeAccess.tokens
                val criticalBadge = (inventoryState.kpis?.criticalStockCount ?: 0) +
                    (inventoryState.kpis?.outOfStockCount ?: 0)

                BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                    val useRail = tokens.adaptive.widthClassFor(maxWidth) == ZaikoWindowWidthClass.EXPANDED

                    Row(modifier = Modifier.fillMaxSize()) {
                        if (useRail) {
                            ZaikoNavigationRail(
                                selected = activeDestination,
                                onSelect = { activeDestination = it },
                                modifier = Modifier.fillMaxHeight()
                            )
                        }

                        Scaffold(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight(),
                            containerColor = MaterialTheme.colorScheme.background,
                            contentWindowInsets = WindowInsets.safeDrawing,
                            snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
                            bottomBar = {
                                if (!useRail && inventoryState.selectedPartId == null) {
                                    ZaikoBottomNavigationBar(
                                        selected = activeDestination,
                                        onSelect = { activeDestination = it },
                                        badgeCounts = if (criticalBadge > 0) {
                                            mapOf(ZaikoPrimaryDestination.STOKLAR to criticalBadge)
                                        } else emptyMap()
                                    )
                                }
                            }
                        ) { innerPadding ->
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(innerPadding)
                            ) {
                                when (activeDestination) {
                                    ZaikoPrimaryDestination.ANA_SAYFA -> {
                                        HomeSummaryPlaceholderScreen(
                                            totalProducts = inventoryState.kpis?.totalActiveProducts ?: 0,
                                            totalPhysicalMilli = inventoryState.kpis?.totalPhysicalMilli ?: 0L,
                                            criticalCount = criticalBadge,
                                            onOpenInventory = { activeDestination = ZaikoPrimaryDestination.STOKLAR },
                                            onOpenCritical = {
                                                inventoryViewModel.applyCriticalKpiFilter()
                                                activeDestination = ZaikoPrimaryDestination.STOKLAR
                                            },
                                            onQuickAddProduct = {
                                                activeDestination = ZaikoPrimaryDestination.STOKLAR
                                                inventoryViewModel.openSheet(InventorySheetState.AddProductSheet)
                                            },
                                            onOpenAiAssistant = { activeOverlay = FullScreenToolOverlay.AI_ASSISTANT }
                                        )
                                    }

                                    ZaikoPrimaryDestination.STOKLAR -> {
                                        InventoryWorkspaceScreen(
                                            viewModel = inventoryViewModel,
                                            snackbarHostState = snackbarHostState,
                                            listDensity = uiPrefs.listDensity,
                                            onToggleDensity = {
                                                val next = if (uiPrefs.listDensity == ZaikoListDensity.COMFORTABLE) {
                                                    ZaikoListDensity.COMPACT
                                                } else {
                                                    ZaikoListDensity.COMFORTABLE
                                                }
                                                themeController.setListDensity(next)
                                            },
                                            onOpenAiAssistant = { activeOverlay = FullScreenToolOverlay.AI_ASSISTANT }
                                        )
                                    }

                                    ZaikoPrimaryDestination.SATIN_ALMA -> {
                                        ProcurementStagedScreen(
                                            onBackToInventory = { activeDestination = ZaikoPrimaryDestination.STOKLAR }
                                        )
                                    }

                                    ZaikoPrimaryDestination.DIGER -> {
                                        MoreMenuScreen(
                                            preferences = uiPrefs,
                                            onThemeModeChange = themeController::setThemeMode,
                                            onDensityChange = themeController::setListDensity,
                                            onReducedMotionChange = themeController::setReducedMotion,
                                            onVerifyLedger = inventoryViewModel::verifyLedgerIntegrity,
                                            onOpenAiAssistant = { activeOverlay = FullScreenToolOverlay.AI_ASSISTANT },
                                            onOpenAiControlCenter = { activeOverlay = FullScreenToolOverlay.AI_CONTROL_CENTER },
                                            onOpenKnowledgeCoverage = { activeOverlay = FullScreenToolOverlay.AI_KNOWLEDGE_COVERAGE },
                                            onOpenModelAndPerformance = { activeOverlay = FullScreenToolOverlay.AI_MODEL_AND_PERFORMANCE },
                                            onOpenDatabaseAndGraphControl = { activeOverlay = FullScreenToolOverlay.DATABASE_AND_GRAPH_CONTROL },
                                            onOpenDesignGallery = { activeOverlay = FullScreenToolOverlay.DESIGN_SYSTEM_GALLERY },
                                            onOpenMultiPlatformStudio = { activeOverlay = FullScreenToolOverlay.MULTIPLATFORM_STUDIO },
                                            onOpenSystems11To21Hub = { activeOverlay = FullScreenToolOverlay.SYSTEMS_11_21_HUB },
                                            onOpenInventoryExpansionHub = { activeOverlay = FullScreenToolOverlay.INVENTORY_EXPANSION_HUB },
                                            onOpenCoreConsole = { activeOverlay = FullScreenToolOverlay.CORE_INFRASTRUCTURE_CONSOLE }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HomeSummaryPlaceholderScreen(
    totalProducts: Int,
    totalPhysicalMilli: Long,
    criticalCount: Int,
    onOpenInventory: () -> Unit,
    onOpenCritical: () -> Unit,
    onQuickAddProduct: () -> Unit,
    onOpenAiAssistant: () -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    Column(modifier = Modifier.fillMaxSize()) {
        ZaikoTopAppBar(
            title = "Zaiko",
            subtitle = "Operasyon Özeti • Çevrimdışı Hazır",
            showBrandMark = true,
            actions = {
                ZaikoIconButton(
                    icon = ZaikoIcons.Ai,
                    contentDescriptionText = "Zaiko AI Asistanı aç",
                    onClick = onOpenAiAssistant,
                    tint = tokens.semantic.brandPrimary
                )
            }
        )
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = tokens.adaptive.maxSingleColumnContentWidth),
                contentPadding = PaddingValues(tokens.spacing.screenHorizontal),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space4)
            ) {
                item {
                    ZaikoOfflineStatusChip()
                }
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
                    ) {
                        ZaikoKpiCard(
                            label = "Toplam Stok",
                            value = FixedQuantity.formatTurkish(totalPhysicalMilli),
                            supportingText = "$totalProducts aktif ürün",
                            icon = ZaikoIcons.Inventory,
                            onClick = onOpenInventory,
                            modifier = Modifier.weight(1f)
                        )
                        ZaikoKpiCard(
                            label = "Kritik Stok",
                            value = criticalCount.toString(),
                            icon = ZaikoIcons.Warning,
                            statusText = if (criticalCount > 0) "İncele" else "Normal",
                            statusVariant = if (criticalCount > 0) ZaikoBadgeVariant.CRITICAL else ZaikoBadgeVariant.SUCCESS,
                            onClick = onOpenCritical,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                item {
                    ZaikoCard(elevated = true) {
                        ZaikoSectionHeader(
                            title = "Stok Yönetimi Çalışma Alanı",
                            subtitle = "Canlı Room veritabanı, hareket defteri ve ürün detayları etkin"
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                        ) {
                            ZaikoButton(
                                text = "Stokları Aç",
                                onClick = onOpenInventory,
                                variant = ZaikoButtonVariant.PRIMARY,
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoButton(
                                text = "Ürün Ekle",
                                onClick = onQuickAddProduct,
                                variant = ZaikoButtonVariant.SECONDARY,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
                item {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Zaiko Intelligence",
                            subtitle = "Çevrimdışı Türkçe operasyonel asistan, bilgi grafı ve onaylı işlem taslakları"
                        )
                        ZaikoButton(
                            text = "Zaiko AI Asistanını Aç",
                            onClick = onOpenAiAssistant,
                            variant = ZaikoButtonVariant.SECONDARY,
                            leadingIcon = ZaikoIcons.Ai,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ProcurementStagedScreen(
    onBackToInventory: () -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    Column(modifier = Modifier.fillMaxSize()) {
        ZaikoTopAppBar(
            title = "Satın Alma",
            subtitle = "Sonraki Faz İçin Hazırlandı"
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(tokens.spacing.screenHorizontal),
            contentAlignment = Alignment.Center
        ) {
            ZaikoEmptyState(
                title = "Satın alma modülü planlanan aşamada etkinleşecek.",
                description = "Tedarikçi ve ürün ilişkileri veritabanı şemasında hazırlandı. Şu anda stok yönetimi ve hareket takibini kullanabilirsiniz.",
                actionLabel = "Stoklara Git",
                onActionClick = onBackToInventory,
                icon = ZaikoIcons.Procurement
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MoreMenuScreen(
    preferences: ZaikoUiPreferences,
    onThemeModeChange: (ZaikoThemeMode) -> Unit,
    onDensityChange: (ZaikoListDensity) -> Unit,
    onReducedMotionChange: (Boolean) -> Unit,
    onVerifyLedger: () -> Unit,
    onOpenAiAssistant: () -> Unit,
    onOpenAiControlCenter: () -> Unit,
    onOpenKnowledgeCoverage: () -> Unit,
    onOpenModelAndPerformance: () -> Unit,
    onOpenDatabaseAndGraphControl: () -> Unit,
    onOpenDesignGallery: () -> Unit,
    onOpenMultiPlatformStudio: () -> Unit,
    onOpenSystems11To21Hub: () -> Unit,
    onOpenInventoryExpansionHub: () -> Unit,
    onOpenCoreConsole: () -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    Column(modifier = Modifier.fillMaxSize()) {
        ZaikoTopAppBar(
            title = "Diğer ve Sistem Araçları",
            subtitle = "Zaiko AI Yönetimi, görünüm tercihleri ve çekirdek konsolu"
        )
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = tokens.adaptive.maxSingleColumnContentWidth),
                contentPadding = PaddingValues(tokens.spacing.screenHorizontal),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space4)
            ) {
                item {
                    ZaikoCard(elevated = true) {
                        ZaikoSectionHeader(
                            title = "Zaiko AI Yönetimi ve Bilgi Altyapısı",
                            subtitle = "Asistan, yetki/kill switch, model yaşam döngüsü, bilgi grafı ve SHA-256 denetim defteri"
                        )
                        ZaikoButton(
                            text = "Zaiko AI Asistanını Aç",
                            onClick = onOpenAiAssistant,
                            variant = ZaikoButtonVariant.PRIMARY,
                            leadingIcon = ZaikoIcons.Ai,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "AI Kontrol Merkezi (Yetki ve Denetim)",
                            onClick = onOpenAiControlCenter,
                            variant = ZaikoButtonVariant.SECONDARY,
                            leadingIcon = ZaikoIcons.Settings,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "AI Bilgi Kapsamı ve Graf Sağlığı",
                            onClick = onOpenKnowledgeCoverage,
                            variant = ZaikoButtonVariant.OUTLINED,
                            leadingIcon = ZaikoIcons.Analytics,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "AI Model, Performans ve Yedekleme",
                            onClick = onOpenModelAndPerformance,
                            variant = ZaikoButtonVariant.OUTLINED,
                            leadingIcon = ZaikoIcons.Tune,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "Veritabanı, Çift Graf ve Varlık Merkezi",
                            onClick = onOpenDatabaseAndGraphControl,
                            variant = ZaikoButtonVariant.OUTLINED,
                            leadingIcon = ZaikoIcons.Inventory,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                item {
                    ZaikoCard {
                        ZaikoSectionHeader(title = "Görünüm ve Erişilebilirlik")
                        Text("Tema Modu", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = preferences.themeMode == ZaikoThemeMode.LIGHT,
                                onClick = { onThemeModeChange(ZaikoThemeMode.LIGHT) },
                                label = { Text("Açık") }
                            )
                            FilterChip(
                                selected = preferences.themeMode == ZaikoThemeMode.DARK,
                                onClick = { onThemeModeChange(ZaikoThemeMode.DARK) },
                                label = { Text("Koyu") }
                            )
                            FilterChip(
                                selected = preferences.themeMode == ZaikoThemeMode.FOLLOW_SYSTEM,
                                onClick = { onThemeModeChange(ZaikoThemeMode.FOLLOW_SYSTEM) },
                                label = { Text("Sistem") }
                            )
                        }
                        Text("Stok Listesi Yoğunluğu", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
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
                        }
                        ZaikoToggleRow(
                            title = "Azaltılmış Hareket",
                            subtitle = "Dekoratif animasyonları devre dışı bırakır",
                            checked = preferences.reducedMotion,
                            onCheckedChange = onReducedMotionChange
                        )
                    }
                }

                item {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Altyapı ve Doğrulama Araçları",
                            subtitle = "Stok defteri bütünlüğü, Çekirdek Konsolu ve Tasarım Galerisi"
                        )
                        ZaikoButton(
                            text = "Stok Defteri Bütünlüğünü Doğrula",
                            onClick = onVerifyLedger,
                            variant = ZaikoButtonVariant.SECONDARY,
                            leadingIcon = ZaikoIcons.Success,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "Tasarım Sistemi Galerisini Aç",
                            onClick = onOpenDesignGallery,
                            variant = ZaikoButtonVariant.OUTLINED,
                            leadingIcon = ZaikoIcons.Dashboard,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "Sistemler 11–21 Merkezi (Finans, Cari, Takvim, Barkod)",
                            onClick = onOpenSystems11To21Hub,
                            variant = ZaikoButtonVariant.PRIMARY,
                            leadingIcon = ZaikoIcons.Barcode,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "Gelişmiş Stok, Toplu Excel & Belge OCR Merkezi",
                            onClick = onOpenInventoryExpansionHub,
                            variant = ZaikoButtonVariant.PRIMARY,
                            leadingIcon = ZaikoIcons.Inventory,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "Çoklu Platform, DCI-P3, OLED & FPS Stüdyosu",
                            onClick = onOpenMultiPlatformStudio,
                            variant = ZaikoButtonVariant.OUTLINED,
                            leadingIcon = ZaikoIcons.Refresh,
                            modifier = Modifier.fillMaxWidth()
                        )
                        ZaikoButton(
                            text = "Çekirdek Altyapı Konsolunu Aç",
                            onClick = onOpenCoreConsole,
                            variant = ZaikoButtonVariant.OUTLINED,
                            leadingIcon = ZaikoIcons.Tune,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }
}
