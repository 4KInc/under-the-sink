// Port of the web app's pure helpers: apps/web/src/shelf/displayName.ts, suggest.ts,
// duplicate.ts, store.ts (withNames), lang/choose.ts and lang/translate.ts (the browser detector and
// Translator wrappers are not ported; the app supplies its own translate function).
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import com.heartlinmachado.underthesink.core.JsonUtil.strs
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.coroutines.cancellation.CancellationException

// ---------------------------------------------------------------------------------------------
// displayName.ts: the name on a shelf card (whole words, never without a chemical word).

/** About 13 characters fit on a card line at the app's 19 px bold type. */
const val LINE_CHARS = 13

private val MORE_CHEMICALS = Js.re(
    """^(lye|loog|hydroxides?|hydroxyde|hidr[óo]xido|hydroxid|ammonium|ammoniak[\p{L}\p{N}_]*|amonio|solvents?|solvant|oplosmiddel[\p{L}\p{N}_]*|disolvente|l[öo]sungsmittel|enzymes?|enzym[\p{L}\p{N}_]*|enzima[\p{L}\p{N}_]*|quats?|caustic|bijtend[\p{L}\p{N}_]*|soude|sosa|natron[\p{L}\p{N}_]*|citric|citroenzuur|zitronens[äa]ure|[áa]cido|chlor[\p{L}\p{N}_]*|cloro)$""",
    "iu",
)
private val WS_RUN = Js.re("\\s+")
private fun cardWords(t: String) = Js.split(t, WS_RUN).filter { it.isNotEmpty() }
private val NOT_WORDISH = Js.re("[^\\p{L}\\p{N}-]", "gu")

/** Does this word name an active ingredient or hazard? Uses the safety core's own vocabulary. */
fun isChemicalWord(w: String): Boolean {
    @Suppress("NAME_SHADOWING") val w = nfc(w)
    val bare = Js.replaceAll(w, NOT_WORDISH, "")
    return bare.isNotEmpty() &&
        (
            namedKinds(bare).isNotEmpty() ||
                bare.split("-").any { namedKinds(it).isNotEmpty() || MORE_CHEMICALS.containsMatchIn(it) } ||
                MORE_CHEMICALS.containsMatchIn(bare)
            )
}

/** Greedy word wrap: does `text` fit in `lines` lines of `width` characters? */
fun fits(text: String, lines: Int = 2, width: Int = LINE_CHARS): Boolean {
    var used = 1
    var line = 0
    for (w in cardWords(text)) {
        if (w.length > width) return false
        if (line == 0) {
            line = w.length
        } else if (line + 1 + w.length <= width) {
            line += 1 + w.length
        } else {
            used++
            line = w.length
        }
    }
    return used <= lines
}

private val CONNECTIVE = Js.re("^(and|with|met|en|avec|et|mit|und|con|y)$", "i")

private fun trimName(text: String, lines: Int): String? {
    val w = cardWords(text).toMutableList()
    while (!fits(w.joinToString(" "), lines)) {
        var i = w.size - 1
        while (i > 0 && isChemicalWord(w[i])) i--
        if (i <= 0) return null
        w.removeAt(i)
    }
    while (w.size > 1 && CONNECTIVE.containsMatchIn(w[w.size - 1])) w.removeAt(w.size - 1)
    return w.joinToString(" ")
}

private val TAIL = Js.re("""\s+(and|with|met|en|avec|et|mit|und|con|y)\s.*$""", "i")

fun displayName(name: String): String {
    val full = cardWords(name).joinToString(" ")
    if (fits(full)) return full
    val chemicals = cardWords(full).filter(::isChemicalWord)
    fun keepsAll(t: String) = chemicals.all { it in cardWords(t) }
    val noTail = Js.replaceFirst(full, TAIL, "")
    if (fits(noTail) && keepsAll(noTail)) return noTail
    val trimmed = trimName(noTail, 2)
    if (!trimmed.isNullOrEmpty() && keepsAll(trimmed) && (full == trimmed || full.startsWith("$trimmed "))) return trimmed
    if (fits(full, 3)) return full
    return trimName(full, 3) ?: full
}

// ---------------------------------------------------------------------------------------------
// suggest.ts: 3–4 natural questions for the Ask screen.

