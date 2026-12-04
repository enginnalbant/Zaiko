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
import com.example.core.device.DeviceCapabilities
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.resources.OperatingProfile
import com.example.core.resources.ResourceBudget
import com.example.core.resources.ResourcePressure
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import java.io.File

/**
 * Ten centralized configuration domains defined by Blueprint Section 2.2.E:
 * ApplicationConfig, DeviceConfig, ResourceConfig, DatabaseConfig, SecurityConfig,
 * BackupConfig, NotificationConfig, AIConfig, AnalyticsConfig, FeatureConfig.
 */
enum class ConfigDomain {
    APPLICATION,
    DEVICE,
    RESOURCE,
    DATABASE,
    SECURITY,
    BACKUP,
    NOTIFICATION,
    AI,
    ANALYTICS,
    FEATURE
}

enum class ConfigValueType {
    INT,
    BOOLEAN,
    STRING
}

enum class ConfigUpdatePolicy {
    IMMUTABLE,
    USER_CONTROLLED,
    POLICY_CONTROLLED_AI,
    SYSTEM_ADAPTIVE
}

enum class RollbackStrategy {
    PREVIOUS_VALUE,
    RESET_TO_DEFAULT
}

/**
 * Five adaptive configuration profiles defined by Blueprint Section 2.2.E.
 */
enum class ConfigProfile(val code: String) {
    BALANCED("BALANCED"),
    PERFORMANCE("PERFORMANCE"),
    BATTERY_SAVER("BATTERY_SAVER"),
    LOW_MEMORY("LOW_MEMORY"),
    AI_RESTRICTED("AI_RESTRICTED")
}

data class ConfigCompatibility(
    val minApiLevel: Int = 24,
    val maxApiLevel: Int? = null,
    val minAppVersionCode: Int = 1
)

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
    val updatePolicy: ConfigUpdatePolicy = if (aiModifiable) ConfigUpdatePolicy.POLICY_CONTROLLED_AI else ConfigUpdatePolicy.USER_CONTROLLED,
    val compatibility: ConfigCompatibility = ConfigCompatibility(minApiLevel = minApiLevel),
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
 * Centralized, versioned, validated, profile-aware and rollback-capable Configuration Engine.
 */
