package com.example.core.services

import com.example.core.ai.runtime.AiAgentRole
import com.example.core.ai.runtime.AiRuntimeManager
import com.example.core.ai.runtime.AiRuntimeStatus
import com.example.core.backup.BackupCoordinator
import com.example.core.backup.BackupExecutionReport
import com.example.core.backup.RestoreVerificationReport
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorSeverity
import com.example.core.common.SensitiveDataRedactor
import com.example.core.configuration.ConfigDomain
import com.example.core.configuration.ConfigEntryState
import com.example.core.configuration.ConfigProfile
import com.example.core.configuration.ConfigurationManager
import com.example.core.contracts.ValidationContract
import com.example.core.contracts.ValidationResult
import com.example.core.database.DatabaseInfrastructureRepository
import com.example.core.database.DatabaseIntegrityReport
import com.example.core.diagnostics.DiagnosticsManager
import com.example.core.resources.ResourceEngine
import com.example.core.security.SecurityEngine
import com.example.core.security.SecurityStatusSnapshot
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.File
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// =================================================================================================
// 1. Database Service
// =================================================================================================

interface DatabaseService : ManagedCoreService {
    suspend fun <T> runInTransaction(block: suspend () -> T): AppResult<T>
    suspend fun runIntegrityCheck(): AppResult<DatabaseIntegrityReport>
    fun databaseSizeBytes(): Long
}

class CoreDatabaseService(
    private val repository: DatabaseInfrastructureRepository
) : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_DATABASE,
        contractName = "DatabaseService",
        dependencies = emptySet(),
        isCritical = true
    )
), DatabaseService {
    override suspend fun <T> runInTransaction(block: suspend () -> T): AppResult<T> =
        repository.runInTransaction(block)

    override suspend fun runIntegrityCheck(): AppResult<DatabaseIntegrityReport> =
        repository.runIntegrityCheck()

    override fun databaseSizeBytes(): Long = repository.databaseSizeBytes()
}

// =================================================================================================
// 2. Configuration Service
// =================================================================================================

interface ConfigurationService : ManagedCoreService {
    val activeProfile: StateFlow<ConfigProfile>
    fun getInt(key: String): Int
    fun getBoolean(key: String): Boolean
    fun getString(key: String): String
    fun listByDomain(domain: ConfigDomain): List<ConfigEntryState>
    suspend fun update(key: String, value: String): AppResult<ConfigEntryState>
    suspend fun rollback(key: String): AppResult<ConfigEntryState>
    suspend fun applyProfile(profile: ConfigProfile, initiatedByUser: Boolean = false): AppResult<ConfigProfile>
}

class CoreConfigurationService(
    private val manager: ConfigurationManager
) : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_CONFIGURATION,
        contractName = "ConfigurationService",
        dependencies = emptySet(),
        isCritical = true
    )
), ConfigurationService {
    override val activeProfile: StateFlow<ConfigProfile> = manager.activeProfile

    override suspend fun onStart(): AppResult<Unit> =
        when (val loaded = manager.load()) {
            is AppResult.Success -> AppResult.Success(Unit)
            is AppResult.Failure -> loaded
        }

    override fun getInt(key: String): Int = manager.getInt(key)
    override fun getBoolean(key: String): Boolean = manager.getBoolean(key)
    override fun getString(key: String): String = manager.getString(key)
    override fun listByDomain(domain: ConfigDomain): List<ConfigEntryState> = manager.listByDomain(domain)
    override suspend fun update(key: String, value: String): AppResult<ConfigEntryState> = manager.update(key, value)
    override suspend fun rollback(key: String): AppResult<ConfigEntryState> = manager.rollback(key)
    override suspend fun applyProfile(profile: ConfigProfile, initiatedByUser: Boolean): AppResult<ConfigProfile> =
        manager.applyProfile(profile, initiatedByUser)
}

// =================================================================================================
// 3. Logging Service (centralized, bounded, always redacted)
// =================================================================================================

enum class LogLevel {
    DEBUG,
    INFO,
    WARNING,
    ERROR,
    CRITICAL
}

data class StructuredLogEntry(
    val id: String,
    val level: LogLevel,
    val component: String,
    val eventCode: String,
    val message: String,
    val timestampMs: Long
)