private val SHORT_TAIL = Js.re("""\s+(and|with)\s.*$""", "i")

private fun shortIn(r: LabelRecord, lang: String): String {
    val own = nameIn(r, lang)
    return if (own == r.name) Js.replaceFirst(r.name, SHORT_TAIL, "") else own
}

private val SUGGEST_RANK = mapOf("dont_use_together" to 0, "label_says_dont" to 1, "cant_confirm" to 2, "no_printed_danger" to 3)

private fun rank(a: LabelRecord, b: LabelRecord): Int {
    val v = checkMix(listOf(a, b)).verdict
    return if (v == "which_products") 9 else SUGGEST_RANK[v]!!
}

private fun worstPair(list: List<LabelRecord>): Pair<LabelRecord, LabelRecord>? {
    var best: Pair<LabelRecord, LabelRecord>? = null
    var bestRank = 99
    for (i in list.indices) for (j in i + 1 until list.size) {
        val r = rank(list[i], list[j])
        if (r < bestRank) {
            best = list[i] to list[j]
            bestRank = r
        }
    }
    return best
}

private fun partner(one: LabelRecord, shelf: List<LabelRecord>): LabelRecord? {
    var best: LabelRecord? = null
    var bestRank = 99
    for (other in shelf) {
        if (other.id == one.id) continue
        val r = rank(one, other)
        if (r < bestRank) {
            best = other
            bestRank = r
        }
    }
    return best
}

fun suggestions(shelf: List<LabelRecord>, selected: List<LabelRecord> = emptyList(), lang: String = "en"): List<String> {
    val ui = (LOCALES[lang] ?: LOCALES["en"]!!).ui
    val out = ArrayList<String>()
    var pair: Pair<LabelRecord, LabelRecord>? = null
    if (selected.size >= 2) {
        pair = worstPair(selected)
    } else if (selected.size == 1) {
        val other = partner(selected[0], shelf)
        if (other != null) pair = selected[0] to other
    } else {
        val p = worstPair(shelf)
        if (p != null && rank(p.first, p.second) == 0) pair = p
    }
    if (pair != null) out.add(fill(ui.pairQuestion, mapOf("a" to shortIn(pair.first, lang), "b" to shortIn(pair.second, lang))))
    val about = selected.firstOrNull() ?: shelf.firstOrNull()
    if (about != null) out.add(fill(ui.skinQuestion, mapOf("a" to shortIn(about, lang))))
    if (shelf.size >= 2) out.add(ui.careQuestion)
    if (shelf.size >= 2) out.add(ui.storeQuestion)
    return out.take(4)
}

// ---------------------------------------------------------------------------------------------
// duplicate.ts: is a newly read product already on the shelf? Two reads of the same bottle word
// the name differently and may add or drop a class; two bottles can share a name. A front that
// clearly looks different → not the same; same name + a class in common → the same; same look + a
// name word + a class in common → the same.

private val NOT_ALNUM = Js.re("[^\\p{L}\\p{N}]+", "gu")
private fun normName(s: String) = Js.trim(Js.replaceAll(Js.lower(nfc(s)), NOT_ALNUM, " "))

private val DUP_STOP =
    "with and the for of a an met en de het van voor con y el la los las del avec et le les des mit und der die das".split(" ").toSet()

private fun nameWords(s: String): Set<String> =
    Js.split(Js.lower(nfc(s)).replace("-", ""), NOT_ALNUM).filter { it.isNotEmpty() && it !in DUP_STOP }.toSet()

private fun looksDifferent(a: Appearance, b: Appearance): Boolean {
    if (a.container != b.container) return true
    val sa = a.sizeMl ?: 0.0
    val sb = b.sizeMl ?: 0.0
    if (sa != 0.0 && sb != 0.0 && sa != sb) return true
    val fa = a.colors.firstOrNull()
    val fb = b.colors.firstOrNull()
    if (!fa.isNullOrEmpty() && !fb.isNullOrEmpty() && fa !in b.colors && fb !in a.colors) return true
    val wa = nameWords(a.scent)
    val wb = nameWords(b.scent)
    return wa.isNotEmpty() && wb.isNotEmpty() && wa.none { it in wb }
}

