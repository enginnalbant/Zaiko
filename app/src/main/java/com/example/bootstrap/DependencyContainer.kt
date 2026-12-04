package com.example.bootstrap

import android.content.Context
import com.example.architecture.ArchitectureValidator
import com.example.core.ai.access.AICapabilityRegistry
import com.example.core.ai.access.ApplicationCommandGateway
import com.example.core.ai.access.ApplicationDataGateway
import com.example.core.ai.access.ScreenContextRegistry
import com.example.core.ai.agents.AiAgentRolesCoordinator
import com.example.core.ai.audit.AiAuditManager
import com.example.core.ai.database.AiDatabaseMigrationRegistry
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.ZaikoAiKnowledgeDatabase
import com.example.core.ai.evaluation.AiEvaluationEngine
import com.example.core.ai.gateway.AIModelAdapter
import com.example.core.ai.gateway.ArchitectureAiModelAdapter
import com.example.core.ai.gateway.OperationalAiModelAdapter
import com.example.core.ai.gateway.UnifiedAiGateway
import com.example.core.ai.governance.AiGovernanceEngine
import com.example.core.ai.indexing.DocumentIndexingEngine
import com.example.core.ai.knowledge.AiKnowledgeIndexer
import com.example.core.ai.knowledge.HybridRetrievalEngine
import com.example.core.ai.knowledge.KnowledgeQualityManager
import com.example.core.ai.learning.AiLearningEngine
import com.example.core.ai.learning.AiSelfCorrectionEngine
import com.example.core.ai.learning.AutonomousMonitoringCoordinator
import com.example.core.ai.maintenance.AiBackupCoordinator
import com.example.core.ai.maintenance.AiKnowledgeReconciler
import com.example.core.ai.model.AiModelManager
import com.example.core.ai.optimization.OptimizationExecutor
import com.example.core.ai.orchestrator.DeterministicTurkishResponseAdapter
import com.example.core.ai.orchestrator.ManualToolExecutor
import com.example.core.ai.orchestrator.ReasoningPlannerEngine
import com.example.core.ai.orchestrator.TurkishNluEngine
import com.example.core.ai.orchestrator.ZaikoAiOrchestrator
import com.example.core.ai.prompt.DynamicContextAssemblyEngine
import com.example.core.ai.prompt.PromptManagementEngine
import com.example.core.ai.runtime.AiRuntimeManager
import com.example.core.ai.runtime.IsolatedContractAiRuntimeManager
import com.example.core.ai.supervisor.AiArchitectureSupervisor
import com.example.core.ai.workflow.DurableWorkflowOrchestrator
import com.example.core.assets.AssetStorageEngine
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
import com.example.core.database.DatabaseConnectionManager
import com.example.core.database.DatabaseInfrastructureRepository
import com.example.core.database.MigrationRegistry
import com.example.core.database.QueryMonitor
import com.example.core.database.ZaikoFoundationDatabase
import com.example.core.device.AndroidDeviceIntelligenceEngine
import com.example.core.device.DeviceIntelligenceEngine
import com.example.core.diagnostics.DiagnosticsManager
import com.example.core.events.EventDispatcher
import com.example.core.events.EventOutboxStore
import com.example.core.graph.ApplicationGraphEngine
import com.example.core.lifecycle.LifecycleManager
import com.example.core.modules.ModuleRegistry
import com.example.core.policy.PolicyEngine
import com.example.core.registry.ApplicationScreenWorkflowRegistry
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
import com.example.features.inventory.domain.UpdateMinimumStockUseCase
import com.example.features.inventory.domain.VerifyStockLedgerIntegrityUseCase
import com.example.features.inventory.integration.InventoryAiModuleProvider
import com.example.features.inventory.integration.InventoryModule

