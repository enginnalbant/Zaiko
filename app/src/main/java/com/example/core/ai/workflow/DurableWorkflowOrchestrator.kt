package com.example.core.ai.workflow

import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.AiWorkflowStepEntity
import com.example.core.ai.database.AiWorkflowTaskEntity
import com.example.core.ai.governance.AiGovernanceState
import com.example.core.ai.orchestrator.AiExecutionPlan
import com.example.core.common.CoreJson
import kotlinx.coroutines.flow.Flow
import java.util.UUID

/**
 * Eleven Durable Task Lifecycle States mandated by Blueprint Section 42.1.
 */
enum class WorkflowTaskState {
    CREATED,
    INTERPRETING,
    PLANNED,
    VALIDATING,
    READY,
    EXECUTING,
    WAITING_FOR_APPROVAL,
    WAITING_FOR_USER_INPUT,
    RETRYING,
    FAILED,
    COMPLETED
}

enum class WorkflowStepState {
    PENDING,
    RUNNING,
    COMPLETED,
    WAITING_APPROVAL,
    FAILED,
    SKIPPED
}

data class ResumedWorkflowSummary(
    val taskId: String,
    val currentState: WorkflowTaskState,
    val completedStepCount: Int,
    val pendingStepCount: Int,
    val waitingApprovalStepIds: List<String>
)

/**
 * Durable Multi-Step Workflow Task Orchestrator (Blueprint Section 42).
 * Persists task state & per-step execution checkpoints in `zaiko_ai.db` so operational progress
 * survives app close, Android process termination, device restart, and model unload.
 * Strictly enforces application-level `idempotencyKey` deduplication.
 */
class DurableWorkflowOrchestrator(
    private val aiRepository: AiKnowledgeRepository
) {
    fun observeTasks(limit: Int = 25): Flow<List<AiWorkflowTaskEntity>> =
        aiRepository.observeWorkflowTasks(limit)

    /**
     * Creates (or returns existing deduplicated) durable workflow task with all planned step checkpoints.
     */
    suspend fun createOrDeduplicateTask(
        userId: String,
        conversationId: String?,
        objectiveTr: String,
        plan: AiExecutionPlan,
        governanceState: AiGovernanceState,
        idempotencyKey: String = "wf-${UUID.randomUUID().toString().take(12)}"
    ): Pair<AiWorkflowTaskEntity, Boolean> {
        val existing = aiRepository.getWorkflowTaskByIdempotencyKey(idempotencyKey)
        if (existing != null) {
            return existing to true // Deduplicated by idempotencyKey!
        }

        val now = System.currentTimeMillis()
        val taskId = "task-${UUID.randomUUID().toString().take(10)}"
        val task = AiWorkflowTaskEntity(
            taskId = taskId,
            userId = userId,
            conversationId = conversationId,
            objectiveTr = objectiveTr,
            planJson = CoreJson.encodeObject(
                mapOf(
                    "planId" to plan.planId,
                    "intent" to plan.primaryIntent.code,
                    "stepCount" to plan.steps.size
                )
            ),
            permissionsSnapshot = "${governanceState.activeUserRole.code}:${governanceState.effectivePermissionLevel().code}",
            state = if (plan.isValidDag) WorkflowTaskState.READY.name else WorkflowTaskState.FAILED.name,
            failureReason = if (plan.isValidDag) null else plan.validationErrors.joinToString(";"),
            idempotencyKey = idempotencyKey,
            createdAtMs = now,
            updatedAtMs = now
        )
        aiRepository.upsertWorkflowTask(task)

        plan.steps.forEach { step ->
            aiRepository.upsertWorkflowStep(
                AiWorkflowStepEntity(
                    stepRecordId = "$taskId:${step.stepId}",
                    taskId = taskId,
                    stepId = step.stepId,
                    stepOrder = step.order,
                    dependsOnJson = step.dependsOnStepIds.joinToString(","),
                    toolOrActionName = step.toolOrActionName,
                    state = WorkflowStepState.PENDING.name,
                    updatedAtMs = now
                )
            )
        }
        return task to false
    }

    suspend fun transitionTaskState(
        taskId: String,
        nextState: WorkflowTaskState,
        resultReference: Map<String, Any?>? = null,
        failureReason: String? = null
    ) {
        val existing = aiRepository.getWorkflowTask(taskId) ?: return
        val now = System.currentTimeMillis()
        aiRepository.upsertWorkflowTask(
            existing.copy(
                state = nextState.name,
                retryCount = if (nextState == WorkflowTaskState.RETRYING) existing.retryCount + 1 else existing.retryCount,
                failureReason = failureReason ?: existing.failureReason,
                resultReferenceJson = resultReference?.let { CoreJson.encodeObject(it) } ?: existing.resultReferenceJson,
                updatedAtMs = now,
                completedAtMs = if (nextState == WorkflowTaskState.COMPLETED) now else existing.completedAtMs
            )
        )
    }

    suspend fun recordStepCheckpoint(
        taskId: String,
        stepId: String,
        state: WorkflowStepState,
        checkpointData: Map<String, Any?> = emptyMap(),
        errorCode: String? = null
    ) {
        val steps = aiRepository.listWorkflowSteps(taskId)
        val step = steps.firstOrNull { it.stepId == stepId } ?: return
        aiRepository.upsertWorkflowStep(
            step.copy(
                state = state.name,
                checkpointJson = CoreJson.encodeObject(checkpointData),
                errorCode = errorCode,
                updatedAtMs = System.currentTimeMillis()
            )
        )
    }

    suspend fun getSteps(taskId: String): List<AiWorkflowStepEntity> =
        aiRepository.listWorkflowSteps(taskId)

    /**
     * Resumes persisted incomplete tasks after app restart or model unload,
     * preserving completed step checkpoints without duplicating already executed work.
     */
    suspend fun inspectResumableTasks(): List<ResumedWorkflowSummary> {
        val tasks = aiRepository.listResumableWorkflowTasks()
        return tasks.map { task ->
            val steps = aiRepository.listWorkflowSteps(task.taskId)
            val completedCount = steps.count { it.state == WorkflowStepState.COMPLETED.name }
            val waitingApproval = steps.filter { it.state == WorkflowStepState.WAITING_APPROVAL.name }.map { it.stepId }
            val pendingCount = steps.count {
                it.state == WorkflowStepState.PENDING.name || it.state == WorkflowStepState.WAITING_APPROVAL.name
            }
            val parsedState = WorkflowTaskState.entries.firstOrNull { it.name == task.state }
                ?: WorkflowTaskState.READY
            ResumedWorkflowSummary(
                taskId = task.taskId,
                currentState = parsedState,
                completedStepCount = completedCount,
                pendingStepCount = pendingCount,
                waitingApprovalStepIds = waitingApproval
            )
        }
    }
}
