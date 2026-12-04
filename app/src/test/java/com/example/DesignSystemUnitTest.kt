package com.example

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.dp
import com.example.design.components.navigation.ZaikoPrimaryDestination
import com.example.design.theme.ThemeController
import com.example.design.theme.ZaikoDarkColorScheme
import com.example.design.theme.ZaikoLightColorScheme
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoThemeMode
import com.example.design.tokens.ZaikoAdaptiveRules
import com.example.design.tokens.ZaikoMotionTokens
import com.example.design.tokens.ZaikoPalette
import com.example.design.tokens.ZaikoSpacing
import com.example.design.tokens.ZaikoWindowWidthClass
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pure JVM unit tests verifying Precision Commerce Design System tokens, contrast ratios,
 * breakpoints, reduced motion, theme controller state, and Turkish navigation labels.
 */
class DesignSystemUnitTest {

    private fun contrastRatio(fg: Color, bg: Color): Double {
        val l1 = fg.luminance().toDouble()
        val l2 = bg.luminance().toDouble()
        val lighter = maxOf(l1, l2)
        val darker = minOf(l1, l2)
        return (lighter + 0.05) / (darker + 0.05)
    }

    @Test
    fun `brand and neutral color tokens match Precision Commerce hex specification and WCAG contrast`() {
        assertEquals(Color(0xFF8E1823), ZaikoPalette.ZaikoRed)
        assertEquals(Color(0xFFB82A35), ZaikoPalette.ActionRed)
        assertEquals(Color(0xFF171C25), ZaikoPalette.Neutral900)
        assertEquals(Color(0xFF252D39), ZaikoPalette.Neutral800)
        assertEquals(Color(0xFFF4F5F7), ZaikoPalette.Neutral100)
        assertEquals(Color(0xFFFFFFFF), ZaikoPalette.PureWhite)

        // WCAG 4.5:1 normal-text contrast checks for light and dark primary surfaces & action buttons
        assertTrue(contrastRatio(ZaikoLightColorScheme.onBackground, ZaikoLightColorScheme.background) >= 4.5)
        assertTrue(contrastRatio(ZaikoLightColorScheme.onSurface, ZaikoLightColorScheme.surface) >= 4.5)
        assertTrue(contrastRatio(ZaikoPalette.PureWhite, ZaikoPalette.ActionRed) >= 4.5)
        assertTrue(contrastRatio(ZaikoDarkColorScheme.onBackground, ZaikoDarkColorScheme.background) >= 4.5)
        assertTrue(contrastRatio(ZaikoDarkColorScheme.onSurface, ZaikoDarkColorScheme.surface) >= 4.5)
    }

    @Test
    fun `spacing grid adaptive breakpoints and motion tokens follow blueprint rules`() {
        val spacing = ZaikoSpacing()
        assertEquals(16.dp, spacing.screenHorizontal)
        assertEquals(16.dp, spacing.cardPadding)
        assertEquals(24.dp, spacing.sectionGap)

        val adaptive = ZaikoAdaptiveRules()
        assertEquals(48.dp, adaptive.minTouchTarget)
        assertEquals(ZaikoWindowWidthClass.COMPACT, adaptive.widthClassFor(390.dp))
        assertEquals(ZaikoWindowWidthClass.MEDIUM, adaptive.widthClassFor(640.dp))
        assertEquals(ZaikoWindowWidthClass.EXPANDED, adaptive.widthClassFor(900.dp))

        val normalMotion = ZaikoMotionTokens(reducedMotion = false)
        assertEquals(240, normalMotion.effectiveDuration(normalMotion.screenTransitionMs))

        val reducedMotion = ZaikoMotionTokens(reducedMotion = true)
        assertEquals(0, reducedMotion.effectiveDuration(reducedMotion.screenTransitionMs))
        assertEquals(0, reducedMotion.effectiveDuration(reducedMotion.chartRevealMs))
    }

    @Test
    fun `theme controller manages theme mode density reduced motion and font scale bounds`() {
        val controller = ThemeController()
        assertEquals(ZaikoThemeMode.FOLLOW_SYSTEM, controller.preferences.value.themeMode)
        assertFalse(controller.preferences.value.reducedMotion)
        assertEquals(ZaikoListDensity.COMFORTABLE, controller.preferences.value.listDensity)

        controller.setThemeMode(ZaikoThemeMode.DARK)
        controller.setReducedMotion(true)
        controller.setListDensity(ZaikoListDensity.COMPACT)
        controller.setFontScaleOverride(3.0f) // Clamped to 2.0f

        assertEquals(ZaikoThemeMode.DARK, controller.preferences.value.themeMode)
        assertTrue(controller.preferences.value.reducedMotion)
        assertEquals(ZaikoListDensity.COMPACT, controller.preferences.value.listDensity)
        assertEquals(2.0f, controller.preferences.value.fontScaleOverride)
    }

    @Test
    fun `primary mobile navigation defines the four Turkish destinations`() {
        val labels = ZaikoPrimaryDestination.entries.map { it.labelTr }
        assertEquals(listOf("Ana Sayfa", "Stoklar", "Satın Alma", "Diğer"), labels)
    }
}
