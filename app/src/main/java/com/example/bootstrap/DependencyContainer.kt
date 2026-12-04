package com.example.bootstrap

import android.content.Context
import com.example.architecture.ArchitectureValidator
import com.example.core.ai.optimization.OptimizationExecutor
import com.example.core.ai.runtime.AiRuntimeManager
import com.example.core.ai.runtime.IsolatedContractAiRuntimeManager
import com.example.core.ai.supervisor.AiArchitectureSupervisor
import com.example.core.background.BackgroundTaskRegistry
import com.example.core.backup.BackupCoordinator
import com.example.core.common.AppClock
import com.example.core.common.CapabilityRegistry
import com.example.core.common.ErrorManager
import com.example.core.common.ServiceRegistry
import com.example.core.common.SystemAppClock
import com.example.core.common.VersionManager
import com.example.core.configuration.ConfigPersistenceStore
import com.example.core.configuration.ConfigurationManager
import com.example.core.configuration.DataStoreConfigPersistence
import com.example.core.contracts.ApplyOptimizationUseCase
import com.example.core.contracts.RollbackConfigurationUseCase
import com.example.core.contracts.RollbackOptimizationUseCase
import com.example.core.contracts.RunEncryptedBackupUseCase
import com.example.core.contracts.RunHealthCheckUseCase
import com.example.core.contracts.RunSupervisorAnalysisUseCase
import com.example.core.contracts.UpdateConfigurationUseCase
import com.example.core.contracts.ValidateArchitectureUseCase
import com.example.core.database.DatabaseInfrastructureRepository
import com.example.core.database.MigrationRegistry
import com.example.core.database.QueryMonitor
import com.example.core.database.ZaikoFoundationDatabase
import com.example.core.device.AndroidDeviceIntelligenceEngine
import com.example.core.device.DeviceIntelligenceEngine
import com.example.core.diagnostics.DiagnosticsManager
import com.example.core.events.EventDispatcher
import com.example.core.lifecycle.LifecycleManager
import com.example.core.policy.PolicyEngine
import com.example.core.resources.AdaptiveResourceManager
import com.example.core.security.SecurityEngine

/**
 * Deterministic Constructor-Injected Dependency Container (Blueprint Section 16).
 * Avoids runtime reflection and supports seamless test doubles for Robolectric/JVM tests.
 */
