package com.example.core.ai.indexing

import com.example.core.ai.database.AiDocumentChunkEntity
import com.example.core.ai.database.AiGraphCandidateEntity
import com.example.core.ai.database.AiIndexedResourceEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.KnowledgeDocumentEntity
import com.example.core.ai.database.TurkishTextNormalizer
import com.example.core.assets.AssetStorageEngine
import com.example.core.common.AppResult
import com.example.core.common.CoreJson
import com.example.core.database.AppAssetEntity
import com.example.core.database.UniversalRecordIdentity
import com.example.core.database.ZaikoEntityType
import java.security.MessageDigest

data class ExtractedAssetPayload(
    val extractedText: String,
    val pageOrSheetRef: String,
    val extractionSucceeded: Boolean,
    val noteTr: String
)

interface AssetContentExtractor {
    val extractorVersion: String
    fun supportsMimeType(mimeType: String): Boolean
    fun extract(asset: AppAssetEntity, bytes: ByteArray): ExtractedAssetPayload
}

class TextAndCsvContentExtractor : AssetContentExtractor {
    override val extractorVersion: String = "TEXT_CSV_V1"

    override fun supportsMimeType(mimeType: String): Boolean {
        val m = mimeType.lowercase()
        return m == "text/plain" || m == "text/csv" || m == "application/json"
    }

    override fun extract(asset: AppAssetEntity, bytes: ByteArray): ExtractedAssetPayload {
        val decoded = bytes.toString(Charsets.UTF_8).trim()
        return if (decoded.isBlank()) {
            ExtractedAssetPayload("", "page:1", false, "Metin içeriği boş; yalnızca üstveri indekslendi.")
        } else {
            ExtractedAssetPayload(decoded, "text:1", true, "Metin/CSV belgesi başarıyla çıkarıldı.")
        }
    }
}

class PdfMetadataContentExtractor : AssetContentExtractor {
    override val extractorVersion: String = "PDF_METADATA_V1"

    override fun supportsMimeType(mimeType: String): Boolean =
        mimeType.equals("application/pdf", ignoreCase = true)

    override fun extract(asset: AppAssetEntity, bytes: ByteArray): ExtractedAssetPayload {
        val asciiHeader = bytes.take(128).toByteArray().toString(Charsets.ISO_8859_1)
        val combined = listOfNotNull(
            asset.ocrText?.takeIf { it.isNotBlank() },
            asset.extractedBarcode?.let { "Barkod: $it" }
        ).joinToString("\n")
        return if (combined.isNotBlank()) {
            ExtractedAssetPayload(combined, "pdf:meta+ocr", true, "PDF üstverisi ve OCR metni indekslendi.")
        } else if (asciiHeader.contains("%PDF")) {
            ExtractedAssetPayload("", "pdf:header", false, "PDF gömülü metni olmadan yalnızca dosya üstverisi kaydedildi.")
        } else {
            ExtractedAssetPayload("", "pdf:fallback", false, "PDF çözücü mevcut değil; yalnızca üstveri indekslendi.")
        }
    }
}

class ImageOcrMetadataExtractor : AssetContentExtractor {
    override val extractorVersion: String = "IMAGE_META_OCR_V1"

    override fun supportsMimeType(mimeType: String): Boolean =
        mimeType.lowercase().startsWith("image/")

    override fun extract(asset: AppAssetEntity, bytes: ByteArray): ExtractedAssetPayload {
        val combined = listOfNotNull(
            asset.ocrText?.takeIf { it.isNotBlank() },
            asset.extractedBarcode?.let { "Barkod: $it" }
        ).joinToString(" | ")
        return if (combined.isNotBlank()) {
            ExtractedAssetPayload(combined, "image:ocr", true, "Görsel OCR/barkod metni çıkarıldı.")
        } else {
            ExtractedAssetPayload("", "image:metadata", false, "Görsel OCR metni bulunmadı; dosya üstverisi indekslendi.")
        }
    }
}

data class DocumentIndexOutcome(
    val assetId: String,
    val sourceUri: String,
    val chunkCount: Int,
    val candidateCount: Int,
    val indexStatus: String
)

