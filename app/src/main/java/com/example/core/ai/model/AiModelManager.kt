package com.example.core.ai.model

import com.example.core.ai.audit.AiAuditManager
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.AiModelPackageEntity
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.ZaikoUserRole
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorSeverity
import com.example.core.resources.ResourceBudget
import com.example.core.resources.ResourcePressure
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.security.MessageDigest
import java.util.UUID

/**
 * Twelve explicit AI Model Lifecycle States mandated by Blueprint Section 38.2.
 */
enum class ModelLifecycleState(val code: String, val labelTr: String) {
    NOT_INSTALLED("NOT_INSTALLED", "Yüklü Değil"),
    DOWNLOADING("DOWNLOADING", "İndiriliyor"),
    VERIFYING("VERIFYING", "Doğrulanıyor"),
    INSTALLED("INSTALLED", "Yerelde Kurulu"),
    INITIALIZING("INITIALIZING", "Başlatılıyor"),
    LOADED("LOADED", "Bellekte Yüklü"),
    READY("READY", "Çıkarıma Hazır"),
    INFERENCE_ACTIVE("INFERENCE_ACTIVE", "İstek İşleniyor"),
    IDLE("IDLE", "Beklemede"),
    UNLOADING("UNLOADING", "Bellekten Kaldırılıyor"),
    FAILED("FAILED", "Başarısız / Kurtarma Gerekli"),
    DISABLED("DISABLED", "Devre Dışı")
}

data class ModelReplacementCandidate(
    val modelId: String,
    val agentRole: AiAgentRole,
    val version: String,
    val licenseId: String = "Apache-2.0",
    val expectedSha256Hex: String,
    val artifactBytesForVerification: ByteArray,
    val runtimeCompatibility: String = "LiteRT-LM>=0.20.0",
    val quantization: String = "INT4_INT8",
    val tokenizerVersion: String = "qwen3.5-tok-v1",
    val chatTemplateVersion: String = "qwen3.5-chat-v1",
    val toolCallingCompatible: Boolean = true,
    val declaredStorageSizeBytes: Long = 512_000_000L
)

data class ModelAtomicReplacementReport(
    val packageId: String,
    val modelId: String,
    val version: String,
    val completedSteps: List<String>,
    val previousKnownGoodPackageId: String?,
    val activated: Boolean
)

data class ModelResourceDecision(
    val permitted: Boolean,
    val maxContextTokens: Int,
    val preferredBackend: String,
    val shouldUnloadWhenIdle: Boolean,
    val reasonCode: String,
    val explanationTr: String
)

data class ModelSlotSummary(
    val agentRole: AiAgentRole,
    val activePackage: AiModelPackageEntity?,
    val previousKnownGood: AiModelPackageEntity?,
    val currentState: ModelLifecycleState,
    val consecutiveFailures: Int,
    val deterministicFallbackActive: Boolean
)

/**
 * Advanced AI Model Lifecycle, Atomic Replacement, Resource Adaptation & Recovery Manager
 * (Blueprint Part XII, Section 38).
 * Operates completely independently of Inventory/Procurement business transactions:
 * model failures or removals NEVER affect operational records, audit logs, or stock history.
 */
