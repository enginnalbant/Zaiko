package com.example.design.adaptive

import android.content.Context
import android.hardware.display.DisplayManager
import android.view.Display
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoThemeAccess
import kotlin.math.roundToInt

/**
 * 6-Tier Intelligent Form-Factor Classification shared conceptually across Android, Web, and Windows.
 */
enum class ZaikoDeviceFormFactor(val code: String, val labelTr: String) {
    PHONE_COMPACT("PHONE_COMPACT", "Telefon • Kompakt Tek El Düzeni"),
    TABLET_PORTRAIT_FOLDABLE("TABLET_PORTRAIT_FOLDABLE", "Katlanabilir / Dikey Tablet Düzeni"),
    TABLET_LANDSCAPE("TABLET_LANDSCAPE", "Yatay Tablet / Kompakt Dizüstü (2 Bölmeli)"),
    DESKTOP_STANDARD("DESKTOP_STANDARD", "Masaüstü / Chromebook Standart (2 Bölmeli)"),
    DESKTOP_WIDE("DESKTOP_WIDE", "Geniş Masaüstü İstasyon (3 Bölmeli)"),
    ULTRAWIDE_4K("ULTRAWIDE_4K", "4K / Ultra Geniş Komuta Merkezi (3 Bölmeli)")
}

enum class ZaikoNavigationTopology {
    BOTTOM_BAR,
    NAVIGATION_RAIL,
    EXPANDED_SIDEBAR
}

@Immutable
data class ZaikoIntelligentLayoutSpec(
    val formFactor: ZaikoDeviceFormFactor,
    val navigationTopology: ZaikoNavigationTopology,
    val paneCount: Int,
    val kpiColumns: Int,
    val horizontalGutter: Dp,
    val maxSingleColumnWidth: Dp,
    val inspectorPaneWidth: Dp,
    val minTouchTarget: Dp,
    val rowHeight: Dp
)

/**
 * 1. Intelligent Adaptive Layout Engine for Android Phones, Foldables, Tablets & Desktop/DeX.
 */
object ZaikoIntelligentLayoutEngine {
    fun evaluate(
        widthDp: Int,
        heightDp: Int,
        isTouchPrimary: Boolean = true,
        density: ZaikoListDensity = ZaikoListDensity.COMFORTABLE
    ): ZaikoIntelligentLayoutSpec {
        val safeW = widthDp.coerceAtLeast(320)
        val formFactor = when {
            safeW < 600 -> ZaikoDeviceFormFactor.PHONE_COMPACT
            safeW < 840 -> ZaikoDeviceFormFactor.TABLET_PORTRAIT_FOLDABLE
            safeW < 1200 -> ZaikoDeviceFormFactor.TABLET_LANDSCAPE
            safeW < 1600 -> ZaikoDeviceFormFactor.DESKTOP_STANDARD
            safeW < 2560 -> ZaikoDeviceFormFactor.DESKTOP_WIDE
            else -> ZaikoDeviceFormFactor.ULTRAWIDE_4K
        }

        val navTopology = when (formFactor) {
            ZaikoDeviceFormFactor.PHONE_COMPACT -> ZaikoNavigationTopology.BOTTOM_BAR
            ZaikoDeviceFormFactor.TABLET_PORTRAIT_FOLDABLE,
            ZaikoDeviceFormFactor.TABLET_LANDSCAPE -> ZaikoNavigationTopology.NAVIGATION_RAIL
            ZaikoDeviceFormFactor.DESKTOP_STANDARD,
            ZaikoDeviceFormFactor.DESKTOP_WIDE,
            ZaikoDeviceFormFactor.ULTRAWIDE_4K -> ZaikoNavigationTopology.EXPANDED_SIDEBAR
        }

        val panes = when (formFactor) {
            ZaikoDeviceFormFactor.PHONE_COMPACT,
            ZaikoDeviceFormFactor.TABLET_PORTRAIT_FOLDABLE -> 1
            ZaikoDeviceFormFactor.TABLET_LANDSCAPE,
            ZaikoDeviceFormFactor.DESKTOP_STANDARD -> 2
            ZaikoDeviceFormFactor.DESKTOP_WIDE,
            ZaikoDeviceFormFactor.ULTRAWIDE_4K -> 3
        }

        val kpiCols = when (formFactor) {
            ZaikoDeviceFormFactor.PHONE_COMPACT -> if (heightDp < 480) 3 else 2
            ZaikoDeviceFormFactor.TABLET_PORTRAIT_FOLDABLE -> 3
            ZaikoDeviceFormFactor.TABLET_LANDSCAPE,
            ZaikoDeviceFormFactor.DESKTOP_STANDARD -> 4
            ZaikoDeviceFormFactor.DESKTOP_WIDE,
            ZaikoDeviceFormFactor.ULTRAWIDE_4K -> 6
        }

        val gutter = when (formFactor) {
            ZaikoDeviceFormFactor.PHONE_COMPACT -> 16.dp
            ZaikoDeviceFormFactor.TABLET_PORTRAIT_FOLDABLE -> 20.dp
            ZaikoDeviceFormFactor.TABLET_LANDSCAPE,
            ZaikoDeviceFormFactor.DESKTOP_STANDARD -> 24.dp
            ZaikoDeviceFormFactor.DESKTOP_WIDE -> 28.dp
            ZaikoDeviceFormFactor.ULTRAWIDE_4K -> 32.dp
        }

        val inspectorWidth = when (formFactor) {
            ZaikoDeviceFormFactor.ULTRAWIDE_4K -> 500.dp
            ZaikoDeviceFormFactor.DESKTOP_WIDE -> 440.dp
            else -> 380.dp
        }

        val minTouch = if (isTouchPrimary) 48.dp else 36.dp
        val rowHeight = if (density == ZaikoListDensity.COMPACT) {
            if (isTouchPrimary) 48.dp else 40.dp
        } else {
            if (isTouchPrimary) 62.dp else 50.dp
        }

        return ZaikoIntelligentLayoutSpec(
            formFactor = formFactor,
            navigationTopology = navTopology,
            paneCount = panes,
            kpiColumns = kpiCols,
            horizontalGutter = gutter,
            maxSingleColumnWidth = if (panes >= 2) 1180.dp else 820.dp,
            inspectorPaneWidth = inspectorWidth,
            minTouchTarget = minTouch,
            rowHeight = rowHeight
        )
    }
}

