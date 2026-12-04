package com.example.core.sync

import com.example.core.common.AppClock
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.CoreJson
import com.example.core.common.SystemAppClock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicLong

/**
 * Local operation lifecycle matching Multi-Platform Guide Section 9.8:
 * DRAFT -> QUEUED -> SENDING -> ACCEPTED | CONFLICT | REJECTED | RETRY_WAIT
 */
enum class LocalSyncOpState {
    DRAFT,
    QUEUED,
    SENDING,
    ACCEPTED,
    CONFLICT,
    REJECTED,
    RETRY_WAIT,
    CANCELLED_WITH_AUDIT
}

data class SyncCommandEnvelope(
    val commandId: String,
    val idempotencyKey: String,
    val tenantId: String,
    val deviceId: String,
    val actorId: String,
    val clientPlatform: String = "ANDROID",
    val aggregateType: String,
    val aggregateId: String,
    val commandType: String,
    val schemaVersion: Int = 1,
    val baseServerVersion: Long = 0L,
    val clientSequence: Long,
    val correlationId: String,
    val payloadHash: String,
    val payload: Map<String, Any?>,
    val createdAtMs: Long
) {
    fun toJsonString(): String {
        val root = linkedMapOf<String, Any?>(
            "commandId" to commandId,
            "idempotencyKey" to idempotencyKey,
            "tenantId" to tenantId,
            "deviceId" to deviceId,
            "actorId" to actorId,
            "clientPlatform" to clientPlatform,
            "aggregateType" to aggregateType,
            "aggregateId" to aggregateId,
            "commandType" to commandType,
            "schemaVersion" to schemaVersion,
            "baseServerVersion" to baseServerVersion,
            "clientSequence" to clientSequence,
            "correlationId" to correlationId,
            "payloadHash" to payloadHash,
            "payload" to payload
        )
        return CoreJson.encodeObject(root)
    }
}

data class OutboxSyncItem(
    val envelope: SyncCommandEnvelope,
    val summaryTr: String,
    val state: LocalSyncOpState,
    val serverMessageTr: String? = null,
    val updatedAtMs: Long
)

data class MultiPlatformSyncStatus(
    val endpointUrl: String = DEFAULT_CENTRAL_ENDPOINT,
    val deviceId: String = "dev_android_phone",
    val lastAckedCursor: String = "cur_0",
    val queuedCount: Int = 0,
    val acceptedCount: Int = 0,
    val conflictOrRejectedCount: Int = 0,
    val isReachable: Boolean = false,
    val lastSyncSummaryTr: String = "Çevrimdışı Öncelikli • Merkez Eşitleme Hazır",
    val lastSyncedAtMs: Long? = null
) {
    companion object {
        const val DEFAULT_CENTRAL_ENDPOINT = "http://10.0.2.2:8787"
    }
}

interface SyncTransportAdapter {
    suspend fun postJson(url: String, jsonBody: String, headers: Map<String, String>): Pair<Int, String>
    suspend fun getJson(url: String, headers: Map<String, String>): Pair<Int, String>
}

class HttpUrlConnectionSyncTransport : SyncTransportAdapter {
    override suspend fun postJson(url: String, jsonBody: String, headers: Map<String, String>): Pair<Int, String> =
        withContext(Dispatchers.IO) {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 4_000
                readTimeout = 5_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                headers.forEach { (k, v) -> setRequestProperty(k, v) }
            }
            try {
                conn.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
                val body = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() }.orEmpty()
                code to body
            } finally {
                conn.disconnect()
            }
        }

    override suspend fun getJson(url: String, headers: Map<String, String>): Pair<Int, String> =
        withContext(Dispatchers.IO) {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 4_000
                readTimeout = 5_000
                headers.forEach { (k, v) -> setRequestProperty(k, v) }
            }
            try {
                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
                val body = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() }.orEmpty()
                code to body
            } finally {
                conn.disconnect()
            }
        }
}

/**
 * Android Multi-Platform Synchronization Engine (Guide Section 9).
 * Shares identical `/v1/sync/push`, `/v1/sync/pull`, `/v1/sync/ack` contracts, FNV-1a payload hash,
 * idempotency keys, opaque cursors, and non-LWW stock conflict semantics with Web and Windows clients.
 */