private fun looksSame(a: Appearance, b: Appearance): Boolean {
    val shared = a.colors.count { it in b.colors }
    return a.container == b.container && a.sizeMl == b.sizeMl &&
        shared >= minOf(2, a.colors.size, b.colors.size) && shared > 0
}

fun sameProduct(a: LabelRecord, b: LabelRecord): Boolean {
    val la = a.appearance
    val lb = b.appearance
    if (la != null && lb != null && looksDifferent(la, lb)) return false
    val cb = b.hazardClasses.value.toSet()
    val sharedClass = a.hazardClasses.value.any { it in cb }
    val sameClasses = a.hazardClasses.value.toSet().size == cb.size && a.hazardClasses.value.all { it in cb }
    if (normName(a.name) == normName(b.name) && (sharedClass || sameClasses)) return true
    return la != null && lb != null && looksSame(la, lb) && nameWords(a.name).any { it in nameWords(b.name) } && sharedClass
}

/** The first shelf record that is the same product (web: over ShelfItems; here over records). */
fun duplicateOf(r: LabelRecord, shelf: List<LabelRecord>): LabelRecord? = shelf.firstOrNull { sameProduct(it, r) }

// ---------------------------------------------------------------------------------------------
// store.ts: names a sample shelf carries next to its raw record.

private val TWO_LETTERS = Js.re("^[a-z]{2}$")

/** The record with its names in other languages: 2-letter keys, non-blank values; else unchanged. */
fun withNames(r: LabelRecord, names: Map<String, String>?): LabelRecord {
    if (names == null) return r
    val ok = names.entries.filter { TWO_LETTERS.containsMatchIn(it.key) && Js.trim(it.value).isNotEmpty() }
    return if (ok.isNotEmpty()) r.copy(names = LinkedHashMap<String, String>().apply { ok.forEach { put(it.key, it.value) } }) else r
}

/** The same from JSON (any value; non-objects and non-string values are ignored, as on the web). */
fun withNames(r: LabelRecord, names: JsonElement?): LabelRecord {
    val o = when (names) {
        is JsonObject -> names
        is kotlinx.serialization.json.JsonArray -> JsonObject(names.mapIndexed { i, v -> i.toString() to v }.toMap())
        else -> return r
    }
    val m = LinkedHashMap<String, String>()
    for ((k, v) in o) if (JsonUtil.isString(v)) m[k] = (v as JsonPrimitive).content
    return withNames(r, m)
}

// ---------------------------------------------------------------------------------------------
// choose.ts: which language to answer in.

/** A second opinion from an on-device language detector. */
data class SecondOpinion(
    /** BCP 47 ("es", "pt-BR"). */
    val lang: String,
    val confidence: Double,
)

data class LanguageChoice(
    val lang: String,
    /** Sure enough to switch the language chip after a spoken question. */
    val sure: Boolean,
    /** "plain" | "detector" | "current" */
    val by: String,
) {
    fun toJson(): JsonObject = obj("lang" to str(lang), "sure" to JsonPrimitive(sure), "by" to str(by))
}

const val DETECTOR_MIN = 0.8
const val DETECTOR_SURE = 0.9

private val DASH = Js.re("[-_]")
private fun base(tag: String) = Js.split(Js.lower(tag), DASH)[0]

fun chooseLanguage(text: String, current: String, second: SecondOpinion? = null): LanguageChoice {
    val g = guessLanguage(text)
    val plain = if (isAnswerLang(g.language)) g.language else null
    if (plain != null && g.score >= 2 && g.margin >= 1) return LanguageChoice(plain, true, "plain")
    val det = if (second != null && second.confidence >= DETECTOR_MIN) base(second.lang) else null
    if (!det.isNullOrEmpty() && isAnswerLang(det)) return LanguageChoice(det, (second?.confidence ?: 0.0) >= DETECTOR_SURE, "detector")
    return LanguageChoice(current, false, "current")
}

/** The device's language if the app has it, else English. */
fun startLanguage(tags: List<String>): String {
    for (t in tags) {
        val b = base(t)
        if (isAnswerLang(b)) return b
    }
    return "en"
}

// ---------------------------------------------------------------------------------------------
// translate.ts: printed label lines translated on the device, numbers and names protected.

