package com.heartlinmachado.underthesink.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.heartlinmachado.underthesink.R

/**
 * The web app's design tokens (apps/web/src/styles.css): warm off-white ground, white cards, ink
 * text, one accent for actions (ink blue). Red only for "Don't use these together" and emergencies;
 * amber for "Don't mix them" and "Keep these apart"; never green (green reads as "safe", and the app
 * never says safe). Every colour comes with words and a shape. Atkinson Hyperlegible, 19 sp body,
 * nothing under 18 sp; targets at least 48 dp.
 */
object Sink {
    val ground = Color(0xFFF5F2EC)
    val paper = Color(0xFFFFFFFF)
    val sunk = Color(0xFFECE7DF)
    val ink = Color(0xFF1B2A33)
    val muted = Color(0xFF4A5862)
    val rule = Color(0xFFD9D2C7)
    val accent = Color(0xFF24508C)
    val accentInk = Color(0xFFFFFFFF)
    val accentWash = Color(0xFFE7EEF8)
    val danger = Color(0xFFB3121F)
    val dangerWash = Color(0xFFFCEBEC)
    val amber = Color(0xFF7A4A00)
    val amberLine = Color(0xFFD99A22)
    val amberWash = Color(0xFFFFF2D6)

    val s1 = 4.dp
    val s2 = 8.dp
    val s3 = 12.dp
    val s4 = 16.dp
    val s5 = 24.dp
    val s6 = 32.dp
    val target = 48.dp
    val rCard = 16.dp
    val rInner = 12.dp

    val font = FontFamily(
        Font(R.font.atkinson_regular, FontWeight.Normal),
        Font(R.font.atkinson_bold, FontWeight.Bold),
        Font(R.font.atkinson_extrabold, FontWeight.ExtraBold),
    )
    val body = TextStyle(fontFamily = font, fontSize = 19.sp, lineHeight = 28.sp, color = ink)
    val small = TextStyle(fontFamily = font, fontSize = 18.sp, lineHeight = 26.sp, color = muted)
    val strong = body.copy(fontWeight = FontWeight.Bold)
    val h3 = TextStyle(fontFamily = font, fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, color = ink)
    val h2 = TextStyle(fontFamily = font, fontSize = 22.sp, lineHeight = 30.sp, fontWeight = FontWeight.Bold, color = ink)
    val h1 = TextStyle(fontFamily = font, fontSize = 28.sp, lineHeight = 36.sp, fontWeight = FontWeight.ExtraBold, color = ink)
    val verdict = TextStyle(fontFamily = font, fontSize = 28.sp, lineHeight = 34.sp, fontWeight = FontWeight.ExtraBold)
}

@Composable
fun SinkTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = Sink.accent,
            onPrimary = Sink.accentInk,
            background = Sink.ground,
            surface = Sink.paper,
            onSurface = Sink.ink,
            onBackground = Sink.ink,
            error = Sink.danger,
            outline = Sink.rule,
        ),
        typography = Typography(
            bodyLarge = Sink.body,
            bodyMedium = Sink.body,
            bodySmall = Sink.small,
            labelLarge = Sink.strong,
            labelMedium = Sink.small,
            labelSmall = Sink.small,
            titleLarge = Sink.h2,
            titleMedium = Sink.h3,
            headlineSmall = Sink.h1,
        ),
        content = content,
    )
}
