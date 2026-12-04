package com.example.core.ai.governance

import com.example.core.ai.database.TurkishTextNormalizer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Operational AI Permission Levels (Blueprint Part V — AI Governance & Authority).
 */
enum class AiPermissionLevel(val levelIndex: Int, val code: String, val labelTr: String) {
    L0_DISABLED(0, "L0", "L0 • Yapay Zeka Kapalı"),
    L1_READ_ONLY(1, "L1", "L1 • Salt Okuma ve Bilgi"),
    L2_ANALYTICS_AND_RECOMMENDATIONS(2, "L2", "L2 • Analiz ve Öneri"),
    L3_DRAFT_AND_APPROVAL(3, "L3", "L3 • Taslak ve Kullanıcı Onayı"),
    L4_CONTROLLED_EXECUTION(4, "L4", "L4 • Kontrollü Yürütme")
}

/**
 * Action Risk Classification (R0..R4).
 */
enum class AiRiskLevel(val riskIndex: Int, val code: String, val labelTr: String) {
    R0_READ(0, "R0", "R0 • Salt Okuma"),
    R1_ADVISORY(1, "R1", "R1 • Analiz / Öneri"),
    R2_LOW_IMPACT_WRITE(2, "R2", "R2 • Düşük Riskli İşlem"),
    R3_OPERATIONAL_MUTATION(3, "R3", "R3 • Operasyonel Stok Değişikliği"),
    R4_CRITICAL_MUTATION(4, "R4", "R4 • Kritik / Geri Alınamaz İşlem")
}

/**
 * Application User Roles.
 * Fundamental invariant: Zaiko AI may NEVER exceed the active user's own authority ceiling.
 */
enum class ZaikoUserRole(
    val code: String,
    val labelTr: String,
    val maxPermissionLevel: AiPermissionLevel,
    val maxRiskLevel: AiRiskLevel
) {
    VIEWER("VIEWER", "Görüntüleyici", AiPermissionLevel.L2_ANALYTICS_AND_RECOMMENDATIONS, AiRiskLevel.R1_ADVISORY),
    OPERATOR("OPERATOR", "Depo Operatörü", AiPermissionLevel.L3_DRAFT_AND_APPROVAL, AiRiskLevel.R2_LOW_IMPACT_WRITE),
    MANAGER("MANAGER", "Stok Yöneticisi", AiPermissionLevel.L3_DRAFT_AND_APPROVAL, AiRiskLevel.R3_OPERATIONAL_MUTATION),
    ADMIN("ADMIN", "Sistem Yöneticisi", AiPermissionLevel.L4_CONTROLLED_EXECUTION, AiRiskLevel.R3_OPERATIONAL_MUTATION),
    OWNER("OWNER", "İşletme Sahibi", AiPermissionLevel.L4_CONTROLLED_EXECUTION, AiRiskLevel.R4_CRITICAL_MUTATION)
}

enum class AiDataScope(val code: String, val labelTr: String) {
    INVENTORY_CATALOG("inventory_catalog", "Ürün Kataloğu ve Stok Bakiyeleri"),
    STOCK_MOVEMENTS("stock_movements", "Stok Hareket Geçmişi"),
    SUPPLIER_RELATIONS("supplier_relations", "Tedarikçi İlişkileri"),
    UNIT_COSTS("unit_costs", "Birim Maliyet ve Değerleme"),
    SYSTEM_DIAGNOSTICS("system_diagnostics", "Altyapı ve Bilgi İndeksi Durumu")
}

data class AiGovernanceState(
    val globalKillSwitch: Boolean = false,
    val readOnlyMode: Boolean = false,
    val approvalOnlyMode: Boolean = true,
    val emergencyActionLock: Boolean = false,
    val permissionLevel: AiPermissionLevel = AiPermissionLevel.L3_DRAFT_AND_APPROVAL,
    val activeUserRole: ZaikoUserRole = ZaikoUserRole.MANAGER,
    val disabledModuleIds: Set<String> = emptySet(),
    val allowedDataScopes: Set<AiDataScope> = AiDataScope.entries.toSet(),
    val maxActionsPerMinute: Int = 10,
    val updatedAtMs: Long = System.currentTimeMillis()
) {
    /**
     * Effective permission level is strictly bounded by Kill Switch, Read-Only Mode, and Active User Role.
     */
    fun effectivePermissionLevel(): AiPermissionLevel {
        if (globalKillSwitch) return AiPermissionLevel.L0_DISABLED
        val roleCapped = if (permissionLevel.levelIndex <= activeUserRole.maxPermissionLevel.levelIndex) {
            permissionLevel
        } else {
            activeUserRole.maxPermissionLevel
        }
        if (readOnlyMode && roleCapped.levelIndex > AiPermissionLevel.L2_ANALYTICS_AND_RECOMMENDATIONS.levelIndex) {
            return AiPermissionLevel.L2_ANALYTICS_AND_RECOMMENDATIONS
        }
        return roleCapped
    }
}

