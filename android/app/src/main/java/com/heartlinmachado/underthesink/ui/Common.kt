package com.heartlinmachado.underthesink.ui

import android.graphics.Bitmap
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.heartlinmachado.underthesink.core.HazardBadge
import com.heartlinmachado.underthesink.core.SafetyStrings
import com.heartlinmachado.underthesink.core.badgeLines
import com.heartlinmachado.underthesink.data.Photos
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
fun Primary(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.defaultMinSize(minHeight = 56.dp),
        shape = RoundedCornerShape(Sink.rInner),
        colors = ButtonDefaults.buttonColors(containerColor = Sink.accent, contentColor = Sink.accentInk),
        contentPadding = PaddingValues(horizontal = Sink.s5, vertical = Sink.s3),
    ) { Text(text, style = Sink.strong.copy(color = Color.Unspecified)) }
}

@Composable
fun Secondary(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.defaultMinSize(minHeight = Sink.target),
        shape = RoundedCornerShape(Sink.rInner),
        border = BorderStroke(2.dp, Sink.accent),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = Sink.accent),
        contentPadding = PaddingValues(horizontal = Sink.s4, vertical = Sink.s2),
    ) { Text(text, style = Sink.strong.copy(color = Color.Unspecified)) }
}

@Composable
fun Ghost(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, leading: (@Composable () -> Unit)? = null) {
    TextButton(
        onClick = onClick,
        modifier = modifier.defaultMinSize(minHeight = Sink.target),
        colors = ButtonDefaults.textButtonColors(contentColor = Sink.accent),
    ) {
        if (leading != null) { leading(); Spacer(Modifier.width(Sink.s2)) }
        Text(text, style = Sink.strong.copy(color = Color.Unspecified))
    }
}

/** A saved photo ("asset:…" or a file), loaded off the main thread; nothing until it's ready. */
@Composable
fun SavedPhoto(ref: String?, modifier: Modifier = Modifier, maxEdge: Int = 600, crop: Boolean = true, description: String? = null) {
    val ctx = LocalContext.current
    var bmp by remember(ref) { mutableStateOf<Bitmap?>(null) }
    LaunchedEffect(ref) {
        if (ref != null) bmp = withContext(Dispatchers.IO) { Photos.load(ctx, ref, maxEdge) }
    }
    val b = bmp
    if (b != null) Image(b.asImageBitmap(), description, modifier, contentScale = if (crop) ContentScale.Crop else ContentScale.Fit)
    else Box(modifier.background(Sink.sunk))
}

/** A simple drawn bottle for products without a front photo (as the web's Shape). */
@Composable
fun ProductShape(modifier: Modifier = Modifier) {
    Box(modifier.background(Sink.sunk), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(48.dp)) {
            val s = size.width / 48f
            val p = Path().apply {
                moveTo(14 * s, 16 * s); lineTo(34 * s, 16 * s); lineTo(34 * s, 42 * s); lineTo(14 * s, 42 * s); close()
                moveTo(19 * s, 16 * s); lineTo(19 * s, 10 * s); lineTo(29 * s, 10 * s); lineTo(29 * s, 16 * s)
            }
            drawPath(p, Sink.muted, style = Stroke(width = 2.2f * s))
        }
    }
}

enum class Tone { DANGER, CAUTION, CALM }

/** The verdict icon: a diamond (danger), a triangle (caution) or a circle (calm), with "!" or "i". */
@Composable
fun ToneIcon(tone: Tone, size: Dp = 40.dp) {
    val color = when (tone) { Tone.DANGER -> Sink.danger; Tone.CAUTION -> Sink.amber; Tone.CALM -> Sink.accent }
    Canvas(Modifier.size(size)) {
        val s = this.size.width / 40f
        when (tone) {
            Tone.DANGER -> rotate(45f) {
                drawRoundRect(color, Offset(8 * s, 8 * s), androidx.compose.ui.geometry.Size(24 * s, 24 * s), androidx.compose.ui.geometry.CornerRadius(3 * s))
            }
            Tone.CAUTION -> drawPath(Path().apply { moveTo(20 * s, 5 * s); lineTo(36 * s, 34 * s); lineTo(4 * s, 34 * s); close() }, color)
            Tone.CALM -> drawCircle(color, 15 * s)
        }
        val mark = Color.White
        if (tone == Tone.CALM) {
            drawLine(mark, Offset(20 * s, 18 * s), Offset(20 * s, 28 * s), 3.2f * s)
            drawCircle(mark, 1.9f * s, Offset(20 * s, 12.5f * s))
        } else {
            val top = if (tone == Tone.DANGER) 11.5f else 15f
            val bottom = if (tone == Tone.DANGER) 22.5f else 24f
            val dot = if (tone == Tone.DANGER) 27.5f else 29f
            drawLine(mark, Offset(20 * s, top * s), Offset(20 * s, bottom * s), 3.2f * s)
            drawCircle(mark, 1.9f * s, Offset(20 * s, dot * s))
        }
    }
}

/**
 * One hazard badge (the rules are in the safety core): the signal word as printed on that label, a
 * shape, and the app language's word below when it differs.
 */
@Composable
fun Badge(b: HazardBadge, safety: SafetyStrings) {
    val lines = badgeLines(b, safety)
    val (bg, fg, border) = when (b.tone) {
        "danger" -> Triple(Sink.danger, Color.White, Sink.danger)
        "warning" -> Triple(Sink.amberLine, Sink.ink, Sink.amberLine)
        "uncertain" -> Triple(Sink.amberWash, Sink.amber, Sink.amberLine)
        else -> Triple(Sink.paper, Sink.ink, Sink.ink)
    }
    androidx.compose.foundation.layout.Column(
        Modifier.clip(RoundedCornerShape(6.dp)).background(bg).border(2.dp, border, RoundedCornerShape(6.dp)).padding(horizontal = Sink.s2, vertical = 2.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            when (b.icon) {
                "diamond" -> { ToneIconSmall(Tone.DANGER, fg); Spacer(Modifier.width(Sink.s1)) }
                "triangle" -> { ToneIconSmall(Tone.CAUTION, fg); Spacer(Modifier.width(Sink.s1)) }
                else -> {}
            }
            Text(lines.main, style = Sink.small.copy(color = fg, fontWeight = FontWeight.ExtraBold))
        }
        lines.sub?.let { Text(it, style = Sink.small.copy(color = fg)) }
    }
}

@Composable
private fun ToneIconSmall(tone: Tone, color: Color) {
    Canvas(Modifier.size(16.dp)) {
        val s = size.width / 20f
        if (tone == Tone.DANGER) rotate(45f) {
            drawRoundRect(color, Offset(4.2f * s, 4.2f * s), androidx.compose.ui.geometry.Size(11.6f * s, 11.6f * s), style = Stroke(2f * s))
        } else drawPath(Path().apply { moveTo(10 * s, 2.2f * s); lineTo(18.6f * s, 17 * s); lineTo(1.4f * s, 17 * s); close() }, color, style = Stroke(2f * s))
        drawLine(color, Offset(10 * s, 7 * s), Offset(10 * s, 11.2f * s), 2f * s)
        drawCircle(color, 1.05f * s, Offset(10 * s, if (tone == Tone.DANGER) 13.6f * s else 14.1f * s))
    }
}

/** A filled box that fills its parent (used behind photos while they load). */
@Composable
fun Fill(color: Color) = Box(Modifier.fillMaxSize().background(color))