interface LoggingService : ManagedCoreService {
    val entries: StateFlow<List<StructuredLogEntry>>
    fun log(level: LogLevel, component: String, eventCode: String, message: String): StructuredLogEntry
    fun clear()
}

class CoreLoggingService(
    private val diagnosticsManager: DiagnosticsManager? = null,
    private val maxEntries: Int = 200
) : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_LOGGING,
        contractName = "LoggingService",
        dependencies = emptySet(),
        isCritical = true
    )
), LoggingService {
    private val _entries = MutableStateFlow<List<StructuredLogEntry>>(emptyList())
    override val entries: StateFlow<List<StructuredLogEntry>> = _entries.asStateFlow()

    override fun log(level: LogLevel, component: String, eventCode: String, message: String): StructuredLogEntry {
        val redacted = SensitiveDataRedactor.redact(message, maxLength = 260)
        val entry = StructuredLogEntry(
            id = UUID.randomUUID().toString(),
            level = level,
            component = component.take(64),
            eventCode = eventCode.take(64),
            message = redacted,
            timestampMs = System.currentTimeMillis()
        )
        _entries.value = (_entries.value + entry).takeLast(maxEntries)
        if (level == LogLevel.ERROR || level == LogLevel.CRITICAL) {
            diagnosticsManager?.recordStructuredEvent(
                eventType = eventCode,
                component = component,
                severity = level.name.lowercase(Locale.US),
                metadata = mapOf("message" to redacted)
            )
        }
        return entry
    }

    override fun clear() {
        _entries.value = emptyList()
    }
}

// =================================================================================================
// 4. Notification Service (shared in-app/system notification hub with duplicate suppression)
// =================================================================================================

enum class NotificationSeverity {
    INFO,
    WARNING,
    CRITICAL
}

data class ZaikoNotification(
    val id: String = UUID.randomUUID().toString(),
    val category: String,
    val titleTr: String,
    val bodyTr: String,
    val severity: NotificationSeverity,
    val relatedEntityId: String? = null,
    val deduplicationKey: String? = null,
    val createdAtMs: Long = System.currentTimeMillis(),
    val reviewed: Boolean = false
)

interface NotificationService : ManagedCoreService {
    val notifications: StateFlow<List<ZaikoNotification>>
    fun publish(notification: ZaikoNotification): Boolean
    fun markReviewed(notificationId: String)
    fun clearReviewed()
}

class CoreNotificationService(
    private val dedupWindowMinutesProvider: () -> Int = { 60 },
    private val maxStoredNotifications: Int = 100
) : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_NOTIFICATION,
        contractName = "NotificationService",
        dependencies = setOf(ServiceEngine.SERVICE_CONFIGURATION),
        isCritical = false
    )
), NotificationService {
    private val _notifications = MutableStateFlow<List<ZaikoNotification>>(emptyList())
    override val notifications: StateFlow<List<ZaikoNotification>> = _notifications.asStateFlow()

    override fun publish(notification: ZaikoNotification): Boolean {
        val dedupKey = notification.deduplicationKey
        if (dedupKey != null) {
            val windowMs = dedupWindowMinutesProvider().coerceAtLeast(1) * 60_000L
            val duplicateExists = _notifications.value.any { existing ->
                !existing.reviewed &&
                    existing.deduplicationKey == dedupKey &&
                    (notification.createdAtMs - existing.createdAtMs) in 0L..windowMs
            }
            if (duplicateExists) return false
        }
        val sanitized = notification.copy(
            titleTr = SensitiveDataRedactor.redact(notification.titleTr, 120),
            bodyTr = SensitiveDataRedactor.redact(notification.bodyTr, 280)
        )
        _notifications.value = (_notifications.value + sanitized).takeLast(maxStoredNotifications)
        return true
    }

    override fun markReviewed(notificationId: String) {
        _notifications.value = _notifications.value.map { item ->
            if (item.id == notificationId) item.copy(reviewed = true) else item
        }
    }

    override fun clearReviewed() {
        _notifications.value = _notifications.value.filterNot { it.reviewed }
    }
}

// =================================================================================================
// 5. Validation Service (shared input and business validation rules)
// =================================================================================================

