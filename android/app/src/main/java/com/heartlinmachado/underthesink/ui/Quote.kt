package com.heartlinmachado.underthesink.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.heartlinmachado.underthesink.core.Citation
import com.heartlinmachado.underthesink.core.LOCALES
import com.heartlinmachado.underthesink.core.fill
import com.heartlinmachado.underthesink.core.safetyStrings
import com.heartlinmachado.underthesink.core.translateLine
import com.heartlinmachado.underthesink.voice.LineTranslator

/** The answer's language and helpers for everything inside the card. */
data class CardContext(
    val lang: String,
    val translator: LineTranslator?,
    val nameOf: (String) -> String,
    val frontOf: (String) -> String?,
    val backsOf: (String) -> List<String>,
    val openPhotos: (List<String>, String) -> Unit,
)

val LocalCard = compositionLocalOf { CardContext("en", null, { it }, { null }, { emptyList() }, { _, _ -> }) }

/**
 * The phrase in a label line that carries the meaning ("do not mix", "chlorine gas", "rinse with
 * water"), bolded so the eye finds it. Display only: the line itself is shown exactly as printed.
 */
private val KEY = Regex(
    "(?<![\\p{L}])(do not mix|never mix|not (?:be )?mixed|niet (?:samen )?(?:vermengen|mengen|gebruiken)|never use with|do not use (?:together|with)|nooit mengen|nicht (?:mit [\\p{L} ]+ )?mischen|ne pas mélanger|chlorine gas|chloorgas|toxic gas(?:es)?|giftige gass?en|gevaarlijke gass?en|hazardous gases|dangerous gases|gaz dangereux|rinse (?:cautiously |immediately )?(?:with|thoroughly)[\\p{L} ]*?water|(?:voorzichtig )?(?:af)?spoel(?:en)? (?:voorzichtig |onmiddellijk )?(?:met|grondig)[\\p{L} ]*?water|call a poison (?:control )?cent(?:er|re)|antigifcentrum|do not induce vomiting|geen braken opwekken|keep out of (?:the )?reach of children|buiten (?:het )?bereik van kinderen)",
    RegexOption.IGNORE_CASE,
)

fun emphasis(text: String): AnnotatedString {
    val m = KEY.find(text) ?: return AnnotatedString(text)
    return buildAnnotatedString {
        append(text.substring(0, m.range.first))
        withStyle(SpanStyle(fontWeight = FontWeight.ExtraBold)) { append(m.value) }
        append(text.substring(m.range.last + 1))
    }
}

private fun base(tag: String) = tag.lowercase().split('-', '_').first()

/**
 * The printed line in the answer language, under the original: translated on this phone when it
 * can be (words only; numbers, units, phone numbers and chemical names kept as printed), otherwise
 * the label's own English, each labelled. Nothing when the label is already in that language.
 */
@Composable
private fun secondLine(c: Citation): Pair<String, Boolean>? {
    val card = LocalCard.current
    val from = base(c.language)
    val needed = c.field != "rule" && from != card.lang
    var device by remember(c.original, card.lang) { mutableStateOf<String?>(null) }
    LaunchedEffect(c.original, from, card.lang, needed) {
        val t = card.translator
        if (needed && t != null && card.lang != "en") {
            device = translateLine(c.original, from, card.lang) { text, f, to -> t.translate(text, f, to) }
        }
    }
    if (!needed) return null
    device?.let { return it to true }
    if (c.english.isNotEmpty() && c.english != c.original) return c.english to false
    return null
}

/** A label line as printed, its meaning in the answer language, and the label photo as proof. */
@Composable
fun Quote(c: Citation) {
    val card = LocalCard.current
    val ui = LOCALES.getValue(card.lang).ui
    val safety = safetyStrings(card.lang)
    val rule = c.field == "rule"
    val second = secondLine(c)
    val backs = c.productId?.let { card.backsOf(it) }.orEmpty()
    val name = c.productId?.let { card.nameOf(it) } ?: c.productName ?: "product"
    Surface(
        shape = RoundedCornerShape(Sink.rInner),
        color = if (rule) Sink.sunk else Sink.paper,
        border = BorderStroke(1.dp, Sink.rule),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(Sink.s4), horizontalArrangement = Arrangement.spacedBy(Sink.s3)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                Text(if (rule) safety.generalRule else fill(safety.fromLabel, mapOf("name" to name)), style = Sink.small)
                Text(emphasis(c.original), style = Sink.body)
                if (second != null) {
                    HorizontalDivider(color = Sink.rule)
                    Text(
                        buildAnnotatedString {
                            withStyle(SpanStyle(color = Sink.muted)) {
                                append(if (second.second) ui.translatedOnDevice else ui.translatedFromLabel)
                                append(": ")
                            }
                            append(if (second.second) AnnotatedString(second.first) else emphasis(second.first))
                        },
                        style = Sink.body,
                    )
                }
            }
            if (backs.isNotEmpty()) {
                val title = fill(safety.fromLabel, mapOf("name" to name))
                val label = fill(ui.seeLabelPhoto, mapOf("name" to name))
                Box(
                    Modifier.size(76.dp, 96.dp).clip(RoundedCornerShape(8.dp)).border(1.dp, Sink.rule, RoundedCornerShape(8.dp))
                        .clickable(role = Role.Button) { card.openPhotos(backs, title) }
                        .semantics { contentDescription = label },
                ) {
                    SavedPhoto(backs.first(), Modifier.matchParentSize(), maxEdge = 300)
                    Text(
                        ui.labelCap,
                        style = Sink.small.copy(color = Sink.accentInk, fontWeight = FontWeight.Bold),
                        modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Sink.ink.copy(alpha = 0.78f)).padding(vertical = 2.dp),
                        textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    )
                }
            }
        }
    }
}

/**
 * At most [show] quote cards (the most relevant first), then "Show all N label lines". [keep] hides
 * lines from the first view (e.g. other languages); they stay under "Show all".
 */
@Composable
fun Quotes(list: List<Citation>, show: Int = 2, keep: ((Citation) -> Boolean)? = null) {
    if (list.isEmpty()) return
    val ui = LOCALES.getValue(LocalCard.current.lang).ui
    val kept = keep?.let { list.filter(it) } ?: list
    val first = (kept.ifEmpty { list }).take(show)
    val rest = list.filter { it !in first }
    var open by remember(list) { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(Sink.s3)) {
        first.forEach { Quote(it) }
        if (rest.isNotEmpty()) {
            Ghost(
                if (open) "−  " + (if (rest.size == 1 && list.size == 2) ui.showOne else fill(ui.showAll, mapOf("n" to list.size)))
                else "+  " + (if (rest.size == 1 && list.size == 2) ui.showOne else fill(ui.showAll, mapOf("n" to list.size))),
                { open = !open },
            )
            if (open) rest.forEach { Quote(it) }
        }
    }
}

@Composable
fun Spacer8() = androidx.compose.foundation.layout.Spacer(Modifier.height(Sink.s2))
