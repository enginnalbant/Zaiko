package com.example

import androidx.compose.runtime.getValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.design.showcase.DesignSystemGalleryScreen
import com.example.design.theme.ThemeController
import com.example.design.theme.ZaikoPrecisionTheme
import com.example.design.theme.ZaikoThemeMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Compose UI test verifying the Precision Commerce Design System Gallery renders cleanly
 * with Turkish UI labels, interactive theme switching, and navigation preview.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class DesignSystemGalleryRobolectricTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun `design system gallery renders Turkish Precision Commerce surface and toggles theme and core console`() {
        val controller = ThemeController()
        var coreConsoleOpened = false

        composeRule.setContent {
            val prefs by controller.preferences.collectAsStateWithLifecycle()
            ZaikoPrecisionTheme(
                themeMode = prefs.themeMode,
                reducedMotion = prefs.reducedMotion,
                listDensity = prefs.listDensity
            ) {
                DesignSystemGalleryScreen(
                    preferences = prefs,
                    onThemeModeChange = controller::setThemeMode,
                    onReducedMotionChange = controller::setReducedMotion,
                    onDensityChange = controller::setListDensity,
                    onFontScaleChange = controller::setFontScaleOverride,
                    onOpenCoreConsole = { coreConsoleOpened = true }
                )
            }
        }

        composeRule.onNodeWithTag("design_system_gallery_screen").assertIsDisplayed()
        composeRule.onNodeWithText("Zaiko Tasarım Sistemi").assertIsDisplayed()
        composeRule.onNodeWithText("Çevrimdışı Çalışıyor").assertIsDisplayed()
        composeRule.onNodeWithText("Ana Sayfa").assertIsDisplayed()
        composeRule.onNodeWithText("Stoklar").assertIsDisplayed()

        // Switch theme from System -> Dark -> Light via live Gallery chips
        composeRule.onNodeWithTag("theme_dark_chip").performClick()
        composeRule.waitForIdle()
        assertEquals(ZaikoThemeMode.DARK, controller.preferences.value.themeMode)

        composeRule.onNodeWithTag("theme_light_chip").performClick()
        composeRule.waitForIdle()
        assertEquals(ZaikoThemeMode.LIGHT, controller.preferences.value.themeMode)

        // Core console button remains accessible without breaking Phase 2 foundation
        composeRule.onNodeWithTag("switch_to_core_console_button").performClick()
        composeRule.waitForIdle()
        assertTrue(coreConsoleOpened)
    }
}