interface ValidationService : ManagedCoreService {
    fun requireNonBlank(fieldName: String, value: String?, maxLength: Int = 256): ValidationResult
    fun requireInRange(fieldName: String, value: Long, min: Long, max: Long): ValidationResult
    fun requireNonNegativeMinorUnits(fieldName: String, minorUnits: Long): ValidationResult
    fun requireValidIdentifierCode(fieldName: String, code: String): ValidationResult
    fun requireIsoCurrencyCode(currencyCode: String): ValidationResult
    fun <T : Any> registerValidator(key: String, validator: ValidationContract<T>)
    fun <T : Any> validateWith(key: String, value: T): ValidationResult
}

class CoreValidationService : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_VALIDATION,
        contractName = "ValidationService",
        dependencies = emptySet(),
        isCritical = true
    )
), ValidationService {
    private val customValidators = ConcurrentHashMap<String, ValidationContract<*>>()

    override fun requireNonBlank(fieldName: String, value: String?, maxLength: Int): ValidationResult {
        if (value.isNullOrBlank()) {
            return ValidationResult.invalid("VALIDATION_BLANK", "$fieldName must not be blank")
        }
        if (value.length > maxLength) {
            return ValidationResult.invalid("VALIDATION_TOO_LONG", "$fieldName exceeds max length $maxLength")
        }
        return ValidationResult.valid()
    }

    override fun requireInRange(fieldName: String, value: Long, min: Long, max: Long): ValidationResult {
        if (value < min || value > max) {
            return ValidationResult.invalid("VALIDATION_OUT_OF_RANGE", "$fieldName ($value) must be within $min..$max")
        }
        return ValidationResult.valid()
    }

    override fun requireNonNegativeMinorUnits(fieldName: String, minorUnits: Long): ValidationResult {
        if (minorUnits < 0L) {
            return ValidationResult.invalid("VALIDATION_NEGATIVE_AMOUNT", "$fieldName must not be negative")
        }
        return ValidationResult.valid()
    }

    override fun requireValidIdentifierCode(fieldName: String, code: String): ValidationResult {
        val trimmed = code.trim()
        if (trimmed.length !in 2..64 || !IDENTIFIER_PATTERN.matches(trimmed)) {
            return ValidationResult.invalid(
                "VALIDATION_INVALID_IDENTIFIER",
                "$fieldName must be 2..64 chars using letters, digits, '.', '-', '_'"
            )
        }
        return ValidationResult.valid()
    }

    override fun requireIsoCurrencyCode(currencyCode: String): ValidationResult {
        val normalized = currencyCode.trim().uppercase(Locale.US)
        if (!ISO_CURRENCY_PATTERN.matches(normalized)) {
            return ValidationResult.invalid("VALIDATION_INVALID_CURRENCY", "Invalid ISO-4217 currency code: $currencyCode")
        }
        return ValidationResult.valid()
    }

    override fun <T : Any> registerValidator(key: String, validator: ValidationContract<T>) {
        customValidators[key] = validator
    }

    @Suppress("UNCHECKED_CAST")
    override fun <T : Any> validateWith(key: String, value: T): ValidationResult {
        val validator = customValidators[key] as? ValidationContract<T>
            ?: return ValidationResult.invalid("VALIDATOR_NOT_FOUND", "No validator registered for $key")
        return validator.validate(value)
    }

    companion object {
        private val IDENTIFIER_PATTERN = Regex("^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$")
        private val ISO_CURRENCY_PATTERN = Regex("^[A-Z]{3}$")
    }
}

// =================================================================================================
// 6. File Service (private sandbox file operations with traversal & low-storage protection)
// =================================================================================================

interface FileService : ManagedCoreService {
    fun writePrivateBytes(relativePath: String, data: ByteArray, isTemporary: Boolean = false): AppResult<File>
    fun readPrivateBytes(relativePath: String): AppResult<ByteArray>
    fun deletePrivateFile(relativePath: String): AppResult<Boolean>
    fun cleanupTempFiles(): Int
    fun computeSandboxUsageBytes(): Long
    fun sha256Hex(file: File): AppResult<String>
}