class ConfigurationManager(
    private val store: ConfigPersistenceStore,
    private val eventDispatcher: EventDispatcher,
    private val currentApiLevel: () -> Int = { Build.VERSION.SDK_INT }
) {
    private val specs: Map<String, ConfigSettingSpec> = defaultSpecs().associateBy { it.id }
    private val rollbackStacks = mutableMapOf<String, ArrayDeque<String>>()
    private val profileRollbackStack = ArrayDeque<ConfigProfile>()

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

    private val _activeProfile = MutableStateFlow(ConfigProfile.BALANCED)
    val activeProfile: StateFlow<ConfigProfile> = _activeProfile.asStateFlow()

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
        val persistedProfile = persisted[KEY_ACTIVE_PROFILE]
            ?.let { code -> ConfigProfile.entries.firstOrNull { it.code == code } }
        if (persistedProfile != null) {
            _activeProfile.value = persistedProfile
        }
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

    fun listByDomain(domain: ConfigDomain): List<ConfigEntryState> =
        _entries.value.values.filter { it.spec.domain == domain }.sortedBy { it.spec.id }

    fun coveredDomains(): Set<ConfigDomain> = specs.values.map { it.domain }.toSet()

    /**
     * Selects the appropriate starting configuration profile from detected hardware & resource state.
     */
    fun selectProfileForHardware(
        capabilities: DeviceCapabilities,
        budget: ResourceBudget
    ): ConfigProfile = when {
        capabilities.isLowRamDevice || capabilities.totalRamMb < 4096L -> ConfigProfile.LOW_MEMORY
        capabilities.batteryLevelPercent in 0..20 && !capabilities.isCharging -> ConfigProfile.BATTERY_SAVER
        budget.pressure == ResourcePressure.CRITICAL -> ConfigProfile.LOW_MEMORY
        !budget.aiInferencePermittedNow || budget.operatingProfile == OperatingProfile.PROFILE_C_RULES_ONLY -> ConfigProfile.AI_RESTRICTED
        budget.operatingProfile == OperatingProfile.PROFILE_A_FULL_AI && capabilities.totalRamMb >= 8192L -> ConfigProfile.PERFORMANCE
        else -> ConfigProfile.BALANCED
    }

    /**
     * Applies a validated configuration profile across bounded runtime/resource/AI settings.
     */
    suspend fun applyProfile(
        profile: ConfigProfile,
        initiatedByUser: Boolean = false
    ): AppResult<ConfigProfile> {
        val previous = _activeProfile.value
        val overrides = profileOverrides(profile)
        for ((key, value) in overrides) {
            val spec = specs[key] ?: continue
            val validation = validateValue(spec, value)
            if (validation is AppResult.Failure) return validation
        }

        if (previous != profile) {
            profileRollbackStack.addLast(previous)
            if (profileRollbackStack.size > MAX_ROLLBACK_DEPTH) profileRollbackStack.removeFirst()
        }

        for ((key, value) in overrides) {
            val res = update(key, value)
            if (res is AppResult.Failure) return res
        }

        store.writeValue(KEY_ACTIVE_PROFILE, profile.code)
        _activeProfile.value = profile
        eventDispatcher.publish(
            CoreEvent.ConfigProfileApplied(
                previousProfile = previous.code,
                newProfile = profile.code,
                initiatedByUser = initiatedByUser
            )
        )
        return AppResult.Success(profile)
    }

    suspend fun rollbackProfile(): AppResult<ConfigProfile> {
        val currentProfile = _activeProfile.value
        val previous = profileRollbackStack.removeLastOrNull()
            ?: return AppResult.Failure(
                AppError(
                    code = "CONFIG_NO_PROFILE_ROLLBACK",
                    component = "ConfigurationManager",
                    technicalMessage = "No previous configuration profile to roll back to",
                    severity = ErrorSeverity.INFO
                )
            )
        val overrides = profileOverrides(previous)
        for ((key, value) in overrides) {
            val res = update(key, value)
            if (res is AppResult.Failure) return res
        }
        store.writeValue(KEY_ACTIVE_PROFILE, previous.code)
        _activeProfile.value = previous
        eventDispatcher.publish(
            CoreEvent.ConfigProfileApplied(
                previousProfile = currentProfile.code,
                newProfile = previous.code,
                initiatedByUser = true
            )
        )
        return AppResult.Success(previous)
    }

    suspend fun update(key: String, newValue: String): AppResult<ConfigEntryState> {
        val spec = specs[key] ?: return AppResult.Failure(
            AppError("CONFIG_UNKNOWN_KEY", "ConfigurationManager", "Unknown setting: $key")
        )
        if (spec.updatePolicy == ConfigUpdatePolicy.IMMUTABLE) {
            return AppResult.Failure(
                AppError("CONFIG_IMMUTABLE_SETTING", "ConfigurationManager", "Setting $key is immutable")
            )
        }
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
        val api = currentApiLevel()
        if (api < spec.compatibility.minApiLevel) {
            return AppResult.Failure(
                AppError(
                    code = "CONFIG_API_INCOMPATIBLE",
                    component = "ConfigurationManager",
                    technicalMessage = "Setting ${spec.id} requires API ${spec.compatibility.minApiLevel}"
                )
            )
        }
        val maxApi = spec.compatibility.maxApiLevel
        if (maxApi != null && api > maxApi) {
            return AppResult.Failure(
                AppError(
                    code = "CONFIG_API_INCOMPATIBLE",
                    component = "ConfigurationManager",
                    technicalMessage = "Setting ${spec.id} supports up to API $maxApi"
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
        const val KEY_ACTIVE_PROFILE = "resource.active_profile"
        const val KEY_RUNTIME_MAX_BG_JOBS = "runtime.max_concurrent_jobs"
        const val KEY_PERF_CACHE_BUDGET_MB = "performance.cache_budget_mb"
        const val KEY_DB_SLOW_QUERY_MS = "database.slow_query_threshold_ms"
        const val KEY_SECURITY_AUDIT_REDACTION = "security.audit_redaction_enabled"
        const val KEY_BACKUP_RETENTION_COUNT = "backup.max_retained_archives"
        const val KEY_NOTIFICATION_DEDUP_MINUTES = "notification.dedup_window_minutes"
        const val KEY_AI_MODELS_ENABLED = "ai.models_enabled"
        const val KEY_AI_MAX_TOKEN_BUDGET = "ai.inference_token_budget"
        const val KEY_ANALYTICS_SNAPSHOT_RETENTION_DAYS = "analytics.snapshot_retention_days"
        const val KEY_DEVICE_THERMAL_GUARD = "device.thermal_guard_enabled"
        const val KEY_FEATURE_MODULES_LOCKED = "feature.phase1_modules_reserved"

        fun profileOverrides(profile: ConfigProfile): Map<String, String> = when (profile) {
            ConfigProfile.BALANCED -> mapOf(
                KEY_RUNTIME_MAX_BG_JOBS to "2",
                KEY_PERF_CACHE_BUDGET_MB to "32",
                KEY_AI_MAX_TOKEN_BUDGET to "512"
            )
            ConfigProfile.PERFORMANCE -> mapOf(
                KEY_RUNTIME_MAX_BG_JOBS to "4",
                KEY_PERF_CACHE_BUDGET_MB to "64",
                KEY_AI_MAX_TOKEN_BUDGET to "1024"
            )
            ConfigProfile.BATTERY_SAVER -> mapOf(
                KEY_RUNTIME_MAX_BG_JOBS to "1",
                KEY_PERF_CACHE_BUDGET_MB to "16",
                KEY_AI_MAX_TOKEN_BUDGET to "256"
            )
            ConfigProfile.LOW_MEMORY -> mapOf(
                KEY_RUNTIME_MAX_BG_JOBS to "1",
                KEY_PERF_CACHE_BUDGET_MB to "8",
                KEY_AI_MAX_TOKEN_BUDGET to "128",
                KEY_AI_MODELS_ENABLED to "false"
            )
            ConfigProfile.AI_RESTRICTED -> mapOf(
                KEY_RUNTIME_MAX_BG_JOBS to "2",
                KEY_PERF_CACHE_BUDGET_MB to "24",
                KEY_AI_MAX_TOKEN_BUDGET to "256",
                KEY_AI_MODELS_ENABLED to "false"
            )
        }

        fun defaultSpecs(): List<ConfigSettingSpec> = listOf(
            ConfigSettingSpec(
                id = KEY_APP_LOCALE,
                domain = ConfigDomain.APPLICATION,
                valueType = ConfigValueType.STRING,
                defaultValue = "tr-TR",
                allowedValues = setOf("tr-TR"),
                aiModifiable = false,
                updatePolicy = ConfigUpdatePolicy.IMMUTABLE
            ),
            ConfigSettingSpec(
                id = KEY_DEVICE_THERMAL_GUARD,
                domain = ConfigDomain.DEVICE,
                valueType = ConfigValueType.BOOLEAN,
                defaultValue = "true",
                minApiLevel = 24,
                aiModifiable = false,
                updatePolicy = ConfigUpdatePolicy.USER_CONTROLLED
            ),
            ConfigSettingSpec(
                id = KEY_ACTIVE_PROFILE,
                domain = ConfigDomain.RESOURCE,
                valueType = ConfigValueType.STRING,
                defaultValue = ConfigProfile.BALANCED.code,
                allowedValues = ConfigProfile.entries.map { it.code }.toSet(),
                aiModifiable = false,
                updatePolicy = ConfigUpdatePolicy.SYSTEM_ADAPTIVE
            ),
            ConfigSettingSpec(
                id = KEY_RUNTIME_MAX_BG_JOBS,
                domain = ConfigDomain.RESOURCE,
                valueType = ConfigValueType.INT,
                defaultValue = "2",
                minInt = 1,
                maxInt = 4,
                aiModifiable = true,
                updatePolicy = ConfigUpdatePolicy.POLICY_CONTROLLED_AI
            ),
            ConfigSettingSpec(
                id = KEY_PERF_CACHE_BUDGET_MB,
                domain = ConfigDomain.RESOURCE,
                valueType = ConfigValueType.INT,
                defaultValue = "32",
                minInt = 8,
                maxInt = 64,
                aiModifiable = true,
                updatePolicy = ConfigUpdatePolicy.POLICY_CONTROLLED_AI
            ),
            ConfigSettingSpec(
                id = KEY_DB_SLOW_QUERY_MS,
                domain = ConfigDomain.DATABASE,
                valueType = ConfigValueType.INT,
                defaultValue = "120",
                minInt = 40,
                maxInt = 500,
                aiModifiable = true,
                updatePolicy = ConfigUpdatePolicy.POLICY_CONTROLLED_AI
            ),
            ConfigSettingSpec(
                id = KEY_SECURITY_AUDIT_REDACTION,
                domain = ConfigDomain.SECURITY,
                valueType = ConfigValueType.BOOLEAN,
                defaultValue = "true",
                aiModifiable = false,
                updatePolicy = ConfigUpdatePolicy.IMMUTABLE
            ),
            ConfigSettingSpec(
                id = KEY_BACKUP_RETENTION_COUNT,
                domain = ConfigDomain.BACKUP,
                valueType = ConfigValueType.INT,
                defaultValue = "5",
                minInt = 2,
                maxInt = 20,
                aiModifiable = true,
                updatePolicy = ConfigUpdatePolicy.POLICY_CONTROLLED_AI
            ),
            ConfigSettingSpec(
                id = KEY_NOTIFICATION_DEDUP_MINUTES,
                domain = ConfigDomain.NOTIFICATION,
                valueType = ConfigValueType.INT,
                defaultValue = "60",
                minInt = 5,
                maxInt = 1440,
                aiModifiable = true,
                updatePolicy = ConfigUpdatePolicy.POLICY_CONTROLLED_AI
            ),
            ConfigSettingSpec(
                id = KEY_AI_MODELS_ENABLED,
                domain = ConfigDomain.AI,
                valueType = ConfigValueType.BOOLEAN,
                defaultValue = "false",
                aiModifiable = false,
                updatePolicy = ConfigUpdatePolicy.USER_CONTROLLED
            ),
            ConfigSettingSpec(
                id = KEY_AI_MAX_TOKEN_BUDGET,
                domain = ConfigDomain.AI,
                valueType = ConfigValueType.INT,
                defaultValue = "512",
                minInt = 128,
                maxInt = 1024,
                aiModifiable = true,
                updatePolicy = ConfigUpdatePolicy.POLICY_CONTROLLED_AI
            ),
            ConfigSettingSpec(
                id = KEY_ANALYTICS_SNAPSHOT_RETENTION_DAYS,
                domain = ConfigDomain.ANALYTICS,
                valueType = ConfigValueType.INT,
                defaultValue = "90",
                minInt = 30,
                maxInt = 365,
                aiModifiable = true,
                updatePolicy = ConfigUpdatePolicy.POLICY_CONTROLLED_AI
            ),
            ConfigSettingSpec(
                id = KEY_FEATURE_MODULES_LOCKED,
                domain = ConfigDomain.FEATURE,
                valueType = ConfigValueType.BOOLEAN,
                defaultValue = "true",
                aiModifiable = false,
                updatePolicy = ConfigUpdatePolicy.IMMUTABLE
            )
        )
    }
}