@Immutable
data class ZaikoDisplayTelemetrySnapshot(
    val currentRefreshHz: Int,
    val maxSupportedRefreshHz: Int,
    val frameBudgetMs: Float,
    val supportsWideColorGamutP3: Boolean,
    val supportsHdr: Boolean,
    val densityDpi: Int,
    val displayTierLabelTr: String
)

/**
 * 2. High-FPS Refresh Rate (60/90/120/144Hz) & Wide-Gamut Display-P3 Telemetry Engine.
 */
class ZaikoDisplayAndHighFpsEngine(private val context: Context) {

    fun captureTelemetry(): ZaikoDisplayTelemetrySnapshot {
        val dm = context.getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager
        val display: Display? = dm?.getDisplay(Display.DEFAULT_DISPLAY)
        val currentHz = runCatching { display?.refreshRate?.roundToInt() ?: 60 }.getOrDefault(60).coerceAtLeast(60)
        val maxHz = runCatching {
            display?.supportedModes?.maxOfOrNull { it.refreshRate.roundToInt() } ?: currentHz
        }.getOrDefault(currentHz).coerceAtLeast(currentHz)

        val wideGamut = runCatching {
            context.resources.configuration.isScreenWideColorGamut || (display?.isWideColorGamut == true)
        }.getOrDefault(false)

        val hdr = runCatching { display?.isHdr == true }.getOrDefault(false)
        val dpi = context.resources.displayMetrics.densityDpi
        val budgetMs = ((1000f / maxHz.toFloat()) * 100f).roundToInt() / 100f

        val tierLabel = when {
            maxHz >= 120 && wideGamut -> "Katman A • Yüksek Akıcılık (${maxHz}Hz + Display-P3)"
            maxHz >= 90 -> "Katman A/B • Yüksek Yenileme (${maxHz}Hz)"
            else -> "Katman B • Dengeli Standart (${maxHz}Hz)"
        }

        return ZaikoDisplayTelemetrySnapshot(
            currentRefreshHz = currentHz,
            maxSupportedRefreshHz = maxHz,
            frameBudgetMs = budgetMs,
            supportsWideColorGamutP3 = wideGamut,
            supportsHdr = hdr,
            densityDpi = dpi,
            displayTierLabelTr = tierLabel
        )
    }
}

