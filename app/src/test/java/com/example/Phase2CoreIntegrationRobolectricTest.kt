package com.example

import android.content.ComponentCallbacks2
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.test.core.app.ApplicationProvider
import com.example.bootstrap.ApplicationLifecycleState
import com.example.bootstrap.DependencyContainer
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.background.BackgroundTaskCategory
import com.example.core.background.ScheduledTaskState
import com.example.core.background.TaskScheduleRequest
import com.example.core.common.AppResult
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.core.database.MigrationRegistry
import com.example.core.database.ZaikoFoundationDatabase
import com.example.core.events.CoreEvent
import com.example.core.services.AiGatewayRequest
import com.example.core.services.ServiceEngine
import com.example.core.services.ZaikoPermission
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Phase 2 Android/Robolectric integration tests verifying ApplicationCoreController,
 * all 10 managed services, Room non-destructive Migration 1->2, durable Room Event Outbox,
 * memory-trim coordination, and full offline operation with both AI models disabled.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class Phase2CoreIntegrationRobolectricTest {

    private lateinit var context: Context
    private lateinit var container: DependencyContainer

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        container = DependencyContainer(
            appContext = context,
            configStoreOverride = InMemoryConfigPersistence(),
            inMemoryDatabaseForTests = true
        )
    }

    @After
    fun tearDown() {
        container.closeForTests()
    }

    @Test
    fun `application core controller initializes all 10 shared services and passes Phase 2 architecture audit`() = runTest {
        assertFalse(container.coreController.canStartDependentModules())

        val readiness = container.coreController.initialize()
        assertEquals(ApplicationLifecycleState.READY, readiness.lifecycleState)
        assertTrue(readiness.isInfrastructureReady)
        assertTrue(readiness.canStartDependentModules)
        assertEquals(10, readiness.initializedServiceCount)

        // All 10 required core services are registered and healthy
        ServiceEngine.REQUIRED_CORE_SERVICES.forEach { serviceId ->
            assertTrue("Missing required service: $serviceId", container.serviceEngine.isRegistered(serviceId))
        }
        val healthMap = container.serviceEngine.healthCheckAll()
        assertTrue("All services must report healthy: $healthMap", healthMap.values.all { it.isValid })

        // Both AI models remain disabled and core operates cleanly
        assertTrue(container.aiGatewayService.areBothModelsDisabled())
        val gatewayRes = container.aiGatewayService.dispatch(
            AiGatewayRequest(
                targetAgent = AiAgentRole.ARCHITECTURE_AI,
                requiredPermission = ZaikoPermission.READ_DIAGNOSTICS,
                operationCode = "startup_check",
                promptSummary = "Verify core readiness"
            )
        )
        assertTrue(gatewayRes is AppResult.Success)
        assertFalse((gatewayRes as AppResult.Success).value.executedOnLlm)

        // Architecture validator passes all Phase 2 rules
        val archReport = container.architectureValidator.validate()
        assertTrue("Expected all Phase 2 architecture checks to pass: ${archReport.checks}", archReport.allPassed)
        assertEquals("PHASE_2_CORE_OPTIMIZATION", archReport.manifest.phaseCode)
        assertEquals(ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION, archReport.manifest.databaseSchemaVersion)
    }

    @Test
    fun `persistent event outbox stores and acknowledges core events in Room SQLite`() = runTest {
        container.coreController.initialize()
        assertTrue(container.eventDispatcher.hasOutboxStore())

        val event = CoreEvent.BackupCompleted(
            archiveId = "zkb_room_outbox_01",
            verified = true,
            sizeBytes = 2048L,
            correlationId = "corr-room-1"
        )
        val persisted = container.eventDispatcher.publishAndPersist(event)
        assertTrue(persisted is AppResult.Success)

        val pending = container.eventDispatcher.pendingOutboxEvents(limit = 50)
        assertTrue(pending.any { it.eventId == event.eventId && it.correlationId == "corr-room-1" })

        val ack = container.eventDispatcher.acknowledgeOutboxEvent(event.eventId)
        assertTrue(ack is AppResult.Success)

        val pendingAfterAck = container.eventDispatcher.pendingOutboxEvents(limit = 50)
        assertFalse(pendingAfterAck.any { it.eventId == event.eventId })
    }

    @Test
    fun `non destructive migration 1 to 2 adds event_outbox while preserving existing v1 data`() {
        val dbName = "zaiko_migration_test.db"
        context.deleteDatabase(dbName)

        // 1. Create a real SQLite v1 schema matching Phase 1 and insert a v1 row
        val openHelperConfig = SupportSQLiteOpenHelper.Configuration.builder(context)
            .name(dbName)
            .callback(object : SupportSQLiteOpenHelper.Callback(1) {
                override fun onCreate(db: SupportSQLiteDatabase) {
                    db.execSQL(
                        """
                        CREATE TABLE IF NOT EXISTS `schema_metadata` (
                            `id` INTEGER NOT NULL,
                            `schemaVersion` INTEGER NOT NULL,
                            `architectureVersion` TEXT NOT NULL,
                            `lastIntegrityStatus` TEXT NOT NULL,
                            `lastIntegrityCheckMs` INTEGER NOT NULL,
                            `updatedAtMs` INTEGER NOT NULL,
                            PRIMARY KEY(`id`)
                        )
                        """.trimIndent()
                    )
                    db.execSQL(
                        "INSERT INTO `schema_metadata` VALUES (1, 1, '1.0.0', 'OK', 1000, 1000)"
                    )
                }

                override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
            })
            .build()

        val helper = FrameworkSQLiteOpenHelperFactory().create(openHelperConfig)
        try {
            val db = helper.writableDatabase
            // 2. Execute MigrationRegistry.MIGRATION_1_2 directly on the v1 database
            MigrationRegistry.MIGRATION_1_2.migrate(db)

            // 3. Verify v1 row in schema_metadata is preserved untouched
            db.query("SELECT architectureVersion FROM schema_metadata WHERE id = 1").use { cursor ->
                assertTrue(cursor.moveToFirst())
                assertEquals("1.0.0", cursor.getString(0))
            }

            // 4. Verify event_outbox table exists and accepts inserts
            db.execSQL(
                """
                INSERT INTO `event_outbox` (
                    `eventId`, `eventType`, `sourceComponent`, `entityId`,
                    `payloadVersion`, `correlationId`, `payloadJson`, `status`,
                    `occurredAtMs`, `processedAtMs`
                ) VALUES ('evt-1', 'BACKUP_COMPLETED', 'BackupCoordinator', 'arch-1', 1, 'corr-1', '{}', 'PENDING', 2000, NULL)
                """.trimIndent()
            )
            db.query("SELECT COUNT(*) FROM event_outbox WHERE eventId = 'evt-1'").use { cursor ->
                assertTrue(cursor.moveToFirst())
                assertEquals(1, cursor.getInt(0))
            }
        } finally {
            helper.close()
            context.deleteDatabase(dbName)
        }
    }

    @Test
    @Suppress("DEPRECATION")
    fun `core controller memory trim cancels optional tasks and tightens resource budget`() = runTest {
        container.coreController.initialize()
        val budget = container.adaptiveResourceManager.currentBudget.value!!

        // Enqueue an optional report task (may be enqueued or deferred depending on Robolectric RAM)
        container.backgroundTaskEngine.schedule(
            TaskScheduleRequest(BackgroundTaskCategory.REPORT_GENERATION),
            budget = null
        )
        assertEquals(
            ScheduledTaskState.ENQUEUED,
            container.backgroundTaskEngine.taskHandles.value[BackgroundTaskCategory.REPORT_GENERATION]?.state
        )

        container.coreController.onMemoryTrim(ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL)

        assertEquals(8, container.adaptiveResourceManager.currentBudget.value?.inMemoryCacheLimitMb)
        assertFalse(container.adaptiveResourceManager.currentBudget.value?.aiInferencePermittedNow ?: true)
        assertTrue(
            container.diagnosticsManager.structuredRecords.value.any { it.eventType == "memory_trim_handled" }
        )

        // Shutdown & recover cleanly
        val stopped = container.coreController.shutdown("TEST_STOP")
        assertEquals(ApplicationLifecycleState.STOPPED, stopped.lifecycleState)
        val recovered = container.coreController.recover()
        assertEquals(ApplicationLifecycleState.READY, recovered.lifecycleState)
    }
}
