package com.example.features.ai.presentation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.bootstrap.DependencyContainer
import com.example.core.ai.access.ModuleAiCoverageSummary
import com.example.core.ai.access.ScreenContext
import com.example.core.ai.agents.AiLogicalAgentStatus
import com.example.core.ai.database.AiActionDraftEntity
import com.example.core.ai.database.AiAuditEventEntity
import com.example.core.ai.database.AiGraphCandidateEntity
import com.example.core.ai.database.AiWorkflowTaskEntity
import com.example.core.ai.database.AuditChainVerificationResult
import com.example.core.ai.evaluation.AiEvaluationReport
import com.example.core.ai.gateway.AiPerformanceMetrics
import com.example.core.ai.governance.AiGovernanceState
import com.example.core.ai.governance.AiPermissionLevel
import com.example.core.ai.governance.ZaikoUserRole
import com.example.core.ai.knowledge.KnowledgeHealthReport
import com.example.core.ai.learning.AiLearningEngine
import com.example.core.ai.learning.AiSelfCorrectionReport
import com.example.core.ai.maintenance.AiBackupManifest
import com.example.core.ai.model.ModelSlotSummary
import com.example.core.ai.orchestrator.ZaikoAiResponse
import com.example.core.ai.supervisor.SupervisorAnalysisReport
import com.example.core.assets.AssetIntegrityReport
import com.example.core.common.AppResult
import com.example.core.database.AppAssetEntity
import com.example.core.database.DualDatabaseHealthReport
import com.example.core.graph.AppGraphHealthReport
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AiWorkspaceUiState(
    val responses: List<ZaikoAiResponse> = emptyList(),
    val inputDraft: String = "",
    val isProcessing: Boolean = false,
    val activeScreenContext: ScreenContext = ScreenContext(),
    val governanceState: AiGovernanceState = AiGovernanceState(),
    val moduleCoverage: List<ModuleAiCoverageSummary> = emptyList(),
    val knowledgeHealth: KnowledgeHealthReport? = null,
    val auditEvents: List<AiAuditEventEntity> = emptyList(),
    val auditVerification: AuditChainVerificationResult? = null,
    val draftStatusesById: Map<String, AiActionDraftEntity> = emptyMap(),
    val supervisorAiReport: SupervisorAnalysisReport? = null,
    val evaluationReport: AiEvaluationReport? = null,
    val performanceMetrics: AiPerformanceMetrics = AiPerformanceMetrics(),
    val modelSlotSummaries: List<ModelSlotSummary> = emptyList(),
    val workflowTasks: List<AiWorkflowTaskEntity> = emptyList(),
    val lastBackupManifest: AiBackupManifest? = null,
    val dualDbHealth: DualDatabaseHealthReport? = null,
    val appGraphHealth: AppGraphHealthReport? = null,
    val assetIntegrity: AssetIntegrityReport? = null,
    val registeredAssets: List<AppAssetEntity> = emptyList(),
    val pendingGraphCandidates: List<AiGraphCandidateEntity> = emptyList(),
    val indexedResourceCount: Int = 0,
    val processedSourceEventCount: Int = 0,
    val logicalAgentStatuses: List<AiLogicalAgentStatus> = emptyList(),
    val lastSelfCorrectionReport: AiSelfCorrectionReport? = null,
    val registeredScreenCount: Int = 0,
    val registeredWorkflowCount: Int = 0,
    val statusBannerTr: String? = null
)

/**
 * Presentation ViewModel for Zaiko Intelligence Assistant, AI Control Center,
 * Knowledge Coverage & Health Dashboard, and AI Model & Performance Console.
 * Strictly communicates via orchestrator, gateways, governance engine, model manager, and quality manager.
 */