/**
 * 3. Choreographed Interaction, Press, Stagger, Ticker & Approval Stamp Engine (Req #10).
 * Compositor-safe (`graphicsLayer`) animations that never shift layout bounds and strictly honor Reduced Motion.
 */
fun Modifier.zaikoTactilePress(
    enabled: Boolean = true,
    enableHaptics: Boolean = false
): Modifier = composed {
    val tokens = ZaikoThemeAccess.tokens
    val haptic = LocalHapticFeedback.current
    var pressed by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (pressed && enabled && !tokens.motion.reducedMotion) 0.98f else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioNoBouncy,
            stiffness = Spring.StiffnessHigh
        ),
        label = "zaiko_tactile_scale"
    )

    this
        .graphicsLayer {
            scaleX = scale
            scaleY = scale
        }
        .pointerInputTactile(
            enabled = enabled,
            onPressStart = {
                pressed = true
                if (enableHaptics) {
                    runCatching { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }
                }
            },
            onPressEnd = { pressed = false }
        )
}

private fun Modifier.pointerInputTactile(
    enabled: Boolean,
    onPressStart: () -> Unit,
    onPressEnd: () -> Unit
): Modifier = if (!enabled) this else this.pointerInput(Unit) {
    detectTapGestures(
        onPress = {
            onPressStart()
            tryAwaitRelease()
            onPressEnd()
        }
    )
}

@Composable
fun ZaikoWaveStaggerItem(
    index: Int,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    if (tokens.motion.reducedMotion) {
        Box(modifier = modifier) { content() }
        return
    }
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { visible = true }

    val delayMs = (index.coerceIn(0, 8)) * 28
    AnimatedVisibility(
        visible = visible,
        modifier = modifier,
        enter = fadeIn(tween(durationMillis = 220, delayMillis = delayMs, easing = FastOutSlowInEasing)) +
            slideInVertically(
                animationSpec = tween(durationMillis = 240, delayMillis = delayMs, easing = FastOutSlowInEasing),
                initialOffsetY = { it / 6 }
            )
    ) {
        content()
    }
}

@Composable
fun ZaikoAnimatedMetricText(
    targetValue: Long,
    formatter: (Long) -> String,
    style: TextStyle,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    if (tokens.motion.reducedMotion) {
        Text(text = formatter(targetValue), style = style, modifier = modifier)
        return
    }
    val anim = remember { Animatable(targetValue.toFloat()) }
    LaunchedEffect(targetValue) {
        anim.animateTo(
            targetValue = targetValue.toFloat(),
            animationSpec = tween(durationMillis = 300, easing = FastOutSlowInEasing)
        )
    }
    Text(
        text = formatter(anim.value.toLong()),
        style = style,
        modifier = modifier
    )
}

@Composable
fun ZaikoApprovalStampBanner(
    messageTr: String,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    var drawn by remember { mutableStateOf(tokens.motion.reducedMotion) }
    LaunchedEffect(messageTr) { drawn = true }
    val progress by animateFloatAsState(
        targetValue = if (drawn) 1f else 0f,
        animationSpec = tween(durationMillis = tokens.motion.effectiveDuration(340), easing = FastOutSlowInEasing),
        label = "approval_check_draw"
    )
    val checkColor = tokens.semantic.success

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        color = tokens.semantic.successContainer
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Canvas(modifier = Modifier.size(22.dp)) {
                val w = size.width
                val h = size.height
                drawCircle(
                    color = checkColor.copy(alpha = 0.28f),
                    radius = w / 2f,
                    style = Stroke(width = 2.dp.toPx())
                )
                val path = Path().apply {
                    moveTo(w * 0.26f, h * 0.52f)
                    if (progress > 0.45f) {
                        lineTo(w * 0.44f, h * 0.70f)
                        val leg2 = ((progress - 0.45f) / 0.55f).coerceIn(0f, 1f)
                        lineTo(
                            w * (0.44f + 0.32f * leg2),
                            h * (0.70f - 0.36f * leg2)
                        )
                    } else {
                        val leg1 = (progress / 0.45f).coerceIn(0f, 1f)
                        lineTo(
                            w * (0.26f + 0.18f * leg1),
                            h * (0.52f + 0.18f * leg1)
                        )
                    }
                }
                drawPath(
                    path = path,
                    color = checkColor,
                    style = Stroke(width = 2.4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                )
            }
            Text(
                text = messageTr,
                style = MaterialTheme.typography.labelLarge,
                color = tokens.semantic.onSuccessContainer
            )
        }
    }
}
