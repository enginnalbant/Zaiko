package com.example.core.database

/**
 * Standardized entity types across both Zaiko databases (`zaiko_foundation.db` and `zaiko_ai.db`).
 * Provides universal cross-database identity using deterministic `zaiko://<entityType>/<localId>` URIs.
 */
enum class ZaikoEntityType(
    val uriSegment: String,
    val graphNodeType: String
) {
    PRODUCT("product", "PRODUCT"),
    STOCK_ITEM("stock-item", "STOCK_ITEM"),
    SUPPLIER("supplier", "SUPPLIER"),
    LOCATION("location", "LOCATION"),
    CATEGORY("category", "CATEGORY"),
    STOCK_MOVEMENT("stock-movement", "MOVEMENT"),
    ASSET("asset", "ASSET"),
    DOCUMENT("document", "DOCUMENT"),
    REPORT("report", "REPORT"),
    SCREEN("screen", "SCREEN"),
    WORKFLOW("workflow", "WORKFLOW"),
    MODULE("module", "MODULE");

    companion object {
        fun fromUriSegment(segment: String): ZaikoEntityType? =
            entries.firstOrNull { it.uriSegment.equals(segment.trim(), ignoreCase = true) }

        fun fromGraphNodeType(nodeType: String): ZaikoEntityType? =
            entries.firstOrNull { it.graphNodeType.equals(nodeType.trim(), ignoreCase = true) }
    }
}

data class ParsedZaikoUri(
    val entityType: ZaikoEntityType,
    val localId: String,
    val uri: String
)

/**
 * Universal Record Identity builder & parser for `zaiko://<entityType>/<localId>` references
 * shared cleanly across Application Graph, Asset Registry, Event Outbox, and AI Knowledge Graph.
 */
object UniversalRecordIdentity {
    const val SCHEME = "zaiko://"

    fun buildUri(type: ZaikoEntityType, localId: String): String {
        val cleanId = localId.trim()
        require(cleanId.isNotEmpty()) { "localId must not be blank when building zaiko:// URI" }
        return "$SCHEME${type.uriSegment}/$cleanId"
    }

    fun parseUri(uri: String): ParsedZaikoUri? {
        val trimmed = uri.trim()
        if (!trimmed.startsWith(SCHEME)) return null
        val remainder = trimmed.removePrefix(SCHEME)
        val slashIdx = remainder.indexOf('/')
        if (slashIdx <= 0 || slashIdx >= remainder.length - 1) return null
        val segment = remainder.substring(0, slashIdx)
        val localId = remainder.substring(slashIdx + 1)
        if (localId.isBlank() || localId.contains('/')) return null
        val type = ZaikoEntityType.fromUriSegment(segment) ?: return null
        return ParsedZaikoUri(
            entityType = type,
            localId = localId,
            uri = buildUri(type, localId)
        )
    }

    fun nodeIdFor(type: ZaikoEntityType, localId: String): String =
        "${type.graphNodeType}:${localId.trim()}"

    fun toUriFromNodeId(nodeId: String): String? {
        val colonIdx = nodeId.indexOf(':')
        if (colonIdx <= 0 || colonIdx >= nodeId.length - 1) return null
        val typeStr = nodeId.substring(0, colonIdx)
        val localId = nodeId.substring(colonIdx + 1)
        val type = ZaikoEntityType.fromGraphNodeType(typeStr) ?: return null
        return buildUri(type, localId)
    }
}
