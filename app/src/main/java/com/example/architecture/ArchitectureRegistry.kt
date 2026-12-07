package com.example.architecture

import com.example.core.common.ServiceRegistry
import com.example.core.common.VersionManager
import com.example.core.configuration.ConfigDomain
import com.example.core.configuration.ConfigurationManager
import com.example.core.contracts.ModuleContract
import com.example.core.database.MigrationRegistry
import com.example.core.database.ZaikoFoundationDatabase
import com.example.core.modules.ModuleRegistry
import com.example.core.security.SecurityEngine
import com.example.core.services.ServiceEngine
import com.example.localization.TurkishLocalization

data class DependencyRule(
    val sourceLayer: String,
    val targetLayer: String,
    val allowed: Boolean,
    val ruleCode: String
)

data class ArchitectureManifest(
    val appName: String,
    val architectureVersion: String,
    val phaseCode: String,
    val coreServices: List<String>,
    val infrastructureEngines: List<String>,
    val allowedDatabaseTables: Set<String>,
    val databaseSchemaVersion: Int,
    val designSystemMode: String,
    val primaryLocale: String,
    val reservedFutureFeatureSlots: List<String>,
    val registeredBusinessModules: List<ModuleContract>,
    val dependencyRules: List<DependencyRule>
)

data class ArchitectureCheckItem(
    val checkId: String,
    val passed: Boolean,
    val detailCode: String
)

data class ArchitectureValidationReport(
    val validatedAtMs: Long,
    val allPassed: Boolean,
    val checks: List<ArchitectureCheckItem>,
    val manifest: ArchitectureManifest
)

/**
 * Declares permitted and prohibited inter-layer and core-engine interaction rules
 * from Blueprint Section 2.3 and Clean Architecture boundaries.
 */
object DependencyRegistry {
    val rules: List<DependencyRule> = listOf(
        DependencyRule("UI", "DATABASE", allowed = false, ruleCode = "UI_TO_DB_PROHIBITED"),
        DependencyRule("UI", "VIEWMODEL", allowed = true, ruleCode = "UI_TO_VIEWMODEL_ALLOWED"),
        DependencyRule("VIEWMODEL", "USECASE", allowed = true, ruleCode = "VIEWMODEL_TO_USECASE_ALLOWED"),
        DependencyRule("USECASE", "REPOSITORY", allowed = true, ruleCode = "USECASE_TO_REPOSITORY_ALLOWED"),
        DependencyRule("REPOSITORY", "DATABASE", allowed = true, ruleCode = "REPOSITORY_TO_DB_ALLOWED"),
        DependencyRule("CORE_ENGINE", "FEATURE_MODULE", allowed = false, ruleCode = "CORE_TO_FEATURE_PROHIBITED"),
        DependencyRule("MODULE", "SERVICE_ENGINE", allowed = true, ruleCode = "SHARED_SERVICES_REQUIRED"),
        DependencyRule("MODULE", "CONFIG_MANAGER", allowed = true, ruleCode = "CENTRALIZED_CONFIG_REQUIRED"),
        DependencyRule("MODULE", "OTHER_MODULE_DIRECT", allowed = false, ruleCode = "CONTRACT_ONLY_CROSS_MODULE"),
        DependencyRule("AI_SUPERVISOR", "DIAGNOSTICS_READ_ONLY", allowed = true, ruleCode = "AI_READ_ONLY_DIAGNOSTICS"),
        DependencyRule("AI_SUPERVISOR", "CRITICAL_DATA_WRITE", allowed = false, ruleCode = "AI_DIRECT_WRITE_PROHIBITED"),
        DependencyRule("AI_SUPERVISOR", "BUSINESS_AI_PERMISSIONS_MUTATION", allowed = false, ruleCode = "DUAL_AI_AUTHORITY_SEPARATION"),
        DependencyRule("AI_OPERATIONAL", "AI_GATEWAY", allowed = true, ruleCode = "AI_GATEWAY_CONTROLLED_ACCESS"),
        DependencyRule("AI_OPERATIONAL", "RAW_SQL_EXECUTION", allowed = false, ruleCode = "AI_RAW_SQL_PROHIBITED"),
        DependencyRule("AI_OPERATIONAL", "AUDIT_MUTATION", allowed = false, ruleCode = "AI_AUDIT_APPEND_ONLY"),
        DependencyRule("AI_OPERATIONAL", "AUTOMATIC_TOOL_CALLING", allowed = false, ruleCode = "MANUAL_TOOL_EXECUTION_REQUIRED"),
        DependencyRule("AI_DATABASE", "APP_DATABASE_RAW_ACCESS", allowed = false, ruleCode = "DUAL_DB_ISOLATION_ENFORCED"),
        DependencyRule("APP_GRAPH", "AI_CONFIDENCE_MUTATION", allowed = false, ruleCode = "APP_GRAPH_VERIFIED_FACTS_ONLY"),
        DependencyRule("SQLITE_STORAGE", "LARGE_BINARY_BLOB", allowed = false, ruleCode = "NO_LARGE_SQLITE_BLOBS")
    )

