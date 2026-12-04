package com.example.core.common

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.ConcurrentHashMap

/**
 * Typed domain/infrastructure result wrapper avoiding unchecked exceptions across boundaries.
 */
sealed interface AppResult<out T> {
    data class Success<T>(val value: T) : AppResult<T>
    data class Failure(val error: AppError) : AppResult<Nothing>
}

enum class ErrorSeverity {
    INFO,
    WARNING,
    ERROR,
    CRITICAL
}

data class AppError(
    val code: String,
    val component: String,
    val technicalMessage: String,
    val severity: ErrorSeverity = ErrorSeverity.ERROR,
    val recoverable: Boolean = true,
    val timestampMs: Long = System.currentTimeMillis()
)

interface AppClock {
    fun nowMs(): Long
    fun elapsedRealtimeMs(): Long
}

class SystemAppClock : AppClock {
    override fun nowMs(): Long = System.currentTimeMillis()
    override fun elapsedRealtimeMs(): Long = android.os.SystemClock.elapsedRealtime()
}

/**
 * Centralized error collector keeping a bounded ring buffer of sanitized technical errors.
 */
class ErrorManager(
    private val maxStoredErrors: Int = 50,
    private val clock: AppClock = SystemAppClock()
) {
    private val _recentErrors = MutableStateFlow<List<AppError>>(emptyList())
    val recentErrors: StateFlow<List<AppError>> = _recentErrors.asStateFlow()

    fun report(
        code: String,
        component: String,
        technicalMessage: String,
        severity: ErrorSeverity = ErrorSeverity.ERROR,
        recoverable: Boolean = true
    ): AppError {
        val sanitized = technicalMessage
            .replace(Regex("password\\s*=\\s*[^\\s,;]+", RegexOption.IGNORE_CASE), "password=[REDACTED]")
            .replace(Regex("key\\s*=\\s*[^\\s,;]+", RegexOption.IGNORE_CASE), "key=[REDACTED]")
            .take(240)
        val entry = AppError(
            code = code,
            component = component,
            technicalMessage = sanitized,
            severity = severity,
            recoverable = recoverable,
            timestampMs = clock.nowMs()
        )
        _recentErrors.value = (_recentErrors.value + entry).takeLast(maxStoredErrors)
        return entry
    }

    fun clear() {
        _recentErrors.value = emptyList()
    }
}

data class InfrastructureVersions(
    val appVersionName: String,
    val appVersionCode: Int,
    val architectureVersion: String,
    val configSchemaVersion: Int,
    val databaseSchemaVersion: Int,
    val backupFormatVersion: Int,
    val aiContractVersion: String
)

class VersionManager(
    val versions: InfrastructureVersions = InfrastructureVersions(
        appVersionName = "1.0.0-foundation",
        appVersionCode = 1,
        architectureVersion = "1.0.0",
        configSchemaVersion = 1,
        databaseSchemaVersion = 1,
        backupFormatVersion = 1,
        aiContractVersion = "1.0.0"
    )
)

/**
 * Controlled discovery registry for permitted Layer 2 core services.
 */
class ServiceRegistry {
    private val services = ConcurrentHashMap<String, Any>()
    private val _registeredIds = MutableStateFlow<Set<String>>(emptySet())
    val registeredIds: StateFlow<Set<String>> = _registeredIds.asStateFlow()

    fun <T : Any> register(serviceId: String, instance: T) {
        services[serviceId] = instance
        _registeredIds.value = services.keys.toSet()
    }

    @Suppress("UNCHECKED_CAST")
    fun <T : Any> resolve(serviceId: String, type: Class<T>): T? {
        val candidate = services[serviceId] ?: return null
        return if (type.isInstance(candidate)) candidate as T else null
    }

    fun isRegistered(serviceId: String): Boolean = services.containsKey(serviceId)

    fun count(): Int = services.size
}

enum class SystemCapability {
    OFFLINE_SQLITE_STORAGE,
    ANDROID_KEYSTORE_CRYPTO,
    PORTABLE_ENCRYPTED_BACKUP,
    GPU_COMPUTE_AVAILABLE,
    THERMAL_API_SUPPORTED,
    ON_DEMAND_LOCAL_AI_ELIGIBLE,
    RESTRICTED_LOCAL_AI_ELIGIBLE,
    BACKGROUND_MAINTENANCE_ELIGIBLE,
    NETWORK_REACHABLE
}

/**
 * Central Capability Registry queried by core and future modules instead of assuming hardware specs.
 */
class CapabilityRegistry {
    private val _capabilities = MutableStateFlow<Map<SystemCapability, Boolean>>(
        SystemCapability.entries.associateWith { false }
    )
    val capabilities: StateFlow<Map<SystemCapability, Boolean>> = _capabilities.asStateFlow()

    fun updateAll(updated: Map<SystemCapability, Boolean>) {
        val merged = _capabilities.value.toMutableMap()
        merged.putAll(updated)
        _capabilities.value = merged
    }

    fun setCapability(capability: SystemCapability, supported: Boolean) {
        _capabilities.value = _capabilities.value + (capability to supported)
    }

    fun isSupported(capability: SystemCapability): Boolean =
        _capabilities.value[capability] == true

    fun supportedList(): List<SystemCapability> =
        _capabilities.value.filterValues { it }.keys.toList()
}
