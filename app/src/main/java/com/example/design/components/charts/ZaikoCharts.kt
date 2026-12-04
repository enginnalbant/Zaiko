package com.example.design.components.charts

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoNumericTypography

/**
 * Native GPU-accelerated Compose Canvas Charts & Infographics (Blueprint Sections 20 & 21).
 * Resolution-independent vector rendering for crisp 4K / high-DPI OLED displays and smooth
 * 60/90/120Hz motion with Reduced Motion support.
 */
data class TrendPoint(
    val dayLabel: String,
    val stockIn: Float,
    val stockOut: Float
)

data class StatusSegment(
    val label: String,
    val count: Int,
    val color: Color
)

data class ConsumptionBarEntry(
    val label: String,
    val value: Int,
    val unit: String
)

@Composable
fun ZaikoStockTrendChart(
    points: List<TrendPoint>,
    unitLabel: String,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    var revealed by remember { mutableStateOf(tokens.motion.reducedMotion) }
    LaunchedEffect(Unit) { revealed = true }
    val progress by animateFloatAsState(
        targetValue = if (revealed) 1f else 0f,
        animationSpec = tween(durationMillis = tokens.motion.effectiveDuration(tokens.motion.chartRevealMs)),
        label = "trend_reveal"
    )

    val inColor = tokens.semantic.success
    val outColor = tokens.semantic.brandPrimary
    val gridColor = tokens.semantic.divider

    Column(
        modifier = modifier
            .fillMaxWidth()
            .semantics { contentDescription = "Stok giriş ve çıkış trend grafiği" },
        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space4)) {
            LegendDot(color = inColor, label = "Giriş ($unitLabel)")
            LegendDot(color = outColor, label = "Çıkış ($unitLabel)")
        }

        val maxVal = points.maxOfOrNull { maxOf(it.stockIn, it.stockOut) }?.coerceAtLeast(1f) ?: 1f

        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(148.dp)
                .padding(vertical = 4.dp)
        ) {
            val w = size.width
            val h = size.height
            val gridLines = 4
            for (i in 0..gridLines) {
                val y = h * (i.toFloat() / gridLines)
                drawLine(gridColor, Offset(0f, y), Offset(w, y), strokeWidth = 1.dp.toPx())
            }

            if (points.size >= 2) {
                val stepX = w / (points.size - 1)
                fun drawSeries(values: List<Float>, color: Color) {
                    val path = Path()
                    values.forEachIndexed { idx, value ->
                        val x = idx * stepX
                        val y = h - ((value / maxVal) * h * progress)
                        if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
                    }
                    drawPath(
                        path = path,
                        color = color,
                        style = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                    )
                    values.forEachIndexed { idx, value ->
                        val x = idx * stepX
                        val y = h - ((value / maxVal) * h * progress)
                        drawCircle(color = color, radius = 3.5.dp.toPx(), center = Offset(x, y))
                    }
                }
                drawSeries(points.map { it.stockIn }, inColor)
                drawSeries(points.map { it.stockOut }, outColor)
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            points.forEach { pt ->
                Text(
                    text = pt.dayLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
fun ZaikoStockStatusDonutChart(
    segments: List<StatusSegment>,
    centerValue: String,
    centerLabel: String,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    val total = segments.sumOf { it.count }.coerceAtLeast(1)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .semantics { contentDescription = "Stok durumu dağılım grafiği: $centerValue $centerLabel" },
        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space5),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier.size(116.dp),
            contentAlignment = Alignment.Center
        ) {
            Canvas(modifier = Modifier.size(112.dp)) {
                val strokeWidth = 14.dp.toPx()
                val inset = strokeWidth / 2f
                val arcSize = Size(size.width - strokeWidth, size.height - strokeWidth)
                var startAngle = -90f
                segments.forEach { seg ->
                    val sweep = (seg.count.toFloat() / total.toFloat()) * 360f
                    if (sweep > 0f) {
                        drawArc(
                            color = seg.color,
                            startAngle = startAngle,
                            sweepAngle = (sweep - 2f).coerceAtLeast(1f),
                            useCenter = false,
                            topLeft = Offset(inset, inset),
                            size = arcSize,
                            style = Stroke(width = strokeWidth, cap = StrokeCap.Butt)
                        )
                        startAngle += sweep
                    }
                }
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    text = centerValue,
                    style = ZaikoNumericTypography.kpiCompact,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = centerLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
        ) {
            segments.forEach { seg ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    LegendDot(color = seg.color, label = seg.label)
                    Text(
                        text = seg.count.toString(),
                        style = ZaikoNumericTypography.metricValue,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
        }
    }
}

@Composable
fun ZaikoHorizontalBarChart(
    entries: List<ConsumptionBarEntry>,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    val maxVal = entries.maxOfOrNull { it.value }?.coerceAtLeast(1) ?: 1

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
    ) {
        entries.forEach { entry ->
            val ratio = (entry.value.toFloat() / maxVal.toFloat()).coerceIn(0f, 1f)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = entry.label,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "${entry.value} ${entry.unit}",
                        style = ZaikoNumericTypography.skuCode,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(8.dp)
                ) {
                    val r = CornerRadius(4.dp.toPx(), 4.dp.toPx())
                    drawRoundRect(
                        color = tokens.semantic.divider,
                        cornerRadius = r
                    )
                    drawRoundRect(
                        color = tokens.semantic.brandPrimary,
                        size = Size(size.width * ratio, size.height),
                        cornerRadius = r
                    )
                }
            }
        }
    }
}

/**
 * Stock Health Gauge Infographic (Blueprint Section 21.A & 13.3).
 * Visually maps available stock against reorder point and target stock with explicit numeric labels.
 */
@Composable
fun ZaikoStockHealthGauge(
    physical: Int,
    reserved: Int,
    available: Int,
    reorderPoint: Int,
    targetStock: Int,
    coverageLabel: String,
    unitLabel: String,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    val safeTarget = targetStock.coerceAtLeast(1)
    val availRatio = (available.toFloat() / safeTarget.toFloat()).coerceIn(0f, 1f)
    val reorderRatio = (reorderPoint.toFloat() / safeTarget.toFloat()).coerceIn(0f, 1f)
    val fillColor = when {
        available <= 0 -> tokens.semantic.critical
        available <= reorderPoint -> tokens.semantic.warning
        else -> tokens.semantic.success
    }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Kullanılabilir: $available $unitLabel",
                style = ZaikoNumericTypography.tableQuantity,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = coverageLabel,
                style = MaterialTheme.typography.labelMedium,
                color = fillColor
            )
        }

        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(14.dp)
        ) {
            val barH = 8.dp.toPx()
            val y = (size.height - barH) / 2f
            val r = CornerRadius(4.dp.toPx(), 4.dp.toPx())
            drawRoundRect(
                color = tokens.semantic.divider,
                topLeft = Offset(0f, y),
                size = Size(size.width, barH),
                cornerRadius = r
            )
            drawRoundRect(
                color = fillColor,
                topLeft = Offset(0f, y),
                size = Size(size.width * availRatio, barH),
                cornerRadius = r
            )
            // Reorder point threshold marker
            val markerX = size.width * reorderRatio
            drawLine(
                color = tokens.semantic.critical,
                start = Offset(markerX, 0f),
                end = Offset(markerX, size.height),
                strokeWidth = 2.dp.toPx(),
                cap = StrokeCap.Round
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Fiziksel: $physical • Rezerve: $reserved",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Text(
                text = "Sipariş Eşiği: $reorderPoint • Hedef: $targetStock",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun LegendDot(color: Color, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(
            modifier = Modifier
                .size(8.dp)
                .clip(CircleShape)
                .background(color)
        )
        Spacer(modifier = Modifier.width(6.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}