class CoreFileService(
    private val sandboxRootDir: File,
    private val resourceEngine: ResourceEngine? = null,
    private val diagnosticsManager: DiagnosticsManager? = null
) : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_FILE,
        contractName = "FileService",
        dependencies = emptySet(),
        isCritical = true
    )
), FileService {

    private val privateBaseDir: File
        get() = File(sandboxRootDir, "zaiko_private").apply { mkdirs() }

    private val tempDir: File
        get() = File(privateBaseDir, "tmp").apply { mkdirs() }

    override suspend fun onStart(): AppResult<Unit> {
        privateBaseDir.mkdirs()
        tempDir.mkdirs()
        diagnosticsManager?.recordSandboxStorageBytes(computeSandboxUsageBytes())
        return AppResult.Success(Unit)
    }

    override fun writePrivateBytes(relativePath: String, data: ByteArray, isTemporary: Boolean): AppResult<File> {
        if (isTemporary && resourceEngine?.currentBudget?.value?.limitTemporaryFiles == true) {
            return AppResult.Failure(
                AppError(
                    code = "FILE_TEMP_BLOCKED_LOW_STORAGE",
                    component = descriptor.serviceId,
                    technicalMessage = "Temporary file creation blocked due to low device storage",
                    severity = ErrorSeverity.WARNING
                )
            )
        }
        val targetResult = resolveSafePath(if (isTemporary) "tmp/$relativePath" else relativePath)
        if (targetResult is AppResult.Failure) return targetResult
        val target = (targetResult as AppResult.Success).value

        return runCatching {
            target.parentFile?.mkdirs()
            val staging = File(target.parentFile, "${target.name}.staging")
            staging.writeBytes(data)
            if (!staging.renameTo(target)) {
                staging.copyTo(target, overwrite = true)
                staging.delete()
            }
            diagnosticsManager?.recordSandboxStorageBytes(computeSandboxUsageBytes())
            AppResult.Success(target)
        }.getOrElse { ex ->
            AppResult.Failure(
                AppError("FILE_WRITE_FAILED", descriptor.serviceId, ex.message ?: "Unable to write sandbox file")
            )
        }
    }

    override fun readPrivateBytes(relativePath: String): AppResult<ByteArray> {
        val targetResult = resolveSafePath(relativePath)
        if (targetResult is AppResult.Failure) return targetResult
        val target = (targetResult as AppResult.Success).value
        if (!target.exists() || !target.isFile) {
            return AppResult.Failure(
                AppError("FILE_NOT_FOUND", descriptor.serviceId, "File does not exist: $relativePath")
            )
        }
        return runCatching { AppResult.Success(target.readBytes()) }.getOrElse { ex ->
            AppResult.Failure(AppError("FILE_READ_FAILED", descriptor.serviceId, ex.message ?: "Unable to read file"))
        }
    }

    override fun deletePrivateFile(relativePath: String): AppResult<Boolean> {
        val targetResult = resolveSafePath(relativePath)
        if (targetResult is AppResult.Failure) return targetResult
        val target = (targetResult as AppResult.Success).value
        val deleted = target.exists() && target.delete()
        diagnosticsManager?.recordSandboxStorageBytes(computeSandboxUsageBytes())
        return AppResult.Success(deleted)
    }

    override fun cleanupTempFiles(): Int {
        var deleted = 0
        tempDir.listFiles()?.forEach { file ->
            if (file.deleteRecursively()) deleted++
        }
        diagnosticsManager?.recordSandboxStorageBytes(computeSandboxUsageBytes())
        return deleted
    }

    override fun computeSandboxUsageBytes(): Long =
        privateBaseDir.walkTopDown().filter { it.isFile }.sumOf { it.length() }

    override fun sha256Hex(file: File): AppResult<String> = runCatching {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { input ->
            val buf = ByteArray(8192)
            while (true) {
                val read = input.read(buf)
                if (read <= 0) break
                digest.update(buf, 0, read)
            }
        }
        AppResult.Success(digest.digest().joinToString("") { "%02x".format(it) })
    }.getOrElse { ex ->
        AppResult.Failure(AppError("FILE_HASH_FAILED", descriptor.serviceId, ex.message ?: "SHA-256 failed"))
    }

    private fun resolveSafePath(relativePath: String): AppResult<File> {
        val cleaned = relativePath.trim().removePrefix("/")
        if (cleaned.isEmpty() || cleaned.contains("..")) {
            return AppResult.Failure(
                AppError(
                    code = "FILE_PATH_TRAVERSAL_BLOCKED",
                    component = descriptor.serviceId,
                    technicalMessage = "Disallowed sandbox path: $relativePath",
                    severity = ErrorSeverity.WARNING
                )
            )
        }
        val baseCanonical = privateBaseDir.canonicalPath
        val candidate = File(privateBaseDir, cleaned)
        val candidateCanonical = candidate.canonicalPath
        if (!candidateCanonical.startsWith(baseCanonical + File.separator) && candidateCanonical != baseCanonical) {
            return AppResult.Failure(
                AppError(
                    code = "FILE_PATH_TRAVERSAL_BLOCKED",
                    component = descriptor.serviceId,
                    technicalMessage = "Resolved path escapes private sandbox"
                )
            )
        }
        return AppResult.Success(candidate)
    }
}

