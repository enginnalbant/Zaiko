package com.example.design.liquidglass

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * ZAIKO ANDROID LIQUID GLASS ENGINE (Glasscn + liquidGL Parity Layer)
 * Mirrors the exact 7 Glass Materials, OKLCH-matched Palettes, Two-Sided Conic Specular Rim,
 * Living Aurora Ambient Backdrop, and Damped Spring Press Physics used on Web & Windows.
 */
enum class LiquidGlassMaterial(
    val titleTr: String,
    val frostAlphaDark: Float,
    val frostAlphaLight: Float,
    val specularAlpha: Float,
    val blurDp: Dp
) {
    FROSTED("Buzlu (Frosted)", 0.48f, 0.56f, 0.52f, 24.dp),
    CRYSTAL("Kristal (Crystal)", 0.34f, 0.42f, 0.72f, 12.dp),
    VIVID("Canlı (Vivid)", 0.28f, 0.34f, 0.62f, 16.dp),
    SMOKED("Füme (Smoked)", 0.66f, 0.72f, 0.36f, 28.dp),
    VAPOR("Buhar (Vapor)", 0.36f, 0.44f, 0.24f, 44.dp),
    NEON("İçten Işıltılı (Neon)", 0.42f, 0.48f, 0.58f, 22.dp),
    MATTE("Mat (Hızlı Mod)", 0.90f, 0.92f, 0.16f, 0.dp)
}

@Immutable
data class LiquidGlassPalette(
    val id: String,
    val titleTr: String,
    val accent: Color,
    val auroraBaseDark: Color,
    val aurora1Dark: Color,
    val aurora2Dark: Color,
    val aurora3Dark: Color,
    val auroraBaseLight: Color,
    val aurora1Light: Color,
    val aurora2Light: Color,
    val aurora3Light: Color
)

object ZaikoLiquidGlassPalettes {
    val ZaikoCrimson = LiquidGlassPalette(
        id = "zaiko-crimson",
        titleTr = "Zaiko Kristal Kırmızı",
        accent = Color(0xFFE14658),
        auroraBaseDark = Color(0xFF0A0E17),
        aurora1Dark = Color(0xFF6B1E2A),
        aurora2Dark = Color(0xFF174568),
        aurora3Dark = Color(0xFF134B46),
        auroraBaseLight = Color(0xFFF1F4F9),
        aurora1Light = Color(0xFFF4CDD3),
        aurora2Light = Color(0xFFCAE2F6),
        aurora3Light = Color(0xFFCDEEE5)
    )

    val Ocean = LiquidGlassPalette(
        id = "ocean",
        titleTr = "Okyanus Camı",
        accent = Color(0xFF3B82F6),
        auroraBaseDark = Color(0xFF070C16),
        aurora1Dark = Color(0xFF1D438A),
        aurora2Dark = Color(0xFF145E6E),
        aurora3Dark = Color(0xFF282D78),
        auroraBaseLight = Color(0xFFEEF4FB),
        aurora1Light = Color(0xFFC5DCF8),
        aurora2Light = Color(0xFFC6EFEF),
        aurora3Light = Color(0xFFD2D6F7)
    )

    val Sage = LiquidGlassPalette(
        id = "sage",
        titleTr = "Adaçayı Deniz Camı",
        accent = Color(0xFF10B981),
        auroraBaseDark = Color(0xFF08110E),
        aurora1Dark = Color(0xFF185640),
        aurora2Dark = Color(0xFF2B5C2E),
        aurora3Dark = Color(0xFF184D5E),
        auroraBaseLight = Color(0xFFF0F7F4),
        aurora1Light = Color(0xFFC5EBD9),
        aurora2Light = Color(0xFFDCEFC2),
        aurora3Light = Color(0xFFC8E7EE)
    )

    val All: List<LiquidGlassPalette> = listOf(ZaikoCrimson, Ocean, Sage)
}

@Immutable
data class LiquidGlassThemeSpec(
    val palette: LiquidGlassPalette = ZaikoLiquidGlassPalettes.ZaikoCrimson,
    val material: LiquidGlassMaterial = LiquidGlassMaterial.FROSTED,
    val isDark: Boolean = true,
    val oledTrueBlack: Boolean = false,
    val clarity: Float = 0.50f,
    val cornerRadius: Dp = 22.dp
) {
    fun resolvedFrostAlpha(): Float {
        val base = if (isDark) material.frostAlphaDark else material.frostAlphaLight
        val c = clarity.coerceIn(0f, 1f)
        return (base * (0.5f + 0.5f * minOf(1f, c * 2f)) + (1f - base) * maxOf(0f, c * 2f - 1f)).coerceIn(0.08f, 0.96f)
    }

    fun surfaceColor(): Color {
        val tint = if (isDark) {
            if (oledTrueBlack) Color(0xFF12151E) else Color(0xFF232836)
        } else {
            Color.White
        }
        return tint.copy(alpha = resolvedFrostAlpha())
    }

    fun labelColor(): Color = if (isDark) Color(0xFFF8FAFC) else Color(0xFF0B0F17)

    fun specularRimBrush(): Brush = Brush.sweepGradient(
        0.0f to Color.White.copy(alpha = material.specularAlpha),
        0.25f to Color.Transparent,
        0.50f to Color.Black.copy(alpha = if (isDark) 0.42f else 0.16f),
        0.75f to Color.Transparent,
        1.0f to Color.White.copy(alpha = material.specularAlpha)
    )
}

