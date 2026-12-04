package com.example.core.configuration

import android.content.Context
import android.os.Build
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorSeverity
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import java.io.File

/**
 * Nine configuration domains defined by Blueprint Section 8.3.
 */
enum class ConfigDomain {
    APP,
    RUNTIME,
    PERFORMANCE,
    DATABASE,
    SECURITY,
    BACKUP,
    AI,
    DEVICE,
    FEATURE
}

enum class ConfigValueType {
    INT,
    BOOLEAN,
    STRING
}

enum class RollbackStrategy {
    PREVIOUS_VALUE,
    RESET_TO_DEFAULT
}

data class ConfigSettingSpec(
    val id: String,
    val domain: ConfigDomain,
    val valueType: ConfigValueType,
    val defaultValue: String,
    val minInt: Int? = null,
    val maxInt: Int? = null,
    val allowedValues: Set<String>? = null,
    val minApiLevel: Int = 24,
    val aiModifiable: Boolean = false,
    val rollbackStrategy: RollbackStrategy = RollbackStrategy.PREVIOUS_VALUE
)

data class ConfigEntryState(
    val spec: ConfigSettingSpec,
    val currentValue: String,
    val version: Int,
    val previousValue: String? = null,
    val lastUpdatedMs: Long = 0L
) {
    val canRollback: Boolean
        get() = previousValue != null && previousValue != currentValue
}

interface ConfigPersistenceStore {
    suspend fun readAll(): Map<String, String>
    suspend fun writeValue(key: String, value: String)
}

class DataStoreConfigPersistence(
    private val dataStore: DataStore<Preferences>
) : ConfigPersistenceStore {
    override suspend fun readAll(): Map<String, String> {
        val prefs = dataStore.data.first()
        return prefs.asMap().entries.associate { (k, v) -> k.name to v.toString() }
    }

    override suspend fun writeValue(key: String, value: String) {
        val prefKey = stringPreferencesKey(key)
        dataStore.edit { mutablePrefs ->
            mutablePrefs[prefKey] = value
        }
    }

    companion object {
        fun create(context: Context, fileName: String = "zaiko_config.preferences_pb"): DataStoreConfigPersistence {
            val store = PreferenceDataStoreFactory.create(
                scope = CoroutineScope(SupervisorJob() + Dispatchers.IO),
                produceFile = { File(context.filesDir, "datastore/$fileName") }
            )
            return DataStoreConfigPersistence(store)
        }
    }
}

class InMemoryConfigPersistence : ConfigPersistenceStore {
    private val backing = mutableMapOf<String, String>()
    override suspend fun readAll(): Map<String, String> = backing.toMap()
    override suspend fun writeValue(key: String, value: String) {
        backing[key] = value
    }
}

/**
 * Centralized, versioned, validated and rollback-capable Dynamic Configuration Engine.
 */
