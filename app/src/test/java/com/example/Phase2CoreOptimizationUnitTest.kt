package com.example

import com.example.bootstrap.ApplicationCoreController
import com.example.bootstrap.ApplicationLifecycleState
import com.example.bootstrap.BootstrapState
import com.example.bootstrap.BootstrapStepRecord
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.ai.runtime.IsolatedContractAiRuntimeManager
import com.example.core.background.BackgroundTaskCategory
import com.example.core.background.BackgroundTaskEngine
import com.example.core.background.BackgroundTaskRegistry
import com.example.core.background.InMemoryTaskSchedulerBackend
import com.example.core.background.ScheduledTaskState
import com.example.core.background.TaskScheduleRequest
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.CapabilityRegistry
import com.example.core.common.ErrorManager
import com.example.core.common.ServiceRegistry
import com.example.core.configuration.ConfigDomain
import com.example.core.configuration.ConfigProfile
import com.example.core.configuration.ConfigurationManager
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.core.contracts.ValidationContract
import com.example.core.contracts.ValidationResult
import com.example.core.database.QueryMonitor
import com.example.core.device.DeviceCapabilities
import com.example.core.device.DeviceIntelligenceEngine
import com.example.core.device.NetworkState
import com.example.core.device.ThermalLevel
import com.example.core.diagnostics.DiagnosticsManager
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.events.InMemoryEventOutboxStore
import com.example.core.lifecycle.LifecycleManager
import com.example.core.resources.AdaptiveResourceManager
import com.example.core.resources.OperatingProfile
import com.example.core.resources.ResourcePressure
import com.example.core.services.AiGatewayRequest
import com.example.core.services.BaseManagedCoreService
import com.example.core.services.CoreAiGatewayService
import com.example.core.services.CoreConfigurationService
import com.example.core.services.CoreFileService
import com.example.core.services.CoreLoggingService
import com.example.core.services.CoreNotificationService
import com.example.core.services.CorePermissionService
import com.example.core.services.CoreSearchService
import com.example.core.services.CoreValidationService
import com.example.core.services.LogLevel
import com.example.core.services.NotificationSeverity
import com.example.core.services.SearchDocument
import com.example.core.services.SearchHit
import com.example.core.services.SearchIndexProvider
import com.example.core.services.ServiceDescriptor
import com.example.core.services.ServiceEngine
import com.example.core.services.ServiceLifecycleState
import com.example.core.services.ZaikoActorRole
import com.example.core.services.ZaikoNotification
import com.example.core.services.ZaikoPermission
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.file.Files

/**
 * Pure JVM unit tests verifying every Phase 2 Core Optimization acceptance criterion
 * independently with zero feature-specific business code and both AI models disabled.
 */
class Phase2CoreOptimizationUnitTest {

    private fun fakeCapabilities(
        apiLevel: Int = 35,
        totalRamMb: Long = 8192L,
        availableRamMb: Long = 4096L,
        isLowRam: Boolean = false,
        batteryPercent: Int = 85,
        isCharging: Boolean = false,
        thermal: ThermalLevel = ThermalLevel.NONE,
        availableStorageMb: Long = 8000L,
        cpuCores: Int = 8
    ) = DeviceCapabilities(
        apiLevel = apiLevel,
        androidRelease = "15",
        deviceModel = "ZaikoTestDevice",
        supportedAbis = listOf("arm64-v8a"),
        cpuCoreCount = cpuCores,
        totalRamMb = totalRamMb,
        availableRamMb = availableRamMb,
        isLowRamDevice = isLowRam,
        availableStorageMb = availableStorageMb,
        totalStorageMb = 64000L,
        glesVersionHex = "0x30002",
        gpuAccelerationCapable = true,
        batteryLevelPercent = batteryPercent,
        isCharging = isCharging,
        thermalLevel = thermal,
        networkState = NetworkState.OFFLINE,
        sampledAtMs = 1_000L
    )

