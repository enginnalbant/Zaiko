package com.example.core.assets

import android.content.Context
import androidx.room.withTransaction
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.database.AppAssetEntity
import com.example.core.database.AppAssetVersionEntity
import com.example.core.database.AppGraphEdgeEntity
import com.example.core.database.UniversalRecordIdentity
import com.example.core.database.ZaikoEntityType
import com.example.core.database.ZaikoFoundationDatabase
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.graph.ApplicationGraphEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.security.MessageDigest
import java.util.UUID

data class AssetRegistrationResult(
    val asset: AppAssetEntity,
    val deduplicated: Boolean
)

data class AssetIntegrityReport(
    val totalAssets: Int,
    val verifiedCount: Int,
    val missingFileIds: List<String>,
    val hashMismatchIds: List<String>,
    val allHealthy: Boolean
)

/**
 * Controlled App-Private Asset Storage Engine & Registry (`zaiko_assets/` + `app_asset` Room table).
 *
 * Guarantees:
 * - Zero large binary BLOBs stored inside SQLite databases.
 * - Staged writes (`imports/staging/`) -> SHA-256 verification -> atomic move -> Room transaction.
 * - Rollback removes the stored binary if database registration fails.
 * - Automatic owner linking via `HAS_ASSET` inside Application Graph.
 */