class ConfigurationManager(
    private val store: ConfigPersistenceStore,
    private val eventDispatcher: EventDispatcher,
    private val currentApiLevel: () -> Int = { Build.VERSION.SDK_INT }
) {
    private val specs: Map<String, ConfigSettingSpec> = defaultSpecs().associateBy { it.id }
    private val rollbackStacks = mutableMapOf<String, ArrayDeque<String>>()

    private val _entries = MutableStateFlow<Map<String, ConfigEntryState>>(
        specs.mapValues { (_, spec) ->
            ConfigEntryState(
                spec = spec,
                currentValue = spec.defaultValue,
                version = 1
            )
        }
    )
    val entries: StateFlow<Map<String, ConfigEntryState>> = _entries.asStateFlow()

    private val _configVersion = MutableStateFlow(1)
    val configVersion: StateFlow<Int> = _configVersion.asStateFlow()

    suspend fun load(): AppResult<Int> = runCatching {
        val persisted = store.readAll()
        val updated = _entries.value.toMutableMap()
        var loadedCount = 0
        persisted.forEach { (key, rawValue) ->
            val spec = specs[key] ?: return@forEach
            if (validateValue(spec, rawValue) is AppResult.Success) {
                val existing = updated[key] ?: return@forEach
                updated[key] = existing.copy(currentValue = rawValue)
                loadedCount++
            }
        }
        _entries.value = updated
        AppResult.Success(loadedCount)
    }.getOrElse { ex ->
        AppResult.Failure(
            AppError(
                code = "CONFIG_LOAD_FAILED",
                component = "ConfigurationManager",
                technicalMessage = ex.message ?: "Unable to read configuration store",
                severity = ErrorSeverity.WARNING
            )
        )
    }

    fun getInt(key: String): Int =
        _entries.value[key]?.currentValue?.toIntOrNull()
            ?: specs[key]?.defaultValue?.toIntOrNull()
            ?: 0

    fun getBoolean(key: String): Boolean =
        _entries.value[key]?.currentValue?.toBooleanStrictOrNull()
            ?: specs[key]?.defaultValue?.toBooleanStrictOrNull()
            ?: false

    fun getString(key: String): String =
        _entries.value[key]?.currentValue
            ?: specs[key]?.defaultValue
            ?: ""

    fun getEntry(key: String): ConfigEntryState? = _entries.value[key]

    fun listAll(): List<ConfigEntryState> =
        _entries.value.values.sortedWith(compareBy({ it.spec.domain.ordinal }, { it.spec.id }))

    suspend fun update(key: String, newValue: String): AppResult<ConfigEntryState> {
        val spec = specs[key] ?: return AppResult.Failure(
            AppError("CONFIG_UNKNOWN_KEY", "ConfigurationManager", "Unknown setting: $key")
        )
        val validation = validateValue(spec, newValue)
        if (validation is AppResult.Failure) return validation

        val current = _entries.value[key]!!
        if (current.currentValue == newValue) {
            return AppResult.Success(current)
        }

        val stack = rollbackStacks.getOrPut(key) { ArrayDeque() }
        stack.addLast(current.currentValue)
        if (stack.size > MAX_ROLLBACK_DEPTH) stack.removeFirst()

        store.writeValue(key, newValue)
        val nextVersion = current.version + 1
        val nextEntry = current.copy(
            currentValue = newValue,
            version = nextVersion,
            previousValue = current.currentValue,
            lastUpdatedMs = System.currentTimeMillis()
        )
        _entries.value = _entries.value + (key to nextEntry)
        _configVersion.value = _configVersion.value + 1

        eventDispatcher.publish(
            CoreEvent.ConfigurationUpdated(
                key = key,
                previousValue = current.currentValue,
                newValue = newValue,
                version = nextVersion,
                isRollback = false
            )
        )
        return AppResult.Success(nextEntry)
    }

    suspend fun rollback(key: String): AppResult<ConfigEntryState> {
        val spec = specs[key] ?: return AppResult.Failure(
            AppError("CONFIG_UNKNOWN_KEY", "ConfigurationManager", "Unknown setting: $key")
        )
        val current = _entries.value[key]!!
        val stack = rollbackStacks[key]
        val restoreValue = when (spec.rollbackStrategy) {
            RollbackStrategy.PREVIOUS_VALUE -> stack?.removeLastOrNull() ?: current.previousValue
            RollbackStrategy.RESET_TO_DEFAULT -> spec.defaultValue
        } ?: return AppResult.Failure(
            AppError(
                code = "CONFIG_NO_ROLLBACK_HISTORY",
                component = "ConfigurationManager",
                technicalMessage = "No rollback target for $key",
                severity = ErrorSeverity.INFO
            )
        )

        store.writeValue(key, restoreValue)
        val nextVersion = current.version + 1
        val nextPrevious = stack?.lastOrNull()
        val restored = current.copy(
            currentValue = restoreValue,
            version = nextVersion,
            previousValue = nextPrevious,
            lastUpdatedMs = System.currentTimeMillis()
        )
        _entries.value = _entries.value + (key to restored)
        _configVersion.value = _configVersion.value + 1

        eventDispatcher.publish(
            CoreEvent.ConfigurationUpdated(
                key = key,
                previousValue = current.currentValue,
                newValue = restoreValue,
                version = nextVersion,
                isRollback = true
            )
        )
        return AppResult.Success(restored)
    }

    fun validateValue(spec: ConfigSettingSpec, candidate: String): AppResult<Unit> {
        if (currentApiLevel() < spec.minApiLevel) {
            return AppResult.Failure(
                AppError(
                    code = "CONFIG_API_INCOMPATIBLE",
                    component = "ConfigurationManager",
                    technicalMessage = "Setting ${spec.id} requires API ${spec.minApiLevel}"
                )
            )
        }
        return when (spec.valueType) {
            ConfigValueType.INT -> {
                val parsed = candidate.toIntOrNull()
                    ?: return AppResult.Failure(
                        AppError("CONFIG_INVALID_TYPE", "ConfigurationManager", "${spec.id} expects INT")
                    )
                if (spec.minInt != null && parsed < spec.minInt) {
                    return AppResult.Failure(
                        AppError(
                            code = "CONFIG_BELOW_MIN",
                            component = "ConfigurationManager",
                            technicalMessage = "${spec.id} value $parsed < min ${spec.minInt}"
                        )
                    )
                }
                if (spec.maxInt != null && parsed > spec.maxInt) {
                    return AppResult.Failure(
                        AppError(
                            code = "CONFIG_ABOVE_MAX",
                            component = "ConfigurationManager",
                            technicalMessage = "${spec.id} value $parsed > max ${spec.maxInt}"
                        )
                    )
                }
                AppResult.Success(Unit)
            }
            ConfigValueType.BOOLEAN -> {
                if (candidate != "true" && candidate != "false") {
                    AppResult.Failure(
                        AppError("CONFIG_INVALID_TYPE", "ConfigurationManager", "${spec.id} expects BOOLEAN")
                    )
                } else {
                    AppResult.Success(Unit)
                }
            }
            ConfigValueType.STRING -> {
                if (spec.allowedValues != null && candidate !in spec.allowedValues) {
                    AppResult.Failure(
                        AppError(
                            code = "CONFIG_DISALLOWED_VALUE",
                            component = "ConfigurationManager",
                            technicalMessage = "${spec.id} value '$candidate' not in allowed set"
                        )
                    )
                } else {
                    AppResult.Success(Unit)
                }
            }
        }
    }

    companion object {
        private const val MAX_ROLLBACK_DEPTH = 8

        const val KEY_APP_LOCALE = "app.primary_locale"
        const val KEY_RUNTIME_MAX_BG_JOBS = "runtime.max_concurrent_jobs"
        const val KEY_PERF_CACHE_BUDGET_MB = "performance.cache_budget_mb"
        const val KEY_DB_SLOW_QUERY_MS = "database.slow_query_threshold_ms"
        const val KEY_SECURITY_AUDIT_REDACTION = "security.audit_redaction_enabled"
        const val KEY_BACKUP_RETENTION_COUNT = "backup.max_retained_archives"
        const val KEY_AI_MAX_TOKEN_BUDGET = "ai.inference_token_budget"
        const val KEY_DEVICE_THERMAL_GUARD = "device.thermal_guard_enabled"
        const val KEY_FEATURE_MODULES_LOCKED = "feature.phase1_modules_reserved"

        fun defaultSpecs(): List<ConfigSettingSpec> = listOf(
            ConfigSettingSpec(
                id = KEY_APP_LOCALE,
                domain = ConfigDomain.APP,
                valueType = ConfigValueType.STRING,
                defaultValue = "tr-TR",
                allowedValues = setOf("tr-TR"),
                aiModifiable = false
            ),
            ConfigSettingSpec(
                id = KEY_RUNTIME_MAX_BG_JOBS,
                domain = ConfigDomain.RUNTIME,
                valueType = ConfigValueType.INT,
                defaultValue = "2",
                minInt = 1,
                maxInt = 4,
                aiModifiable = true
            ),
            ConfigSettingSpec(
                id = KEY_PERF_CACHE_BUDGET_MB,
                domain = ConfigDomain.PERFORMANCE,
                valueType = ConfigValueType.INT,
                defaultValue = "32",
                minInt = 8,
                maxInt = 64,
                aiModifiable = true
            ),
            ConfigSettingSpec(
                id = KEY_DB_SLOW_QUERY_MS,
                domain = ConfigDomain.DATABASE,
                valueType = ConfigValueType.INT,
                defaultValue = "120",
                minInt = 40,
                maxInt = 500,
                aiModifiable = true
            ),
            ConfigSettingSpec(
                id = KEY_SECURITY_AUDIT_REDACTION,
                domain = ConfigDomain.SECURITY,
                valueType = ConfigValueType.BOOLEAN,
                defaultValue = "true",
                aiModifiable = false
            ),
            ConfigSettingSpec(
                id = KEY_BACKUP_RETENTION_COUNT,
                domain = ConfigDomain.BACKUP,
                valueType = ConfigValueType.INT,
                defaultValue = "5",
                minInt = 2,
                maxInt = 20,
                aiModifiable = true
            ),
            ConfigSettingSpec(
                id = KEY_AI_MAX_TOKEN_BUDGET,
                domain = ConfigDomain.AI,
                valueType = ConfigValueType.INT,
                defaultValue = "512",
                minInt = 128,
                maxInt = 1024,
                aiModifiable = true
            ),
            ConfigSettingSpec(
                id = KEY_DEVICE_THERMAL_GUARD,
                domain = ConfigDomain.DEVICE,
                valueType = ConfigValueType.BOOLEAN,
                defaultValue = "true",
                minApiLevel = 24,
                aiModifiable = false
            ),
            ConfigSettingSpec(
                id = KEY_FEATURE_MODULES_LOCKED,
                domain = ConfigDomain.FEATURE,
                valueType = ConfigValueType.BOOLEAN,
                defaultValue = "true",
                aiModifiable = false
            )
        )
    }
}