    @Test
    fun `configuration engine covers all 10 domains and supports hardware profile selection and rollback`() = runTest {
        val dispatcher = EventDispatcher()
        val config = ConfigurationManager(
            store = InMemoryConfigPersistence(),
            eventDispatcher = dispatcher,
            currentApiLevel = { 35 }
        )

        // All 10 Section 2.2.E domains must be represented
        assertEquals(ConfigDomain.entries.toSet(), config.coveredDomains())

        // Immutable setting cannot be mutated
        val immutableUpdate = config.update(ConfigurationManager.KEY_APP_LOCALE, "en-US")
        assertTrue(immutableUpdate is AppResult.Failure)
        assertEquals("CONFIG_IMMUTABLE_SETTING", (immutableUpdate as AppResult.Failure).error.code)

        // Hardware profile auto-selection
        val resourceManager = AdaptiveResourceManager(
            deviceEngine = object : DeviceIntelligenceEngine {
                override fun captureSnapshot(): DeviceCapabilities = fakeCapabilities(totalRamMb = 2048L, availableRamMb = 600L, isLowRam = true)
            },
            capabilityRegistry = CapabilityRegistry(),
            eventDispatcher = dispatcher
        )
        val (lowCaps, lowBudget) = resourceManager.refresh()
        assertEquals(ConfigProfile.LOW_MEMORY, config.selectProfileForHardware(lowCaps, lowBudget))

        // Apply PERFORMANCE then LOW_MEMORY then rollback to PERFORMANCE
        assertTrue(config.applyProfile(ConfigProfile.PERFORMANCE, initiatedByUser = true) is AppResult.Success)
        assertEquals(ConfigProfile.PERFORMANCE, config.activeProfile.value)
        assertEquals(64, config.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB))
        assertEquals(4, config.getInt(ConfigurationManager.KEY_RUNTIME_MAX_BG_JOBS))