class AssetStorageEngine(
    private val context: Context,
    private val database: ZaikoFoundationDatabase,
    private val appGraphEngine: ApplicationGraphEngine,
    private val eventDispatcher: EventDispatcher
) {
    private val dao = database.appGraphAndAssetDao()
    val assetsRootDir: File = File(context.applicationContext.filesDir, ROOT_DIR_NAME)

    init {
        ensureDirectoryHierarchy()
    }

    fun ensureDirectoryHierarchy() {
        SUBDIRS.forEach { rel -> File(assetsRootDir, rel).mkdirs() }
    }

    suspend fun importAssetFromBytes(
        fileName: String,
        mimeType: String,
        categoryDir: String,
        bytes: ByteArray,
        sourceType: String = "IMPORT",
        ownerEntityType: ZaikoEntityType? = null,
        ownerEntityId: String? = null,
        widthPx: Int? = null,
        heightPx: Int? = null,
        ocrText: String? = null,
        extractedBarcode: String? = null
    ): AppResult<AssetRegistrationResult> = withContext(Dispatchers.IO) {
        ensureDirectoryHierarchy()
        val trimmedName = fileName.trim()
        if (trimmedName.isBlank() || trimmedName.contains("..") || trimmedName.contains('/') || trimmedName.contains('\\')) {
            return@withContext AppResult.Failure(
                AppError("ASSET_INVALID_FILENAME", COMPONENT_ID, "Geçersiz dosya adı: path traversal engellendi.")
            )
        }
        val cleanCategory = categoryDir.trim().lowercase()
        if (cleanCategory !in ALLOWED_CATEGORIES) {
            return@withContext AppResult.Failure(
                AppError("ASSET_INVALID_CATEGORY", COMPONENT_ID, "Desteklenmeyen varlık klasörü: $categoryDir")
            )
        }
        val cleanMime = mimeType.trim().lowercase()
        if (cleanMime !in ALLOWED_MIME_TYPES) {
            return@withContext AppResult.Failure(
                AppError("ASSET_UNSUPPORTED_MIME", COMPONENT_ID, "Desteklenmeyen MIME türü: $mimeType")
            )
        }
        if (bytes.isEmpty() || bytes.size > MAX_ASSET_BYTES) {
            return@withContext AppResult.Failure(
                AppError("ASSET_SIZE_OUT_OF_RANGE", COMPONENT_ID, "Dosya boyutu 1 bayt ile 25 MiB arasında olmalıdır.")
            )
        }

        val sha256 = sha256Hex(bytes)
        val ownerTypeCode = ownerEntityType?.graphNodeType

        // Deduplicate by (sha256, owner) if file on disk still matches checksum
        val existingDup = dao.findAssetBySha256AndOwner(sha256, ownerTypeCode, ownerEntityId)
        if (existingDup != null) {
            val existingFile = File(assetsRootDir, existingDup.relativePath)
            if (existingFile.exists() && sha256Hex(existingFile.readBytes()).equals(sha256, ignoreCase = true)) {
                return@withContext AppResult.Success(AssetRegistrationResult(existingDup, deduplicated = true))
            }
        }

        val stagingFile = File(assetsRootDir, "imports/staging/${UUID.randomUUID()}.tmp")
        var destFile: File? = null
        return@withContext runCatching {
            stagingFile.parentFile?.mkdirs()
            stagingFile.writeBytes(bytes)

            val assetId = "ast_${UUID.randomUUID().toString().take(12)}"
            val safeName = trimmedName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
            val relativePath = "$cleanCategory/${assetId}_$safeName"
            val target = File(assetsRootDir, relativePath)
            target.parentFile?.mkdirs()
            if (!stagingFile.renameTo(target)) {
                target.writeBytes(bytes)
                stagingFile.delete()
            }
            destFile = target

            val now = System.currentTimeMillis()
            val globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.ASSET, assetId)
            val entity = AppAssetEntity(
                assetId = assetId,
                globalId = globalId,
                fileName = safeName,
                mimeType = cleanMime,
                categoryDir = cleanCategory,
                relativePath = relativePath,
                sha256Hash = sha256,
                fileSizeBytes = bytes.size.toLong(),
                widthPx = widthPx,
                heightPx = heightPx,
                sourceType = sourceType,
                ownerEntityType = ownerTypeCode,
                ownerEntityId = ownerEntityId,
                assetVersion = 1,
                processingStatus = AppAssetEntity.STATUS_PENDING_INDEX,
                ocrText = ocrText?.take(2000),
                extractedBarcode = extractedBarcode?.take(128),
                createdAtMs = now,
                updatedAtMs = now
            )

            database.withTransaction {
                dao.upsertAsset(entity)
                dao.upsertAssetVersion(
                    AppAssetVersionEntity(
                        versionId = "astver_${assetId}_1",
                        assetId = assetId,
                        versionNumber = 1,
                        relativePath = relativePath,
                        sha256Hash = sha256,
                        fileSizeBytes = bytes.size.toLong(),
                        createdAtMs = now
                    )
                )
                val assetNodeId = appGraphEngine.upsertVerifiedNode(
                    entityType = ZaikoEntityType.ASSET,
                    localEntityId = assetId,
                    displayLabel = safeName,
                    metadataJson = "{\"mimeType\":\"$cleanMime\"}",
                    nowMs = now
                )
                if (ownerEntityType != null && !ownerEntityId.isNullOrBlank()) {
                    val ownerNodeId = UniversalRecordIdentity.nodeIdFor(ownerEntityType, ownerEntityId)
                    if (dao.getGraphNode(ownerNodeId) != null) {
                        appGraphEngine.upsertVerifiedEdge(
                            sourceNodeId = ownerNodeId,
                            relationType = AppGraphEdgeEntity.REL_HAS_ASSET,
                            targetNodeId = assetNodeId,
                            sourceTable = "app_asset",
                            recordId = assetId,
                            validFromMs = now
                        )
                    }
                }
            }

            eventDispatcher.publishAndPersist(
                CoreEvent.OperationalDomainEvent(
                    eventType = "ASSET_REGISTERED",
                    sourceComponent = COMPONENT_ID,
                    entityId = assetId,
                    attributes = mapOf(
                        "globalId" to globalId,
                        "mimeType" to cleanMime,
                        "sha256" to sha256
                    )
                )
            )
            AssetRegistrationResult(entity, deduplicated = false)
        }.fold(
            onSuccess = { AppResult.Success(it) },
            onFailure = { ex ->
                stagingFile.delete()
                destFile?.delete()
                AppResult.Failure(
                    AppError("ASSET_IMPORT_FAILED", COMPONENT_ID, ex.message ?: "Varlık içe aktarılamadı.")
                )
            }
        )
    }

    suspend fun readAssetBytes(assetId: String): AppResult<ByteArray> = withContext(Dispatchers.IO) {
        val asset = dao.getAsset(assetId)
            ?: return@withContext AppResult.Failure(
                AppError("ASSET_NOT_FOUND", COMPONENT_ID, "Varlık bulunamadı: $assetId")
            )
        val file = File(assetsRootDir, asset.relativePath)
        if (!file.exists()) {
            dao.updateAssetStatus(assetId, AppAssetEntity.STATUS_MISSING_FILE, System.currentTimeMillis())
            return@withContext AppResult.Failure(
                AppError("ASSET_FILE_MISSING", COMPONENT_ID, "Varlık dosyası diskte bulunamadı: ${asset.fileName}")
            )
        }
        val bytes = file.readBytes()
        val actualSha = sha256Hex(bytes)
        if (!actualSha.equals(asset.sha256Hash, ignoreCase = true)) {
            dao.updateAssetStatus(assetId, AppAssetEntity.STATUS_HASH_MISMATCH, System.currentTimeMillis())
            return@withContext AppResult.Failure(
                AppError("ASSET_HASH_MISMATCH", COMPONENT_ID, "Varlık SHA-256 doğrulaması başarısız: ${asset.fileName}")
            )
        }
        AppResult.Success(bytes)
    }

    suspend fun updateProcessingStatus(assetId: String, status: String) {
        dao.updateAssetStatus(assetId, status, System.currentTimeMillis())
    }

    suspend fun listAssets(): List<AppAssetEntity> = dao.listAllAssets()

    suspend fun resolveAssetFile(asset: AppAssetEntity): File = File(assetsRootDir, asset.relativePath)

    suspend fun verifyAllAssets(): AssetIntegrityReport = withContext(Dispatchers.IO) {
        val assets = dao.listAllAssets()
        val missing = mutableListOf<String>()
        val mismatches = mutableListOf<String>()
        var verified = 0
        val now = System.currentTimeMillis()

        for (asset in assets) {
            val file = File(assetsRootDir, asset.relativePath)
            if (!file.exists()) {
                missing.add(asset.assetId)
                dao.updateAssetStatus(asset.assetId, AppAssetEntity.STATUS_MISSING_FILE, now)
                continue
            }
            val actualSha = sha256Hex(file.readBytes())
            if (!actualSha.equals(asset.sha256Hash, ignoreCase = true)) {
                mismatches.add(asset.assetId)
                dao.updateAssetStatus(asset.assetId, AppAssetEntity.STATUS_HASH_MISMATCH, now)
                continue
            }
            verified++
        }

        AssetIntegrityReport(
            totalAssets = assets.size,
            verifiedCount = verified,
            missingFileIds = missing,
            hashMismatchIds = mismatches,
            allHealthy = missing.isEmpty() && mismatches.isEmpty()
        )
    }

    companion object {
        const val COMPONENT_ID = "asset_storage_engine"
        const val ROOT_DIR_NAME = "zaiko_assets"
        const val MAX_ASSET_BYTES = 25 * 1024 * 1024

        val ALLOWED_CATEGORIES = setOf(
            "products", "suppliers", "documents", "reports", "charts", "attachments", "generated"
        )

        val SUBDIRS = ALLOWED_CATEGORIES + setOf("thumbnails", "imports/staging")

        val ALLOWED_MIME_TYPES = setOf(
            "text/plain",
            "text/csv",
            "application/pdf",
            "application/json",
            "image/png",
            "image/jpeg",
            "image/webp"
        )

        fun sha256Hex(bytes: ByteArray): String =
            MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
    }
}
