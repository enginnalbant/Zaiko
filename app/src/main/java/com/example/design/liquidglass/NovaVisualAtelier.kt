package com.example.design.liquidglass

import androidx.compose.runtime.Immutable

/**
 * NOVA VISUAL ATELIER X — ANDROID JETPACK COMPOSE PARITY LAYER
 * Collaborative Visual Design Model: USER + AI + ENGINES
 * Enforces Clean Optical Glass (zero grain/glow) & explicit human approval for AI changesets.
 */
enum class AtelierPrecisionMode(val labelTr: String, val stepMultiplier: Double) {
    STANDARD("Standart", 1.0),
    FINE("İnce", 0.2),
    ULTRA("Ultra", 0.02),
    CUSTOM("Özel", 0.1)
}

enum class AtelierAiMode(val id: String) {
    RECOMMEND("recommend"),
    EXPLAIN("explain"),
    BUILD("build"),
    DIAGNOSE("diagnose"),
    COMPARE("compare"),
    OPTIMIZE("optimize"),
    TEACH("teach"),
    EXPERIMENT("experiment")
}

enum class AtelierConstraintSeverity {
    INVALID,
    UNSUPPORTED,
    EXPENSIVE,
    UNDESIRABLE
}

@Immutable
data class AtelierParameterSpec(
    val id: String,
    val labelTr: String,
    val subsystem: String,
    val min: Double,
    val max: Double,
    val defaultValue: Double,
    val unit: String = ""
)

@Immutable
data class AtelierAiProposal(
    val proposalId: String,
    val mode: AtelierAiMode,
    val summaryTr: String,
    val targetValues: Map<String, Double>,
    val requiresUserApproval: Boolean = true
)
