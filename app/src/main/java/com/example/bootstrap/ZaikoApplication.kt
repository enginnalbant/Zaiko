package com.example.bootstrap

import android.app.Application
import android.content.ComponentCallbacks2
import com.example.core.events.CoreEvent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Layer 1 Application Bootstrap entry point for Zaiko.
 * Initializes DependencyContainer deterministically and forwards Android memory-pressure callbacks
 * to the EventDispatcher and isolated AI Runtime Manager.
 */
class ZaikoApplication : Application() {

    lateinit var container: DependencyContainer
        private set

    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    override fun onCreate() {
        super.onCreate()
        container = DependencyContainer(appContext = applicationContext)
        appScope.launch {
            container.startupCoordinator.bootstrap()
        }
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (!::container.isInitialized) return
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            container.eventDispatcher.publish(CoreEvent.MemoryPressureSignal(level))
            container.aiRuntimeManager.onMemoryPressure(level)
        }
    }
}
