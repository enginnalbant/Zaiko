package com.example.core.device

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ConfigurationInfo
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.StatFs

enum class ThermalLevel {
    NONE,
    LIGHT,
    MODERATE,
    SEVERE,
    CRITICAL,
    UNKNOWN
}

enum class NetworkState {
    OFFLINE,
    WIFI,
    CELLULAR,
    OTHER_ONLINE,
    UNKNOWN
}

/**
 * Snapshot of live Android device hardware, OS, thermal, storage, and power metrics.
 * Missing metrics on older or OEM-customized devices are safely represented without throwing.
 */
data class DeviceCapabilities(
    val apiLevel: Int,
    val androidRelease: String,
    val deviceModel: String,
    val supportedAbis: List<String>,
    val cpuCoreCount: Int,
    val totalRamMb: Long,
    val availableRamMb: Long,
    val isLowRamDevice: Boolean,
    val availableStorageMb: Long,
    val totalStorageMb: Long,
    val glesVersionHex: String,
    val gpuAccelerationCapable: Boolean,
    val batteryLevelPercent: Int,
    val isCharging: Boolean,
    val thermalLevel: ThermalLevel,
    val networkState: NetworkState,
    val sampledAtMs: Long
) {
    val ramUsageRatio: Float
        get() = if (totalRamMb <= 0L) 0f else ((totalRamMb - availableRamMb).coerceAtLeast(0L).toFloat() / totalRamMb.toFloat()).coerceIn(0f, 1f)
}

interface DeviceIntelligenceEngine {
    fun captureSnapshot(): DeviceCapabilities
}

class AndroidDeviceIntelligenceEngine(
    private val context: Context
) : DeviceIntelligenceEngine {

    override fun captureSnapshot(): DeviceCapabilities {
        val activityManager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memoryInfo = ActivityManager.MemoryInfo()
        val hasMemory = runCatching {
            activityManager?.getMemoryInfo(memoryInfo)
            memoryInfo.totalMem > 0L
        }.getOrDefault(false)

        val totalRamMb = if (hasMemory) memoryInfo.totalMem / BYTES_PER_MB else 0L
        val availableRamMb = if (hasMemory) memoryInfo.availMem / BYTES_PER_MB else 0L
        val isLowRam = runCatching { activityManager?.isLowRamDevice ?: false }.getOrDefault(false)

        val storagePair = readInternalStorageMb()
        val glesInfo = readGlesCapability(activityManager)
        val batteryPair = readBatteryState()
        val thermal = readThermalLevel()
        val network = readNetworkState()

        return DeviceCapabilities(
            apiLevel = Build.VERSION.SDK_INT,
            androidRelease = Build.VERSION.RELEASE ?: "UNKNOWN",
            deviceModel = "${Build.MANUFACTURER.orEmpty()} ${Build.MODEL.orEmpty()}".trim().ifEmpty { "Android" },
            supportedAbis = Build.SUPPORTED_ABIS?.toList().orEmpty(),
            cpuCoreCount = Runtime.getRuntime().availableProcessors().coerceAtLeast(1),
            totalRamMb = totalRamMb,
            availableRamMb = availableRamMb,
            isLowRamDevice = isLowRam,
            availableStorageMb = storagePair.first,
            totalStorageMb = storagePair.second,
            glesVersionHex = glesInfo.first,
            gpuAccelerationCapable = glesInfo.second,
            batteryLevelPercent = batteryPair.first,
            isCharging = batteryPair.second,
            thermalLevel = thermal,
            networkState = network,
            sampledAtMs = System.currentTimeMillis()
        )
    }

    private fun readInternalStorageMb(): Pair<Long, Long> = runCatching {
        val stat = StatFs(context.filesDir.absolutePath)
        val avail = stat.availableBytes / BYTES_PER_MB
        val total = stat.totalBytes / BYTES_PER_MB
        avail to total
    }.getOrDefault(0L to 0L)

    private fun readGlesCapability(activityManager: ActivityManager?): Pair<String, Boolean> = runCatching {
        val configInfo: ConfigurationInfo? = activityManager?.deviceConfigurationInfo
        val reqVersion = configInfo?.reqGlEsVersion ?: 0
        val hex = if (reqVersion > 0) "0x${reqVersion.toString(16)}" else "UNKNOWN"
        // Require OpenGL ES 3.1+ (0x30001) as baseline signal for mobile GPU compute acceleration
        val capable = reqVersion >= 0x30001
        hex to capable
    }.getOrDefault("UNKNOWN" to false)

    private fun readBatteryState(): Pair<Int, Boolean> = runCatching {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val percent = if (level >= 0 && scale > 0) ((level * 100f) / scale).toInt().coerceIn(0, 100) else -1
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL
        percent to charging
    }.getOrDefault(-1 to false)

    private fun readThermalLevel(): ThermalLevel {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return ThermalLevel.UNKNOWN
        return runCatching {
            val powerManager = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            when (powerManager?.currentThermalStatus) {
                PowerManager.THERMAL_STATUS_NONE -> ThermalLevel.NONE
                PowerManager.THERMAL_STATUS_LIGHT -> ThermalLevel.LIGHT
                PowerManager.THERMAL_STATUS_MODERATE -> ThermalLevel.MODERATE
                PowerManager.THERMAL_STATUS_SEVERE -> ThermalLevel.SEVERE
                PowerManager.THERMAL_STATUS_CRITICAL,
                PowerManager.THERMAL_STATUS_EMERGENCY,
                PowerManager.THERMAL_STATUS_SHUTDOWN -> ThermalLevel.CRITICAL
                else -> ThermalLevel.UNKNOWN
            }
        }.getOrDefault(ThermalLevel.UNKNOWN)
    }

    private fun readNetworkState(): NetworkState = runCatching {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return@runCatching NetworkState.UNKNOWN
        val network = cm.activeNetwork ?: return@runCatching NetworkState.OFFLINE
        val caps = cm.getNetworkCapabilities(network) ?: return@runCatching NetworkState.OFFLINE
        when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> NetworkState.WIFI
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> NetworkState.CELLULAR
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) -> NetworkState.OTHER_ONLINE
            else -> NetworkState.OFFLINE
        }
    }.getOrDefault(NetworkState.UNKNOWN)

    companion object {
        private const val BYTES_PER_MB = 1024L * 1024L
    }
}