// =================================================================================================
// 7. Backup Service
// =================================================================================================

interface BackupService : ManagedCoreService {
    suspend fun createAndVerifyBackup(
        recoveryPassword: String,
        configSnapshot: Map<String, String>
    ): AppResult<BackupExecutionReport>

    suspend fun verifyBackupArchive(
        archiveFile: File,
        recoveryPassword: String,
        expectedOuterSha256: String? = null
    ): AppResult<RestoreVerificationReport>
}

class CoreBackupService(
    private val coordinator: BackupCoordinator
) : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_BACKUP,
        contractName = "BackupService",
        dependencies = setOf(ServiceEngine.SERVICE_DATABASE, ServiceEngine.SERVICE_FILE),
        isCritical = false
    )
), BackupService {
    override suspend fun createAndVerifyBackup(
        recoveryPassword: String,
        configSnapshot: Map<String, String>
    ): AppResult<BackupExecutionReport> = coordinator.createAndVerifyBackup(recoveryPassword, configSnapshot)

    override suspend fun verifyBackupArchive(
        archiveFile: File,
        recoveryPassword: String,
        expectedOuterSha256: String?
    ): AppResult<RestoreVerificationReport> =
        coordinator.verifyBackupArchive(archiveFile, recoveryPassword, expectedOuterSha256)
}

// =================================================================================================
// 8. Search Service (Turkish-aware normalization + pluggable index provider for future FTS5)
// =================================================================================================

data class SearchDocument(
    val id: String,
    val domain: String,
    val title: String,
    val subtitle: String = "",
    val searchableTerms: List<String> = emptyList()
)

data class SearchHit(
    val document: SearchDocument,
    val score: Int
)

interface SearchIndexProvider {
    val domain: String
    suspend fun query(normalizedQuery: String, tokens: List<String>, limit: Int): List<SearchHit>
}

interface SearchService : ManagedCoreService {
    fun normalizeTurkish(text: String): String
    fun tokenize(text: String): List<String>
    fun registerProvider(provider: SearchIndexProvider)
    suspend fun search(query: String, domain: String? = null, limit: Int = 25): List<SearchHit>
}

class CoreSearchService : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_SEARCH,
        contractName = "SearchService",
        dependencies = emptySet(),
        isCritical = false
    )
), SearchService {
    private val providers = ConcurrentHashMap<String, SearchIndexProvider>()

    override fun normalizeTurkish(text: String): String {
        val lowered = text.trim().lowercase(TURKISH_LOCALE)
        return buildString(lowered.length) {
            for (ch in lowered) {
                when (ch) {
                    'ç' -> append('c')
                    'ğ' -> append('g')
                    'ı', 'İ', 'i' -> append('i')
                    'ö' -> append('o')
                    'ş' -> append('s')
                    'ü' -> append('u')
                    '\u0307' -> Unit // Combining dot above produced by lowercasing İ
                    else -> append(ch)
                }
            }
        }
    }

    override fun tokenize(text: String): List<String> =
        normalizeTurkish(text)
            .split(Regex("[^a-z0-9]+"))
            .filter { it.isNotEmpty() }
            .distinct()

    override fun registerProvider(provider: SearchIndexProvider) {
        providers[provider.domain] = provider
    }

    override suspend fun search(query: String, domain: String?, limit: Int): List<SearchHit> {
        val normalized = normalizeTurkish(query)
        val tokens = tokenize(query)
        if (normalized.isEmpty()) return emptyList()

        val targets = if (domain != null) {
            listOfNotNull(providers[domain])
        } else {
            providers.values.toList()
        }
        return targets
            .flatMap { it.query(normalized, tokens, limit) }
            .sortedByDescending { it.score }
            .take(limit)
    }

    companion object {
        private val TURKISH_LOCALE: Locale = Locale.forLanguageTag("tr-TR")
    }
}