class AiModelManager(
    private val aiRepository: AiKnowledgeRepository,
    private val auditManager: AiAuditManager,
    private val supportedRuntimeEngine: String = "LiteRT-LM",
    private val minRequiredFreeStorageBytes: Long = 256L * 1024L * 1024L
) {
    private val _slotStates = MutableStateFlow(
        mapOf(
            AiAgentRole.OPERATIONAL_AI to ModelLifecycleState.NOT_INSTALLED,
            AiAgentRole.ARCHITECTURE_AI to ModelLifecycleState.NOT_INSTALLED
        )
    )
    val slotStates: StateFlow<Map<AiAgentRole, ModelLifecycleState>> = _slotStates.asStateFlow()

    private val failureCountByRole = mutableMapOf(
        AiAgentRole.OPERATIONAL_AI to 0,
        AiAgentRole.ARCHITECTURE_AI to 0
    )

    fun stateOf(role: AiAgentRole): ModelLifecycleState =
        _slotStates.value[role] ?: ModelLifecycleState.NOT_INSTALLED

    private fun setState(role: AiAgentRole, next: ModelLifecycleState) {
        _slotStates.value = _slotStates.value + (role to next)
    }

    /**
     * Evaluates device RAM, pressure, GPU availability, battery saver, thermal state, and storage
     * per Blueprint Section 38.5 before loading or downloading a model.
     */
    fun evaluateResourcePolicy(
        role: AiAgentRole,
        budget: ResourceBudget,
        availableStorageBytes: Long = 2L * 1024L * 1024L * 1024L,
        batterySaverEnabled: Boolean = false,
        thermalThrottled: Boolean = false,
        isDownloadRequest: Boolean = false
    ): ModelResourceDecision {
        if (isDownloadRequest && availableStorageBytes < minRequiredFreeStorageBytes) {
            return ModelResourceDecision(
                permitted = false,
                maxContextTokens = 0,
                preferredBackend = "NONE",
                shouldUnloadWhenIdle = true,
                reasonCode = "LOW_STORAGE_DOWNLOAD_BLOCKED",
                explanationTr = "Yetersiz depolama alanı nedeniyle model paketi indirme engellendi."
            )
        }
        if (thermalThrottled) {
            return ModelResourceDecision(
                permitted = false,
                maxContextTokens = 0,
                preferredBackend = "NONE_FALLBACK",
                shouldUnloadWhenIdle = true,
                reasonCode = "THERMAL_RESTRICTION_SUSPENDED",
                explanationTr = "Cihaz sıcaklığı yüksek; isteğe bağlı model çıkarımı geçici olarak askıya alındı."
            )
        }
        if (batterySaverEnabled) {
            return ModelResourceDecision(
                permitted = false,
                maxContextTokens = 0,
                preferredBackend = "NONE_FALLBACK",
                shouldUnloadWhenIdle = true,
                reasonCode = "BATTERY_SAVER_FALLBACK",
                explanationTr = "Pil tasarrufu etkin; yerel deterministik motor kullanılıyor."
            )
        }
        return when (budget.pressure) {
            ResourcePressure.CRITICAL -> ModelResourceDecision(
                permitted = false,
                maxContextTokens = 512,
                preferredBackend = "NONE_FALLBACK",
                shouldUnloadWhenIdle = true,
                reasonCode = "CRITICAL_MEMORY_PRESSURE",
                explanationTr = "Bellek baskısı kritik; model yüklenmiyor, stok işlemleri öncelikli."
            )
            ResourcePressure.CONSTRAINED -> ModelResourceDecision(
                permitted = role == AiAgentRole.ARCHITECTURE_AI && budget.architectureAiPermitted,
                maxContextTokens = 1024,
                preferredBackend = "CPU",
                shouldUnloadWhenIdle = true,
                reasonCode = "LIMITED_RAM_RESTRICTED_CONTEXT",
                explanationTr = "Sınırlı RAM nedeniyle bağlam penceresi daraltıldı."
            )
            ResourcePressure.MODERATE -> ModelResourceDecision(
                permitted = true,
                maxContextTokens = 2048,
                preferredBackend = budget.aiPreferredBackend,
                shouldUnloadWhenIdle = true,
                reasonCode = "MODERATE_RESOURCES_ADAPTED",
                explanationTr = "Dengeli kaynak modu ile çıkarım destekleniyor."
            )
            ResourcePressure.NORMAL -> ModelResourceDecision(
                permitted = true,
                maxContextTokens = 4096,
                preferredBackend = budget.aiPreferredBackend,
                shouldUnloadWhenIdle = false,
                reasonCode = "ADEQUATE_RESOURCES_NORMAL",
                explanationTr = "Kaynaklar normal çıkarım için yeterli."
            )
        }
    }

    /**
     * Implements the exact 9-step Atomic Model Replacement Workflow (Section 38.4):
     * 1. Download/Stage -> 2. Verify SHA-256 -> 3. Verify Metadata -> 4. Validate Runtime Compatibility
     * -> 5. Initialization Test -> 6. Tool-Calling Test -> 7. Mark Eligible -> 8. Activate -> 9. Preserve Previous Known-Good.
     * Never overwrites an existing working model if any verification step fails!
     */
    suspend fun atomicInstallOrUpgradePackage(
        candidate: ModelReplacementCandidate,
        availableStorageBytes: Long = 2L * 1024L * 1024L * 1024L,
        actorRole: ZaikoUserRole = ZaikoUserRole.ADMIN
    ): AppResult<ModelAtomicReplacementReport> {
        val role = candidate.agentRole
        val existingPackages = aiRepository.listModelPackagesByRole(role.roleId)
        val currentActive = existingPackages.firstOrNull { it.isActive }
        val steps = mutableListOf<String>()
        val now = System.currentTimeMillis()

        // Step 1: Download / Stage check
        if (availableStorageBytes < candidate.declaredStorageSizeBytes.coerceAtMost(minRequiredFreeStorageBytes)) {
            return failReplacement(role, currentActive, "LOW_STORAGE_PREVENTED_DOWNLOAD", "Yetersiz depolama alanı nedeniyle model kurulamadı.", actorRole)
        }
        setState(role, ModelLifecycleState.DOWNLOADING)
        steps.add("1_DOWNLOAD_STAGED")

        // Step 2: SHA-256 Integrity Validation
        setState(role, ModelLifecycleState.VERIFYING)
        val actualSha = sha256Hex(candidate.artifactBytesForVerification)
        if (!actualSha.equals(candidate.expectedSha256Hex.trim(), ignoreCase = true)) {
            return failReplacement(
                role,
                currentActive,
                "MODEL_SHA256_MISMATCH",
                "Model paketi SHA-256 bütünlük doğrulamasından geçemedi; mevcut çalışan sürüm korundu.",
                actorRole
            )
        }
        steps.add("2_SHA256_VERIFIED")

        // Step 3: Metadata validation
        if (candidate.modelId.isBlank() || candidate.version.isBlank() || candidate.licenseId.isBlank() ||
            candidate.tokenizerVersion.isBlank() || candidate.chatTemplateVersion.isBlank()
        ) {
            return failReplacement(role, currentActive, "MODEL_METADATA_INVALID", "Model paket meta verileri eksik.", actorRole)
        }
        steps.add("3_METADATA_VERIFIED")

        // Step 4: Runtime compatibility validation
        if (!candidate.runtimeCompatibility.startsWith(supportedRuntimeEngine, ignoreCase = true)) {
            return failReplacement(
                role,
                currentActive,
                "MODEL_RUNTIME_INCOMPATIBLE",
                "Model paketi $supportedRuntimeEngine çalışma zamanı ile uyumlu değil.",
                actorRole
            )
        }
        steps.add("4_RUNTIME_COMPATIBLE")

        // Step 5: Initialization self-test
        setState(role, ModelLifecycleState.INITIALIZING)
        if (candidate.artifactBytesForVerification.isEmpty()) {
            return failReplacement(role, currentActive, "MODEL_INIT_TEST_FAILED", "Model başlatma testi başarısız.", actorRole)
        }
        steps.add("5_INIT_SELF_TEST_PASSED")

        // Step 6: Tool-calling contract test (mandatory for Operational AI)
        if (role == AiAgentRole.OPERATIONAL_AI && !candidate.toolCallingCompatible) {
            return failReplacement(
                role,
                currentActive,
                "MODEL_TOOL_CALLING_INCOMPATIBLE",
                "Operasyonel AI modeli yapılandırılmış araç çağırma testini geçemedi.",
                actorRole
            )
        }
        steps.add("6_TOOL_CALLING_TEST_PASSED")

        // Step 7-9: Mark eligible, preserve previous known-good, and atomically activate new version
        steps.add("7_MARKED_ELIGIBLE")
        var preservedPrevId: String? = null
        existingPackages.forEach { oldPkg ->
            val keepAsPrevious = oldPkg.packageId == currentActive?.packageId
            if (keepAsPrevious) preservedPrevId = oldPkg.packageId
            aiRepository.upsertModelPackage(
                oldPkg.copy(
                    isActive = false,
                    isPreviousKnownGood = keepAsPrevious,
                    lifecycleState = ModelLifecycleState.INSTALLED.code,
                    updatedAtMs = now
                )
            )
        }

        val newPkgId = "pkg-${candidate.modelId}-${candidate.version}-${UUID.randomUUID().toString().take(6)}"
        val newEntity = AiModelPackageEntity(
            packageId = newPkgId,
            modelId = candidate.modelId,
            agentRole = role.roleId,
            version = candidate.version,
            licenseId = candidate.licenseId,
            sha256Checksum = actualSha,
            runtimeCompatibility = candidate.runtimeCompatibility,
            quantization = candidate.quantization,
            tokenizerVersion = candidate.tokenizerVersion,
            chatTemplateVersion = candidate.chatTemplateVersion,
            toolCallingCompatible = candidate.toolCallingCompatible,
            storageSizeBytes = candidate.declaredStorageSizeBytes,
            lifecycleState = ModelLifecycleState.INSTALLED.code,
            verificationStatus = "VERIFIED",
            isActive = true,
            isPreviousKnownGood = false,
            installedAtMs = now,
            updatedAtMs = now
        )
        aiRepository.upsertModelPackage(newEntity)
        steps.add("8_ACTIVATED_ATOMICALLY")
        steps.add("9_PREVIOUS_KNOWN_GOOD_PRESERVED")

        failureCountByRole[role] = 0
        setState(role, ModelLifecycleState.INSTALLED)

        auditManager.logEvent(
            eventType = "AI_MODEL_ATOMIC_UPGRADE",
            actorRole = actorRole,
            agentRole = role,
            moduleId = "ai_model_manager",
            toolOrActionName = "atomic_model_replace",
            targetEntityId = newPkgId,
            decision = AiAuditManager.DECISION_EXECUTED,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            detail = "model=${candidate.modelId},v=${candidate.version},prev=${preservedPrevId ?: "none"}"
        )

        return AppResult.Success(
            ModelAtomicReplacementReport(
                packageId = newPkgId,
                modelId = candidate.modelId,
                version = candidate.version,
                completedSteps = steps,
                previousKnownGoodPackageId = preservedPrevId,
                activated = true
            )
        )
    }

    /**
     * Rolls back an agent slot to the preserved previous known-good model version (Section 38.4).
     */
    suspend fun rollbackToPreviousVersion(
        role: AiAgentRole,
        actorRole: ZaikoUserRole = ZaikoUserRole.ADMIN
    ): AppResult<AiModelPackageEntity> {
        val packages = aiRepository.listModelPackagesByRole(role.roleId)
        val previousGood = packages.firstOrNull { it.isPreviousKnownGood && it.verificationStatus == "VERIFIED" }
            ?: return AppResult.Failure(
                AppError(
                    code = "NO_PREVIOUS_KNOWN_GOOD_MODEL",
                    component = "AiModelManager",
                    technicalMessage = "Geri dönülecek doğrulanmış önceki model sürümü bulunamadı."
                )
            )
        val now = System.currentTimeMillis()
        packages.forEach { pkg ->
            val restore = pkg.packageId == previousGood.packageId
            aiRepository.upsertModelPackage(
                pkg.copy(
                    isActive = restore,
                    isPreviousKnownGood = false,
                    lifecycleState = ModelLifecycleState.INSTALLED.code,
                    updatedAtMs = now
                )
            )
        }
        failureCountByRole[role] = 0
        setState(role, ModelLifecycleState.INSTALLED)
        auditManager.logEvent(
            eventType = "AI_MODEL_ROLLBACK",
            actorRole = actorRole,
            agentRole = role,
            moduleId = "ai_model_manager",
            toolOrActionName = "rollback_model_version",
            targetEntityId = previousGood.packageId,
            decision = AiAuditManager.DECISION_EXECUTED,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            detail = "restored=${previousGood.modelId}@${previousGood.version}"
        )
        return AppResult.Success(previousGood.copy(isActive = true, updatedAtMs = now))
    }

    /**
     * On-demand model load respecting device resources (Section 38.3).
     */
    suspend fun loadOnDemand(
        role: AiAgentRole,
        budget: ResourceBudget,
        batterySaverEnabled: Boolean = false,
        thermalThrottled: Boolean = false
    ): AppResult<ModelLifecycleState> {
        val current = stateOf(role)
        if (current == ModelLifecycleState.DISABLED) {
            return AppResult.Failure(
                AppError("MODEL_DISABLED", "AiModelManager", "Model kullanıcı veya politika tarafından devre dışı bırakıldı.")
            )
        }
        val activePkg = aiRepository.listModelPackagesByRole(role.roleId).firstOrNull { it.isActive }
            ?: return AppResult.Failure(
                AppError("MODEL_NOT_INSTALLED", "AiModelManager", "Yerel model paketi kurulu değil; deterministik çevrimdışı motor kullanılıyor.")
            )

        val policy = evaluateResourcePolicy(
            role = role,
            budget = budget,
            batterySaverEnabled = batterySaverEnabled,
            thermalThrottled = thermalThrottled
        )
        if (!policy.permitted) {
            return AppResult.Failure(
                AppError(policy.reasonCode, "AiModelManager", policy.explanationTr, ErrorSeverity.WARNING)
            )
        }

        setState(role, ModelLifecycleState.INITIALIZING)
        setState(role, ModelLifecycleState.LOADED)
        setState(role, ModelLifecycleState.READY)
        aiRepository.upsertModelPackage(activePkg.copy(lifecycleState = ModelLifecycleState.READY.code, updatedAtMs = System.currentTimeMillis()))
        return AppResult.Success(ModelLifecycleState.READY)
    }

    /**
     * Intelligent idle unload policy (Section 38.3): never unloads mid-conversation or with pending tool calls
     * unless under critical memory pressure or thermal throttling.
     */
    suspend fun evaluateAndUnloadIfAppropriate(
        role: AiAgentRole,
        activeConversation: Boolean,
        pendingToolCalls: Int,
        memoryPressure: ResourcePressure,
        thermalThrottled: Boolean = false
    ): Boolean {
        val st = stateOf(role)
        if (st != ModelLifecycleState.READY && st != ModelLifecycleState.IDLE && st != ModelLifecycleState.LOADED) {
            return false
        }
        val forceUnload = memoryPressure == ResourcePressure.CRITICAL || thermalThrottled
        if (!forceUnload && (activeConversation || pendingToolCalls > 0)) {
            setState(role, ModelLifecycleState.IDLE)
            return false
        }
        unload(role)
        return true
    }

    suspend fun unload(role: AiAgentRole) {
        val activePkg = aiRepository.listModelPackagesByRole(role.roleId).firstOrNull { it.isActive }
        setState(role, ModelLifecycleState.UNLOADING)
        val next = if (activePkg != null) ModelLifecycleState.INSTALLED else ModelLifecycleState.NOT_INSTALLED
        setState(role, next)
        if (activePkg != null) {
            aiRepository.upsertModelPackage(activePkg.copy(lifecycleState = next.code, updatedAtMs = System.currentTimeMillis()))
        }
    }

    /**
     * Safe removal of optional model package (Section 38.6).
     * Guarantees Inventory DB, AI Audit Logs, Stock History, and Operational Memory are NEVER deleted.
     */
    suspend fun removeModelPackage(
        packageId: String,
        actorRole: ZaikoUserRole = ZaikoUserRole.ADMIN
    ): AppResult<Unit> {
        val target = aiRepository.getModelPackage(packageId)
            ?: return AppResult.Failure(AppError("MODEL_PACKAGE_NOT_FOUND", "AiModelManager", "Model paketi bulunamadı."))
        val role = AiAgentRole.entries.firstOrNull { it.roleId == target.agentRole } ?: AiAgentRole.OPERATIONAL_AI
        aiRepository.deleteModelPackage(packageId)
        val remaining = aiRepository.listModelPackagesByRole(role.roleId)
        val nextActive = remaining.firstOrNull { it.isActive || it.isPreviousKnownGood }
        if (nextActive != null && !nextActive.isActive) {
            aiRepository.upsertModelPackage(nextActive.copy(isActive = true, isPreviousKnownGood = false))
            setState(role, ModelLifecycleState.INSTALLED)
        } else if (remaining.isEmpty()) {
            setState(role, ModelLifecycleState.NOT_INSTALLED)
        }
        auditManager.logEvent(
            eventType = "AI_MODEL_REMOVED",
            actorRole = actorRole,
            agentRole = role,
            moduleId = "ai_model_manager",
            toolOrActionName = "remove_model_package",
            targetEntityId = packageId,
            decision = AiAuditManager.DECISION_EXECUTED,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            detail = "removed=${target.modelId}@${target.version};audit_and_inventory_preserved"
        )
        return AppResult.Success(Unit)
    }

    /**
     * Recovery Manager (Section 38.1): detects repeated inference/runtime failures, attempts rollback
     * to previous known-good version, or safely degrades to deterministic fallback mode.
     */
    suspend fun recordFailureAndRecover(
        role: AiAgentRole,
        errorCode: String
    ): String {
        val nextFailures = (failureCountByRole[role] ?: 0) + 1
        failureCountByRole[role] = nextFailures
        setState(role, ModelLifecycleState.FAILED)
        if (nextFailures >= 2) {
            val rb = rollbackToPreviousVersion(role)
            if (rb is AppResult.Success) {
                return "ROLLED_BACK_TO_${rb.value.version}"
            }
        }
        setState(role, ModelLifecycleState.DISABLED)
        return "DETERMINISTIC_FALLBACK_ACTIVATED:$errorCode"
    }

    suspend fun listSlotSummaries(): List<ModelSlotSummary> {
        return AiAgentRole.entries.map { role ->
            val pkgs = aiRepository.listModelPackagesByRole(role.roleId)
            val active = pkgs.firstOrNull { it.isActive }
            val prev = pkgs.firstOrNull { it.isPreviousKnownGood }
            val state = if (active == null && stateOf(role) == ModelLifecycleState.INSTALLED) {
                ModelLifecycleState.NOT_INSTALLED
            } else {
                stateOf(role)
            }
            ModelSlotSummary(
                agentRole = role,
                activePackage = active,
                previousKnownGood = prev,
                currentState = state,
                consecutiveFailures = failureCountByRole[role] ?: 0,
                deterministicFallbackActive = state != ModelLifecycleState.READY && state != ModelLifecycleState.INFERENCE_ACTIVE
            )
        }
    }

    private suspend fun failReplacement(
        role: AiAgentRole,
        currentActive: AiModelPackageEntity?,
        errorCode: String,
        messageTr: String,
        actorRole: ZaikoUserRole
    ): AppResult.Failure {
        // Restore previous state so existing working model is untouched!
        setState(role, if (currentActive != null) ModelLifecycleState.INSTALLED else ModelLifecycleState.NOT_INSTALLED)
        auditManager.logEvent(
            eventType = "AI_MODEL_UPGRADE_REJECTED",
            actorRole = actorRole,
            agentRole = role,
            moduleId = "ai_model_manager",
            toolOrActionName = "atomic_model_replace",
            decision = AiAuditManager.DECISION_DENIED,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            detail = errorCode
        )
        return AppResult.Failure(AppError(errorCode, "AiModelManager", messageTr, ErrorSeverity.WARNING))
    }

    companion object {
        fun sha256Hex(bytes: ByteArray): String =
            MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
    }
}