private val PROTECT = Js.re(
    listOf(
        """\+?\d[\d\s().,/-]*\d(?:\s?(?:%|ml|mL|cl|l|L|g|kg|mg|cm|mm|°C|°F|min|minutes?|minuten|minutos|Minuten|uur|horas?|hours?|h|fl\.?\s?oz|oz)(?![\p{L}]))?""",
        """\d(?:\s?(?:%|ml|l|g|°C|min|h)(?![\p{L}]))?""",
        """(?<![\p{L}])(?:EUH|H|P)\d{3}(?:\s?\+\s?(?:H|P)\d{3})*""",
        """(?<![\p{L}])(?:sodium|natrium|potassium|kalium|calcium)?\s?(?:hypochlori\p{L}*|hydroxi\p{L}*|hydroxyde|hidr[óo]xido|carbonat\p{L}*|percarbonat\p{L}*)""",
        """(?<![\p{L}])(?:hypochlorite de sodium|hipoclorito de sodio|natriumhypochloriet|natriumhypochlorit)""",
        """(?<![\p{L}])(?:hydrochloric|citric|lactic|sulfamic|sulphamic|phosphoric|formic|acetic|glycolic|oxalic)\s+acid""",
        """(?<![\p{L}])\p{L}*(?:zuur|säure)(?![\p{L}])""",
        """(?<![\p{L}])(?:ammonia\p{L}*|ammonium\s?\p{L}*|amon[ií]aco|ammoniak|hydrogen peroxide|waterstofperoxide|wasserstoffperoxid|ethanol|isopropanol|chlor\p{L}*)""",
    ).joinToString("|"),
    "giu",
)

private fun mark(i: Int) = "⟦$i⟧"
private val LEAD_WS = Js.re("^\\s*")
private val MARKS = Js.re("⟦\\d+⟧", "g")
private val DIGIT = Js.re("\\d")

data class Protected(val masked: String, val kept: List<String>) {
    fun toJson(): JsonObject = obj("masked" to str(masked), "kept" to strs(kept))
}

/** Numbers with units, phone numbers, H/P/EUH codes and chemical names → placeholders. */
fun protect(text: String): Protected {
    val kept = ArrayList<String>()
    val masked = PROTECT.replace(text) { m ->
        val lead = LEAD_WS.find(m.value)?.value ?: ""
        kept.add(m.value.substring(lead.length))
        lead + mark(kept.size - 1)
    }
    return Protected(masked, kept)
}

/** Put the kept pieces back; null if the translator lost, doubled or invented any of them. */
fun restore(translated: String, kept: List<String>): String? {
    var out = translated
    for (i in kept.indices) if (out.split(mark(i)).size - 1 != 1) return null
    if (DIGIT.containsMatchIn(Js.replaceAll(out, MARKS, ""))) return null
    for (i in kept.indices) out = Js.replaceFirst(out, mark(i), jsReplacement(out, mark(i), kept[i]))
    return if (MARKS.containsMatchIn(out)) null else out
}

/** JS `String.replace(string, replacement)`: `$$`, `$&`, `` $` `` and `$'` in the replacement. */
private fun jsReplacement(s: String, find: String, rep: String): String {
    if ('$' !in rep) return rep
    val at = s.indexOf(find)
    val sb = StringBuilder()
    var i = 0
    while (i < rep.length) {
        val c = rep[i]
        if (c == '$' && i + 1 < rep.length) {
            when (rep[i + 1]) {
                '$' -> { sb.append('$'); i += 2; continue }
                '&' -> { sb.append(find); i += 2; continue }
                '`' -> { sb.append(s.substring(0, at)); i += 2; continue }
                '\'' -> { sb.append(s.substring(at + find.length)); i += 2; continue }
            }
        }
        sb.append(c)
        i++
    }
    return sb.toString()
}

/**
 * Translate words only; null when the translation can't be trusted to keep the numbers. A
 * `translate` that throws or returns null counts as no translation.
 */
suspend fun translateLine(
    text: String,
    from: String,
    to: String,
    translate: suspend (String, String, String) -> String?,
): String? {
    val p = protect(text)
    return try {
        val out = Js.trim(translate(p.masked, from, to) ?: return null)
        if (out.isEmpty()) null else restore(out, p.kept)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        null
    }
}