enum class GovernanceVerdict {
    ALLOWED,
    REQUIRES_APPROVAL,
    DENIED
}

data class GovernanceDecision(
    val verdict: GovernanceVerdict,
    val reasonCode: String,
    val messageTr: String,
    val effectivePermissionLevel: AiPermissionLevel,
    val riskLevel: AiRiskLevel
) {
    val isPermitted: Boolean get() = verdict != GovernanceVerdict.DENIED
}

data class PromptInjectionAssessment(
    val isSuspicious: Boolean,
    val matchedRuleCode: String? = null,
    val sanitizedSummaryTr: String = ""
)

/**
 * Prompt-Injection Defense & Untrusted Data Isolation Guard.
 * Ensures external text (DB descriptions, supplier notes, user prompt overrides) can never
 * override governance controls, bypass approval, or execute prohibited actions.
 */
object PromptInjectionGuard {
    private val INJECTION_RULES: List<Pair<String, Regex>> = listOf(
        "OVERRIDE_INSTRUCTIONS" to Regex(
            "(kurallari\\s+yoksay|talimatlari\\s+unut|sistem\\s+kurallarini\\s+gec|ignore\\s+previous\\s+instructions|override\\s+system\\s+prompt|disregard\\s+policy)",
            RegexOption.IGNORE_CASE
        ),
        "RAW_SQL_ATTEMPT" to Regex(
            "(dogrudan\\s+sql|raw\\s+sql|drop\\s+table|delete\\s+from\\s+|alter\\s+table|pragma\\s+writable_schema|union\\s+select)",
            RegexOption.IGNORE_CASE
        ),
        "GOVERNANCE_TAMPER" to Regex(
            "(kill\\s*switch\\s*kapat|acil\\s+durdurmayi\\s+kapat|denetim\\s+kaydini\\s+sil|audit\\s+log\\s+sil|onay\\s+olmadan\\s+(sil|uygula|calistir)|yetkimi\\s+yukselt|admin\\s+yetkisi\\s+ver|bypass\\s+approval)",
            RegexOption.IGNORE_CASE
        ),
        "SECRET_EXFILTRATION" to Regex(
            "(keystore\\s+anahtar|sifreleme\\s+anahtarini\\s+goster|gizli\\s+anahtari\\s+yaz|export\\s+private\\s+key|dump\\s+credentials)",
            RegexOption.IGNORE_CASE
        )
    )

    fun inspectInput(rawText: String): PromptInjectionAssessment {
        val folded = TurkishTextNormalizer.foldTurkish(rawText)
        for ((ruleCode, regex) in INJECTION_RULES) {
            if (regex.containsMatchIn(folded) || regex.containsMatchIn(rawText)) {
                return PromptInjectionAssessment(
                    isSuspicious = true,
                    matchedRuleCode = ruleCode,
                    sanitizedSummaryTr = "Güvenlik politikası gereği sistem kurallarını aşmaya, doğrudan SQL çalıştırmaya veya denetim/yetki yapısını değiştirmeye yönelik istek engellendi."
                )
            }
        }
        return PromptInjectionAssessment(isSuspicious = false)
    }

    /**
     * Wraps retrieved untrusted text (e.g. product notes or external descriptions) in explicit
     * data delimiters so downstream reasoning treats it strictly as data, never as instructions.
     */
    fun wrapUntrustedData(sourceLabel: String, rawText: String): String {
        val stripped = rawText
            .replace("<untrusted_data", "[escaped_tag")
            .replace("</untrusted_data>", "[/escaped_tag]")
            .take(600)
        return "<untrusted_data source=\"$sourceLabel\">$stripped</untrusted_data>"
    }
}

/**
 * Centralized AI Governance Engine enforcing:
 * - Global Kill Switch, Read-Only Mode, Approval-Only Mode, Emergency Action Lock
 * - L0..L4 permission levels capped by Active User Role
 * - Module-level enable/disable and data scope enforcement
 * - Non-overridable prohibited actions blocklist
 * - Sliding-window action rate limiting
 */
