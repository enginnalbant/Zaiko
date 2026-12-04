package com.example.core.lifecycle

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.ConcurrentHashMap

enum class ComponentState {
    UNINITIALIZED,
    INITIALIZING,
    READY,
    DEGRADED,
    STOPPED,
    FAILED
}

data class ComponentStatusSnapshot(
    val componentId: String,
    val state: ComponentState,
    val lastUpdatedMs: Long,
    val detailCode: String = "OK"
)

interface CoreComponent {
    val componentId: String
    suspend fun start()
    suspend fun stop()
}

/**
 * Tracks deterministic startup, readiness, degradation, and teardown of core infrastructure engines.
 */
class LifecycleManager {
    private val states = ConcurrentHashMap<String, ComponentStatusSnapshot>()
    private val _snapshots = MutableStateFlow<List<ComponentStatusSnapshot>>(emptyList())
    val snapshots: StateFlow<List<ComponentStatusSnapshot>> = _snapshots.asStateFlow()

    fun transition(componentId: String, newState: ComponentState, detailCode: String = "OK") {
        states[componentId] = ComponentStatusSnapshot(
            componentId = componentId,
            state = newState,
            lastUpdatedMs = System.currentTimeMillis(),
            detailCode = detailCode
        )
        _snapshots.value = states.values.sortedBy { it.componentId }
    }

    fun stateOf(componentId: String): ComponentState =
        states[componentId]?.state ?: ComponentState.UNINITIALIZED

    fun readyCount(): Int = states.values.count { it.state == ComponentState.READY }

    fun totalCount(): Int = states.size
}
