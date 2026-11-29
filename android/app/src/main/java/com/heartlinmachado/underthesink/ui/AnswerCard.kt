package com.heartlinmachado.underthesink.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.heartlinmachado.underthesink.R
import com.heartlinmachado.underthesink.core.AskAnswer
import com.heartlinmachado.underthesink.core.AskSection
import com.heartlinmachado.underthesink.core.Citation
import com.heartlinmachado.underthesink.core.LOCALES
import com.heartlinmachado.underthesink.core.fill
import com.heartlinmachado.underthesink.core.safetyStrings
import com.heartlinmachado.underthesink.core.shownText
import com.heartlinmachado.underthesink.core.virtualName
import com.heartlinmachado.underthesink.voice.Segment
import com.heartlinmachado.underthesink.voice.Speaker

private fun toneOf(verdict: String): Tone = when (verdict) {
    "dont_use_together" -> Tone.DANGER
    "label_says_dont", "cant_confirm" -> Tone.CAUTION
    else -> Tone.CALM
}

@Composable
private fun ProductPhoto(id: String, modifier: Modifier = Modifier) {
    val card = LocalCard.current
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Sink.s1)) {
        val front = card.frontOf(id)
        // A chemical the question named that isn't on the shelf ("vinegar"): no photo, and said so.
        val off = id.startsWith("virtual:")
        val tile = Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(Sink.rInner))
        Box(if (off) tile.border(BorderStroke(2.dp, Sink.muted), RoundedCornerShape(Sink.rInner)) else tile) {
            if (front != null) SavedPhoto(front, Modifier.matchParentSize(), maxEdge = 400) else ProductShape(Modifier.matchParentSize())
        }
        Text(card.nameOf(id), style = Sink.strong.copy(hyphens = androidx.compose.ui.text.style.Hyphens.Auto, lineBreak = androidx.compose.ui.text.style.LineBreak.Paragraph), textAlign = TextAlign.Center)
        if (off) Text(LOCALES.getValue(card.lang).ui.notOnShelf, style = Sink.small, textAlign = TextAlign.Center)
    }
}

/** Two products side by side with a ✕ between them. */
@Composable
private fun PairPhotos(a: String, b: String, small: Boolean = false) {
    val ui = LOCALES.getValue(LocalCard.current.lang).ui
    Row(
        Modifier.fillMaxWidth().widthIn(max = if (small) 260.dp else 420.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Sink.s2),
    ) {
        ProductPhoto(a, Modifier.weight(1f))
        Box(
            Modifier.size(if (small) 32.dp else 44.dp).clip(CircleShape).background(Sink.danger).semantics { contentDescription = ui.with },
            contentAlignment = Alignment.Center,
        ) { Text("✕", style = Sink.strong.copy(color = Color.White)) }
        ProductPhoto(b, Modifier.weight(1f))
    }
}

@Composable
private fun VerdictCard(tone: Tone, headline: String, reason: String? = null, pair: Pair<String, String>? = null) {
    val (wash, line, ink) = when (tone) {
        Tone.DANGER -> Triple(Sink.dangerWash, Sink.danger, Sink.danger)
        Tone.CAUTION -> Triple(Sink.amberWash, Sink.amberLine, Sink.amber)
        Tone.CALM -> Triple(Sink.accentWash, Sink.accent, Sink.accent)
    }
    Surface(shape = RoundedCornerShape(Sink.rCard), color = wash, border = BorderStroke(2.dp, line), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(Sink.s4), verticalArrangement = Arrangement.spacedBy(Sink.s3)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Sink.s3), modifier = Modifier.semantics { heading() }) {
                ToneIcon(tone)
                Text(headline, style = Sink.verdict.copy(color = ink))
            }
            pair?.let { PairPhotos(it.first, it.second) }
            reason?.let { Text(it, style = Sink.strong) }
        }
    }
}

private data class PairRow(val a: String, val b: String, val reason: String?)

@Composable
private fun PairList(pairs: List<PairRow>) {
    val card = LocalCard.current
    val ui = LOCALES.getValue(card.lang).ui
    Column(verticalArrangement = Arrangement.spacedBy(Sink.s3)) {
        pairs.forEach { p ->
            Surface(shape = RoundedCornerShape(Sink.rInner), color = Sink.paper, border = BorderStroke(1.dp, Sink.rule)) {
                Column(Modifier.padding(Sink.s3), verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                    PairPhotos(p.a, p.b, small = true)
                    Text(fill(ui.pairAnd, mapOf("a" to card.nameOf(p.a), "b" to card.nameOf(p.b))), style = Sink.strong)
                    p.reason?.let { Text(it, style = Sink.body) }
                }
            }
        }
    }
}

@Composable
private fun Why(list: List<Citation>) {
    if (list.isEmpty()) return
    val safety = safetyStrings(LocalCard.current.lang)
    Column(verticalArrangement = Arrangement.spacedBy(Sink.s3)) {
        Text(safety.why, style = Sink.h3, modifier = Modifier.semantics { heading() })
        Quotes(list)
    }
}