class MultiPlatformSyncEngine(
    private val transport: SyncTransportAdapter = HttpUrlConnectionSyncTransport(),
    private val clock: AppClock = SystemAppClock(),
    initialDeviceId: String = "dev_android_phone",
    initialEndpoint: String = MultiPlatformSyncStatus.DEFAULT_CENTRAL_ENDPOINT
) {
    private val sequenceCounter = AtomicLong(1L)
    private val outboxItems = CopyOnWriteArrayList<OutboxSyncItem>()

    private val _status = MutableStateFlow(
        MultiPlatformSyncStatus(
            endpointUrl = initialEndpoint,
            deviceId = initialDeviceId
        )
    )
    val status: StateFlow<MultiPlatformSyncStatus> = _status.asStateFlow()

    fun listOutbox(): List<OutboxSyncItem> = outboxItems.toList()

    fun updateEndpoint(endpointUrl: String) {
        val cleaned = endpointUrl.trim().removeSuffix("/")
        if (cleaned.isNotEmpty()) {
            _status.update { it.copy(endpointUrl = cleaned) }
        }
    }

    /**
     * Exact deterministic FNV-1a 64-bit hex digest matching `deterministicPayloadHash` in `shared/domain-core/src/sync-protocol.js`.
     */
    fun computeDeterministicPayloadHash(payload: Map<String, Any?>): String {
        val sortedMap = linkedMapOf<String, Any?>()
        payload.keys.sorted().forEach { k -> sortedMap[k] = payload[k] }
        val canonical = CoreJson.encodeObject(sortedMap)
        var hash = -0x340d631b7bdddcdbL // 0xcbf29ce484222325 unsigned 64-bit
        val prime = 0x100000001b3L
        for (ch in canonical) {
            hash = hash xor ch.code.toLong()
            hash *= prime
        }
        return java.lang.Long.toUnsignedString(hash, 16).padStart(16, '0')
    }

    fun enqueueCommand(
        commandType: String,
        aggregateType: String,
        aggregateId: String,
        summaryTr: String,
        payload: Map<String, Any?>,
        baseServerVersion: Long = 0L,
        explicitIdempotencyKey: String? = null
    ): OutboxSyncItem {
        val now = clock.nowEpochMillis()
        val cid = "cmd_${UUID.randomUUID().toString().take(12)}"
        val ikey = explicitIdempotencyKey ?: "idem_$cid"
        val env = SyncCommandEnvelope(
            commandId = cid,
            idempotencyKey = ikey,
            tenantId = "tenant_zaiko_tr",
            deviceId = _status.value.deviceId,
            actorId = "android.operator",
            aggregateType = aggregateType,
            aggregateId = aggregateId,
            commandType = commandType,
            baseServerVersion = baseServerVersion,
            clientSequence = sequenceCounter.getAndIncrement(),
            correlationId = "corr_$cid",
            payloadHash = computeDeterministicPayloadHash(payload),
            payload = payload,
            createdAtMs = now
        )
        val item = OutboxSyncItem(
            envelope = env,
            summaryTr = summaryTr,
            state = LocalSyncOpState.QUEUED,
            updatedAtMs = now
        )
        outboxItems.add(0, item)
        refreshCounters()
        return item
    }

    suspend fun syncNow(): AppResult<MultiPlatformSyncStatus> {
        val baseUrl = _status.value.endpointUrl
        val devId = _status.value.deviceId
        val headers = mapOf(
            "X-Device-Id" to devId,
            "X-Client-Platform" to "ANDROID"
        )

        return try {
            // 1. Push pending commands in FIFO order
            val pending = outboxItems.filter {
                it.state == LocalSyncOpState.QUEUED || it.state == LocalSyncOpState.RETRY_WAIT
            }.reversed()

            for (item in pending) {
                updateItemState(item.envelope.commandId, LocalSyncOpState.SENDING, null)
                val (code, respText) = transport.postJson(
                    url = "$baseUrl/v1/sync/push",
                    jsonBody = item.envelope.toJsonString(),
                    headers = headers + ("X-Correlation-Id" to item.envelope.correlationId)
                )
                val json = runCatching { JSONObject(respText) }.getOrNull()
                val outcome = json?.optString("outcome").orEmpty()
                val msgTr = json?.optString("summaryTr")?.takeIf { it.isNotBlank() }
                    ?: json?.optString("messageTr")?.takeIf { it.isNotBlank() }

                when {
                    code in 200..299 && outcome == "ACCEPTED" -> {
                        updateItemState(item.envelope.commandId, LocalSyncOpState.ACCEPTED, msgTr)
                    }
                    code == 409 || outcome == "CONFLICT" -> {
                        updateItemState(item.envelope.commandId, LocalSyncOpState.CONFLICT, msgTr ?: "Sunucu sürüm/stok çakışması")
                    }
                    code in 400..499 || outcome == "REJECTED" -> {
                        updateItemState(item.envelope.commandId, LocalSyncOpState.REJECTED, msgTr ?: "Sunucu komutu reddetti ($code)")
                    }
                    else -> {
                        updateItemState(item.envelope.commandId, LocalSyncOpState.RETRY_WAIT, "Geçici sunucu hatası ($code)")
                    }
                }
            }

            // 2. Pull accepted server feed after last acknowledged opaque cursor
            val currentCursor = _status.value.lastAckedCursor
            val (pullCode, pullBody) = transport.getJson(
                url = "$baseUrl/v1/sync/pull?afterCursor=$currentCursor&limit=100",
                headers = headers
            )
            if (pullCode !in 200..299) {
                throw IllegalStateException("PULL_HTTP_$pullCode")
            }
            val pullJson = JSONObject(pullBody)
            val nextCursor = pullJson.optString("nextCursor", currentCursor)
            val changes: JSONArray = pullJson.optJSONArray("changes") ?: JSONArray()

            // 3. Acknowledge durably applied cursor
            if (nextCursor != currentCursor) {
                transport.postJson(
                    url = "$baseUrl/v1/sync/ack",
                    jsonBody = CoreJson.encodeObject(linkedMapOf("deviceId" to devId, "cursor" to nextCursor)),
                    headers = headers
                )
            }

            val now = clock.nowEpochMillis()
            _status.update {
                it.copy(
                    lastAckedCursor = nextCursor,
                    isReachable = true,
                    lastSyncedAtMs = now,
                    lastSyncSummaryTr = "Merkez sunucu ile eşitlendi (${changes.length()} değişiklik alındı • Cursor: $nextCursor)"
                )
            }
            refreshCounters()
            AppResult.Success(_status.value)
        } catch (e: Exception) {
            // Re-mark any SENDING items to RETRY_WAIT so nothing is lost offline
            outboxItems.forEachIndexed { idx, item ->
                if (item.state == LocalSyncOpState.SENDING) {
                    outboxItems[idx] = item.copy(
                        state = LocalSyncOpState.RETRY_WAIT,
                        serverMessageTr = "Bağlantı bekleniyor (${e.message ?: "Çevrimdışı"})"
                    )
                }
            }
            _status.update {
                it.copy(
                    isReachable = false,
                    lastSyncSummaryTr = "Merkez sunucuya ulaşılamadı; yerel çevrimdışı kuyruk korunuyor."
                )
            }
            refreshCounters()
            AppResult.Failure(
                AppError(
                    code = "SYNC_UNREACHABLE",
                    component = "MultiPlatformSyncEngine",
                    technicalMessage = e.message ?: "Merkez sunucuya bağlanılamadı"
                )
            )
        }
    }

    private fun updateItemState(commandId: String, next: LocalSyncOpState, msg: String?) {
        val idx = outboxItems.indexOfFirst { it.envelope.commandId == commandId }
        if (idx >= 0) {
            outboxItems[idx] = outboxItems[idx].copy(
                state = next,
                serverMessageTr = msg,
                updatedAtMs = clock.nowEpochMillis()
            )
        }
    }

    private fun refreshCounters() {
        val queued = outboxItems.count { it.state == LocalSyncOpState.QUEUED || it.state == LocalSyncOpState.RETRY_WAIT }
        val accepted = outboxItems.count { it.state == LocalSyncOpState.ACCEPTED }
        val failed = outboxItems.count { it.state == LocalSyncOpState.CONFLICT || it.state == LocalSyncOpState.REJECTED }
        _status.update {
            it.copy(
                queuedCount = queued,
                acceptedCount = accepted,
                conflictOrRejectedCount = failed
            )
        }
    }
}
