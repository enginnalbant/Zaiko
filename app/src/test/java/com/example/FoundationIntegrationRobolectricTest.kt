package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.bootstrap.DependencyContainer
import com.example.core.common.AppResult
import com.example.core.configuration.ConfigurationManager
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.core.policy.PolicyVerdict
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
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class FoundationIntegrationRobolectricTest {

    private lateinit var container: DependencyContainer

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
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
    fun `seven step bootstrap completes deterministically without AI model installed`() = runTest {
        val bootState = container.startupCoordinator.bootstrap()

        assertTrue(bootState.isCompleted)
        assertEquals(7, bootState.steps.size)
        assertTrue(bootState.steps.all { it.succeeded })
        assertTrue(bootState.aiEvaluationDispatchedAsync)
        assertTrue(container.serviceRegistry.count() >= 15)
        assertFalse(container.aiRuntimeManager.status.value.modelInstalled)

        val archValidation = container.architectureValidator.validate()
        assertTrue(
            "Expected all architecture checks to pass: ${archValidation.checks}",
            archValidation.allPassed
        )
    }

    @Test
    fun `room database health check and query monitor track integrity and metrics`() = runTest {
        container.startupCoordinator.bootstrap()

        val reportResult = container.runHealthCheckUseCase()
        assertTrue(reportResult is AppResult.Success)
        val report = (reportResult as AppResult.Success).value
        assertTrue(report.isHealthy)
        assertEquals(com.example.core.database.ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION, report.schemaVersion)
        assertTrue(container.queryMonitor.metrics.value.totalQueries >= 2)
        assertEquals(0, container.queryMonitor.metrics.value.failedQueries)
    }

    @Test
    fun `security engine encrypts local secret and redacts sensitive logs`() {
        val status = container.securityEngine.initialize()
        assertTrue(status.sandboxIsolated)
        assertTrue(status.keystoreActive)
        assertTrue(status.permissionAuditPassed)

        val plain = "zaiko-integrity-token-2026".toByteArray(Charsets.UTF_8)
        val encrypted = container.securityEngine.encryptLocalSecret(plain)
        val decrypted = container.securityEngine.decryptLocalSecret(encrypted)
        assertEquals("zaiko-integrity-token-2026", String(decrypted, Charsets.UTF_8))

        val redacted = container.securityEngine.redactSensitiveLog("Backup failed password=SuperSecret123 key=ABC999")
        assertFalse(redacted.contains("SuperSecret123"))
        assertFalse(redacted.contains("ABC999"))
        assertTrue(redacted.contains("[REDACTED]"))
    }

    @Test
    fun `portable encrypted backup round trip verifies password and detects tampering`() = runTest {
        container.startupCoordinator.bootstrap()

        val backupResult = container.runEncryptedBackupUseCase("ZaikoKurtarma2026!")
        assertTrue("Backup should succeed: $backupResult", backupResult is AppResult.Success)
        val report = (backupResult as AppResult.Success).value
        assertTrue(report.restoreDryRunVerified)
        assertEquals(9, report.stepsCompleted)

        val archiveFile = File(report.archiveFilePath)
        assertTrue(archiveFile.exists())

        // Wrong recovery password must fail decryption
        val wrongPwdResult = container.backupCoordinator.verifyBackupArchive(archiveFile, "YanlisParola99")
        assertTrue(wrongPwdResult is AppResult.Failure)

        // Tampering with archive bytes must fail SHA-256 verification
        val originalBytes = archiveFile.readBytes()
        val tampered = originalBytes.copyOf()
        tampered[tampered.lastIndex] = (tampered[tampered.lastIndex].toInt() xor 0x01).toByte()
        archiveFile.writeBytes(tampered)

        val tamperedResult = container.backupCoordinator.verifyBackupArchive(
            archiveFile = archiveFile,
            recoveryPassword = "ZaikoKurtarma2026!",
            expectedOuterSha256 = report.sha256Hex
        )
        assertTrue(tamperedResult is AppResult.Failure)
        assertEquals("RESTORE_OUTER_HASH_MISMATCH", (tamperedResult as AppResult.Failure).error.code)
    }

    @Test
    fun `supervisor pipeline applies permitted optimization and rolls back cleanly while blocking schema probe`() = runTest {
        container.startupCoordinator.bootstrap()
        val initialCache = container.configurationManager.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB)

        val analysisResult = container.runSupervisorAnalysisUseCase()
        assertTrue(analysisResult is AppResult.Success)
        val report = (analysisResult as AppResult.Success).value
        assertEquals(7, report.areaStatuses.size)

        // Verify PolicyEngine blocked the protected-domain probe
        val blockedProbe = report.recommendations.firstOrNull {
            it.policyEvaluation.verdict == PolicyVerdict.BLOCKED_PROTECTED_DOMAIN
        }
        assertTrue("Expected protected-domain probe to be blocked", blockedProbe != null)

        // Apply permitted bounded cache optimization
        val permitted = report.recommendations.first { it.policyEvaluation.canExecuteConfigChange }
        val applyResult = container.applyOptimizationUseCase(permitted.recommendation)
        assertTrue(applyResult is AppResult.Success)
        val receipt = (applyResult as AppResult.Success).value
        assertEquals(
            permitted.recommendation.proposedValue!!.toInt(),
            container.configurationManager.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB)
        )

        // Rollback must restore exact previous value
        val rollbackResult = container.optimizationExecutor.rollback(
            optimizationId = receipt.optimizationId,
            settingKey = receipt.settingKey
        )
        assertTrue(rollbackResult is AppResult.Success)
        assertEquals(initialCache, container.configurationManager.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB))
    }

    @Test
    fun `structured recommendation parser validates schema and rejects contradictory JSON`() {
        val validJson = """
            {
              "analysis_type": "performance",
              "severity": "warning",
              "component": "database",
              "issue": "high_query_latency",
              "evidence": { "average_latency_ms": 180, "observed_queries": 42 },
              "recommendation": { "action": "review_indexes", "automatic_execution": false },
              "requires_approval": true
            }
        """.trimIndent()
        val parsed = com.example.core.ai.inference.StructuredRecommendationParser.parseAndValidate(validJson)
        assertTrue(parsed is AppResult.Success)
        assertEquals("review_indexes", (parsed as AppResult.Success).value.action)

        val contradictoryJson = """
            {
              "analysis_type": "performance",
              "severity": "warning",
              "component": "database",
              "issue": "high_query_latency",
              "evidence": { "average_latency_ms": 180 },
              "recommendation": { "action": "review_indexes", "automatic_execution": true },
              "requires_approval": true
            }
        """.trimIndent()
        val bad = com.example.core.ai.inference.StructuredRecommendationParser.parseAndValidate(contradictoryJson)
        assertTrue(bad is AppResult.Failure)
        assertEquals("SCHEMA_CONTRADICTORY_EXECUTION", (bad as AppResult.Failure).error.code)
    }
}
