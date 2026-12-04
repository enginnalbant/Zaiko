package com.example.features.ai.presentation

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AssistChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.core.ai.database.AiActionDraftEntity
import com.example.core.ai.orchestrator.AiResponseCard
import com.example.core.ai.orchestrator.ZaikoAiResponse
import com.example.design.components.badges.ZaikoBadge
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.buttons.ZaikoIconButton
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.inputs.ZaikoTextInput
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoNumericTypography
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.domain.FixedQuantity

/**
 * Zaiko Intelligence Global & Contextual Turkish Assistant Screen (Precision Commerce UI).
 * Renders live screen context, governance badge, quick Turkish starter prompts, natural Turkish
 * responses, and rich native Compose cards (Product Lists, Before/After Approval Drafts,
 * Knowledge Graph Relations, Alerts with Learning Feedback, and Verification Transparency).
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AiAssistantScreen(
    viewModel: AiViewModel,
    onBack: () -> Unit,
    onOpenControlCenter: () -> Unit,
    onOpenKnowledgeCoverage: () -> Unit,
    onSelectProduct: ((String) -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val tokens = ZaikoThemeAccess.tokens
    val gov = state.governanceState
    val effectiveLevel = gov.effectivePermissionLevel()

    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("ai_assistant_screen")
    ) {
        ZaikoTopAppBar(
            title = "Zaiko Intelligence",
            subtitle = "Çevrimdışı Operasyonel Yapay Zeka • ${effectiveLevel.code}",
            onBackClick = onBack,
            actions = {
                ZaikoIconButton(
                    icon = ZaikoIcons.Tune,
                    contentDescriptionText = "AI Kontrol Merkezi",
                    onClick = onOpenControlCenter
                )
                ZaikoIconButton(
                    icon = ZaikoIcons.Analytics,
                    contentDescriptionText = "Bilgi Kapsamı ve Sağlığı",
                    onClick = onOpenKnowledgeCoverage
                )
                ZaikoIconButton(
                    icon = ZaikoIcons.Refresh,
                    contentDescriptionText = "Yeni sohbet",
                    onClick = viewModel::startNewConversation
                )
            }
        )

        // Live Context & Governance Strip
        Surface(
            color = MaterialTheme.colorScheme.surfaceVariant,
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = tokens.spacing.screenHorizontal, vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = buildString {
                            append("Aktif Bağlam: ${state.activeScreenContext.screenTitleTr}")
                            state.activeScreenContext.selectedEntityLabel?.let { append(" • $it") }
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Rol: ${gov.activeUserRole.labelTr} • ${if (gov.approvalOnlyMode) "Onaylı İşlem" else "Kontrollü"} • ${if (gov.readOnlyMode) "Salt Okunur" else "Tam Analiz"}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                ZaikoBadge(
                    text = when {
                        gov.globalKillSwitch -> "AI KAPALI"
                        gov.emergencyActionLock -> "İŞLEM KİLİTLİ"
                        gov.readOnlyMode -> "SALT OKUNUR"
                        else -> effectiveLevel.code
                    },
                    variant = when {
                        gov.globalKillSwitch || gov.emergencyActionLock -> ZaikoBadgeVariant.CRITICAL
                        gov.readOnlyMode -> ZaikoBadgeVariant.WARNING
                        else -> ZaikoBadgeVariant.INFO
                    }
                )
            }
        }

        if (state.statusBannerTr != null) {
            Surface(
                color = MaterialTheme.colorScheme.secondaryContainer,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = tokens.spacing.screenHorizontal, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = state.statusBannerTr.orEmpty(),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                        modifier = Modifier.weight(1f)
                    )
                    ZaikoIconButton(
                        icon = ZaikoIcons.Close,
                        contentDescriptionText = "Bilgiyi kapat",
                        onClick = viewModel::clearBanner
                    )
                }
            }
        }

        if (state.isProcessing) {
            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }

        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = tokens.adaptive.maxSingleColumnContentWidth)
                    .testTag("ai_conversation_lazy_column"),
                contentPadding = PaddingValues(
                    horizontal = tokens.spacing.screenHorizontal,
                    vertical = tokens.spacing.space3
                ),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
            ) {
                if (state.responses.isEmpty()) {
                    item(key = "welcome_starters") {
                        ZaikoCard(elevated = true) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = ZaikoIcons.Ai,
                                    contentDescription = null,
                                    tint = tokens.semantic.brandPrimary,
                                    modifier = Modifier.size(ZaikoIconSizes.md)
                                )
                                Text(
                                    text = "Zaiko Intelligence Hazır",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            Text(
                                text = "Stok bakiyelerini sorgulayabilir, kritik ürünleri analiz edebilir, veri tutarsızlıklarını tarayabilir, bilgi grafı ilişkilerini inceleyebilir veya onaylı stok işlem taslakları hazırlayabilirsiniz.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            val starterPrompts = buildList {
                                add("Stok özeti nedir?")
                                add("Kritik stokları göster")
                                add("Veri tutarsızlıklarını tara")
                                add("Sistem sağlığı nedir?")
                                add("Stok girişi nasıl yapılır?")
                                if (state.activeScreenContext.selectedEntityId != null) {
                                    add("Bu ürünün ilişkileri neler?")
                                    add("Bu ürüne 10 adet giriş taslağı hazırla")
                                }
                            }
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                starterPrompts.forEach { prompt ->
                                    AssistChip(
                                        onClick = { viewModel.sendMessage(prompt) },
                                        label = { Text(prompt, style = MaterialTheme.typography.labelMedium) }
                                    )
                                }
                            }
                        }
                    }
                }

                state.responses.forEach { response ->
                    item(key = "${response.responseId}_msg") {
                        AiTurnHeaderBubble(response = response)
                    }
                    response.cards.forEachIndexed { idx, card ->
                        item(key = "${response.responseId}_card_$idx") {
                            AiStructuredCardItem(
                                card = card,
                                draftStatusesById = state.draftStatusesById,
                                onApproveDraft = viewModel::approveDraft,
                                onRejectDraft = viewModel::rejectDraft,
                                onFeedback = viewModel::submitAlertFeedback,
                                onSelectProduct = onSelectProduct
                            )
                        }
                    }
                }
            }
        }

        HorizontalDivider(color = tokens.semantic.divider)
        Surface(
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = tokens.spacing.screenHorizontal, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                ZaikoTextInput(
                    value = state.inputDraft,
                    onValueChange = viewModel::updateInput,
                    label = "Türkçe soru veya işlem komutu yazın",
                    placeholder = "Örn: Kritik stokları listele ve ilk ürüne 15 adet giriş yap",
                    modifier = Modifier.weight(1f),
                    inputModifier = Modifier.testTag("ai_prompt_input")
                )
                ZaikoButton(
                    text = "Gönder",
                    onClick = { viewModel.sendMessage() },
                    variant = ZaikoButtonVariant.PRIMARY,
                    size = ZaikoButtonSize.MEDIUM,
                    enabled = !state.isProcessing && state.inputDraft.isNotBlank(),
                    modifier = Modifier.testTag("ai_send_button")
                )
            }
        }
    }
}

@Composable
private fun AiTurnHeaderBubble(
    response: ZaikoAiResponse
) {
    val tokens = ZaikoThemeAccess.tokens
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // User bubble
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            Surface(
                color = MaterialTheme.colorScheme.primaryContainer,
                shape = tokens.shapes.medium,
                modifier = Modifier.widthIn(max = 320.dp)
            ) {
                Text(
                    text = response.userMessage,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }
        }

        // Assistant response card with verification & transparency footer
        ZaikoCard(elevated = true) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = ZaikoIcons.Ai,
                        contentDescription = null,
                        tint = if (response.blockedBySecurityOrGovernance) tokens.semantic.critical else tokens.semantic.brandPrimary,
                        modifier = Modifier.size(ZaikoIconSizes.sm)
                    )
                    Text(
                        text = response.intent.labelTr,
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                ZaikoBadge(
                    text = if (response.blockedBySecurityOrGovernance) "Engellendi" else if (response.verified) "Doğrulandı" else "Bilgi",
                    variant = if (response.blockedBySecurityOrGovernance) ZaikoBadgeVariant.CRITICAL else ZaikoBadgeVariant.SUCCESS
                )
            }

            Text(
                text = response.assistantMessageTr,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface
            )

            HorizontalDivider(color = tokens.semantic.divider)
            Text(
                text = buildString {
                    append(response.verificationNoteTr)
                    if (response.plan != null && response.plan.steps.size > 1) {
                        append(" • ${response.plan.steps.size} adımlı plan")
                    }
                    if (response.evidenceSources.isNotEmpty()) {
                        append(" • Kaynak: ${response.evidenceSources.take(2).joinToString(", ")}")
                    }
                },
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun AiStructuredCardItem(
    card: AiResponseCard,
    draftStatusesById: Map<String, AiActionDraftEntity>,
    onApproveDraft: (String) -> Unit,
    onRejectDraft: (String) -> Unit,
    onFeedback: (patternKey: String, helpful: Boolean) -> Unit,
    onSelectProduct: ((String) -> Unit)?
) {
    val tokens = ZaikoThemeAccess.tokens
    when (card) {
        is AiResponseCard.ProductListCard -> {
            Surface(
                color = MaterialTheme.colorScheme.surfaceVariant,
                shape = tokens.shapes.small,
                border = BorderStroke(1.dp, tokens.semantic.subtleBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = card.titleTr,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                card.products.take(6).forEach { prod ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = prod.name,
                                                style = MaterialTheme.typography.bodyMedium,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = prod.sku,
                                                style = ZaikoNumericTypography.skuCode,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        Row(
                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "${FixedQuantity.formatTurkish(prod.availableMilli)} ${prod.unitSymbol}",
                                                style = ZaikoNumericTypography.tableQuantity,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            ZaikoBadge(
                                                text = prod.status.code,
                                                variant = when (prod.status) {
                                                    StockStatus.OUT_OF_STOCK, StockStatus.CRITICAL -> ZaikoBadgeVariant.CRITICAL
                                                    StockStatus.LOW -> ZaikoBadgeVariant.WARNING
                                                    else -> ZaikoBadgeVariant.SUCCESS
                                                }
                                            )
                                        }
                                    }
                                    if (onSelectProduct != null) {
                                        ZaikoButton(
                                            text = "Ürün Detayını Aç",
                                            onClick = { onSelectProduct(prod.partId) },
                                            variant = ZaikoButtonVariant.TEXT,
                                            size = ZaikoButtonSize.SMALL
                                        )
                                    }
                                }
                            }
                        }
                    }

                    is AiResponseCard.ActionDraftCard -> {
                        val liveDraft = draftStatusesById[card.draft.draftId] ?: card.draft
                        Surface(
                            color = MaterialTheme.colorScheme.surface,
                            shape = tokens.shapes.small,
                            border = BorderStroke(1.5.dp, tokens.semantic.brandPrimary),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("ai_draft_card_${liveDraft.draftId}")
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = liveDraft.titleTr,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.weight(1f)
                                    )
                                    ZaikoBadge(
                                        text = "${liveDraft.riskLevel} • ${draftStatusLabelTr(liveDraft.status)}",
                                        variant = when (liveDraft.status) {
                                            AiActionDraftEntity.STATUS_EXECUTED -> ZaikoBadgeVariant.SUCCESS
                                            AiActionDraftEntity.STATUS_REJECTED, AiActionDraftEntity.STATUS_FAILED -> ZaikoBadgeVariant.CRITICAL
                                            else -> ZaikoBadgeVariant.WARNING
                                        }
                                    )
                                }
                                Text(
                                    text = liveDraft.summaryTr,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                if (liveDraft.status == AiActionDraftEntity.STATUS_AWAITING_APPROVAL) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        ZaikoButton(
                                            text = "Onayla ve Uygula",
                                            onClick = { onApproveDraft(liveDraft.draftId) },
                                            variant = ZaikoButtonVariant.PRIMARY,
                                            size = ZaikoButtonSize.SMALL,
                                            modifier = Modifier
                                                .weight(1f)
                                                .testTag("ai_approve_draft_button")
                                        )
                                        ZaikoButton(
                                            text = "Reddet",
                                            onClick = { onRejectDraft(liveDraft.draftId) },
                                            variant = ZaikoButtonVariant.OUTLINED,
                                            size = ZaikoButtonSize.SMALL,
                                            modifier = Modifier
                                                .weight(1f)
                                                .testTag("ai_reject_draft_button")
                                        )
                                    }
                                } else if (liveDraft.executionReceiptId != null) {
                                    Text(
                                        text = "Doğrulandı • Hareket Kaydı: ${liveDraft.executionReceiptId}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = tokens.semantic.success
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text("Öncesi", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        card.beforeEntries.forEach { (k, v) ->
                                            Text("$k: $v", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurface)
                                        }
                                    }
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text("Sonrası", style = MaterialTheme.typography.labelMedium, color = tokens.semantic.brandPrimary)
                                        card.afterEntries.forEach { (k, v) ->
                                            Text("$k: $v", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurface)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    is AiResponseCard.AlertListCard -> {
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            shape = tokens.shapes.small,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(card.titleTr, style = MaterialTheme.typography.labelLarge)
                                card.alerts.take(5).forEach { alert ->
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(alert.titleTr, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                                            ZaikoBadge(
                                                text = alert.severity,
                                                variant = if (alert.severity == "CRITICAL") ZaikoBadgeVariant.CRITICAL else ZaikoBadgeVariant.WARNING
                                            )
                                        }
                                        Text(alert.detailTr, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            ZaikoButton(
                                                text = "Faydalı",
                                                onClick = { onFeedback(alert.patternKey, true) },
                                                variant = ZaikoButtonVariant.TEXT,
                                                size = ZaikoButtonSize.SMALL
                                            )
                                            ZaikoButton(
                                                text = "Gereksiz",
                                                onClick = { onFeedback(alert.patternKey, false) },
                                                variant = ZaikoButtonVariant.TEXT,
                                                size = ZaikoButtonSize.SMALL
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    is AiResponseCard.GraphRelationsCard -> {
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            shape = tokens.shapes.small,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(card.titleTr, style = MaterialTheme.typography.labelLarge)
                                card.relations.take(8).forEach { rel ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = "${rel.relationLabelTr}: ${rel.targetLabel} (${rel.targetTypeTr})",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            Text(
                                                text = rel.evidenceSummary,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                        ZaikoBadge(text = rel.provenanceLabelTr, variant = ZaikoBadgeVariant.INFO)
                                    }
                                }
                            }
                        }
                    }

                    is AiResponseCard.MovementListCard -> {
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            shape = tokens.shapes.small,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = buildString {
                                        append(card.titleTr)
                                        card.timeRangeLabelTr?.let { append(" • $it") }
                                    },
                                    style = MaterialTheme.typography.labelLarge
                                )
                                card.movements.take(6).forEach { mv ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = "${mv.partName} (${mv.movementType})",
                                            style = MaterialTheme.typography.bodySmall,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Text(
                                            text = "${FixedQuantity.formatTurkish(mv.quantityMilli)} ${mv.unitSymbol}",
                                            style = ZaikoNumericTypography.tableQuantity
                                        )
                                    }
                                }
                            }
                        }
                    }

                    is AiResponseCard.SystemHealthCard -> {
                        val h = card.health
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            shape = tokens.shapes.small,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text("AI Altyapı Özeti (${h.overallStatusCode})", style = MaterialTheme.typography.labelLarge)
                                Text(
                                    text = "Belgeler: ${h.totalDocuments} • Graf Düğümleri: ${h.totalGraphNodes} • Aktif İlişkiler: ${h.activeGraphEdges}",
                                    style = MaterialTheme.typography.bodySmall
                                )
                                Text(
                                    text = "Denetim Kayıtları: ${h.auditEventCount} • SHA-256 Zincir: ${if (h.auditChainValid) "Geçerli" else "Bozuk"}",
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                        }
                    }

                    is AiResponseCard.WorkflowGuideCard -> {
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            shape = tokens.shapes.small,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(card.titleTr, style = MaterialTheme.typography.labelLarge)
                                card.workflows.forEach { wf ->
                                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(
                                            text = wf.titleTr,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = wf.purposeTr,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Text(
                                            text = wf.stepSequenceTr,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = "Kurallar: ${wf.validationRulesTr}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                                card.screens.forEach { scr ->
                                    Text(
                                        text = "Ekran: ${scr.screenNameTr} (${scr.route}) — ${scr.helpContentTr}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = tokens.semantic.brandPrimary
                                    )
                                }
                            }
                        }
                    }
    }
}

private fun draftStatusLabelTr(status: String): String = when (status) {
    AiActionDraftEntity.STATUS_AWAITING_APPROVAL -> "Onay Bekliyor"
    AiActionDraftEntity.STATUS_APPROVED -> "Onaylandı"
    AiActionDraftEntity.STATUS_EXECUTED -> "Uygulandı"
    AiActionDraftEntity.STATUS_REJECTED -> "Reddedildi"
    AiActionDraftEntity.STATUS_FAILED -> "Hata"
    else -> status
}