    fun isEdgePermitted(sourceLayer: String, targetLayer: String): Boolean {
        val rule = rules.firstOrNull {
            it.sourceLayer.equals(sourceLayer, ignoreCase = true) &&
                it.targetLayer.equals(targetLayer, ignoreCase = true)
        }
        return rule?.allowed ?: false
    }
}

/**
 * Runtime Architecture Manifest builder & Clean Architecture boundary validator.
 */
class ArchitectureValidator(
    private val serviceRegistry: ServiceRegistry,
    private val versionManager: VersionManager,
    private val migrationRegistry: MigrationRegistry,
    private val securityEngine: SecurityEngine,
    private val configurationManager: ConfigurationManager,
    private val serviceEngine: ServiceEngine? = null,
    private val moduleRegistry: ModuleRegistry? = null
) {
    fun buildManifest(): ArchitectureManifest = ArchitectureManifest(
        appName = "Zaiko",
        architectureVersion = versionManager.versions.architectureVersion,
        phaseCode = CURRENT_PHASE_CODE,
        coreServices = serviceRegistry.registeredIds.value.sorted(),
        infrastructureEngines = listOf(
            "ApplicationCoreController",
            "AdaptiveResourceEngine",
            "ServiceManagementEngine",
            "ModuleRegistryEngine",
            "ConfigurationEngine",
            "EventOutboxEngine",
            "PerformanceDiagnosticsEngine",
            "LifecycleEngine",
            "SecurityKeystoreEngine",
            "BackgroundTaskWorkManagerEngine",
            "RoomDatabaseEngine",
            "DualDatabaseConnectionManager",
            "ApplicationGraphEngine",
            "AssetStorageEngine",
            "ScreenWorkflowRegistry",
            "PortableBackupEngine",
            "DualAiRuntimeContracts",
            "AiKnowledgeDatabaseEngine",
            "AiGovernanceAndAuditEngine",
            "ZaikoOperationalAiOrchestrator",
            "MultiPlatformSyncEngine",
            "IntelligentAdaptiveLayoutEngine",
            "DisplayP3AndOledThemeEngine",
            "HighFpsAndChoreographyEngine",
            "Systems11To21SharedEngines",
            "SmartBarcodeAndHardwareKeyEngine",
            "InventoryExpansionEngines"
        ),
        allowedDatabaseTables = ZaikoFoundationDatabase.ALLOWED_ALL_REGISTERED_TABLES,
        databaseSchemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
        designSystemMode = "PRECISION_COMMERCE_M3_NO_LIQUID_GLASS",
        primaryLocale = TurkishLocalization.primaryLocale.toLanguageTag(),
        reservedFutureFeatureSlots = listOf(
            "RESERVED_DASHBOARD_MODULE",
            "RESERVED_PROCUREMENT_MODULE",
            "RESERVED_SUPPLIER_MODULE",
            "RESERVED_ANALYTICS_MODULE",
            "RESERVED_REPORTING_MODULE"
        ),
        registeredBusinessModules = moduleRegistry?.registeredContracts().orEmpty(),
        dependencyRules = DependencyRegistry.rules
    )

    fun validate(): ArchitectureValidationReport {
        val manifest = buildManifest()
        val security = securityEngine.auditStatus()
        val migrationValidation = migrationRegistry.validateContinuity(ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION)
        val requiredServicesRegistered = serviceEngine == null ||
            ServiceEngine.REQUIRED_CORE_SERVICES.all { serviceEngine.isRegistered(it) }
        val allTenConfigDomainsCovered = configurationManager.coveredDomains().containsAll(ConfigDomain.entries)
        val moduleDepsValid = manifest.registeredBusinessModules.all { module ->
            module.moduleId.isNotBlank() &&
                module.declaredDependencies.all { dep ->
                    !dep.startsWith("core.service.") || serviceEngine == null || serviceEngine.isRegistered(dep)
                }
        }

        val checks = listOf(
            ArchitectureCheckItem(
                checkId = "CHECK_REGISTERED_SCHEMA_TABLES",
                passed = manifest.allowedDatabaseTables.containsAll(ZaikoFoundationDatabase.ALLOWED_CORE_TABLES) &&
                    manifest.allowedDatabaseTables.containsAll(ZaikoFoundationDatabase.ALLOWED_INVENTORY_TABLES),
                detailCode = "TABLES_${manifest.allowedDatabaseTables.size}_VALIDATED"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_MODULE_REGISTRY_CONTRACTS",
                passed = moduleDepsValid,
                detailCode = "MODULES_${manifest.registeredBusinessModules.size}_RESERVED_${manifest.reservedFutureFeatureSlots.size}"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_NON_DESTRUCTIVE_MIGRATIONS",
                passed = !migrationRegistry.allowDestructiveFallback && migrationValidation.isValid,
                detailCode = "SCHEMA_V${manifest.databaseSchemaVersion}_CONTINUOUS"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_LAYER_BOUNDARY_RULES",
                passed = !DependencyRegistry.isEdgePermitted("UI", "DATABASE") &&
                    !DependencyRegistry.isEdgePermitted("CORE_ENGINE", "FEATURE_MODULE") &&
                    !DependencyRegistry.isEdgePermitted("AI_SUPERVISOR", "CRITICAL_DATA_WRITE") &&
                    !DependencyRegistry.isEdgePermitted("AI_SUPERVISOR", "BUSINESS_AI_PERMISSIONS_MUTATION") &&
                    !DependencyRegistry.isEdgePermitted("AI_OPERATIONAL", "RAW_SQL_EXECUTION") &&
                    !DependencyRegistry.isEdgePermitted("AI_OPERATIONAL", "AUDIT_MUTATION") &&
                    !DependencyRegistry.isEdgePermitted("AI_OPERATIONAL", "AUTOMATIC_TOOL_CALLING") &&
                    DependencyRegistry.isEdgePermitted("UI", "VIEWMODEL"),
                detailCode = "RULES_${manifest.dependencyRules.size}_ENFORCED"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_SECURITY_SANDBOX_AND_PERMISSIONS",
                passed = security.sandboxIsolated && security.permissionAuditPassed && security.dynamicCodeLoadingDisabled,
                detailCode = if (security.permissionAuditPassed) "LEAST_PRIVILEGE_OK" else "FORBIDDEN_PERMISSION"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_TURKISH_LOCALE_CONFIG",
                passed = manifest.primaryLocale == "tr-TR" &&
                    configurationManager.getString(ConfigurationManager.KEY_APP_LOCALE) == "tr-TR",
                detailCode = "LOCALE_${manifest.primaryLocale}"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_SHARED_SERVICE_ENGINE",
                passed = manifest.coreServices.size >= 10 && requiredServicesRegistered,
                detailCode = "SHARED_SERVICES_${serviceEngine?.count() ?: manifest.coreServices.size}"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_TEN_CONFIGURATION_DOMAINS",
                passed = allTenConfigDomainsCovered,
                detailCode = "DOMAINS_${configurationManager.coveredDomains().size}_OF_${ConfigDomain.entries.size}"
            )
        )

        return ArchitectureValidationReport(
            validatedAtMs = System.currentTimeMillis(),
            allPassed = checks.all { it.passed },
            checks = checks,
            manifest = manifest
        )
    }

    companion object {
        const val CURRENT_PHASE_CODE = "PHASE_5_ENTERPRISE_AI_AND_INVENTORY"
    }
}