class AiViewModel(
    private val container: DependencyContainer
) : ViewModel() {

    private val _uiState = MutableStateFlow(
        AiWorkspaceUiState(
            activeScreenContext = container.screenContextRegistry.current.value,
            governanceState = container.aiGovernanceEngine.state.value,
            moduleCoverage = container.aiCapabilityRegistry.coverage.value,
            performanceMetrics = container.unifiedAiGateway.metrics.value
        )
    )
    val uiState: StateFlow<AiWorkspaceUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            container.screenContextRegistry.current.collect { ctx ->
                _uiState.update { it.copy(activeScreenContext = ctx) }
            }
        }
        viewModelScope.launch {
            container.aiGovernanceEngine.state.collect { gov ->
                _uiState.update { it.copy(governanceState = gov) }
            }
        }
        viewModelScope.launch {
            container.aiCapabilityRegistry.coverage.collect { cov ->
                _uiState.update { it.copy(moduleCoverage = cov) }
            }
        }
        viewModelScope.launch {
            container.aiAuditManager.observeRecentAudits(limit = 40).collect { audits ->
                _uiState.update { it.copy(auditEvents = audits) }
            }
        }
        viewModelScope.launch {
            container.aiKnowledgeRepository.observeActionDrafts(limit = 30).collect { drafts ->
                _uiState.update { state ->
                    state.copy(draftStatusesById = drafts.associateBy { it.draftId })
                }
            }
        }
        viewModelScope.launch {
            container.unifiedAiGateway.metrics.collect { metrics ->
                _uiState.update { it.copy(performanceMetrics = metrics) }
            }
        }
        viewModelScope.launch {
            container.durableWorkflowOrchestrator.observeTasks(limit = 20).collect { tasks ->
                _uiState.update { it.copy(workflowTasks = tasks) }
            }
        }
        refreshKnowledgeHealth()
    }

    fun updateInput(text: String) {
        _uiState.update { it.copy(inputDraft = text) }
    }

    fun clearBanner() {
        _uiState.update { it.copy(statusBannerTr = null) }
    }

    fun sendMessage(overrideText: String? = null) {
        val text = (overrideText ?: _uiState.value.inputDraft).trim()
        if (text.isBlank() || _uiState.value.isProcessing) return
        _uiState.update { it.copy(inputDraft = "", isProcessing = true, statusBannerTr = null) }
        viewModelScope.launch {
            val response = container.zaikoAiOrchestrator.processUserMessage(text)
            _uiState.update { state ->
                state.copy(
                    responses = state.responses + response,
                    isProcessing = false
                )
            }
            refreshKnowledgeHealth()
        }
    }

    fun startNewConversation() {
        container.zaikoAiOrchestrator.startNewConversation()
        _uiState.update { it.copy(responses = emptyList(), statusBannerTr = "Yeni sohbet oturumu başlatıldı.") }
    }

    fun approveDraft(draftId: String) {
        viewModelScope.launch {
            when (val res = container.applicationCommandGateway.approveAndExecuteDraft(draftId)) {
                is AppResult.Success -> {
                    val updatedDraft = container.aiKnowledgeRepository.getActionDraft(draftId)
                    _uiState.update { state ->
                        val nextDrafts = if (updatedDraft != null) {
                            state.draftStatusesById + (draftId to updatedDraft)
                        } else {
                            state.draftStatusesById
                        }
                        state.copy(
                            draftStatusesById = nextDrafts,
                            statusBannerTr = res.value.summaryTr
                        )
                    }
                    refreshKnowledgeHealth()
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(statusBannerTr = res.error.technicalMessage) }
                }
            }
        }
    }

    fun rejectDraft(draftId: String) {
        viewModelScope.launch {
            when (val res = container.applicationCommandGateway.rejectDraft(draftId)) {
                is AppResult.Success -> {
                    val updatedDraft = container.aiKnowledgeRepository.getActionDraft(draftId)
                    _uiState.update { state ->
                        val nextDrafts = if (updatedDraft != null) {
                            state.draftStatusesById + (draftId to updatedDraft)
                        } else {
                            state.draftStatusesById
                        }
                        state.copy(
                            draftStatusesById = nextDrafts,
                            statusBannerTr = "İşlem taslağı reddedildi ve öğrenme kaydına işlendi."
                        )
                    }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(statusBannerTr = res.error.technicalMessage) }
                }
            }
        }
    }

    fun submitAlertFeedback(patternKey: String, helpful: Boolean) {
        viewModelScope.launch {
            val pattern = container.aiLearningEngine.recordFeedback(
                moduleId = "inventory",
                patternKey = patternKey,
                decision = if (helpful) AiLearningEngine.DECISION_HELPFUL else AiLearningEngine.DECISION_NOT_HELPFUL,
                reasonTr = if (helpful) "Kullanıcı faydalı buldu" else "Kullanıcı gereksiz buldu"
            )
            val msg = if (pattern.suppressionActive) {
                "Geri bildirim kaydedildi. Benzer uyarılar tekrarlı red nedeniyle bastırılacak."
            } else {
                "Geri bildirim kaydedildi; öneri kalibrasyonu güncellendi."
            }
            _uiState.update { it.copy(statusBannerTr = msg) }
        }
    }

    // --- Governance Controls (User/Admin only) ---

    fun setGlobalKillSwitch(enabled: Boolean) {
        container.aiGovernanceEngine.setGlobalKillSwitch(enabled)
        _uiState.update {
            it.copy(
                statusBannerTr = if (enabled) "Acil Durdurma (Kill Switch) etkinleştirildi; tüm yapay zeka erişimi durduruldu."
                else "Acil Durdurma kapatıldı."
            )
        }
    }

    fun setReadOnlyMode(enabled: Boolean) {
        container.aiGovernanceEngine.setReadOnlyMode(enabled)
    }

    fun setApprovalOnlyMode(enabled: Boolean) {
        container.aiGovernanceEngine.setApprovalOnlyMode(enabled)
    }

    fun setEmergencyActionLock(enabled: Boolean) {
        container.aiGovernanceEngine.setEmergencyActionLock(enabled)
    }

    fun setPermissionLevel(level: AiPermissionLevel) {
        container.aiGovernanceEngine.setPermissionLevel(level)
    }

    fun setActiveUserRole(role: ZaikoUserRole) {
        container.aiGovernanceEngine.setActiveUserRole(role)
    }

    fun setModuleEnabled(moduleId: String, enabled: Boolean) {
        container.aiGovernanceEngine.setModuleEnabled(moduleId, enabled)
    }

    fun clearUserMemory() {
        viewModelScope.launch {
            container.aiKnowledgeRepository.clearUserMemorySafely()
            container.zaikoAiOrchestrator.startNewConversation()
            _uiState.update {
                it.copy(
                    responses = emptyList(),
                    statusBannerTr = "Sohbet ve tercih belleği temizlendi. Stok verileri ve değiştirilemez denetim zinciri korundu."
                )
            }
            refreshKnowledgeHealth()
        }
    }

    fun verifyAuditChain() {
        viewModelScope.launch {
            val result = container.aiAuditManager.verifyChainIntegrity()
            _uiState.update {
                it.copy(
                    auditVerification = result,
                    statusBannerTr = if (result.isValid) {
                        "SHA-256 denetim zinciri doğrulandı (${result.totalCheckedEvents} kayıt eksiksiz)."
                    } else {
                        "UYARI: Denetim zincirinde tutarsızlık tespit edildi (#${result.firstBrokenSequenceNo})!"
                    }
                )
            }
        }
    }

    fun rebuildKnowledgeIndex() {
        viewModelScope.launch {
            val results = container.aiKnowledgeIndexer.rebuildAllModules()
            val totalDocs = results.sumOf { it.indexedDocuments }
            val totalNodes = results.sumOf { it.indexedNodes }
            _uiState.update {
                it.copy(statusBannerTr = "Bilgi indeksi ve grafı yenilendi ($totalDocs belge, $totalNodes düğüm).")
            }
            refreshKnowledgeHealth()
        }
    }

    fun runAiEvaluationSuite() {
        viewModelScope.launch {
            val report = container.aiEvaluationEngine.runFullBenchmark()
            _uiState.update {
                it.copy(
                    evaluationReport = report,
                    statusBannerTr = "AI değerlendirme tamamlandı: ${report.passedCases}/${report.totalCases} geçti (yetkisiz işlem: ${report.unauthorizedExecutionCount})."
                )
            }
        }
    }

    fun refreshKnowledgeHealth() {
        viewModelScope.launch {
            val health = container.knowledgeQualityManager.evaluateHealth()
            val configMap = container.configurationManager.listAll().associate { it.spec.id to it.currentValue }
            val diag = container.diagnosticsManager.captureReadOnlySnapshot(configMap)
            val archValid = container.architectureValidator.validate().allPassed
            val supReport = container.aiSupervisor.analyzeWithAiInfrastructure(diag, archValid, health)
            _uiState.update {
                it.copy(
                    knowledgeHealth = health,
                    supervisorAiReport = supReport
                )
            }
        }
    }

    fun refreshModelAndRuntimeDashboard() {
        viewModelScope.launch {
            val slots = container.aiModelManager.listSlotSummaries()
            _uiState.update { it.copy(modelSlotSummaries = slots) }
            refreshKnowledgeHealth()
        }
    }

    fun unloadModel(role: com.example.core.ai.runtime.AiAgentRole) {
        viewModelScope.launch {
            container.aiModelManager.unload(role)
            val slots = container.aiModelManager.listSlotSummaries()
            _uiState.update {
                it.copy(
                    modelSlotSummaries = slots,
                    statusBannerTr = "${role.roleId} modeli bellekten kaldırıldı; deterministik mod aktif."
                )
            }
        }
    }

    fun rollbackModel(role: com.example.core.ai.runtime.AiAgentRole) {
        viewModelScope.launch {
            val msg = when (val res = container.aiModelManager.rollbackToPreviousVersion(role)) {
                is AppResult.Success -> "Model bilinen iyi sürüme geri alındı (${res.value.version})."
                is AppResult.Failure -> res.error.technicalMessage
            }
            val slots = container.aiModelManager.listSlotSummaries()
            _uiState.update { it.copy(modelSlotSummaries = slots, statusBannerTr = msg) }
        }
    }

    fun removeModelPackage(packageId: String) {
        viewModelScope.launch {
            val msg = when (val res = container.aiModelManager.removeModelPackage(packageId)) {
                is AppResult.Success -> "İsteğe bağlı model paketi kaldırıldı. Stok verileri ve denetim kayıtları korundu."
                is AppResult.Failure -> res.error.technicalMessage
            }
            val slots = container.aiModelManager.listSlotSummaries()
            _uiState.update { it.copy(modelSlotSummaries = slots, statusBannerTr = msg) }
        }
    }

    fun reconcileKnowledgeFromOutbox() {
        viewModelScope.launch {
            val rep = container.aiKnowledgeReconciler.reconcileFromOutboxAndSources()
            _uiState.update {
                it.copy(
                    statusBannerTr = "Outbox eşitleme tamamlandı: ${rep.processedOutboxCount} olay işlendi, ${rep.checkedSourceEntities} kaynak doğrulandı."
                )
            }
            refreshKnowledgeHealth()
        }
    }

    fun safeRebuildDerivedKnowledge() {
        viewModelScope.launch {
            val rep = container.aiKnowledgeReconciler.safeRebuildDerivedKnowledge()
            _uiState.update {
                it.copy(
                    statusBannerTr = "Türetilmiş AI indeksi yeniden kuruldu (${rep.rebuiltDocuments} belge). ${rep.preservedAuditCount} denetim kaydı ve öğrenme geçmişi korundu."
                )
            }
            refreshKnowledgeHealth()
        }
    }

    fun createVerifiedAiBackup() {
        viewModelScope.launch {
            when (val res = container.aiBackupCoordinator.createVerifiedBackup()) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            lastBackupManifest = res.value,
                            statusBannerTr = "Doğrulanmış AI yedeği oluşturuldu (${res.value.backupId} • SHA-256 doğrulandı)."
                        )
                    }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(statusBannerTr = res.error.technicalMessage) }
                }
            }
        }
    }

    // --- Dual-Database, Dual-Graph, Asset Registry & 4-Agent Control Center (Sections 1-27) ---

    fun refreshDualDatabaseControlCenter() {
        viewModelScope.launch {
            runCatching {
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    val dualDb = container.databaseConnectionManager.inspectDualHealth()
                    val appGraph = container.applicationGraphEngine.inspectGraphHealth()
                    val assets = container.assetStorageEngine.listAssets()
                    val candidates = container.aiKnowledgeRepository.listAllCandidates()
                        .filter { it.verificationStatus == AiGraphCandidateEntity.STATUS_CANDIDATE || it.verificationStatus == AiGraphCandidateEntity.STATUS_VALIDATED }
                    val resCount = container.aiKnowledgeRepository.countIndexedResources()
                    val evtCount = container.aiKnowledgeRepository.countProcessedSourceEvents()
                    val screens = container.applicationScreenWorkflowRegistry.listAllScreens()
                    val workflows = container.applicationScreenWorkflowRegistry.listAllWorkflows()
                    val agents = container.aiAgentRolesCoordinator.listAgentStatuses()

                    _uiState.update {
                        it.copy(
                            dualDbHealth = dualDb,
                            appGraphHealth = appGraph,
                            registeredAssets = assets,
                            pendingGraphCandidates = candidates,
                            indexedResourceCount = resCount,
                            processedSourceEventCount = evtCount,
                            logicalAgentStatuses = agents,
                            registeredScreenCount = screens.size,
                            registeredWorkflowCount = workflows.size
                        )
                    }
                }
            }
            refreshKnowledgeHealth()
        }
    }

    fun reconcileApplicationGraph() {
        viewModelScope.launch {
            val rep = try {
                withContext(Dispatchers.IO) { container.applicationGraphEngine.reconcileFromRelationalTables() }
            } catch (e: Exception) {
                _uiState.update { it.copy(statusBannerTr = "Uygulama Grafı uzlaştırılamadı: ${e.message}") }
                return@launch
            }
            _uiState.update {
                it.copy(statusBannerTr = "Uygulama Grafı uzlaştırıldı: ${rep.nodesUpserted} düğüm, ${rep.edgesUpserted} doğrulanmış ilişki.")
            }
            refreshDualDatabaseControlCenter()
        }
    }

    fun runDataCuratorSync() {
        viewModelScope.launch {
            val rep = container.aiAgentRolesCoordinator.runDataCuratorSync()
            _uiState.update {
                it.copy(
                    statusBannerTr = "Veri Küratörü tamamlandı: ${rep.newlyProcessedEvents} yeni outbox olayı, ${rep.skippedDuplicateEvents} tekrar atlandı, ${rep.indexedAssetCount} varlık indekslendi."
                )
            }
            refreshDualDatabaseControlCenter()
        }
    }

    fun runDatabaseGuardianCheck() {
        viewModelScope.launch {
            val rep = container.aiAgentRolesCoordinator.runDatabaseGuardianCheck(autoRepairAiOnly = true)
            _uiState.update {
                it.copy(
                    dualDbHealth = rep.dualDbHealth,
                    appGraphHealth = rep.appGraphHealth,
                    assetIntegrity = rep.assetIntegrity,
                    lastSelfCorrectionReport = rep.selfCorrectionReport,
                    statusBannerTr = "Veritabanı Koruyucusu: Çift DB=${if (rep.overallHealthy) "Sağlıklı" else "İnceleme Gerekli"} • Varlık=${rep.assetIntegrity.verifiedCount}/${rep.assetIntegrity.totalAssets}."
                )
            }
            refreshDualDatabaseControlCenter()
        }
    }

    fun runSelfCorrectionScan() {
        viewModelScope.launch {
            val rep = container.aiSelfCorrectionEngine.runScanAndSelfCorrect(autoRepairDerivedOnly = true)
            _uiState.update {
                it.copy(
                    lastSelfCorrectionReport = rep,
                    statusBannerTr = "Kendi Kendini Düzeltme Taraması: ${rep.detectedIssues.size} sorun, ${rep.repairedDerivedCount} AI indeksi yenilendi (iş veritabanı değişmedi)."
                )
            }
            refreshDualDatabaseControlCenter()
        }
    }

    fun verifyAllAssets() {
        viewModelScope.launch {
            val rep = container.assetStorageEngine.verifyAllAssets()
            _uiState.update {
                it.copy(
                    assetIntegrity = rep,
                    statusBannerTr = "Varlık SHA-256 doğrulaması: ${rep.verifiedCount}/${rep.totalAssets} sağlıklı (eksik: ${rep.missingFileIds.size})."
                )
            }
            refreshDualDatabaseControlCenter()
        }
    }

    fun promoteGraphCandidate(candidateId: String) {
        viewModelScope.launch {
            val msg = when (val res = container.aiAgentRolesCoordinator.promoteCandidateToAiGraph(candidateId)) {
                is AppResult.Success -> "Aday ilişki AI Bilgi Grafına onaylanarak eklendi (${res.value.relationType})."
                is AppResult.Failure -> res.error.technicalMessage
            }
            _uiState.update { it.copy(statusBannerTr = msg) }
            refreshDualDatabaseControlCenter()
        }
    }

    fun rejectGraphCandidate(candidateId: String) {
        viewModelScope.launch {
            container.aiAgentRolesCoordinator.rejectCandidate(candidateId)
            _uiState.update { it.copy(statusBannerTr = "Aday ilişki reddedildi.") }
            refreshDualDatabaseControlCenter()
        }
    }

    class Factory(private val container: DependencyContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            require(modelClass.isAssignableFrom(AiViewModel::class.java))
            return AiViewModel(container) as T
        }
    }
}