        assertTrue(config.applyProfile(ConfigProfile.LOW_MEMORY, initiatedByUser = true) is AppResult.Success)
        assertEquals(ConfigProfile.LOW_MEMORY, config.activeProfile.value)
        assertEquals(8, config.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB))
        assertFalse(config.getBoolean(ConfigurationManager.KEY_AI_MODELS_ENABLED))

        val rolledBack = config.rollbackProfile()
        assertTrue(rolledBack is AppResult.Success)
        assertEquals(ConfigProfile.PERFORMANCE, config.activeProfile.value)
        assertEquals(64, config.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB))
    }

    @Test
    fun `resource engine reacts to memory trim low storage and concurrent workload without polling`() {
        var caps = fakeCapabilities(totalRamMb = 8192L, availableRamMb = 4096L, availableStorageMb = 8000L, cpuCores = 4)
        val manager = AdaptiveResourceManager(
            deviceEngine = object : DeviceIntelligenceEngine {
                override fun captureSnapshot(): DeviceCapabilities = caps
            },
            capabilityRegistry = CapabilityRegistry(),
            eventDispatcher = EventDispatcher()
        )

        val (_, normalBudget) = manager.refresh()
        assertTrue(normalBudget.architectureAiPermitted)
        assertTrue(normalBudget.operationalAiPermitted)
        assertFalse(normalBudget.limitTemporaryFiles)

        // Memory trim tightens cache and suspends optional AI immediately
        val trimmed = manager.onMemoryTrim(AdaptiveResourceManager.TRIM_MEMORY_RUNNING_CRITICAL_LEVEL)
        assertNotNull(trimmed)
        assertEquals(OperatingProfile.PROFILE_C_RULES_ONLY, trimmed!!.operatingProfile)
        assertEquals(ResourcePressure.CRITICAL, trimmed.pressure)
        assertEquals(8, trimmed.inMemoryCacheLimitMb)
        assertFalse(trimmed.architectureAiPermitted)
        assertFalse(trimmed.operationalAiPermitted)
        assertTrue(trimmed.delayNonEssentialBackups)

        // Low storage limits temp file generation and delays non-essential backups
        caps = fakeCapabilities(availableStorageMb = 256L)
        val (_, lowStorageBudget) = manager.refresh()
        assertTrue(lowStorageBudget.limitTemporaryFiles)
        assertTrue(lowStorageBudget.delayNonEssentialBackups)
        assertFalse(lowStorageBudget.operationalAiPermitted)

        // High CPU workload reduces concurrency to 1
        caps = fakeCapabilities(availableStorageMb = 8000L, cpuCores = 4)
        manager.refresh()
        manager.recordActiveWorkloadCount(4)
        assertEquals(1, manager.currentBudget.value!!.maxConcurrentBackgroundJobs)
        assertTrue(manager.currentBudget.value!!.reduceBackgroundConcurrency)
    }

    @Test
    fun `event engine persists important events with full correlation metadata into outbox`() = runTest {
        val outbox = InMemoryEventOutboxStore()
        val dispatcher = EventDispatcher(outboxStore = outbox)

        val event = CoreEvent.BackupCompleted(
            archiveId = "zkb_test_01",
            verified = true,
            sizeBytes = 4096L,
            correlationId = "corr-123"
        )
        assertTrue(event.eventId.isNotBlank())
        assertEquals("zkb_test_01", event.entityId)
        assertEquals(1, event.payloadVersion)
        assertEquals("corr-123", event.correlationId)
        assertTrue(event.requiresPersistence)

        val result = dispatcher.publishAndPersist(event)
        assertTrue(result is AppResult.Success)
        assertEquals(1, outbox.countPending())

        val pending = dispatcher.pendingOutboxEvents()
        assertEquals(1, pending.size)
        assertEquals("BACKUP_COMPLETED", pending.first().eventType)
        assertEquals("corr-123", pending.first().correlationId)
        assertTrue(pending.first().payloadJson.contains("zkb_test_01"))

        dispatcher.acknowledgeOutboxEvent(event.eventId)
        assertEquals(0, outbox.countPending())
    }

    @Test
    fun `service engine resolves dependencies in topological order and isolates optional failures`() = runTest {
        val serviceRegistry = ServiceRegistry()
        val lifecycleManager = LifecycleManager()
        val errorManager = ErrorManager()
        val eventDispatcher = EventDispatcher()
        val engine = ServiceEngine(serviceRegistry, lifecycleManager, errorManager, eventDispatcher)

        val startedOrder = mutableListOf<String>()

        val baseSvc = object : BaseManagedCoreService(
            ServiceDescriptor("svc.base", "Base", dependencies = emptySet(), isCritical = true)
        ) {
            override suspend fun onStart(): AppResult<Unit> {
                startedOrder.add(descriptor.serviceId)
                return AppResult.Success(Unit)
            }
        }
        val dependentSvc = object : BaseManagedCoreService(
            ServiceDescriptor("svc.dep", "Dep", dependencies = setOf("svc.base"), isCritical = true)
        ) {
            override suspend fun onStart(): AppResult<Unit> {
                startedOrder.add(descriptor.serviceId)
                return AppResult.Success(Unit)
            }
        }
        val failingOptionalSvc = object : BaseManagedCoreService(
            ServiceDescriptor("svc.opt_fail", "OptFail", dependencies = setOf("svc.base"), isCritical = false)
        ) {
            override suspend fun onStart(): AppResult<Unit> =
                AppResult.Failure(AppError("OPT_BOOM", descriptor.serviceId, "Simulated optional failure"))
        }

        // Register out of order to verify topological sorting
        engine.register(dependentSvc)
        engine.register(failingOptionalSvc)
        engine.register(baseSvc)

        val report = engine.initializeAll()
        assertTrue(report.allCriticalReady)
        assertEquals(listOf("svc.base", "svc.dep"), startedOrder)
        assertEquals(listOf("svc.opt_fail"), report.failedOptionalServices)
        assertEquals(ServiceLifecycleState.READY, baseSvc.lifecycleState.value)
        assertEquals(ServiceLifecycleState.READY, dependentSvc.lifecycleState.value)
        assertEquals(ServiceLifecycleState.FAILED, failingOptionalSvc.lifecycleState.value)

        engine.shutdownAll()
        assertEquals(ServiceLifecycleState.STOPPED, dependentSvc.lifecycleState.value)
        assertEquals(ServiceLifecycleState.STOPPED, baseSvc.lifecycleState.value)
    }

    @Test
    fun `shared services operate independently with redaction Turkish search traversal protection and disabled AI fallback`() = runTest {
        val dispatcher = EventDispatcher()
        val errorManager = ErrorManager()
        val lifecycleManager = LifecycleManager()
        val resourceManager = AdaptiveResourceManager(
            deviceEngine = object : DeviceIntelligenceEngine {
                override fun captureSnapshot(): DeviceCapabilities = fakeCapabilities()
            },
            capabilityRegistry = CapabilityRegistry(),
            eventDispatcher = dispatcher
        )
        resourceManager.refresh()

        val diagnostics = DiagnosticsManager(
            resourceManager = resourceManager,
            dbRepository = null,
            securityEngine = null,
            lifecycleManager = lifecycleManager,
            errorManager = errorManager,
            eventDispatcher = dispatcher
        )

        // 1. Logging Service redacts secrets
        val logger = CoreLoggingService(diagnosticsManager = diagnostics)
        logger.start()
        val entry = logger.log(LogLevel.ERROR, "auth", "LOGIN_FAIL", "Failed password=Secret123 token=Tok999")
        assertFalse(entry.message.contains("Secret123"))
        assertFalse(entry.message.contains("Tok999"))
        assertTrue(entry.message.contains("[REDACTED]"))
        assertTrue(diagnostics.structuredRecords.value.isNotEmpty())

        // 2. Notification Service suppresses duplicates within window
        val notifications = CoreNotificationService(dedupWindowMinutesProvider = { 60 })
        notifications.start()
        val n1 = ZaikoNotification(
            category = "CORE",
            titleTr = "Uyarı",
            bodyTr = "Depolama alanı azalıyor",
            severity = NotificationSeverity.WARNING,
            deduplicationKey = "low_storage",
            createdAtMs = 10_000L
        )
        assertTrue(notifications.publish(n1))
        assertFalse(notifications.publish(n1.copy(id = "n2", createdAtMs = 20_000L)))
        assertEquals(1, notifications.notifications.value.size)

        // 3. Validation Service validates primitives & custom validators
        val validation = CoreValidationService()
        validation.start()
        assertTrue(validation.requireValidIdentifierCode("sku", "ZKO-1001_A").isValid)
        assertFalse(validation.requireValidIdentifierCode("sku", "bad sku!").isValid)
        assertTrue(validation.requireIsoCurrencyCode("TRY").isValid)
        assertFalse(validation.requireIsoCurrencyCode("TL").isValid)
        assertFalse(validation.requireNonNegativeMinorUnits("price", -100L).isValid)
        validation.registerValidator("even", object : ValidationContract<Int> {
            override fun validate(value: Int): ValidationResult =
                if (value % 2 == 0) ValidationResult.valid() else ValidationResult.invalid("ODD", "Must be even")
        })
        assertTrue(validation.validateWith("even", 4).isValid)
        assertFalse(validation.validateWith("even", 3).isValid)

        // 4. File Service enforces private sandbox, traversal block, and low-storage temp guard
        val tempRoot = Files.createTempDirectory("zaiko_file_svc_test").toFile()
        try {
            val fileService = CoreFileService(tempRoot, resourceManager, diagnostics)
            fileService.start()
            val writeOk = fileService.writePrivateBytes("docs/sample.txt", "Merhaba Zaiko".toByteArray())
            assertTrue(writeOk is AppResult.Success)
            val readOk = fileService.readPrivateBytes("docs/sample.txt")
            assertEquals("Merhaba Zaiko", String((readOk as AppResult.Success).value))

            val traversal = fileService.writePrivateBytes("../escape.txt", byteArrayOf(1, 2, 3))
            assertTrue(traversal is AppResult.Failure)
            assertEquals("FILE_PATH_TRAVERSAL_BLOCKED", (traversal as AppResult.Failure).error.code)

            // Low storage blocks temp file creation
            val lowStorageResource = AdaptiveResourceManager(
                deviceEngine = object : DeviceIntelligenceEngine {
                    override fun captureSnapshot(): DeviceCapabilities = fakeCapabilities(availableStorageMb = 128L)
                },
                capabilityRegistry = CapabilityRegistry(),
                eventDispatcher = dispatcher
            ).also { it.refresh() }
            val guardedFileService = CoreFileService(tempRoot, lowStorageResource, diagnostics)
            val tempBlocked = guardedFileService.writePrivateBytes("scratch.bin", byteArrayOf(9), isTemporary = true)
            assertTrue(tempBlocked is AppResult.Failure)
            assertEquals("FILE_TEMP_BLOCKED_LOW_STORAGE", (tempBlocked as AppResult.Failure).error.code)
        } finally {
            tempRoot.deleteRecursively()
        }

        // 5. Search Service normalizes Turkish characters accurately
        val search = CoreSearchService()
        search.start()
        assertEquals("isik cigdem ogrenci subesi urun", search.normalizeTurkish("Işık Çiğdem Öğrenci Şubesi Ürün"))
        search.registerProvider(object : SearchIndexProvider {
            override val domain: String = "test_catalog"
            override suspend fun query(normalizedQuery: String, tokens: List<String>, limit: Int): List<SearchHit> {
                val doc = SearchDocument("1", domain, "Şarj Kablosu", "USB-C")
                return if (search.normalizeTurkish(doc.title).contains(normalizedQuery)) {
                    listOf(SearchHit(doc, 100))
                } else emptyList()
            }
        })
        val hits = search.search("sarj")
        assertEquals(1, hits.size)
        assertEquals("Şarj Kablosu", hits.first().document.title)

        // 6. Permission Service & AI Gateway work cleanly with both AI models disabled
        val permissions = CorePermissionService()
        permissions.start()
        assertFalse(permissions.isAuthorized(ZaikoActorRole.ARCHITECTURE_AI, ZaikoPermission.ALTER_DATABASE_SCHEMA))
        assertFalse(permissions.isAuthorized(ZaikoActorRole.OPERATIONAL_AI, ZaikoPermission.EXECUTE_RAW_SQL))
        assertFalse(permissions.isAuthorized(ZaikoActorRole.OPERATIONAL_AI, ZaikoPermission.DELETE_HISTORICAL_RECORDS))
        assertTrue(permissions.isAuthorized(ZaikoActorRole.ARCHITECTURE_AI, ZaikoPermission.READ_DIAGNOSTICS))

        val config = ConfigurationManager(InMemoryConfigPersistence(), dispatcher, currentApiLevel = { 35 })
        val runtime = IsolatedContractAiRuntimeManager()
        val gateway = CoreAiGatewayService(runtime, permissions, config, resourceManager, diagnostics)
        gateway.start()
        assertTrue(gateway.areBothModelsDisabled())

        // Denied permission rejected even when models are disabled
        val denied = gateway.dispatch(
            AiGatewayRequest(
                targetAgent = AiAgentRole.OPERATIONAL_AI,
                requiredPermission = ZaikoPermission.EXECUTE_RAW_SQL,
                operationCode = "raw_sql",
                promptSummary = "SELECT *"
            )
        )
        assertTrue(denied is AppResult.Failure)
        assertEquals("PERMISSION_DENIED", (denied as AppResult.Failure).error.code)

        // Permitted request gracefully falls back when both AI models are disabled
        val fallback = gateway.dispatch(
            AiGatewayRequest(
                targetAgent = AiAgentRole.ARCHITECTURE_AI,
                requiredPermission = ZaikoPermission.READ_DIAGNOSTICS,
                operationCode = "health_review",
                promptSummary = "Check engine health"
            )
        )
        assertTrue(fallback is AppResult.Success)
        val resp = (fallback as AppResult.Success).value
        assertFalse(resp.executedOnLlm)
        assertEquals("DISABLED_RULES_FALLBACK", resp.modeCode)
    }

    @Test
    fun `background task engine schedules defers and cancels optional tasks centrally`() {
        val dispatcher = EventDispatcher()
        val backend = InMemoryTaskSchedulerBackend()
        val legacyRegistry = BackgroundTaskRegistry()
        val resourceManager = AdaptiveResourceManager(
            deviceEngine = object : DeviceIntelligenceEngine {
                override fun captureSnapshot(): DeviceCapabilities = fakeCapabilities()
            },
            capabilityRegistry = CapabilityRegistry(),
            eventDispatcher = dispatcher
        )
        val (_, normalBudget) = resourceManager.refresh()
        val diagnostics = DiagnosticsManager(resourceManager, null, null, LifecycleManager(), ErrorManager(), dispatcher)

        val taskEngine = BackgroundTaskEngine(backend, legacyRegistry, dispatcher, diagnostics)

        // Schedule normal + optional tasks
        val maint = taskEngine.schedule(
            TaskScheduleRequest(BackgroundTaskCategory.ESSENTIAL_DATA_MAINTENANCE, initialDelayMs = 5_000L),
            normalBudget
        )
        assertTrue(maint is AppResult.Success)
        assertEquals(ScheduledTaskState.ENQUEUED, (maint as AppResult.Success).value.state)

        val aiStock = taskEngine.schedule(TaskScheduleRequest(BackgroundTaskCategory.AI_STOCK_ANALYSIS), normalBudget)
        assertEquals(ScheduledTaskState.ENQUEUED, (aiStock as AppResult.Success).value.state)

        // Cancel all optional tasks — essential maintenance remains untouched
        val cancelled = taskEngine.cancelAllOptionalTasks("TEST_MEMORY_TRIM")
        assertEquals(1, cancelled)
        assertEquals(ScheduledTaskState.CANCELLED, taskEngine.taskHandles.value[BackgroundTaskCategory.AI_STOCK_ANALYSIS]?.state)
        assertEquals(ScheduledTaskState.ENQUEUED, taskEngine.taskHandles.value[BackgroundTaskCategory.ESSENTIAL_DATA_MAINTENANCE]?.state)

        // Under thermal throttling, AI tasks are deferred instead of enqueued
        val thermalBudget = resourceManager.evaluate(fakeCapabilities(thermal = ThermalLevel.SEVERE))
        val deferred = taskEngine.schedule(TaskScheduleRequest(BackgroundTaskCategory.ARCHITECTURE_ANALYSIS), thermalBudget)
        assertEquals(ScheduledTaskState.DEFERRED_BY_CONSTRAINTS, (deferred as AppResult.Success).value.state)

        // Diagnostics records completions
        taskEngine.recordCompletion(BackgroundTaskCategory.ESSENTIAL_DATA_MAINTENANCE, succeeded = true, durationMs = 45L, noteCode = "OK")
        assertEquals(1, diagnostics.backgroundTaskMetrics.value.succeededExecutions)
    }

    @Test
    fun `diagnostics engine formats redacted structured JSON and detects slow queries`() {
        val dispatcher = EventDispatcher()
        val errorManager = ErrorManager()
        val resourceManager = AdaptiveResourceManager(
            deviceEngine = object : DeviceIntelligenceEngine {
                override fun captureSnapshot(): DeviceCapabilities = fakeCapabilities()
            },
            capabilityRegistry = CapabilityRegistry(),
            eventDispatcher = dispatcher
        ).also { it.refresh() }

        val diagnostics = DiagnosticsManager(resourceManager, null, null, LifecycleManager(), errorManager, dispatcher)
        val record = diagnostics.recordStructuredEvent(
            eventType = "database_slow_query",
            component = "inventory_repository",
            severity = "warning",
            durationMs = 340L,
            metadata = mapOf("detail" to "password=SuperSecret99 query=scan")
        )
        val json = record.toJson()
        assertTrue(json.contains("\"event_type\":\"database_slow_query\""))
        assertTrue(json.contains("\"component\":\"inventory_repository\""))
        assertTrue(json.contains("\"severity\":\"warning\""))
        assertTrue(json.contains("\"duration_ms\":340"))
        assertTrue(json.contains("\"timestamp\":"))
        assertFalse(json.contains("SuperSecret99"))
        assertTrue(json.contains("[REDACTED]"))

        // QueryMonitor tracks slow queries against threshold
        val monitor = QueryMonitor(dispatcher, slowQueryThresholdMsProvider = { 100L })
        monitor.recordExternalMeasurement("slow_scan", elapsedMs = 250L, succeeded = true)
        assertEquals(1, monitor.metrics.value.slowQueries)
        assertEquals(250L, monitor.metrics.value.maxLatencyMs)
    }

    @Test
    fun `application core controller gates dependent modules handles failure recovery and shutdown`() = runTest {
        val serviceRegistry = ServiceRegistry()
        val lifecycleManager = LifecycleManager()
        val errorManager = ErrorManager()
        val dispatcher = EventDispatcher()
        val resourceManager = AdaptiveResourceManager(
            deviceEngine = object : DeviceIntelligenceEngine {
                override fun captureSnapshot(): DeviceCapabilities = fakeCapabilities()
            },
            capabilityRegistry = CapabilityRegistry(),
            eventDispatcher = dispatcher
        )
        val config = ConfigurationManager(InMemoryConfigPersistence(), dispatcher, currentApiLevel = { 35 })
        val diagnostics = DiagnosticsManager(resourceManager, null, null, lifecycleManager, errorManager, dispatcher)
        val taskEngine = BackgroundTaskEngine(InMemoryTaskSchedulerBackend(), BackgroundTaskRegistry(), dispatcher, diagnostics)
        val runtime = IsolatedContractAiRuntimeManager()
        val serviceEngine = ServiceEngine(serviceRegistry, lifecycleManager, errorManager, dispatcher)

        // Register all 10 required core service slots as lightweight doubles
        ServiceEngine.REQUIRED_CORE_SERVICES.forEach { id ->
            serviceEngine.register(
                object : BaseManagedCoreService(
                    ServiceDescriptor(serviceId = id, contractName = id, isCritical = true)
                ) {}
            )
        }

        val controller = ApplicationCoreController(
            serviceEngine = serviceEngine,
            resourceEngine = resourceManager,
            configurationManager = config,
            backgroundTaskEngine = taskEngine,
            aiRuntimeManager = runtime,
            lifecycleManager = lifecycleManager,
            diagnosticsManager = diagnostics,
            errorManager = errorManager,
            eventDispatcher = dispatcher,
            bootstrapExecutor = {
                resourceManager.refresh()
                BootstrapState(
                    isCompleted = true,
                    totalColdStartupMs = 12L,
                    aiEvaluationDispatchedAsync = true,
                    steps = listOf(BootstrapStepRecord(1, "INIT_CORE", succeeded = true, durationMs = 5L))
                )
            }
        )

        // Dependent module must be blocked before core initialization
        val blockedBeforeInit = controller.requireReady("inventory_module")
        assertTrue(blockedBeforeInit is AppResult.Failure)
        assertEquals("CORE_INFRASTRUCTURE_NOT_READY", (blockedBeforeInit as AppResult.Failure).error.code)

        // Initialize -> READY -> dependent module allowed
        val readiness = controller.initialize()
        assertEquals(ApplicationLifecycleState.READY, readiness.lifecycleState)
        assertTrue(readiness.isInfrastructureReady)
        assertTrue(readiness.canStartDependentModules)
        assertEquals(10, readiness.initializedServiceCount)
        assertTrue(controller.requireReady("inventory_module") is AppResult.Success)

        // Shutdown blocks dependent modules again
        val stopped = controller.shutdown()
        assertEquals(ApplicationLifecycleState.STOPPED, stopped.lifecycleState)
        assertFalse(stopped.canStartDependentModules)
        assertTrue(controller.requireReady("inventory_module") is AppResult.Failure)

        // Recovery restores READY state
        val recovered = controller.recover()
        assertEquals(ApplicationLifecycleState.READY, recovered.lifecycleState)
        assertTrue(recovered.canStartDependentModules)
    }
}
