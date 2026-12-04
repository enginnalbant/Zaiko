package com.example.bootstrap

import android.content.Context
import com.example.architecture.ArchitectureValidator
import com.example.core.ai.optimization.OptimizationExecutor
import com.example.core.ai.runtime.AiRuntimeManager
import com.example.core.ai.runtime.IsolatedContractAiRuntimeManager
import com.example.core.ai.supervisor.AiArchitectureSupervisor
import com.example.core.background.BackgroundTaskEngine
import com.example.core.background.BackgroundTaskRegistry
import com.example.core.background.InMemoryTaskSchedulerBackend
import com.example.core.background.TaskSchedulerBackend
import com.example.core.background.WorkManagerTaskSchedulerBackend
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
import com.example.core.events.EventOutboxStore
import com.example.core.lifecycle.LifecycleManager
import com.example.core.modules.ModuleRegistry
import com.example.core.policy.PolicyEngine
import com.example.core.resources.AdaptiveResourceManager
import com.example.core.security.SecurityEngine
import com.example.core.services.AiGatewayService
import com.example.core.services.BackupService
import com.example.core.services.ConfigurationService
import com.example.core.services.CoreAiGatewayService
import com.example.core.services.CoreBackupService
import com.example.core.services.CoreConfigurationService
import com.example.core.services.CoreDatabaseService
import com.example.core.services.CoreFileService
import com.example.core.services.CoreLoggingService
import com.example.core.services.CoreNotificationService
import com.example.core.services.CorePermissionService
import com.example.core.services.CoreSearchService
import com.example.core.services.CoreValidationService
import com.example.core.services.DatabaseService
import com.example.core.services.FileService
import com.example.core.services.LoggingService
import com.example.core.services.NotificationService
import com.example.core.services.PermissionService
import com.example.core.services.SearchService
import com.example.core.services.ServiceEngine
import com.example.core.services.ValidationService
import com.example.features.inventory.data.InventoryRepository
import com.example.features.inventory.domain.CreateProductWithOpeningStockUseCase
import com.example.features.inventory.domain.ExecuteStockAdjustmentUseCase
import com.example.features.inventory.domain.ExecuteStockInUseCase
import com.example.features.inventory.domain.ExecuteStockOutUseCase
import com.example.features.inventory.domain.ExecuteStockTransferUseCase
import com.example.features.inventory.domain.ObserveInventoryOverviewUseCase
import com.example.features.inventory.domain.ObserveProductDetailUseCase
import com.example.features.inventory.domain.QuickActionRegistry
import com.example.features.inventory.domain.VerifyStockLedgerIntegrityUseCase
import com.example.features.inventory.integration.InventoryModule

/**
 * Deterministic Constructor-Injected Dependency Container.
 * Wires all Core Engines, all 10 Shared Services in ServiceEngine, Phase 3 ModuleRegistry,
 * Phase 4 Inventory Repository/Use Cases, and ApplicationCoreController without runtime reflection.
 */