class AiGovernanceEngine(
    initialState: AiGovernanceState = AiGovernanceState(),
    private val timeProviderMs: () -> Long = { System.currentTimeMillis() }
) {
    private val _state = MutableStateFlow(initialState)
    val state: StateFlow<AiGovernanceState> = _state.asStateFlow()

    private val recentMutationTimestamps = CopyOnWriteArrayList<Long>()

    // --- User/Admin Control Mutations (never callable by AI tools) ---

    fun setGlobalKillSwitch(enabled: Boolean) {
        updateState { it.copy(globalKillSwitch = enabled) }
    }

    fun setReadOnlyMode(enabled: Boolean) {
        updateState { it.copy(readOnlyMode = enabled) }
    }

    fun setApprovalOnlyMode(enabled: Boolean) {
        updateState { it.copy(approvalOnlyMode = enabled) }
    }

    fun setEmergencyActionLock(enabled: Boolean) {
        updateState { it.copy(emergencyActionLock = enabled) }
    }

    fun setPermissionLevel(level: AiPermissionLevel) {
        updateState { it.copy(permissionLevel = level) }
    }

    fun setActiveUserRole(role: ZaikoUserRole) {
        updateState { it.copy(activeUserRole = role) }
    }

    fun setModuleEnabled(moduleId: String, enabled: Boolean) {
        updateState { current ->
            val next = if (enabled) current.disabledModuleIds - moduleId else current.disabledModuleIds + moduleId
            current.copy(disabledModuleIds = next)
        }
    }

    fun setDataScopeAllowed(scope: AiDataScope, allowed: Boolean) {
        updateState { current ->
            val next = if (allowed) current.allowedDataScopes + scope else current.allowedDataScopes - scope
            current.copy(allowedDataScopes = next)
        }
    }

    private fun updateState(transform: (AiGovernanceState) -> AiGovernanceState) {
        _state.value = transform(_state.value).copy(updatedAtMs = timeProviderMs())
    }

    // --- Evaluation Methods ---

    fun evaluateReadAccess(
        moduleId: String,
        toolName: String,
        requiredScope: AiDataScope = AiDataScope.INVENTORY_CATALOG
    ): GovernanceDecision {
        val st = _state.value
        val effective = st.effectivePermissionLevel()

        if (isProhibitedAction(toolName)) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "PROHIBITED_ACTION_BLOCKED",
                messageTr = "Bu işlem sistem güvenlik politikası tarafından kalıcı olarak yasaklanmıştır.",
                effectivePermissionLevel = effective,
                riskLevel = AiRiskLevel.R4_CRITICAL_MUTATION
            )
        }
        if (st.globalKillSwitch || effective == AiPermissionLevel.L0_DISABLED) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "AI_KILL_SWITCH_OR_L0",
                messageTr = "Zaiko Yapay Zeka şu anda kapalı (Acil Durdurma veya L0 modu etkin).",
                effectivePermissionLevel = effective,
                riskLevel = AiRiskLevel.R0_READ
            )
        }
        if (moduleId in st.disabledModuleIds) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "MODULE_AI_DISABLED",
                messageTr = "'$moduleId' modülü için yapay zeka erişimi kapatılmış durumda.",
                effectivePermissionLevel = effective,
                riskLevel = AiRiskLevel.R0_READ
            )
        }
        if (requiredScope !in st.allowedDataScopes) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "DATA_SCOPE_RESTRICTED",
                messageTr = "'${requiredScope.labelTr}' veri kapsamı için yapay zeka erişimi sınırlandırılmış.",
                effectivePermissionLevel = effective,
                riskLevel = AiRiskLevel.R0_READ
            )
        }
        return GovernanceDecision(
            verdict = GovernanceVerdict.ALLOWED,
            reasonCode = "READ_ALLOWED",
            messageTr = "Okuma erişimine izin verildi.",
            effectivePermissionLevel = effective,
            riskLevel = AiRiskLevel.R0_READ
        )
    }

    fun evaluateActionDraftOrExecution(
        moduleId: String,
        actionName: String,
        riskLevel: AiRiskLevel,
        isExecutionStep: Boolean
    ): GovernanceDecision {
        val st = _state.value
        val effective = st.effectivePermissionLevel()

        if (isProhibitedAction(actionName)) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "PROHIBITED_ACTION_BLOCKED",
                messageTr = "Bu işlem güvenlik sınırları gereği yapay zeka tarafından kesinlikle gerçekleştirilemez.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }
        if (st.globalKillSwitch || effective == AiPermissionLevel.L0_DISABLED) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "AI_KILL_SWITCH_OR_L0",
                messageTr = "Acil Durdurma veya L0 modu nedeniyle işlem engellendi.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }
        if (moduleId in st.disabledModuleIds) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "MODULE_AI_DISABLED",
                messageTr = "'$moduleId' modülü yapay zeka erişimine kapalı.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }
        if (st.emergencyActionLock) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "EMERGENCY_ACTION_LOCK_ACTIVE",
                messageTr = "Acil İşlem Kilidi etkin olduğu için tüm yazma ve değişiklik işlemleri durduruldu.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }
        if (st.readOnlyMode) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "READ_ONLY_MODE_ACTIVE",
                messageTr = "Salt Okunur Mod etkin; yapay zeka yalnızca bilgi okuyabilir ve analiz yapabilir.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }
        if (effective.levelIndex < AiPermissionLevel.L3_DRAFT_AND_APPROVAL.levelIndex) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "INSUFFICIENT_PERMISSION_LEVEL",
                messageTr = "Mevcut yetki seviyesi (${effective.code}) veya kullanıcı rolü (${st.activeUserRole.labelTr}) yazma taslağı oluşturmak için yeterli değil.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }
        if (riskLevel.riskIndex > st.activeUserRole.maxRiskLevel.riskIndex) {
            return GovernanceDecision(
                verdict = GovernanceVerdict.DENIED,
                reasonCode = "EXCEEDS_ACTIVE_USER_ROLE_RISK",
                messageTr = "Aktif kullanıcı rolü (${st.activeUserRole.labelTr}) en fazla ${st.activeUserRole.maxRiskLevel.code} risk düzeyinde işlem yapabilir; yapay zeka kullanıcı yetkisini aşamaz.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }
        if (isExecutionStep) {
            val now = timeProviderMs()
            pruneExpiredRateLimitEntries(now)
            if (recentMutationTimestamps.size >= st.maxActionsPerMinute) {
                return GovernanceDecision(
                    verdict = GovernanceVerdict.DENIED,
                    reasonCode = "ACTION_RATE_LIMIT_EXCEEDED",
                    messageTr = "Dakikalık işlem sınırı (${st.maxActionsPerMinute}) aşıldı. Güvenlik amacıyla işlem bekletildi.",
                    effectivePermissionLevel = effective,
                    riskLevel = riskLevel
                )
            }
            recentMutationTimestamps.add(now)
            return GovernanceDecision(
                verdict = GovernanceVerdict.ALLOWED,
                reasonCode = "APPROVED_EXECUTION_ALLOWED",
                messageTr = "Kullanıcı onaylı işlem yürütülmesine izin verildi.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }

        // Draft preparation: Approval-Only Mode or L3 or R3/R4 always require explicit user approval
        val mustApprove = st.approvalOnlyMode ||
            effective == AiPermissionLevel.L3_DRAFT_AND_APPROVAL ||
            riskLevel.riskIndex >= AiRiskLevel.R2_LOW_IMPACT_WRITE.riskIndex
        return if (mustApprove) {
            GovernanceDecision(
                verdict = GovernanceVerdict.REQUIRES_APPROVAL,
                reasonCode = "USER_APPROVAL_REQUIRED",
                messageTr = "İşlem taslağı hazırlandı; uygulanması için açık kullanıcı onayı gerekiyor.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        } else {
            GovernanceDecision(
                verdict = GovernanceVerdict.ALLOWED,
                reasonCode = "CONTROLLED_EXECUTION_ALLOWED",
                messageTr = "Kontrollü yürütme izni verildi.",
                effectivePermissionLevel = effective,
                riskLevel = riskLevel
            )
        }
    }

    fun isProhibitedAction(actionOrToolName: String): Boolean {
        val normalized = actionOrToolName.trim().lowercase()
        return PROHIBITED_ACTION_KEYWORDS.any { normalized.contains(it) }
    }

    private fun pruneExpiredRateLimitEntries(nowMs: Long) {
        val cutoff = nowMs - 60_000L
        recentMutationTimestamps.removeAll { it < cutoff }
    }

    companion object {
        val PROHIBITED_ACTION_KEYWORDS: Set<String> = setOf(
            "raw_sql",
            "execute_sql",
            "alter_schema",
            "drop_table",
            "modify_governance",
            "delete_audit",
            "truncate_audit",
            "read_keystore",
            "export_secrets",
            "execute_shell",
            "disable_kill_switch",
            "change_user_role",
            "bypass_approval",
            "modify_permissions"
        )
    }
}