/** The emergency numbers a line names. Both 911 and 112 always (we don't know where you are); 112 first for EU labels. */
fun callOrder(region: String, lines: List<String>): List<Pair<String, String>> {
    val all = if (region == "EU") listOf("112" to "112", "911" to "911", "1-800-222-1222" to "18002221222")
    else listOf("911" to "911", "112" to "112", "1-800-222-1222" to "18002221222")
    return all.filter { (shown, _) -> lines.any { it.contains(shown) } }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Emergency(lines: List<String>, region: String) {
    val ctx = LocalContext.current
    val ui = LOCALES.getValue(LocalCard.current.lang).ui
    Surface(shape = RoundedCornerShape(Sink.rCard), color = Sink.dangerWash, border = BorderStroke(2.dp, Sink.danger), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(Sink.s4), verticalArrangement = Arrangement.spacedBy(Sink.s3)) {
            lines.forEach { Text(it, style = Sink.strong) }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(Sink.s2), verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                callOrder(region, lines).forEach { (shown, dial) ->
                    val label = when (shown) { "911" -> ui.call911; "112" -> ui.call112; else -> ui.callPoison }
                    Button(
                        onClick = { runCatching { ctx.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$dial"))) } },
                        colors = ButtonDefaults.buttonColors(containerColor = Sink.danger, contentColor = Color.White),
                        shape = RoundedCornerShape(Sink.rInner),
                        modifier = Modifier.defaultMinSize(minHeight = 56.dp),
                    ) {
                        Icon(painterResource(R.drawable.ic_phone), null, Modifier.size(22.dp))
                        Spacer(Modifier.width(Sink.s2))
                        Text(label, style = Sink.strong.copy(color = Color.White))
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Section(s: AskSection, onChoose: (String) -> Unit) {
    val card = LocalCard.current
    val lang = card.lang
    val safety = safetyStrings(lang)
    val ui = LOCALES.getValue(lang).ui
    Column(verticalArrangement = Arrangement.spacedBy(Sink.s3)) {
        when (s) {
            is AskSection.Exposure -> {
                Emergency(s.emergency, s.region)
                Text(s.headline, style = Sink.h2, modifier = Modifier.semantics { heading() })
                s.notes.forEach { Text(it, style = Sink.body) }
                // The question's language and English first; other languages under "Show all".
                if (s.firstAid.isNotEmpty()) Quotes(s.firstAid, show = 3) { c -> c.language.startsWith(lang) || c.language.startsWith("en") }
            }
            is AskSection.Choose -> {
                Text(s.headline, style = Sink.h2, modifier = Modifier.semantics { heading() })
                FlowRow(horizontalArrangement = Arrangement.spacedBy(Sink.s2), verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                    s.choices.forEach { c ->
                        OutlinedButton(
                            onClick = { onChoose(card.nameOf(c.id)) },
                            shape = RoundedCornerShape(24.dp),
                            border = BorderStroke(2.dp, Sink.accent),
                            modifier = Modifier.defaultMinSize(minHeight = Sink.target),
                        ) {
                            card.frontOf(c.id)?.let { SavedPhoto(it, Modifier.size(36.dp).clip(CircleShape), maxEdge = 120); Spacer(Modifier.width(Sink.s2)) }
                            Text(card.nameOf(c.id), style = Sink.strong.copy(color = Sink.accent))
                        }
                    }
                }
            }
            is AskSection.Mix -> {
                val tone = toneOf(s.verdict)
                val one = s.pairs.singleOrNull()
                val worst = s.pairs.filter { it.verdict == s.verdict }
                VerdictCard(
                    tone,
                    if (tone == Tone.DANGER) safety.dontUseTogether else s.headline,
                    reason = if (one != null || s.pairs.size <= 1) s.reasons.firstOrNull() else null,
                    pair = one?.let { it.a to it.b },
                )
                if (s.pairs.size > 1) PairList(worst.map { PairRow(it.a, it.b, it.reasons.firstOrNull()) })
                Why(s.citations)
            }
            is AskSection.Storage -> {
                VerdictCard(if (s.apart.isNotEmpty()) Tone.CAUTION else Tone.CALM, s.headline)
                if (s.apart.isNotEmpty()) PairList(s.apart.map { PairRow(it.a, it.b, it.reasons.firstOrNull()) })
                s.notes.forEach { Text(it, style = Sink.body) }
                Why(s.citations)
            }
            is AskSection.Care -> {
                Text(s.headline, style = Sink.h2, modifier = Modifier.semantics { heading() })
                if (s.dangerousPairs.isNotEmpty()) {
                    VerdictCard(Tone.DANGER, safety.dontUseTogether)
                    PairList(s.dangerousPairs.map { PairRow(it.a, it.b, it.reasons.firstOrNull()) })
                }
                if (s.signalProducts.isNotEmpty()) {
                    Text(safety.careSignalWords, style = Sink.strong)
                    s.signalProducts.forEach { p ->
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Sink.s3)) {
                            ProductPhoto(p.id, Modifier.width(96.dp))
                            Text(fill(ui.printed, mapOf("word" to p.printed)), style = Sink.body, modifier = Modifier.weight(1f))
                        }
                    }
                }
                s.notes.forEach { Text(it, style = Sink.body) }
                Why(s.dangerousPairs.map { it.quote } + s.signalProducts.mapNotNull { it.quote })
            }
            is AskSection.Info -> {
                Text(s.headline, style = Sink.h2, modifier = Modifier.semantics { heading() })
                s.products.forEach { p ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Sink.s3)) {
                        ProductPhoto(p.id, Modifier.width(96.dp))
                        if (p.summary.isNotEmpty()) Text(p.summary, style = Sink.body, modifier = Modifier.weight(1f))
                    }
                }
                s.notes.forEach { Text(it, style = Sink.body) }
                Why(s.citations)
            }
        }
    }
}

/**
 * What read-aloud says, in parts with their language: the answer in its language, then each quoted
 * label line in its own language. A label line with no voice on this phone is skipped (counted).
 */
fun spokenParts(a: AskAnswer, hasVoice: (String) -> Boolean): Pair<List<Segment>, Int> {
    val lang = a.lang ?: "en"
    val parts = mutableListOf(Segment(shownText(a).drop(1).joinToString(". "), lang))
    var skipped = 0
    for (s in a.sections) {
        val cites = when (s) {
            is AskSection.Mix -> s.citations
            is AskSection.Storage -> s.citations
            is AskSection.Exposure -> s.citations
            is AskSection.Care -> s.citations
            is AskSection.Info -> s.citations
            is AskSection.Choose -> emptyList()
        }
        for (c in cites.take(2)) {
            if (c.field == "rule") continue
            val l = c.language.lowercase().split('-', '_').first()
            if (!hasVoice(l)) { skipped++; continue }
            parts += Segment(safetyStrings(lang).labelSays, lang)
            parts += Segment(c.original, l)
        }
    }
    return parts to skipped
}

/**
 * The answer card. Every word comes from the safety core and the quoted labels; the model only chose
 * which products and what kind of question. The verdict first, in words, a shape and the products'
 * own photos; then the label lines it rests on; then where it was answered and Read aloud.
 */
@Composable
fun AnswerCard(answer: AskAnswer, context: CardContext, speaker: Speaker?, onChoose: (String) -> Unit) {
    val lang = answer.lang ?: "en"
    val ui = LOCALES.getValue(lang).ui
    androidx.compose.runtime.CompositionLocalProvider(LocalCard provides context.copy(lang = lang)) {
        Surface(shape = RoundedCornerShape(Sink.rCard), color = Sink.paper, shadowElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
            Column(
                Modifier.padding(Sink.s4).semantics { liveRegion = LiveRegionMode.Polite },
                verticalArrangement = Arrangement.spacedBy(Sink.s4),
            ) {
                Text(answer.question, style = Sink.body.copy(color = Sink.muted, fontStyle = androidx.compose.ui.text.font.FontStyle.Italic))
                answer.sections.forEach { Section(it, onChoose) }
                Box(Modifier.fillMaxWidth().padding(top = Sink.s1).background(Sink.rule).padding(top = 1.dp))
                Text(answer.source, style = Sink.small)
                if (speaker != null) {
                    if (speaker.hasVoice(lang)) {
                        val (parts, skipped) = spokenParts(answer) { speaker.hasVoice(it) }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Ghost(
                                if (speaker.speaking) ui.stopReading else ui.readAloud,
                                { if (speaker.speaking) speaker.stop() else speaker.speak(parts) },
                                leading = { Icon(painterResource(R.drawable.ic_speaker), null, Modifier.size(22.dp)) },
                            )
                        }
                        if (skipped > 0) Text(ui.labelNotRead, style = Sink.small)
                    } else {
                        Text(fill(ui.noVoice, mapOf("language" to ui.name)), style = Sink.small)
                    }
                }
            }
        }
    }
}

/** A dimmed, labelled row for an answer asked about a different selection; opens on request. */
@Composable
fun EarlierRow(label: String, open: Boolean, onToggle: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(Sink.rInner),
        color = Sink.sunk,
        modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = Sink.target)
            .border(1.dp, Sink.rule, RoundedCornerShape(Sink.rInner))
            .semantics { stateDescription = if (open) "open" else "closed" },
        onClick = onToggle,
    ) {
        Row(Modifier.padding(Sink.s3)) {
            Text(if (open) "▾  " else "▸  ", style = Sink.body.copy(color = Sink.muted), modifier = Modifier.clearAndSetSemantics {})
            Text(label, style = Sink.body.copy(color = Sink.muted, fontWeight = FontWeight.Bold))
        }
    }
}