// =================================================================================================
// 9. Permission Service (centralized internal authorization + Android OS permission audit)
// =================================================================================================

enum class ZaikoActorRole {
    SYSTEM_CORE,
    USER_OPERATOR,
    ARCHITECTURE_AI,
    OPERATIONAL_AI
}

enum class ZaikoPermission {
    READ_DIAGNOSTICS,
    READ_ARCHITECTURE_MANIFEST,
    READ_CONFIGURATION,
    WRITE_CONFIGURATION_USER,
    PROPOSE_CONFIGURATION_AI,
    READ_INVENTORY_SUMMARY,
    CREATE_DRAFT_ACTION,
    MUTATE_OPERATIONAL_DATA,
    EXECUTE_BACKUP,
    DELETE_HISTORICAL_RECORDS,
    ALTER_DATABASE_SCHEMA,
    EXECUTE_RAW_SQL,
    ACCESS_ENCRYPTION_KEYS
}

interface PermissionService : ManagedCoreService {
    fun isAuthorized(role: ZaikoActorRole, permission: ZaikoPermission): Boolean
    fun requireAuthorized(role: ZaikoActorRole, permission: ZaikoPermission): AppResult<Unit>
    fun osSecurityAudit(): SecurityStatusSnapshot?
}

class CorePermissionService(
    private val securityEngine: SecurityEngine? = null
) : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_PERMISSION,
        contractName = "PermissionService",
        dependencies = emptySet(),
        isCritical = true
    )
), PermissionService {

    override fun isAuthorized(role: ZaikoActorRole, permission: ZaikoPermission): Boolean =
        when (role) {
            ZaikoActorRole.SYSTEM_CORE -> permission != ZaikoPermission.EXECUTE_RAW_SQL
            ZaikoActorRole.USER_OPERATOR -> permission in setOf(
                ZaikoPermission.READ_DIAGNOSTICS,
                ZaikoPermission.READ_ARCHITECTURE_MANIFEST,
                ZaikoPermission.READ_CONFIGURATION,
                ZaikoPermission.WRITE_CONFIGURATION_USER,
                ZaikoPermission.READ_INVENTORY_SUMMARY,
                ZaikoPermission.CREATE_DRAFT_ACTION,
                ZaikoPermission.MUTATE_OPERATIONAL_DATA,
                ZaikoPermission.EXECUTE_BACKUP
            )
            ZaikoActorRole.ARCHITECTURE_AI -> permission in setOf(
                ZaikoPermission.READ_DIAGNOSTICS,
                ZaikoPermission.READ_ARCHITECTURE_MANIFEST,
                ZaikoPermission.READ_CONFIGURATION,
                ZaikoPermission.PROPOSE_CONFIGURATION_AI
            )
            ZaikoActorRole.OPERATIONAL_AI -> permission in setOf(
                ZaikoPermission.READ_INVENTORY_SUMMARY,
                ZaikoPermission.CREATE_DRAFT_ACTION
            )
        }

    override fun requireAuthorized(role: ZaikoActorRole, permission: ZaikoPermission): AppResult<Unit> =
        if (isAuthorized(role, permission)) {
            AppResult.Success(Unit)
        } else {
            AppResult.Failure(
                AppError(
                    code = "PERMISSION_DENIED",
                    component = descriptor.serviceId,
                    technicalMessage = "Role $role is not authorized for $permission",
                    severity = ErrorSeverity.WARNING
                )
            )
        }

    override fun osSecurityAudit(): SecurityStatusSnapshot? = securityEngine?.auditStatus()
}

// =================================================================================================
// 10. AI Gateway Service (controlled dual-AI entry point — works cleanly with both models disabled)
// =================================================================================================

data class AiGatewayRequest(
    val targetAgent: AiAgentRole,
    val requiredPermission: ZaikoPermission,
    val operationCode: String,
    val promptSummary: String
)

data class AiGatewayResponse(
    val targetAgent: AiAgentRole,
    val executedOnLlm: Boolean,
    val modeCode: String,
    val statusCode: String,
    val latencyMs: Long
)

interface AiGatewayService : ManagedCoreService {
    fun agentStatuses(): Map<AiAgentRole, AiRuntimeStatus>
    fun areBothModelsDisabled(): Boolean
    suspend fun dispatch(request: AiGatewayRequest): AppResult<AiGatewayResponse>
}