/**
 * Controlled Document & Asset Indexing Pipeline (`DocumentIndexingEngine`).
 *
 * - Reads registered binaries through `AssetStorageEngine` (zero raw SQLite BLOBs).
 * - Selects format-specific offline adapters -> chunks text -> writes `ai_document_chunks`,
 *   `knowledge_document` (FTS4), and `ai_indexed_resources`.
 * - Fallback guarantee: even if binary content extraction fails (e.g., scanned PDF without OCR),
 *   file metadata remains indexed under `PARTIAL_METADATA_ONLY`.
 * - Any entity mentions extracted from documents become UNVERIFIED `AiGraphCandidateEntity` records
 *   and NEVER auto-promote into the verified `Application Graph` or `graph_edge`.
 */
class DocumentIndexingEngine(
    private val assetStorageEngine: AssetStorageEngine,
    private val aiRepository: AiKnowledgeRepository,
    private val extractors: List<AssetContentExtractor> = listOf(
        TextAndCsvContentExtractor(),
        PdfMetadataContentExtractor(),
        ImageOcrMetadataExtractor()
    )
) {
    suspend fun indexAsset(asset: AppAssetEntity): DocumentIndexOutcome {
        val now = System.currentTimeMillis()
        val bytesResult = assetStorageEngine.readAssetBytes(asset.assetId)
        val extractor = extractors.firstOrNull { it.supportsMimeType(asset.mimeType) }
        val payload = when (bytesResult) {
            is AppResult.Success -> {
                extractor?.extract(asset, bytesResult.value)
                    ?: ExtractedAssetPayload("", "meta:default", false, "Varsayılan üstveri indekslendi.")
            }
            is AppResult.Failure -> {
                ExtractedAssetPayload("", "error:read", false, bytesResult.error.technicalMessage)
            }
        }

        val effectiveText = buildString {
            append(asset.fileName)
            append(" • ")
            append(asset.mimeType)
            if (payload.extractedText.isNotBlank()) {
                append("\n")
                append(payload.extractedText)
            } else if (!asset.ocrText.isNullOrBlank()) {
                append("\n")
                append(asset.ocrText)
            }
        }

        val chunksText = if (payload.extractedText.isNotBlank()) {
            chunkText(payload.extractedText, chunkSize = 500, overlap = 60)
        } else {
            emptyList()
        }

        val chunkEntities = chunksText.mapIndexed { idx, chunkContent ->
            AiDocumentChunkEntity(
                chunkId = "chk_${asset.assetId}_$idx",
                sourceUri = asset.globalId,
                assetId = asset.assetId,
                chunkIndex = idx,
                pageOrSheetRef = payload.pageOrSheetRef,
                contentText = chunkContent,
                normalizedText = TurkishTextNormalizer.foldTurkish(chunkContent),
                contentHash = sha256Hex(chunkContent.toByteArray(Charsets.UTF_8)),
                extractorVersion = extractor?.extractorVersion ?: "META_ONLY_V1",
                createdAtMs = now
            )
        }
        aiRepository.upsertDocumentChunks(chunkEntities)

        val ftsTokens = TurkishTextNormalizer.buildSearchableTokens(
            asset.fileName,
            asset.mimeType,
            asset.extractedBarcode,
            payload.extractedText,
            asset.ocrText
        )
        aiRepository.upsertKnowledgeDocument(
            KnowledgeDocumentEntity(
                docId = "assets:ASSET:${asset.assetId}",
                moduleId = "assets",
                entityType = ZaikoEntityType.ASSET.graphNodeType,
                entityId = asset.assetId,
                title = asset.fileName,
                bodyText = effectiveText.take(2500),
                searchableTokens = ftsTokens,
                metadataJson = CoreJson.encodeObject(
                    mapOf(
                        "globalId" to asset.globalId,
                        "mimeType" to asset.mimeType,
                        "sha256" to asset.sha256Hash,
                        "ownerEntityId" to (asset.ownerEntityId ?: "")
                    )
                ),
                sourceVersion = asset.assetVersion.toLong(),
                sourceTimestampMs = asset.updatedAtMs,
                indexedAtMs = now
            )
        )

        val indexStatus = when {
            bytesResult is AppResult.Failure -> AiIndexedResourceEntity.STATUS_FAILED
            payload.extractionSucceeded -> AiIndexedResourceEntity.STATUS_INDEXED
            else -> AiIndexedResourceEntity.STATUS_PARTIAL_METADATA_ONLY
        }

        aiRepository.upsertIndexedResource(
            AiIndexedResourceEntity(
                resourceId = "res:${asset.globalId}",
                sourceUri = asset.globalId,
                sourceDatabase = "zaiko_foundation.db",
                sourceTable = "app_asset",
                sourceEntityType = ZaikoEntityType.ASSET.graphNodeType,
                sourceEntityId = asset.assetId,
                moduleId = "assets",
                resourceVersion = asset.assetVersion.toLong(),
                contentHash = asset.sha256Hash,
                indexProfile = if (payload.extractionSucceeded) "FULL_TEXT_CHUNKS" else "METADATA_ONLY",
                searchPermissions = "R0_READ",
                lastSourceUpdateMs = asset.updatedAtMs,
                lastIndexedAtMs = now,
                indexStatus = indexStatus
            )
        )

        if (bytesResult is AppResult.Success) {
            assetStorageEngine.updateProcessingStatus(asset.assetId, AppAssetEntity.STATUS_INDEXED)
        }

        // Propose UNVERIFIED candidate graph links for SKU codes or known indexed products found in text
        val candidatesProposed = proposeCandidateLinks(asset, effectiveText, now)

        return DocumentIndexOutcome(
            assetId = asset.assetId,
            sourceUri = asset.globalId,
            chunkCount = chunkEntities.size,
            candidateCount = candidatesProposed,
            indexStatus = indexStatus
        )
    }

    suspend fun indexAllPendingAssets(): List<DocumentIndexOutcome> {
        val assets = assetStorageEngine.listAssets()
        return assets.filter {
            it.processingStatus == AppAssetEntity.STATUS_PENDING_INDEX ||
                aiRepository.getIndexedResourceByUri(it.globalId) == null
        }.map { indexAsset(it) }
    }

    private suspend fun proposeCandidateLinks(
        asset: AppAssetEntity,
        extractedText: String,
        now: Long
    ): Int {
        val foldedDoc = TurkishTextNormalizer.foldTurkish(extractedText)
        val resources = aiRepository.listIndexedResources()
            .filter { it.sourceEntityType == ZaikoEntityType.PRODUCT.graphNodeType }
        var created = 0
        val assetNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.ASSET, asset.assetId)

        for (res in resources) {
            val doc = aiRepository.getKnowledgeDocument("${res.moduleId}:PRODUCT:${res.sourceEntityId}") ?: continue
            val skuMatch = Regex("SKU[:\\s]+([A-Z0-9-]+)", RegexOption.IGNORE_CASE).find(doc.bodyText)?.groupValues?.getOrNull(1)
            val skuToken = skuMatch?.let { TurkishTextNormalizer.foldTurkish(it) }
            val matchedBySku = skuToken != null && skuToken.length >= 4 && foldedDoc.contains(skuToken)
            val matchedById = foldedDoc.contains(TurkishTextNormalizer.foldTurkish(res.sourceEntityId))
            if (matchedBySku || matchedById) {
                val targetNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.PRODUCT, res.sourceEntityId)
                val candidateId = "cand_${asset.assetId}_${res.sourceEntityId}"
                val existing = aiRepository.getGraphCandidate(candidateId)
                if (existing == null) {
                    aiRepository.upsertGraphCandidate(
                        AiGraphCandidateEntity(
                            candidateId = candidateId,
                            sourceNodeId = assetNodeId,
                            relationType = "MENTIONS_PRODUCT",
                            targetNodeId = targetNodeId,
                            evidenceSourceUri = asset.globalId,
                            extractionMethod = "DOCUMENT_SKU_MATCH_V1",
                            confidenceScore = if (matchedBySku) 0.78 else 0.65,
                            verificationStatus = AiGraphCandidateEntity.STATUS_CANDIDATE,
                            rationaleTr = "${asset.fileName} belgesinde ${skuMatch ?: res.sourceEntityId} referansı geçtiği için aday ilişki önerildi (doğrulama bekliyor).",
                            createdAtMs = now,
                            updatedAtMs = now
                        )
                    )
                    created++
                }
            }
        }
        return created
    }

    companion object {
        fun chunkText(text: String, chunkSize: Int = 500, overlap: Int = 60): List<String> {
            val clean = text.trim()
            if (clean.isEmpty()) return emptyList()
            if (clean.length <= chunkSize) return listOf(clean)
            val result = mutableListOf<String>()
            var start = 0
            while (start < clean.length) {
                val end = (start + chunkSize).coerceAtMost(clean.length)
                result.add(clean.substring(start, end))
                if (end == clean.length) break
                start = (end - overlap).coerceAtLeast(start + 1)
            }
            return result
        }

        private fun sha256Hex(bytes: ByteArray): String =
            MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
    }
}