class DependencyContainer(
    val appContext: Context,
    val clock: AppClock = SystemAppClock(),
    deviceEngineOverride: DeviceIntelligenceEngine? = null,
    configStoreOverride: ConfigPersistenceStore? = null,
    inMemoryDatabaseForTests: Boolean = false
) {
    val versionManager = VersionManager()
    val errorManager = ErrorManager(clock = clock)
    val eventDispatcher = EventDispatcher()
    val serviceRegistry = ServiceRegistry()
    val capabilityRegistry = CapabilityRegistry()
    val lifecycleManager = LifecycleManager()
    val backgroundTaskRegistry = BackgroundTaskRegistry()

    val deviceIntelligenceEngine: DeviceIntelligenceEngine =
        deviceEngineOverride ?: AndroidDeviceIntelligenceEngine(appContext)

    val adaptiveResourceManager = AdaptiveResourceManager(
        deviceEngine = deviceIntelligenceEngine,
        capabilityRegistry = capabilityRegistry,
        eventDispatcher = eventDispatcher
    )

    val configPersistenceStore: ConfigPersistenceStore =
        configStoreOverride ?: DataStoreConfigPersistence.create(appContext)

    val configurationManager = ConfigurationManager(
        store = configPersistenceStore,
        eventDispatcher = eventDispatcher
    )

    val migrationRegistry = MigrationRegistry()
    val queryMonitor = QueryMonitor(eventDispatcher)
    val database: ZaikoFoundationDatabase = DatabaseInfrastructureRepository.buildDatabase(
        context = appContext,
        migrationRegistry = migrationRegistry,
        inMemoryForTests = inMemoryDatabaseForTests
    )
    val dbRepository = DatabaseInfrastructureRepository(
        context = appContext,
        database = database,
        migrationRegistry = migrationRegistry,
        queryMonitor = queryMonitor,
        errorManager = errorManager
    )

    val securityEngine = SecurityEngine(appContext)

    val backupCoordinator = BackupCoordinator(
        dbRepository = dbRepository,
        securityEngine = securityEngine,
        eventDispatcher = eventDispatcher,
        errorManager = errorManager
    )

    val diagnosticsManager = DiagnosticsManager(
        resourceManager = adaptiveResourceManager,
        dbRepository = dbRepository,
        securityEngine = securityEngine,
        lifecycleManager = lifecycleManager,
        errorManager = errorManager,
        eventDispatcher = eventDispatcher
    )

    val aiRuntimeManager: AiRuntimeManager = IsolatedContractAiRuntimeManager()
    val policyEngine = PolicyEngine(configurationManager)
    val aiSupervisor = AiArchitectureSupervisor(policyEngine)
    val optimizationExecutor = OptimizationExecutor(
        policyEngine = policyEngine,
        configurationManager = configurationManager,
        dbRepository = dbRepository
    )

    val architectureValidator = ArchitectureValidator(
        serviceRegistry = serviceRegistry,
        versionManager = versionManager,
        migrationRegistry = migrationRegistry,
        securityEngine = securityEngine,
        configurationManager = configurationManager
    )

    // Layer 3 Use Cases
    val runHealthCheckUseCase = RunHealthCheckUseCase(dbRepository, backgroundTaskRegistry)
    val runEncryptedBackupUseCase = RunEncryptedBackupUseCase(
        backupCoordinator = backupCoordinator,
        configurationManager = configurationManager,
        diagnosticsManager = diagnosticsManager,
        backgroundRegistry = backgroundTaskRegistry
    )
    val runSupervisorAnalysisUseCase = RunSupervisorAnalysisUseCase(
        diagnosticsManager = diagnosticsManager,
        configurationManager = configurationManager,
        architectureValidator = architectureValidator,
        supervisor = aiSupervisor,
        dbRepository = dbRepository
    )
    val applyOptimizationUseCase = ApplyOptimizationUseCase(optimizationExecutor)
    val rollbackOptimizationUseCase = RollbackOptimizationUseCase(optimizationExecutor)
    val updateConfigurationUseCase = UpdateConfigurationUseCase(configurationManager)
    val rollbackConfigurationUseCase = RollbackConfigurationUseCase(configurationManager)
    val validateArchitectureUseCase = ValidateArchitectureUseCase(architectureValidator)

    val startupCoordinator = StartupCoordinator(this)

    fun registerAllCoreServices() {
        serviceRegistry.register("version_manager", versionManager)
        serviceRegistry.register("error_manager", errorManager)
        serviceRegistry.register("event_dispatcher", eventDispatcher)
        serviceRegistry.register("capability_registry", capabilityRegistry)
        serviceRegistry.register("lifecycle_manager", lifecycleManager)
        serviceRegistry.register("device_intelligence", deviceIntelligenceEngine)
        serviceRegistry.register("adaptive_resource_manager", adaptiveResourceManager)
        serviceRegistry.register("configuration_manager", configurationManager)
        serviceRegistry.register("database_repository", dbRepository)
        serviceRegistry.register("security_engine", securityEngine)
        serviceRegistry.register("backup_coordinator", backupCoordinator)
        serviceRegistry.register("diagnostics_manager", diagnosticsManager)
        serviceRegistry.register("policy_engine", policyEngine)
        serviceRegistry.register("ai_runtime_manager", aiRuntimeManager)
        serviceRegistry.register("ai_supervisor", aiSupervisor)
        serviceRegistry.register("architecture_validator", architectureValidator)
        serviceRegistry.register("background_registry", backgroundTaskRegistry)
    }

    fun closeForTests() {
        dbRepository.close()
    }
}
