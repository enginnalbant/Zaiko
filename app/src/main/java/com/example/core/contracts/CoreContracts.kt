package com.example.core.contracts

import com.example.core.common.AppResult
import kotlinx.coroutines.flow.Flow

/**
 * Layer 3 business-independent use-case execution contract.
 * Future stock modules must route UI -> ViewModel -> UseCase -> Repository -> Database.
 */
interface UseCase<in Input, out Output> {
    suspend operator fun invoke(input: Input): AppResult<Output>
}

interface NoArgUseCase<out Output> {
    suspend operator fun invoke(): AppResult<Output>
}

data class ValidationResult(
    val isValid: Boolean,
    val errorCode: String? = null,
    val detail: String? = null
) {
    companion object {
        fun valid(): ValidationResult = ValidationResult(isValid = true)
        fun invalid(errorCode: String, detail: String): ValidationResult =
            ValidationResult(isValid = false, errorCode = errorCode, detail = detail)
    }
}

interface ValidationContract<in T> {
    fun validate(value: T): ValidationResult
}

interface DomainEvent {
    val eventId: String
    val eventType: String
    val sourceComponent: String
    val entityId: String?
    val payloadVersion: Int
    val correlationId: String?
    val requiresPersistence: Boolean
    val occurredAtMs: Long
}

interface RepositoryContract {
    val repositoryId: String
}

interface TransactionBoundary {
    suspend fun <T> runInTransaction(block: suspend () -> T): AppResult<T>
}

interface DataIntegrityRule {
    val ruleId: String
    suspend fun evaluate(): ValidationResult
}

/**
 * Reserved contract that all future business modules (Stock, Suppliers, Purchasing, Reports)
 * must implement to register cleanly with Application Core.
 */
interface ModuleContract {
    val moduleId: String
    val contractVersion: String
    val requiredCapabilities: Set<String>
    val declaredDependencies: Set<String>
}
