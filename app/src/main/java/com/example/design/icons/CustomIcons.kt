package com.example.design.icons

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.design.theme.ZaikoThemeAccess

/**
 * Custom resolution-independent Zaiko vector icons matching Section 6.4.
 * Geometrically compatible with Material Symbols Rounded (2dp optical stroke, rounded caps/joins).
 */
@Composable
fun ZaikoBrandMark(
    modifier: Modifier = Modifier,
    size: Dp = 28.dp,
    containerColor: Color = ZaikoThemeAccess.tokens.semantic.brandPrimary,
    markColor: Color = Color.White,
    contentDescriptionText: String? = "Zaiko"
) {
    Canvas(
        modifier = modifier
            .size(size)
            .then(
                if (contentDescriptionText != null) {
                    Modifier.semantics {
                        contentDescription = contentDescriptionText
                        role = Role.Image
                    }
                } else Modifier
            )
    ) {
        val corner = this.size.minDimension * 0.24f
        drawRoundRect(
            color = containerColor,
            cornerRadius = CornerRadius(corner, corner)
        )
        val pad = this.size.minDimension * 0.26f
        val left = pad
        val right = this.size.width - pad
        val top = pad
        val bottom = this.size.height - pad
        val strokeW = this.size.minDimension * 0.115f

        val zPath = Path().apply {
            moveTo(left, top)
            lineTo(right, top)
            lineTo(left, bottom)
            lineTo(right, bottom)
        }
        drawPath(
            path = zPath,
            color = markColor,
            style = Stroke(
                width = strokeW,
                cap = StrokeCap.Round,
                join = StrokeJoin.Round
            )
        )
    }
}

@Composable
fun StockHealthVectorIcon(
    tint: Color,
    modifier: Modifier = Modifier,
    size: Dp = ZaikoIconSizes.md
) {
    Canvas(modifier = modifier.size(size)) {
        val stroke = Stroke(width = this.size.minDimension * 0.095f, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val pad = this.size.minDimension * 0.14f
        drawRoundRect(
            color = tint,
            topLeft = Offset(pad, pad),
            size = Size(this.size.width - pad * 2, this.size.height - pad * 2),
            cornerRadius = CornerRadius(this.size.minDimension * 0.18f),
            style = stroke
        )
        val barBase = this.size.height * 0.72f
        val x1 = this.size.width * 0.34f
        val x2 = this.size.width * 0.50f
        val x3 = this.size.width * 0.66f
        drawLine(tint, Offset(x1, barBase), Offset(x1, this.size.height * 0.52f), strokeWidth = stroke.width, cap = StrokeCap.Round)
        drawLine(tint, Offset(x2, barBase), Offset(x2, this.size.height * 0.34f), strokeWidth = stroke.width, cap = StrokeCap.Round)
        drawLine(tint, Offset(x3, barBase), Offset(x3, this.size.height * 0.42f), strokeWidth = stroke.width, cap = StrokeCap.Round)
    }
}

@Composable
fun StockCoverageVectorIcon(
    tint: Color,
    modifier: Modifier = Modifier,
    size: Dp = ZaikoIconSizes.md
) {
    Canvas(modifier = modifier.size(size)) {
        val strokeW = this.size.minDimension * 0.095f
        val pad = this.size.minDimension * 0.14f
        drawArc(
            color = tint.copy(alpha = 0.28f),
            startAngle = 140f,
            sweepAngle = 260f,
            useCenter = false,
            topLeft = Offset(pad, pad),
            size = Size(this.size.width - pad * 2, this.size.height - pad * 2),
            style = Stroke(width = strokeW, cap = StrokeCap.Round)
        )
        drawArc(
            color = tint,
            startAngle = 140f,
            sweepAngle = 175f,
            useCenter = false,
            topLeft = Offset(pad, pad),
            size = Size(this.size.width - pad * 2, this.size.height - pad * 2),
            style = Stroke(width = strokeW, cap = StrokeCap.Round)
        )
        val center = Offset(this.size.width / 2f, this.size.height / 2f)
        drawLine(
            color = tint,
            start = center,
            end = Offset(this.size.width * 0.68f, this.size.height * 0.34f),
            strokeWidth = strokeW,
            cap = StrokeCap.Round
        )
    }
}

@Composable
fun DemandTrendVectorIcon(
    tint: Color,
    modifier: Modifier = Modifier,
    size: Dp = ZaikoIconSizes.md
) {
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val strokeW = this.size.minDimension * 0.095f
        val path = Path().apply {
            moveTo(w * 0.14f, h * 0.72f)
            lineTo(w * 0.38f, h * 0.48f)
            lineTo(w * 0.56f, h * 0.60f)
            lineTo(w * 0.86f, h * 0.26f)
        }
        drawPath(
            path = path,
            color = tint,
            style = Stroke(width = strokeW, cap = StrokeCap.Round, join = StrokeJoin.Round)
        )
        val arrow = Path().apply {
            moveTo(w * 0.68f, h * 0.26f)
            lineTo(w * 0.86f, h * 0.26f)
            lineTo(w * 0.86f, h * 0.44f)
        }
        drawPath(
            path = arrow,
            color = tint,
            style = Stroke(width = strokeW, cap = StrokeCap.Round, join = StrokeJoin.Round)
        )
    }
}
