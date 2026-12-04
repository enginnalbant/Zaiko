package com.example

import android.view.KeyEvent
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import com.example.core.systems.AndroidBarcodeStabilityFilter
import com.example.core.systems.BarcodeCandidateItem
import com.example.core.systems.BarcodeResolutionStatus
import com.example.core.systems.CalendarEventItem
import com.example.core.systems.JournalLineInput
import com.example.core.systems.ReminderItem
import com.example.core.systems.SmartAccountingAndFinanceEngine
import com.example.core.systems.SmartBarcodeResolutionEngine
import com.example.core.systems.SmartCalculationEngine
import com.example.core.systems.SmartCalendarEngine
import com.example.core.systems.SmartNotificationPolicyEngine
import com.example.core.systems.SmartReminderEngine
import com.example.core.systems.SmartTaskEngine
import com.example.core.systems.SmartTaskItem
import com.example.core.systems.SmartWidgetProjectionEngine
import com.example.core.systems.TaskChecklistEntry
import com.example.core.systems.ZaikoNotificationPriority
import com.example.design.adaptive.ZaikoIntelligentLayoutEngine
import com.example.design.theme.ThemeController
import com.example.design.theme.ZaikoColorGamutMode
import com.example.design.theme.ZaikoThemeMode
import com.example.design.tokens.ZaikoFontTreePreset
import com.example.features.systems.presentation.Systems11To21HubScreen
import com.example.features.systems.presentation.ZaikoHardwareCameraKeyCoordinator
import com.example.ui.theme.ZaikoTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class Systems11To21AndMultiPlatformRobolectricTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun systems11To15_notificationsCalendarRemindersTasksAndRoleScopedWidgetsWork() {
        // System 11: Quiet hours & dedupe
        val normalNight = SmartNotificationPolicyEngine.evaluateDispatch(
            priority = ZaikoNotificationPriority.NORMAL,
            hourOfDay = 23
        )
        assertTrue(normalNight.deferred)
        val critNight = SmartNotificationPolicyEngine.evaluateDispatch(
            priority = ZaikoNotificationPriority.CRITICAL,
            hourOfDay = 23
        )
        assertTrue(critNight.deliver)
        val deduped = SmartNotificationPolicyEngine.evaluateDispatch(
            priority = ZaikoNotificationPriority.HIGH,
            dedupKey = "k1",
            seenKeys = setOf("k1")
        )
        assertFalse(deduped.deliver)

        // System 12: Calendar overlap detection
        val conflicts = SmartCalendarEngine.detectConflicts(
            listOf(
                CalendarEventItem("e1", "Teslimat", 1000L, 3000L),
                CalendarEventItem("e2", "Sayım", 2500L, 4500L)
            )
        )
        assertEquals(1, conflicts.size)

        // System 13: Snooze preserves parent recurrence rule
        val rem = ReminderItem("r1", "Kritik Kontrol", recurrenceRule = "FREQ=WEEKLY", nextTriggerAtMs = 1000L)
        val snoozed = SmartReminderEngine.snooze(rem, 30, 5000L)
        assertEquals("SNOOZED", snoozed.status)
        assertEquals("FREQ=WEEKLY", snoozed.recurrenceRule)
        assertEquals(1, snoozed.snoozeCount)

        // System 14: DFS cycle rejection, mandatory checklist & version conflict guard
        val t1 = SmartTaskItem("t1", "A", "IN_PROGRESS", version = 2, checklist = listOf(TaskChecklistEntry("c1", "Onay", done = false, mandatory = true)))
        val t2 = SmartTaskItem("t2", "B", "READY", dependsOnIds = listOf("t1"))
        assertTrue(SmartTaskEngine.hasDependencyCycle(listOf(t1, t2), "t1", "t2"))
        assertFalse(SmartTaskEngine.hasDependencyCycle(listOf(t1, t2), "t3", "t2"))

        val checklistFail = SmartTaskEngine.transition(t1, "COMPLETED")
        assertFalse(checklistFail.ok)
        assertEquals("MANDATORY_CHECKLIST_INCOMPLETE", checklistFail.code)

        val conflictFail = SmartTaskEngine.transition(t1, "COMPLETED", expectedVersion = 1)
        assertFalse(conflictFail.ok)
        assertTrue(conflictFail.conflict)

        // System 15: Viewer cannot see Finance cashflow widget
        val ownerWidgets = SmartWidgetProjectionEngine.projectForRole("Owner", 8, 2, 3, 2, 100_000L)
        val viewerWidgets = SmartWidgetProjectionEngine.projectForRole("Viewer", 8, 2, 3, 2, 100_000L)
        assertEquals(4, ownerWidgets.size)
        assertEquals(3, viewerWidgets.size)
    }

    @Test
    fun systems16To21_calcAccountingThreeWayMatchAndBarcodeResolutionWork() {
        // System 16: Exact minor-unit KDV + WAC + EOQ/ROP parity with JS
        val kdv = SmartCalculationEngine.computeKdv(netMinor = 100_000L, vatRateBps = 2000, discountBps = 1000)
        assertEquals(10_000L, kdv.discountMinor)
        assertEquals(18_000L, kdv.vatMinor)
        assertEquals(108_000L, kdv.grossMinor)
        assertEquals(15_000L, SmartCalculationEngine.computeWeightedAverageCost(10.0, 10_000L, 10.0, 20_000L))
        val math = SmartCalculationEngine.computeInventoryMath(1200.0, 50_000L, 2_000L, 4.0, 1.5, 9)
        assertTrue(math.eoq > 0 && math.safetyStock > 0 && math.reorderPoint > 36)

        // System 18 & 20: Double-entry, period close, 3-way match
        assertTrue(
            SmartAccountingAndFinanceEngine.validateJournal(
                listOf(JournalLineInput("153", debitMinor = 50_000L), JournalLineInput("320", creditMinor = 50_000L))
            ).valid
        )
        assertFalse(
            SmartAccountingAndFinanceEngine.validateJournal(
                listOf(JournalLineInput("153", debitMinor = 50_000L), JournalLineInput("320", creditMinor = 50_000L)),
                periodClosed = true
            ).valid
        )
        assertTrue(SmartAccountingAndFinanceEngine.validateThreeWayMatch(10.0, 1000L, 10.0, 10.0, 1015L).first)
        assertFalse(SmartAccountingAndFinanceEngine.validateThreeWayMatch(10.0, 1000L, 8.0, 10.0, 1000L).first)

        // System 21: Internal opaque JSON QR, blocked URL, ambiguity & frame stability
        val catalog = listOf(
            BarcodeCandidateItem("part_1", "ZKO-1001", "Rulman A", "8690000123452"),
            BarcodeCandidateItem("part_2", "ZKO-1002", "Rulman B", "8690000123452")
        )
        val qrRes = SmartBarcodeResolutionEngine.resolve(
            """{"schema":"zaiko.stock-item","version":1,"entityId":"part_1","tenantHint":"t1"}""",
            catalog
        )
        assertEquals(BarcodeResolutionStatus.EXACT_MATCH, qrRes.status)
        assertFalse(qrRes.autoCommittedTransaction)

        val multiRes = SmartBarcodeResolutionEngine.resolve("8690000123452", catalog)
        assertEquals(BarcodeResolutionStatus.MULTIPLE_MATCHES, multiRes.status)
        assertEquals(2, multiRes.candidates.size)

        val urlBlocked = SmartBarcodeResolutionEngine.resolve("https://evil.example/payload", catalog)
        assertEquals(BarcodeResolutionStatus.INVALID_FORMAT, urlBlocked.status)
        assertTrue(urlBlocked.parsed?.blockedExternalUrl == true)

        val filter = AndroidBarcodeStabilityFilter(2)
        assertNull(filter.pushFrame("ZKO-1001"))
        assertEquals("ZKO-1001", filter.pushFrame("ZKO-1001"))

        // Hardware camera shortcut fires ONLY when registered (focused foreground field)
        var fired = false
        ZaikoHardwareCameraKeyCoordinator.registerFocusedFieldCallback { fired = true }
        assertTrue(ZaikoHardwareCameraKeyCoordinator.handleForegroundKeyDown(KeyEvent.KEYCODE_CAMERA))
        assertTrue(fired)
        ZaikoHardwareCameraKeyCoordinator.registerFocusedFieldCallback(null)
        assertFalse(ZaikoHardwareCameraKeyCoordinator.handleForegroundKeyDown(KeyEvent.KEYCODE_CAMERA))
    }

    @Test
    fun displayP3OledFontTreeAdaptiveLayoutAndHubScreenComposeRender() {
        val controller = ThemeController()
        controller.setThemeMode(ZaikoThemeMode.OLED_TRUE_BLACK)
        controller.setColorGamutMode(ZaikoColorGamutMode.FORCE_DISPLAY_P3)
        controller.setHighContrast(true)
        controller.setFontTreePreset(ZaikoFontTreePreset.TECHNICAL_GROTESK)
        assertEquals(ZaikoThemeMode.OLED_TRUE_BLACK, controller.preferences.value.themeMode)
        assertEquals(ZaikoFontTreePreset.TECHNICAL_GROTESK, controller.preferences.value.fontTreePreset)

        val phoneProfile = ZaikoIntelligentLayoutEngine.evaluate(390, 844)
        val desktopProfile = ZaikoIntelligentLayoutEngine.evaluate(1680, 960)
        assertEquals(1, phoneProfile.paneCount)
        assertTrue(desktopProfile.paneCount >= 2)

        composeRule.setContent {
            ZaikoTheme(
                themeMode = ZaikoThemeMode.OLED_TRUE_BLACK,
                colorGamutMode = ZaikoColorGamutMode.AUTO_DISPLAY_P3,
                highContrast = true,
                fontTreePreset = ZaikoFontTreePreset.PRECISION_INTER
            ) {
                Systems11To21HubScreen(onBack = {})
            }
        }

        composeRule.onNodeWithText("Sistemler 11–21 Merkezi").assertIsDisplayed()
        composeRule.onNodeWithText("Kamera").assertIsDisplayed().performClick()
        composeRule.onNodeWithText("Entegre Kamera Tarayıcı Aktif (CameraX / ML Kit Hazır)").assertIsDisplayed()
    }
}
