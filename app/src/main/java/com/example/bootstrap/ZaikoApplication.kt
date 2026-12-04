package com.example.bootstrap

import android.app.Application
import android.content.ComponentCallbacks2
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Layer 1 Application Bootstrap entry point for Zaiko.
 * Delegates deterministic initialization and memory-pressure coordination to ApplicationCoreController.
 */
class ZaikoApplication : Application() {

    lateinit var container: DependencyContainer
        private set

    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    override fun onCreate() {
        super.onCreate()
        container = DependencyContainer(appContext = applicationContext)
        appScope.launch {
            container.coreController.initialize()
        }
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (!::container.isInitialized) return
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            container.coreController.onMemoryTrim(level)
        }
    }
}
