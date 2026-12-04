package com.example

import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.orchestrator.AiPlanStep
import com.example.core.ai.orchestrator.PlanStepKind
import com.example.core.ai.orchestrator.ReasoningPlannerEngine
import com.example.core.ai.orchestrator.TemporalRangeType
import com.example.core.ai.orchestrator.TurkishActionHint
import com.example.core.ai.orchestrator.TurkishAiIntent
import com.example.core.ai.orchestrator.TurkishNluEngine
import com.example.core.ai.orchestrator.TurkishReferenceType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/**
 * Pure JVM unit tests for TurkishNluEngine and ReasoningPlannerEngine:
 * colloquial Turkish synonyms, calendar vs rolling temporal resolution,
 * numeric thresholds, anaphora references, and DAG cycle validation.
 */
class AiTurkishNluAndPlannerUnitTest {

    private val tz = TimeZone.getTimeZone("Europe/Istanbul")
    private val nlu = TurkishNluEngine(timeZone = tz)
    private val planner = ReasoningPlannerEngine()

    private val refNowMs: Long = Calendar.getInstance(tz).apply {
        set(2026, Calendar.MARCH, 15, 14, 30, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    @Test
    fun `turkish temporal resolver strictly distinguishes gecen ay calendar month from son 30 gun rolling`() {
        val calReq = nlu.parse("Geçen ay stok hareketlerini getir", refNowMs)
        val rollReq = nlu.parse("Son 30 gün stok hareketlerini getir", refNowMs)

        val calRange = calReq.timeRange
        val rollRange = rollReq.timeRange
        assertNotNull(calRange)
        assertNotNull(rollRange)

        assertEquals(TemporalRangeType.CALENDAR_PREVIOUS_MONTH, calRange!!.rangeType)
        assertEquals(TemporalRangeType.ROLLING_DAYS, rollRange!!.rangeType)

        // On March 15 2026: "geçen ay" must be Feb 1 00:00:00 .. Feb 28 23:59:59.999
        val startCal = Calendar.getInstance(tz).apply { timeInMillis = calRange.startMs }
        val endCal = Calendar.getInstance(tz).apply { timeInMillis = calRange.endMs }
        assertEquals(2026, startCal.get(Calendar.YEAR))
        assertEquals(Calendar.FEBRUARY, startCal.get(Calendar.MONTH))
        assertEquals(1, startCal.get(Calendar.DAY_OF_MONTH))
        assertEquals(Calendar.FEBRUARY, endCal.get(Calendar.MONTH))
        assertEquals(28, endCal.get(Calendar.DAY_OF_MONTH))

        // "son 30 gün" must be exact 30 * 86_400_000 ms rolling window ending at refNowMs
        assertEquals(refNowMs - 30L * 86_400_000L, rollRange.startMs)
        assertEquals(refNowMs, rollRange.endMs)
        assertNotEquals(calRange.startMs, rollRange.startMs)
    }

    @Test
    fun `turkish nlu recognizes colloquial warehouse synonyms decimals and references`() {
        val outReq = nlu.parse("Hangi ürünlerde stok bitti?", refNowMs)
        assertTrue(outReq.wantsOnlyOutOfStock)
        assertEquals(TurkishAiIntent.ANALYSIS, outReq.primaryIntent)

        val inReq = nlu.parse("Bu ürüne 12,5 kg malzeme geldi giriş yap", refNowMs)
        assertEquals(TurkishReferenceType.CURRENT_ENTITY, inReq.referenceType)
        assertEquals(TurkishActionHint.STOCK_IN, inReq.actionHint)
        assertEquals(12_500L, inReq.extractedQuantityMilli)

        val top3 = nlu.parse("İlk üçü için detay göster", refNowMs)
        assertEquals(TurkishReferenceType.TOP_N_FROM_PREVIOUS, top3.referenceType)
        assertEquals(3, top3.referenceSliceCount)

        val thresh = nlu.parse("Kullanılabilir stoğu 25'ten az olan ürünleri listele", refNowMs)
        assertEquals(25_000L, thresh.maxThresholdMilli)

        val issues = nlu.parse("Barkodsuz veya birim maliyeti eksik kayıtları tara", refNowMs)
        assertTrue(issues.wantsDataIssues)
        assertEquals(TurkishAiIntent.CORRECTION, issues.primaryIntent)
    }

    @Test
    fun `multi step planner builds valid dependency dag and detects cyclic graphs`() {
        val parsed = nlu.parse("Kritik stokları listele ve ilk ürüne 20 adet giriş taslağı hazırla", refNowMs)
        assertEquals(TurkishAiIntent.MULTI_STEP, parsed.primaryIntent)

        val plan = planner.buildPlan(
            parsed = parsed,
            resolvedTargetPartId = null,
            resolvedReferencePartIds = emptyList()
        )
        assertTrue("Expected valid DAG: ${plan.validationErrors}", plan.isValidDag)
        assertEquals(2, plan.steps.size)
        assertEquals(PlanStepKind.READ_TOOL, plan.steps[0].kind)
        assertEquals(PlanStepKind.PREPARE_ACTION_DRAFT, plan.steps[1].kind)
        assertEquals(listOf(plan.steps[0].stepId), plan.steps[1].dependsOnStepIds)

        // Verify cycle detection rejects invalid cyclic step plans
        val cyclicSteps = listOf(
            AiPlanStep("s1", 1, PlanStepKind.READ_TOOL, "inventory", "t1", AiRiskLevel.R0_READ, listOf("s2"), emptyMap(), "A"),
            AiPlanStep("s2", 2, PlanStepKind.READ_TOOL, "inventory", "t2", AiRiskLevel.R0_READ, listOf("s1"), emptyMap(), "B")
        )
        val errors = planner.validateDag(cyclicSteps)
        assertFalse(errors.isEmpty())
        assertTrue(errors.any { it.contains("CYCLE_DETECTED") })
    }
}
