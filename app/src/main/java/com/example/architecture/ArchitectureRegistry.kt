package com.example.architecture

import com.example.core.common.ServiceRegistry
import com.example.core.common.VersionManager
import com.example.core.configuration.ConfigurationManager
import com.example.core.contracts.ModuleContract
import com.example.core.database.MigrationRegistry
import com.example.core.database.ZaikoFoundationDatabase
import com.example.core.security.SecurityEngine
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
 * Declares permitted and prohibited inter-layer dependencies from Blueprint Section 13.
 */
object DependencyRegistry {
    val rules: List<DependencyRule> = listOf(
        DependencyRule("UI", "DATABASE", allowed = false, ruleCode = "UI_TO_DB_PROHIBITED"),
        DependencyRule("UI", "VIEWMODEL", allowed = true, ruleCode = "UI_TO_VIEWMODEL_ALLOWED"),
        DependencyRule("VIEWMODEL", "USECASE", allowed = true, ruleCode = "VIEWMODEL_TO_USECASE_ALLOWED"),
        DependencyRule("USECASE", "REPOSITORY", allowed = true, ruleCode = "USECASE_TO_REPOSITORY_ALLOWED"),
        DependencyRule("REPOSITORY", "DATABASE", allowed = true, ruleCode = "REPOSITORY_TO_DB_ALLOWED"),
        DependencyRule("AI_SUPERVISOR", "DIAGNOSTICS_READ_ONLY", allowed = true, ruleCode = "AI_READ_ONLY_DIAGNOSTICS"),
        DependencyRule("AI_SUPERVISOR", "CRITICAL_DATA_WRITE", allowed = false, ruleCode = "AI_DIRECT_WRITE_PROHIBITED"),
        DependencyRule("MODULE", "CONFIG_MANAGER", allowed = true, ruleCode = "CENTRALIZED_CONFIG_REQUIRED"),
        DependencyRule("MODULE", "OTHER_MODULE_DIRECT", allowed = false, ruleCode = "CONTRACT_ONLY_CROSS_MODULE")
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
 * Runtime Architecture Manifest builder & contract boundary validator.
 */
class ArchitectureValidator(
    private val serviceRegistry: ServiceRegistry,
    private val versionManager: VersionManager,
    private val migrationRegistry: MigrationRegistry,
    private val securityEngine: SecurityEngine,
    private val configurationManager: ConfigurationManager
) {
    fun buildManifest(): ArchitectureManifest = ArchitectureManifest(
        appName = "Zaiko",
        architectureVersion = versionManager.versions.architectureVersion,
        phaseCode = "PHASE_1_FOUNDATION_ONLY",
        coreServices = serviceRegistry.registeredIds.value.sorted(),
        infrastructureEngines = listOf(
            "RoomDatabaseEngine",
            "SecurityKeystoreEngine",
            "PortableBackupEngine",
            "DiagnosticsEngine",
            "IsolatedAiRuntimeContracts",
            "BackgroundTaskRegistry"
        ),
        allowedDatabaseTables = ZaikoFoundationDatabase.ALLOWED_PHASE1_TABLES,
        databaseSchemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
        designSystemMode = "MATERIAL_3_NATIVE_TOKENS_NO_LIQUID_GLASS",
        primaryLocale = TurkishLocalization.primaryLocale.toLanguageTag(),
        reservedFutureFeatureSlots = listOf(
            "RESERVED_INVENTORY_MODULE",
            "RESERVED_SUPPLIER_MODULE",
            "RESERVED_PURCHASING_MODULE",
            "RESERVED_REPORTING_MODULE"
        ),
        registeredBusinessModules = emptyList(),
        dependencyRules = DependencyRegistry.rules
    )

    fun validate(): ArchitectureValidationReport {
        val manifest = buildManifest()
        val security = securityEngine.auditStatus()
        val migrationValidation = migrationRegistry.validateContinuity(ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION)

        val checks = listOf(
            ArchitectureCheckItem(
                checkId = "CHECK_NO_BUSINESS_TABLES",
                passed = manifest.allowedDatabaseTables.none {
                    it.contains("stock") || it.contains("inventory") || it.contains("supplier") || it.contains("purchase")
                },
                detailCode = "TABLES_${manifest.allowedDatabaseTables.size}_INFRA_ONLY"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_NO_BUSINESS_MODULES_PHASE1",
                passed = manifest.registeredBusinessModules.isEmpty() &&
                    configurationManager.getBoolean(ConfigurationManager.KEY_FEATURE_MODULES_LOCKED),
                detailCode = "RESERVED_SLOTS_${manifest.reservedFutureFeatureSlots.size}"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_NON_DESTRUCTIVE_MIGRATIONS",
                passed = !migrationRegistry.allowDestructiveFallback && migrationValidation.isValid,
                detailCode = "DESTRUCTIVE_FALLBACK_DISABLED"
            ),
            ArchitectureCheckItem(
                checkId = "CHECK_LAYER_BOUNDARY_RULES",
                passed = !DependencyRegistry.isEdgePermitted("UI", "DATABASE") &&
                    !DependencyRegistry.isEdgePermitted("AI_SUPERVISOR", "CRITICAL_DATA_WRITE") &&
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
                checkId = "CHECK_CORE_SERVICES_REGISTERED",
                passed = manifest.coreServices.size >= 8,
                detailCode = "SERVICES_${manifest.coreServices.size}"
            )
        )

        return ArchitectureValidationReport(
            validatedAtMs = System.currentTimeMillis(),
            allPassed = checks.all { it.passed },
            checks = checks,
            manifest = manifest
        )
    }
}