class CoreAiGatewayService(
    private val runtimeManager: AiRuntimeManager,
    private val permissionService: PermissionService,
    private val configurationManager: ConfigurationManager,
    private val resourceEngine: ResourceEngine,
    private val diagnosticsManager: DiagnosticsManager? = null
) : BaseManagedCoreService(
    ServiceDescriptor(
        serviceId = ServiceEngine.SERVICE_AI_GATEWAY,
        contractName = "AiGatewayService",
        dependencies = setOf(
            ServiceEngine.SERVICE_CONFIGURATION,
            ServiceEngine.SERVICE_PERMISSION
        ),
        isCritical = false
    )
), AiGatewayService {

    override fun agentStatuses(): Map<AiAgentRole, AiRuntimeStatus> =
        runtimeManager.agentStatuses.value

    override fun areBothModelsDisabled(): Boolean =
        !configurationManager.getBoolean(ConfigurationManager.KEY_AI_MODELS_ENABLED) ||
            runtimeManager.areBothModelsDisabled()

    override suspend fun dispatch(request: AiGatewayRequest): AppResult<AiGatewayResponse> {
        val startNs = System.nanoTime()
        val actorRole = when (request.targetAgent) {
            AiAgentRole.ARCHITECTURE_AI -> ZaikoActorRole.ARCHITECTURE_AI
            AiAgentRole.OPERATIONAL_AI -> ZaikoActorRole.OPERATIONAL_AI
        }

        // 1. Permission gate — never allow AI agents to exceed their isolated role permissions
        val auth = permissionService.requireAuthorized(actorRole, request.requiredPermission)
        if (auth is AppResult.Failure) {
            val elapsed = elapsedMs(startNs)
            diagnosticsManager?.recordAiInference(request.targetAgent.roleId, false, elapsed, "PERMISSION_DENIED")
            return auth
        }

        // 2. Global AI toggle & resource gate — gracefully fall back to deterministic rules when disabled
        val modelsEnabled = configurationManager.getBoolean(ConfigurationManager.KEY_AI_MODELS_ENABLED)
        val budget = resourceEngine.currentBudget.value
        val rolePermittedByResource = when (request.targetAgent) {
            AiAgentRole.ARCHITECTURE_AI -> budget?.architectureAiPermitted ?: false
            AiAgentRole.OPERATIONAL_AI -> budget?.operationalAiPermitted ?: false
        }

        if (!modelsEnabled) {
            val elapsed = elapsedMs(startNs)
            diagnosticsManager?.recordAiInference(request.targetAgent.roleId, true, elapsed, "DISABLED_RULES_FALLBACK")
            return AppResult.Success(
                AiGatewayResponse(
                    targetAgent = request.targetAgent,
                    executedOnLlm = false,
                    modeCode = "DISABLED_RULES_FALLBACK",
                    statusCode = "AI_MODELS_DISABLED_USE_DETERMINISTIC_RULES",
                    latencyMs = elapsed
                )
            )
        }

        if (!rolePermittedByResource) {
            val elapsed = elapsedMs(startNs)
            diagnosticsManager?.recordAiInference(request.targetAgent.roleId, true, elapsed, "RESOURCE_DEFERRED_RULES_FALLBACK")
            return AppResult.Success(
                AiGatewayResponse(
                    targetAgent = request.targetAgent,
                    executedOnLlm = false,
                    modeCode = "RESOURCE_DEFERRED_RULES_FALLBACK",
                    statusCode = "AI_SUSPENDED_BY_RESOURCE_BUDGET",
                    latencyMs = elapsed
                )
            )
        }

        val loaded = budget != null && runtimeManager.loadOnDemand(budget, request.targetAgent)
        val elapsed = elapsedMs(startNs)
        val mode = if (loaded) "LOCAL_LITERT_LM" else "MODEL_NOT_INSTALLED_RULES_FALLBACK"
        diagnosticsManager?.recordAiInference(request.targetAgent.roleId, true, elapsed, mode)

        return AppResult.Success(
            AiGatewayResponse(
                targetAgent = request.targetAgent,
                executedOnLlm = loaded,
                modeCode = mode,
                statusCode = if (loaded) "INFERENCE_READY" else "MODEL_UNAVAILABLE_FALLBACK",
                latencyMs = elapsed
            )
        )
    }

    private fun elapsedMs(startNs: Long): Long =
        ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(0L)
}