class DependencyContainer(
    val appContext: Context,
    val clock: AppClock = SystemAppClock(),
    deviceEngineOverride: DeviceIntelligenceEngine? = null,
    configStoreOverride: ConfigPersistenceStore? = null,
    outboxStoreOverride: EventOutboxStore? = null,
    taskSchedulerOverride: TaskSchedulerBackend? = null,
    inMemoryDatabaseForTests: Boolean = false
) {
    val versionManager = VersionManager()
    val errorManager = ErrorManager(clock = clock)
    val eventDispatcher = EventDispatcher(outboxStore = outboxStoreOverride)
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

    val migrationRegistry = MigrationRegistry.withDefaultMigrations()
    val queryMonitor = QueryMonitor(
        eventDispatcher = eventDispatcher,
        slowQueryThresholdMsProvider = {
            configurationManager.getInt(ConfigurationManager.KEY_DB_SLOW_QUERY_MS).toLong()
        }
    )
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

    val taskSchedulerBackend: TaskSchedulerBackend = taskSchedulerOverride
        ?: if (inMemoryDatabaseForTests) InMemoryTaskSchedulerBackend() else WorkManagerTaskSchedulerBackend(appContext)

    val backgroundTaskEngine = BackgroundTaskEngine(
        backend = taskSchedulerBackend,
        legacyRegistry = backgroundTaskRegistry,
        eventDispatcher = eventDispatcher,
        diagnosticsManager = diagnosticsManager
    )

    val aiRuntimeManager: AiRuntimeManager = IsolatedContractAiRuntimeManager()
    val policyEngine = PolicyEngine(configurationManager)
    val aiSupervisor = AiArchitectureSupervisor(policyEngine)
    val optimizationExecutor = OptimizationExecutor(
        policyEngine = policyEngine,
        configurationManager = configurationManager,
        dbRepository = dbRepository
    )

    // Phase 2 Service Management Engine & 10 Standardized Shared Services
    val serviceEngine = ServiceEngine(
        serviceRegistry = serviceRegistry,
        lifecycleManager = lifecycleManager,
        errorManager = errorManager,
        eventDispatcher = eventDispatcher
    )

    val databaseService: DatabaseService = CoreDatabaseService(dbRepository)
    val configurationService: ConfigurationService = CoreConfigurationService(configurationManager)
    val loggingService: LoggingService = CoreLoggingService(diagnosticsManager = diagnosticsManager)
    val notificationService: NotificationService = CoreNotificationService(
        dedupWindowMinutesProvider = {
            configurationManager.getInt(ConfigurationManager.KEY_NOTIFICATION_DEDUP_MINUTES)
        }
    )
    val validationService: ValidationService = CoreValidationService()
    val fileService: FileService = CoreFileService(
        sandboxRootDir = appContext.filesDir,
        resourceEngine = adaptiveResourceManager,
        diagnosticsManager = diagnosticsManager
    )
    val backupService: BackupService = CoreBackupService(backupCoordinator)
    val searchService: SearchService = CoreSearchService()
    val permissionService: PermissionService = CorePermissionService(securityEngine = securityEngine)
    val aiGatewayService: AiGatewayService = CoreAiGatewayService(
        runtimeManager = aiRuntimeManager,
        permissionService = permissionService,
        configurationManager = configurationManager,
        resourceEngine = adaptiveResourceManager,
        diagnosticsManager = diagnosticsManager
    )

    // Phase 4 Inventory Module (Data, Domain, Use Cases, Integration)
    val inventoryRepository = InventoryRepository(
        database = database,
        queryMonitor = queryMonitor,
        validationService = validationService,
        searchService = searchService,
        notificationService = notificationService,
        eventDispatcher = eventDispatcher,
        errorManager = errorManager
    )
    val quickActionRegistry = QuickActionRegistry(permissionService = permissionService)
    val inventoryModule = InventoryModule(
        repository = inventoryRepository,
        searchService = searchService
    )

    val observeInventoryOverviewUseCase = ObserveInventoryOverviewUseCase(inventoryRepository)
    val observeProductDetailUseCase = ObserveProductDetailUseCase(inventoryRepository)
    val createProductWithOpeningStockUseCase = CreateProductWithOpeningStockUseCase(inventoryRepository)
    val executeStockInUseCase = ExecuteStockInUseCase(inventoryRepository)
    val executeStockOutUseCase = ExecuteStockOutUseCase(inventoryRepository)
    val executeStockAdjustmentUseCase = ExecuteStockAdjustmentUseCase(inventoryRepository)
    val executeStockTransferUseCase = ExecuteStockTransferUseCase(inventoryRepository)
    val verifyStockLedgerIntegrityUseCase = VerifyStockLedgerIntegrityUseCase(inventoryRepository)

    val startupCoordinator = StartupCoordinator(this)

    lateinit var moduleRegistry: ModuleRegistry
        private set

    val coreController: ApplicationCoreController = ApplicationCoreController(
        serviceEngine = serviceEngine,
        resourceEngine = adaptiveResourceManager,
        configurationManager = configurationManager,
        backgroundTaskEngine = backgroundTaskEngine,
        aiRuntimeManager = aiRuntimeManager,
        lifecycleManager = lifecycleManager,
        diagnosticsManager = diagnosticsManager,
        errorManager = errorManager,
        eventDispatcher = eventDispatcher,
        bootstrapExecutor = { startupCoordinator.bootstrap() },
        onCoreReady = { moduleRegistry.initializeAll() }
    )

    init {
        moduleRegistry = ModuleRegistry(
            serviceEngine = serviceEngine,
            lifecycleManager = lifecycleManager,
            errorManager = errorManager,
            eventDispatcher = eventDispatcher,
            coreReadinessCheck = { requesterId -> coreController.requireReady(requesterId) }
        )
        moduleRegistry.register(inventoryModule)
    }

    val architectureValidator = ArchitectureValidator(
        serviceRegistry = serviceRegistry,
        versionManager = versionManager,
        migrationRegistry = migrationRegistry,
        securityEngine = securityEngine,
        configurationManager = configurationManager,
        serviceEngine = serviceEngine,
        moduleRegistry = moduleRegistry
    )

    // Core Infrastructure Use Cases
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

    fun registerAllCoreServices() {
        // Register all 10 standardized managed services in ServiceEngine
        serviceEngine.register(databaseService)
        serviceEngine.register(configurationService)
        serviceEngine.register(loggingService)
        serviceEngine.register(notificationService)
        serviceEngine.register(validationService)
        serviceEngine.register(fileService)
        serviceEngine.register(backupService)
        serviceEngine.register(searchService)
        serviceEngine.register(permissionService)
        serviceEngine.register(aiGatewayService)

        // Retain core engine registrations in ServiceRegistry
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
        serviceRegistry.register("background_task_engine", backgroundTaskEngine)
        serviceRegistry.register("service_engine", serviceEngine)
        serviceRegistry.register("module_registry", moduleRegistry)
    }

    fun closeForTests() {
        dbRepository.close()
    }
}