/** Living 3-blob Aurora ambient background matching Glasscn's <GlassAurora /> */
@Composable
fun LiquidGlassAuroraBackground(
    spec: LiquidGlassThemeSpec = LiquidGlassThemeSpec(),
    modifier: Modifier = Modifier
) {
    val transition = rememberInfiniteTransition(label = "zaiko_liquid_aurora")
    val drift by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 18000, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "aurora_drift"
    )

    val base = if (spec.isDark) {
        if (spec.oledTrueBlack) Color.Black else spec.palette.auroraBaseDark
    } else {
        spec.palette.auroraBaseLight
    }
    val c1 = if (spec.isDark) spec.palette.aurora1Dark else spec.palette.aurora1Light
    val c2 = if (spec.isDark) spec.palette.aurora2Dark else spec.palette.aurora2Light
    val c3 = if (spec.isDark) spec.palette.aurora3Dark else spec.palette.aurora3Light
    val blobAlpha = if (spec.oledTrueBlack) 0.42f else 0.78f

    Canvas(modifier = modifier.fillMaxSize().background(base)) {
        val w = size.width
        val h = size.height
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(c1.copy(alpha = blobAlpha), Color.Transparent),
                center = Offset(w * (0.18f + 0.10f * drift), h * (0.14f + 0.06f * drift)),
                radius = maxOf(w, h) * 0.65f
            ),
            radius = maxOf(w, h) * 0.65f,
            center = Offset(w * (0.18f + 0.10f * drift), h * (0.14f + 0.06f * drift))
        )
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(c2.copy(alpha = blobAlpha), Color.Transparent),
                center = Offset(w * (0.86f - 0.08f * drift), h * (0.28f + 0.08f * drift)),
                radius = maxOf(w, h) * 0.60f
            ),
            radius = maxOf(w, h) * 0.60f,
            center = Offset(w * (0.86f - 0.08f * drift), h * (0.28f + 0.08f * drift))
        )
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(c3.copy(alpha = blobAlpha * 0.85f), Color.Transparent),
                center = Offset(w * (0.35f + 0.12f * drift), h * (0.88f - 0.06f * drift)),
                radius = maxOf(w, h) * 0.62f
            ),
            radius = maxOf(w, h) * 0.62f,
            center = Offset(w * (0.35f + 0.12f * drift), h * (0.88f - 0.06f * drift))
        )
    }
}

/** Liquid Glass Surface container with two-sided conic specular rim and top sheen */
@Composable
fun LiquidGlassCard(
    spec: LiquidGlassThemeSpec = LiquidGlassThemeSpec(),
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(spec.cornerRadius),
    contentPadding: PaddingValues = PaddingValues(16.dp),
    content: @Composable BoxScope.() -> Unit
) {
    val sheenBrush = Brush.linearGradient(
        colors = listOf(
            Color.White.copy(alpha = if (spec.isDark) 0.14f else 0.38f),
            Color.Transparent
        )
    )
    CompositionLocalProvider(LocalContentColor provides spec.labelColor()) {
        Box(
            modifier = modifier
                .clip(shape)
                .background(spec.surfaceColor())
                .background(sheenBrush)
                .border(BorderStroke(1.dp, spec.specularRimBrush()), shape)
                .padding(contentPadding),
            content = content
        )
    }
}

/** Elastic spring-physics Liquid Glass capsule button matching Glasscn's LG-13 press feel */
@Composable
fun LiquidGlassButton(
    onClick: () -> Unit,
    spec: LiquidGlassThemeSpec = LiquidGlassThemeSpec(),
    prominent: Boolean = false,
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.955f else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium
        ),
        label = "liquid_glass_press_scale"
    )

    val bg = if (prominent) spec.palette.accent.copy(alpha = 0.88f) else spec.surfaceColor()
    val fg = if (prominent) Color.White else spec.labelColor()

    CompositionLocalProvider(LocalContentColor provides fg) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = modifier
                .graphicsLayer {
                    scaleX = scale
                    scaleY = scale
                }
                .clip(CircleShape)
                .background(bg)
                .border(BorderStroke(1.dp, spec.specularRimBrush()), CircleShape)
                .clickable(interactionSource = interaction, indication = null, onClick = onClick)
                .padding(horizontal = 16.dp, vertical = 10.dp),
            content = content
        )
    }
}