/**
 * Deterministic Constructor-Injected Dependency Container.
 * Wires all Core Engines, all 10 Shared Services in ServiceEngine, Phase 3 ModuleRegistry,
 * Phase 4 Inventory Repository/Use Cases, Phase 5 Enterprise AI Infrastructure (`zaiko_ai.db`),
 * and ApplicationCoreController without runtime reflection.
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

    val displayAndHighFpsEngine = com.example.design.adaptive.ZaikoDisplayAndHighFpsEngine(appContext)
    val multiPlatformSyncEngine = com.example.core.sync.MultiPlatformSyncEngine(clock = clock)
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

    // Phase 4 Application Graph (zaiko_foundation.db v4), Asset Storage Engine & Inventory Module
    val applicationGraphEngine = ApplicationGraphEngine(database = database)
    val assetStorageEngine = AssetStorageEngine(
        context = appContext,
        database = database,
        appGraphEngine = applicationGraphEngine,
        eventDispatcher = eventDispatcher
    )
    val applicationScreenWorkflowRegistry = ApplicationScreenWorkflowRegistry(database = database)

    val inventoryRepository = InventoryRepository(
        database = database,
        queryMonitor = queryMonitor,
        validationService = validationService,
        searchService = searchService,
        notificationService = notificationService,
        eventDispatcher = eventDispatcher,
        errorManager = errorManager,
        appGraphEngine = applicationGraphEngine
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
    val updateMinimumStockUseCase = UpdateMinimumStockUseCase(inventoryRepository)

    // Phase 5+: Dedicated AI Knowledge Database (zaiko_ai.db v3) & Isolated Dual-DB Manager
    val aiDatabaseMigrationRegistry = AiDatabaseMigrationRegistry.defaultRegistry()
    val aiKnowledgeDatabase: ZaikoAiKnowledgeDatabase = ZaikoAiKnowledgeDatabase.build(
        context = appContext,
        migrationRegistry = aiDatabaseMigrationRegistry,
        inMemoryForTests = inMemoryDatabaseForTests
    )
    val databaseConnectionManager = DatabaseConnectionManager(
        context = appContext,
        appDatabase = database,
        aiDatabase = aiKnowledgeDatabase
    )
    val aiKnowledgeRepository = AiKnowledgeRepository(aiKnowledgeDatabase)
    val aiGovernanceEngine = AiGovernanceEngine()
    val aiAuditManager = AiAuditManager(
        repository = aiKnowledgeRepository,
        diagnosticsManager = diagnosticsManager
    )
    val aiModelManager = AiModelManager(
        aiRepository = aiKnowledgeRepository,
        auditManager = aiAuditManager
    )
    val operationalAiModelAdapter: AIModelAdapter = OperationalAiModelAdapter(aiModelManager)
    val architectureAiModelAdapter: AIModelAdapter = ArchitectureAiModelAdapter(aiModelManager)
    val unifiedAiGateway = UnifiedAiGateway(
        operationalAdapter = operationalAiModelAdapter,
        architectureAdapter = architectureAiModelAdapter,
        governanceEngine = aiGovernanceEngine,
        auditManager = aiAuditManager
    )
    val promptManagementEngine = PromptManagementEngine(aiRepository = aiKnowledgeRepository)
    val dynamicContextAssemblyEngine = DynamicContextAssemblyEngine()
    val durableWorkflowOrchestrator = DurableWorkflowOrchestrator(aiRepository = aiKnowledgeRepository)

    val screenContextRegistry = ScreenContextRegistry()
    val aiCapabilityRegistry = AICapabilityRegistry(aiRepository = aiKnowledgeRepository)
    val inventoryAiModuleProvider = InventoryAiModuleProvider(
        queryContract = inventoryModule.queryContract,
        createProductUseCase = createProductWithOpeningStockUseCase,
        stockInUseCase = executeStockInUseCase,
        stockOutUseCase = executeStockOutUseCase,
        stockAdjustmentUseCase = executeStockAdjustmentUseCase,
        stockTransferUseCase = executeStockTransferUseCase,
        updateMinimumStockUseCase = updateMinimumStockUseCase
    )
    val applicationDataGateway = ApplicationDataGateway(
        capabilityRegistry = aiCapabilityRegistry,
        governanceEngine = aiGovernanceEngine,
        auditManager = aiAuditManager
    )
    val aiKnowledgeIndexer = AiKnowledgeIndexer(
        capabilityRegistry = aiCapabilityRegistry,
        aiRepository = aiKnowledgeRepository,
        eventDispatcher = eventDispatcher
    )
    val aiLearningEngine = AiLearningEngine(aiRepository = aiKnowledgeRepository)
    val applicationCommandGateway = ApplicationCommandGateway(
        capabilityRegistry = aiCapabilityRegistry,
        governanceEngine = aiGovernanceEngine,
        aiRepository = aiKnowledgeRepository,
        auditManager = aiAuditManager
    )
    val hybridRetrievalEngine = HybridRetrievalEngine(
        aiRepository = aiKnowledgeRepository,
        dataGateway = applicationDataGateway,
        indexer = aiKnowledgeIndexer,
        applicationGraphEngine = applicationGraphEngine,
        screenWorkflowRegistry = applicationScreenWorkflowRegistry
    )
    val knowledgeQualityManager = KnowledgeQualityManager(aiRepository = aiKnowledgeRepository)
    val aiKnowledgeReconciler = AiKnowledgeReconciler(
        capabilityRegistry = aiCapabilityRegistry,
        aiRepository = aiKnowledgeRepository,
        indexer = aiKnowledgeIndexer,
        qualityManager = knowledgeQualityManager,
        eventDispatcher = eventDispatcher,
        installationId = databaseConnectionManager.installationId
    )
    val documentIndexingEngine = DocumentIndexingEngine(
        assetStorageEngine = assetStorageEngine,
        aiRepository = aiKnowledgeRepository
    )
    val aiSelfCorrectionEngine = AiSelfCorrectionEngine(
        capabilityRegistry = aiCapabilityRegistry,
        aiRepository = aiKnowledgeRepository,
        dataGateway = applicationDataGateway,
        aiKnowledgeIndexer = aiKnowledgeIndexer,
        applicationGraphEngine = applicationGraphEngine,
        auditManager = aiAuditManager
    )
    val aiAgentRolesCoordinator = AiAgentRolesCoordinator(
        databaseConnectionManager = databaseConnectionManager,
        applicationGraphEngine = applicationGraphEngine,
        assetStorageEngine = assetStorageEngine,
        aiRepository = aiKnowledgeRepository,
        aiKnowledgeIndexer = aiKnowledgeIndexer,
        documentIndexingEngine = documentIndexingEngine,
        selfCorrectionEngine = aiSelfCorrectionEngine,
        eventDispatcher = eventDispatcher,
        auditManager = aiAuditManager
    )
    val aiBackupCoordinator = AiBackupCoordinator(
        sandboxRootDir = appContext.filesDir,
        aiRepository = aiKnowledgeRepository,
        auditManager = aiAuditManager
    )
    val autonomousMonitoringCoordinator = AutonomousMonitoringCoordinator(
        dataGateway = applicationDataGateway,
        aiRepository = aiKnowledgeRepository,
        learningEngine = aiLearningEngine
    )
    val turkishNluEngine = TurkishNluEngine()
    val reasoningPlannerEngine = ReasoningPlannerEngine()
    val manualToolExecutor = ManualToolExecutor(
        dataGateway = applicationDataGateway,
        commandGateway = applicationCommandGateway
    )
    val zaikoAiOrchestrator = ZaikoAiOrchestrator(
        governanceEngine = aiGovernanceEngine,
        auditManager = aiAuditManager,
        aiRepository = aiKnowledgeRepository,
        screenContextRegistry = screenContextRegistry,
        nluEngine = turkishNluEngine,
        plannerEngine = reasoningPlannerEngine,
        toolExecutor = manualToolExecutor,
        retrievalEngine = hybridRetrievalEngine,
        qualityManager = knowledgeQualityManager,
        learningEngine = aiLearningEngine,
        modelAdapter = DeterministicTurkishResponseAdapter(runtimeManager = aiRuntimeManager),
        promptEngine = promptManagementEngine,
        contextAssemblyEngine = dynamicContextAssemblyEngine,
        workflowOrchestrator = durableWorkflowOrchestrator,
        unifiedGateway = unifiedAiGateway,
        screenWorkflowRegistry = applicationScreenWorkflowRegistry
    )
    val aiEvaluationEngine = AiEvaluationEngine(
        nluEngine = turkishNluEngine,
        plannerEngine = reasoningPlannerEngine,
        auditManager = aiAuditManager
    )

    val startupCoordinator = StartupCoordinator(this)

    val moduleRegistry: ModuleRegistry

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
        aiCapabilityRegistry.registerProvider(inventoryAiModuleProvider)
        applicationCommandGateway.attachPostMutationHook { moduleId ->
            aiKnowledgeIndexer.indexModule(moduleId)
        }
        applicationCommandGateway.attachFeedbackHook { draftId, actionType, accepted, reasonTr ->
            aiLearningEngine.recordFeedback(
                moduleId = "inventory",
                patternKey = "action:$actionType",
                decision = if (accepted) AiLearningEngine.DECISION_ACCEPTED else AiLearningEngine.DECISION_REJECTED,
                reasonTr = reasonTr,
                actionDraftId = draftId
            )
        }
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
        serviceRegistry.register("ai_governance_engine", aiGovernanceEngine)
        serviceRegistry.register("ai_capability_registry", aiCapabilityRegistry)
        serviceRegistry.register("ai_knowledge_repository", aiKnowledgeRepository)
        serviceRegistry.register("zaiko_ai_orchestrator", zaikoAiOrchestrator)
        serviceRegistry.register("database_connection_manager", databaseConnectionManager)
        serviceRegistry.register("application_graph_engine", applicationGraphEngine)
        serviceRegistry.register("asset_storage_engine", assetStorageEngine)
        serviceRegistry.register("screen_workflow_registry", applicationScreenWorkflowRegistry)
        serviceRegistry.register("document_indexing_engine", documentIndexingEngine)
        serviceRegistry.register("ai_self_correction_engine", aiSelfCorrectionEngine)
        serviceRegistry.register("ai_agent_roles_coordinator", aiAgentRolesCoordinator)
        serviceRegistry.register("architecture_validator", architectureValidator)
        serviceRegistry.register("background_registry", backgroundTaskRegistry)
        serviceRegistry.register("background_task_engine", backgroundTaskEngine)
        serviceRegistry.register("service_engine", serviceEngine)
        serviceRegistry.register("module_registry", moduleRegistry)
    }

    fun closeForTests() {
        startupCoordinator.cancelAsyncTasks()
        aiKnowledgeIndexer.stopEventSubscription()
        aiKnowledgeRepository.close()
        dbRepository.close()
    }
}
