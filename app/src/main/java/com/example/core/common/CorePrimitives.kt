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
 * Pure JVM sensitive-data redactor shared by ErrorManager, LoggingService, and DiagnosticsManager.
 */
object SensitiveDataRedactor {
    private val SENSITIVE_PATTERN = Regex(
        "(password|parola|sifre|token|secret|key|credential|authorization)\\s*[:=]\\s*[^\\s,;\"'}]+",
        RegexOption.IGNORE_CASE
    )

    fun redact(raw: String, maxLength: Int = 300): String =
        raw.replace(SENSITIVE_PATTERN, "$1=[REDACTED]").take(maxLength)
}

/**
 * Pure-Kotlin JSON object serializer safe in both Android runtime and pure JVM unit tests.
 */
object CoreJson {
    fun escape(value: String): String = buildString(value.length + 8) {
        for (ch in value) {
            when (ch) {
                '\\' -> append("\\\\")
                '"' -> append("\\\"")
                '\n' -> append("\\n")
                '\r' -> append("\\r")
                '\t' -> append("\\t")
                else -> append(ch)
            }
        }
    }

    fun encodeObject(entries: Map<String, Any?>): String = buildString {
        append('{')
        var first = true
        for ((k, v) in entries) {
            if (!first) append(',')
            first = false
            append('"').append(escape(k)).append("\":")
            when (v) {
                null -> append("null")
                is Number, is Boolean -> append(v.toString())
                else -> append('"').append(escape(v.toString())).append('"')
            }
        }
        append('}')
    }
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
        val sanitized = SensitiveDataRedactor.redact(technicalMessage, maxLength = 240)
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

    fun frequencyByComponent(): Map<String, Int> =
        _recentErrors.value.groupingBy { it.component }.eachCount()

    fun frequencyBySeverity(): Map<ErrorSeverity, Int> =
        _recentErrors.value.groupingBy { it.severity }.eachCount()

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
        appVersionName = "3.0.0-inventory-stage1",
        appVersionCode = 3,
        architectureVersion = "3.0.0",
        configSchemaVersion = 2,
        databaseSchemaVersion = 3,
        backupFormatVersion = 1,
        aiContractVersion = "2.0.0"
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
