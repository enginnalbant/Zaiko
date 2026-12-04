package com.example.features.inventory.domain

import com.example.core.services.PermissionService
import com.example.core.services.ZaikoActorRole
import com.example.core.services.ZaikoPermission
import com.example.features.inventory.api.QuickActionAvailability
import com.example.features.inventory.api.QuickActionDefinition
import com.example.features.inventory.api.QuickActionPriority
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Centralized Stock Quick Action Registry (Blueprint Section 5).
 * Provides stable primary shortcuts, configurable secondary shortcuts, permission filtering,
 * and product-contextual actions without unpredictable UI jumping.
 */
class QuickActionRegistry(
    private val permissionService: PermissionService? = null
) {
    private val _actions = MutableStateFlow(defaultCatalog())
    val actions: StateFlow<List<QuickActionDefinition>> = _actions.asStateFlow()

    fun primaryActions(role: ZaikoActorRole = ZaikoActorRole.USER_OPERATOR): List<QuickActionDefinition> =
        authorized(role).filter { it.priority == QuickActionPriority.PRIMARY }

    fun secondaryActions(role: ZaikoActorRole = ZaikoActorRole.USER_OPERATOR): List<QuickActionDefinition> =
        authorized(role).filter { it.priority == QuickActionPriority.SECONDARY }

    fun productContextActions(role: ZaikoActorRole = ZaikoActorRole.USER_OPERATOR): List<QuickActionDefinition> =
        authorized(role).filter { it.requiresProductContext }

    fun setPinned(actionId: String, pinned: Boolean) {
        _actions.value = _actions.value.map { action ->
            if (action.actionId == actionId) action.copy(pinned = pinned) else action
        }
    }

    private fun authorized(role: ZaikoActorRole): List<QuickActionDefinition> {
        val perms = permissionService ?: return _actions.value
        return _actions.value.filter { perms.isAuthorized(role, it.requiredPermission) }
    }

    companion object {
        const val ACTION_STOCK_IN = "inventory.quick.stock_in"
        const val ACTION_STOCK_OUT = "inventory.quick.stock_out"
        const val ACTION_ADD_PRODUCT = "inventory.quick.add_product"
        const val ACTION_SCAN_BARCODE = "inventory.quick.scan_barcode"
        const val ACTION_TRANSFER = "inventory.quick.transfer"
        const val ACTION_ADJUSTMENT = "inventory.quick.adjustment"
        const val ACTION_BULK_IMPORT = "inventory.quick.bulk_import"
        const val ACTION_STOCKTAKE = "inventory.quick.stocktake"
        const val ACTION_PURCHASE_SUGGEST = "inventory.quick.purchase_suggest"
        const val ACTION_BARCODE_CENTER = "inventory.quick.barcode_center"
        const val ACTION_ANALYTICS = "inventory.quick.analytics"
        const val ACTION_REPORTS = "inventory.quick.reports"

        fun defaultCatalog(): List<QuickActionDefinition> = listOf(
            // Primary shortcuts (Section 5.2)
            QuickActionDefinition(
                actionId = ACTION_STOCK_IN,
                displayNameTr = "Stok Girişi",
                descriptionTr = "Yeni gelen stoğu lokasyona işle",
                destinationRoute = "inv_stock_in",
                priority = QuickActionPriority.PRIMARY,
                requiredPermission = ZaikoPermission.MUTATE_OPERATIONAL_DATA,
                requiresProductContext = true,
                availability = QuickActionAvailability.AVAILABLE_NOW
            ),
            QuickActionDefinition(
                actionId = ACTION_STOCK_OUT,
                displayNameTr = "Stok Çıkışı",
                descriptionTr = "Kullanılabilir stoktan kontrollü çıkış yap",
                destinationRoute = "inv_stock_out",
                priority = QuickActionPriority.PRIMARY,
                requiredPermission = ZaikoPermission.MUTATE_OPERATIONAL_DATA,
                requiresProductContext = true,
                availability = QuickActionAvailability.AVAILABLE_NOW
            ),
            QuickActionDefinition(
                actionId = ACTION_ADD_PRODUCT,
                displayNameTr = "Ürün Ekle",
                descriptionTr = "Yeni ürün kartı ve açılış stoğu oluştur",
                destinationRoute = "inv_add_product",
                priority = QuickActionPriority.PRIMARY,
                requiredPermission = ZaikoPermission.MUTATE_OPERATIONAL_DATA,
                requiresProductContext = false,
                availability = QuickActionAvailability.AVAILABLE_NOW
            ),
            QuickActionDefinition(
                actionId = ACTION_SCAN_BARCODE,
                displayNameTr = "Barkod Tara",
                descriptionTr = "Kamera ile barkod veya QR kod oku",
                destinationRoute = "inv_scanner",
                priority = QuickActionPriority.PRIMARY,
                requiredPermission = ZaikoPermission.READ_INVENTORY_SUMMARY,
                requiresProductContext = false,
                availability = QuickActionAvailability.STAGED_NEXT_MILESTONE
            ),
            // Secondary shortcuts
            QuickActionDefinition(
                actionId = ACTION_TRANSFER,
                displayNameTr = "Stok Transfer",
                descriptionTr = "Lokasyonlar arası atomik transfer",
                destinationRoute = "inv_transfer",
                priority = QuickActionPriority.SECONDARY,
                requiredPermission = ZaikoPermission.MUTATE_OPERATIONAL_DATA,
                requiresProductContext = true,
                availability = QuickActionAvailability.AVAILABLE_NOW
            ),
            QuickActionDefinition(
                actionId = ACTION_ADJUSTMENT,
                displayNameTr = "Stok Düzeltme",
                descriptionTr = "Gerekçeli sayım düzeltme hareketi",
                destinationRoute = "inv_adjustment",
                priority = QuickActionPriority.SECONDARY,
                requiredPermission = ZaikoPermission.MUTATE_OPERATIONAL_DATA,
                requiresProductContext = true,
                availability = QuickActionAvailability.AVAILABLE_NOW
            ),
            QuickActionDefinition(
                actionId = ACTION_BULK_IMPORT,
                displayNameTr = "Toplu Ekle",
                descriptionTr = "Excel / CSV şablonu ile toplu içe aktarma",
                destinationRoute = "inv_bulk_import",
                priority = QuickActionPriority.SECONDARY,
                requiredPermission = ZaikoPermission.MUTATE_OPERATIONAL_DATA,
                requiresProductContext = false,
                availability = QuickActionAvailability.STAGED_NEXT_MILESTONE
            ),
            QuickActionDefinition(
                actionId = ACTION_STOCKTAKE,
                displayNameTr = "Stok Sayımı",
                descriptionTr = "Fiziksel depo sayım farkı oturumu",
                destinationRoute = "inv_stocktake",
                priority = QuickActionPriority.SECONDARY,
                requiredPermission = ZaikoPermission.MUTATE_OPERATIONAL_DATA,
                requiresProductContext = true,
                availability = QuickActionAvailability.STAGED_NEXT_MILESTONE
            ),
            QuickActionDefinition(
                actionId = ACTION_PURCHASE_SUGGEST,
                displayNameTr = "Sipariş Öner",
                descriptionTr = "Yenileme ihtiyacını hesapla ve taslak oluştur",
                destinationRoute = "inv_purchase_suggest",
                priority = QuickActionPriority.SECONDARY,
                requiredPermission = ZaikoPermission.CREATE_DRAFT_ACTION,
                requiresProductContext = true,
                availability = QuickActionAvailability.STAGED_NEXT_MILESTONE
            ),
            QuickActionDefinition(
                actionId = ACTION_BARCODE_CENTER,
                displayNameTr = "Barkod Oluştur",
                descriptionTr = "Code 128 / QR etiket merkezi",
                destinationRoute = "inv_barcode_center",
                priority = QuickActionPriority.SECONDARY,
                requiredPermission = ZaikoPermission.READ_INVENTORY_SUMMARY,
                requiresProductContext = true,
                availability = QuickActionAvailability.STAGED_NEXT_MILESTONE
            ),
            QuickActionDefinition(
                actionId = ACTION_ANALYTICS,
                displayNameTr = "Stok Analizi",
                descriptionTr = "Tüketim ve stok risk analizleri",
                destinationRoute = "inv_analytics",
                priority = QuickActionPriority.SECONDARY,
                requiredPermission = ZaikoPermission.READ_INVENTORY_SUMMARY,
                requiresProductContext = false,
                availability = QuickActionAvailability.STAGED_NEXT_MILESTONE
            ),
            QuickActionDefinition(
                actionId = ACTION_REPORTS,
                displayNameTr = "Raporlar",
                descriptionTr = "Şablonlu stok raporları ve dışa aktarım",
                destinationRoute = "inv_reports",
                priority = QuickActionPriority.SECONDARY,
                requiredPermission = ZaikoPermission.READ_INVENTORY_SUMMARY,
                requiresProductContext = false,
                availability = QuickActionAvailability.STAGED_NEXT_MILESTONE
            )
        )
    }
}
