package com.example.features.systems.presentation

import android.view.KeyEvent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.example.core.systems.BarcodeCandidateItem
import com.example.core.systems.BarcodeResolutionStatus
import com.example.core.systems.SmartBarcodeResolutionEngine
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.cards.ZaikoCard
import com.example.design.icons.ZaikoIcons
import com.example.design.theme.ZaikoThemeAccess

/**
 * ZAIKO SYSTEM 21.2 & 21.6 — FOREGROUND-ONLY PHYSICAL CAMERA KEY SHORTCUT COORDINATOR
 * - Active ONLY while MainActivity is foreground, stock wizard is open, field is focused, and user opted in.
 * - NEVER uses an Accessibility Service; NEVER captures camera in background; falls back cleanly to on-screen button.
 */
object ZaikoHardwareCameraKeyCoordinator {
    @Volatile
    private var activeFieldShortcutCallback: (() -> Unit)? = null

    fun registerFocusedFieldCallback(callback: (() -> Unit)?) {
        activeFieldShortcutCallback = callback
    }

    /** Called strictly from foreground MainActivity.onKeyDown (KEYCODE_CAMERA). */
    fun handleForegroundKeyDown(keyCode: Int): Boolean {
        if (keyCode != KeyEvent.KEYCODE_CAMERA) return false
        val cb = activeFieldShortcutCallback ?: return false
        cb.invoke()
        return true
    }
}

/**
 * ZAIKO SYSTEM 21.4 — REUSABLE SmartIdentifierInput COMPOSE COMPONENT
 * - Normal text field with software keyboard ready on tap
 * - Separate adjacent Camera button (opens integrated Zaiko scanner)
 * - Optional foreground KEYCODE_CAMERA hardware shortcut with non-blocking fallback hint
 * - HID keyboard-wedge Enter handling (resolves code, NEVER auto-submits stock movement!)
 */
@Composable
fun SmartIdentifierInput(
    catalog: List<BarcodeCandidateItem>,
    onCandidateSelected: (BarcodeCandidateItem, String) -> Unit,
    modifier: Modifier = Modifier,
    hardwareShortcutEnabled: Boolean = true,
    onOpenIntegratedCamera: () -> Unit = {}
) {
    val tokens = ZaikoThemeAccess.tokens
    var inputText by remember { mutableStateOf("") }
    var isFocused by remember { mutableStateOf(false) }
    var inputSource by remember { mutableStateOf("manual") }
    var statusMessage by remember { mutableStateOf("Klavye, USB/Bluetooth HID veya Kamera ikonu ile ürün seçin.") }
    var resolutionStatus by remember { mutableStateOf<BarcodeResolutionStatus?>(null) }
    var ambiguousCandidates by remember { mutableStateOf<List<BarcodeCandidateItem>>(emptyList()) }
    var cameraOverlayOpen by remember { mutableStateOf(false) }

    fun triggerCameraScanner(source: String) {
        inputSource = source
        cameraOverlayOpen = true
        onOpenIntegratedCamera()
    }

    fun resolveNow(raw: String, source: String) {
        inputSource = source
        val outcome = SmartBarcodeResolutionEngine.resolve(raw, catalog, authorized = true)
        resolutionStatus = outcome.status
        statusMessage = outcome.messageTr
        ambiguousCandidates = if (outcome.status == BarcodeResolutionStatus.MULTIPLE_MATCHES) {
            outcome.candidates
        } else {
            emptyList()
        }
        if (outcome.status == BarcodeResolutionStatus.EXACT_MATCH && outcome.candidates.size == 1) {
            onCandidateSelected(outcome.candidates.first(), source)
            cameraOverlayOpen = false
        }
    }

    DisposableEffect(isFocused, hardwareShortcutEnabled) {
        if (isFocused && hardwareShortcutEnabled) {
            ZaikoHardwareCameraKeyCoordinator.registerFocusedFieldCallback {
                triggerCameraScanner("hardware_shortcut")
            }
        } else {
            ZaikoHardwareCameraKeyCoordinator.registerFocusedFieldCallback(null)
        }
        onDispose {
            ZaikoHardwareCameraKeyCoordinator.registerFocusedFieldCallback(null)
        }
    }

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = inputText,
                onValueChange = {
                    inputText = it
                    inputSource = "manual"
                },
                label = { Text("SKU / Barkod / Zaiko QR") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(
                    onSearch = { resolveNow(inputText, inputSource) },
                    onDone = { resolveNow(inputText, inputSource) }
                ),
                modifier = Modifier
                    .weight(1f)
                    .onFocusChanged { isFocused = it.isFocused }
            )
            ZaikoButton(
                text = "Kamera",
                onClick = { triggerCameraScanner("camera") },
                variant = ZaikoButtonVariant.PRIMARY,
                size = ZaikoButtonSize.SMALL,
                leadingIcon = ZaikoIcons.Barcode
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            ZaikoButton(
                text = "Kodu Doğrula",
                onClick = { resolveNow(inputText, "manual") },
                variant = ZaikoButtonVariant.SECONDARY,
                size = ZaikoButtonSize.SMALL
            )
            Text(
                text = "Kaynak: $inputSource • Tarama hareketi otomatik onaylamaz",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        Text(
            text = statusMessage,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
            color = when (resolutionStatus) {
                BarcodeResolutionStatus.EXACT_MATCH -> tokens.semantic.success
                BarcodeResolutionStatus.MULTIPLE_MATCHES -> tokens.semantic.warning
                BarcodeResolutionStatus.INVALID_FORMAT, BarcodeResolutionStatus.NOT_AUTHORIZED -> tokens.semantic.critical
                else -> MaterialTheme.colorScheme.onSurfaceVariant
            }
        )

        if (ambiguousCandidates.size > 1) {
            ZaikoCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Çoklu Eşleşme — Doğru Ürünü Seçin:", style = MaterialTheme.typography.labelLarge)
                    ambiguousCandidates.forEach { cand ->
                        ZaikoButton(
                            text = "${cand.sku} — ${cand.name}",
                            onClick = {
                                inputText = cand.sku
                                ambiguousCandidates = emptyList()
                                resolutionStatus = BarcodeResolutionStatus.EXACT_MATCH
                                statusMessage = "Seçildi: ${cand.sku}"
                                onCandidateSelected(cand, inputSource)
                            },
                            variant = ZaikoButtonVariant.OUTLINED,
                            size = ZaikoButtonSize.SMALL,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }

        if (cameraOverlayOpen) {
            ZaikoCard(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Entegre Kamera Tarayıcı Aktif (CameraX / ML Kit Hazır)",
                        style = MaterialTheme.typography.labelLarge
                    )
                    Text(
                        "Fiziksel kamera tuşu yalnızca ön planda ve alan odaklıyken çalışır; desteklemeyen cihazlarda Kamera butonu varsayılan yoldur.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        catalog.take(2).forEach { sample ->
                            ZaikoButton(
                                text = "QR: ${sample.sku}",
                                onClick = {
                                    val qrJson = """{"schema":"zaiko.stock-item","version":1,"entityId":"${sample.partId}"}"""
                                    inputText = sample.sku
                                    resolveNow(qrJson, "camera")
                                },
                                variant = ZaikoButtonVariant.SECONDARY,
                                size = ZaikoButtonSize.SMALL
                            )
                        }
                        ZaikoButton(
                            text = "Kapat",
                            onClick = { cameraOverlayOpen = false },
                            variant = ZaikoButtonVariant.OUTLINED,
                            size = ZaikoButtonSize.SMALL
                        )
                    }
                }
            }
        }
    }
}
