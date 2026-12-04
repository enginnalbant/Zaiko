package com.example.features.inventory.integration

import com.example.core.common.AppResult
import com.example.core.modules.ZaikoFeatureModule
import com.example.core.services.SearchService
import com.example.core.services.ServiceEngine
import com.example.core.services.ZaikoPermission
import com.example.features.inventory.api.InventoryQueryContract
import com.example.features.inventory.data.InventoryRepository

/**
 * Independent Inventory Feature Module registered in ModuleRegistry (Blueprint Section 3.4).
 * Consumes core services strictly through documented interfaces and exposes InventoryQueryContract.
 */
class InventoryModule(
    private val repository: InventoryRepository,
    private val searchService: SearchService
) : ZaikoFeatureModule {

    override val moduleId: String = MODULE_ID
    override val moduleName: String = "Inventory Management"
    override val moduleVersion: String = "1.0.0"
    override val apiVersion: String = "1"
    override val contractVersion: String = "1.0.0"

    override val requiredCapabilities: Set<String> = setOf("OFFLINE_SQLITE_STORAGE")

    override val declaredDependencies: Set<String> = setOf(
        ServiceEngine.SERVICE_DATABASE,
        ServiceEngine.SERVICE_CONFIGURATION,
        ServiceEngine.SERVICE_VALIDATION,
        ServiceEngine.SERVICE_SEARCH,
        ServiceEngine.SERVICE_PERMISSION,
        ServiceEngine.SERVICE_NOTIFICATION
    )

    override val capabilities: Set<String> = setOf(
        "inventory.read",
        "inventory.create",
        "inventory.update",
        "inventory.move",
        "inventory.search"
    )

    override val requiredPermissions: Set<ZaikoPermission> = setOf(
        ZaikoPermission.READ_INVENTORY_SUMMARY,
        ZaikoPermission.MUTATE_OPERATIONAL_DATA
    )

    val queryContract: InventoryQueryContract
        get() = repository

    override suspend fun initialize(): AppResult<Unit> {
        val seedResult = repository.ensureReferenceData()
        if (seedResult is AppResult.Failure) return seedResult
        searchService.registerProvider(repository.createSearchProvider())
        return AppResult.Success(Unit)
    }

    companion object {
        const val MODULE_ID = "inventory"
    }
}
