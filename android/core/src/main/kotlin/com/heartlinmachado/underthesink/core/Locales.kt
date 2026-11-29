// Port of packages/sink-core/src/locales.ts (the functions; the hand-written strings are in the
// generated LocalesData.kt) and localize.ts: an answer in the person's language by pure lookup and
// fill-in. No model, no machine translation; printed label lines are never touched.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

val ANSWER_LANGS: List<String> = listOf("en", "es", "nl", "fr", "de", "zh", "ja", "hi")

fun isAnswerLang(x: String): Boolean = x in ANSWER_LANGS

data class Locale(
    val lang: String,
    /** BCP 47 tag for speech recognition and synthesis. */
    val tag: String,
    /** Hand-written and checked safety text; otherwise it falls back to English. */
    val reviewed: Boolean,
    val safety: SafetyStrings?,
    val ui: UiStrings,
) {
    fun toJson(): JsonObject = obj(
        "lang" to str(lang), "tag" to str(tag), "reviewed" to JsonPrimitive(reviewed),
        "safety" to (safety?.toJson() ?: JsonNull), "ui" to ui.toJson(),
    )
}

/** Safety text for a language: its own if reviewed, else English (the same object). */
fun safetyStrings(lang: String): SafetyStrings = LOCALES[lang]?.safety ?: EN_SAFETY

val ENGLISH_SAFETY: SafetyStrings get() = EN_SAFETY

private val HOLE = Js.re("""\{(\w+)\}""", "g")

/** Fill {placeholders}; unknown ones stay as written. Numbers print as JS prints them. */
fun fill(template: String, values: Map<String, Any>): String =
    HOLE.replace(template) { m -> if (values.containsKey(m.groupValues[1])) Js.str(values[m.groupValues[1]]) else m.value }

// ---------------------------------------------------------------------------------------------
// localize.ts

/** A product's name in the answer language: the record's own if it has one, else the original. */
fun nameIn(r: LabelRecord, lang: String): String = r.names?.get(lang)?.let { Js.trim(it) }?.ifEmpty { null } ?: r.name

private val TEMPLATES = setOf("cantConfirm", "labelSaysDontMix", "labelSaysNotWith", "contains")
private val PLAIN: List<String> get() = EN_SAFETY.plain().keys.filter { it !in TEMPLATES }

private val ESC = Js.re("""[.*+?^${'$'}{}()|[\]\\]""", "g")
private val HOLE_ESCAPED = Js.re("""\\\{\w+\\\}""", "g")

/** "I can't confirm what's in {name}." → /^I can't confirm what's in (.+)\.$/ */
private fun pattern(t: String): Regex {
    val esc = ESC.replace(t) { "\\" + it.value }
    return Js.re("^" + HOLE_ESCAPED.replace(esc) { "(.+)" } + "$")
}

private val RE_CANT by lazy { pattern(EN_SAFETY.cantConfirm) }
private val RE_DONT_MIX by lazy { pattern(EN_SAFETY.labelSaysDontMix) }
private val RE_NOT_WITH by lazy { pattern(EN_SAFETY.labelSaysNotWith) }
private val RE_CONTAINS by lazy { pattern(EN_SAFETY.contains) }
private val RE_SEVERAL = Js.re("""^(.+?) \+ (.+?): (.+)$""")
private val KIND_BY_WORD: Map<String, String> by lazy {
    val m = LinkedHashMap<String, String>()
    for ((k, w) in EN_SAFETY.kinds) m[w] = k
    m
}

data class Localized(
    val answer: AskAnswer,
    /** English sentences that had no entry for this language (none expected when reviewed). */
    val untranslated: List<String>,
)

/**
 * `names` maps a product's original name to its name in the answer language (nameIn). Unreviewed
 * languages keep the English safety text (by design, not counted as untranslated).
 */
fun localizeAnswer(a: AskAnswer, lang: String, names: Map<String, String> = emptyMap()): Localized {
    val e = EN_SAFETY
    val l = safetyStrings(lang)
    val untranslated = ArrayList<String>()
    fun name(n: String) = names[n] ?: n
    val exact = HashMap<String, String>()
    val lp = l.plain()
    for (k in PLAIN) exact[e.plain()[k]!!] = lp[k]!!
    for ((id, text) in e.rules) exact[text] = l.rules[id]!!

    fun sentence(s: String): String? {
        exact[s]?.let { return it }
        RE_CANT.find(s)?.let { return fill(l.cantConfirm, mapOf("name" to name(it.groupValues[1]))) }
        RE_DONT_MIX.find(s)?.let { return fill(l.labelSaysDontMix, mapOf("name" to name(it.groupValues[1]))) }
        RE_NOT_WITH.find(s)?.let { m ->
            val what = m.groupValues[2]
            val kind = KIND_BY_WORD[what]
            return fill(l.labelSaysNotWith, mapOf("product" to name(m.groupValues[1]), "what" to (if (kind != null) l.kinds[kind]!! else name(what))))
        }
        RE_CONTAINS.find(s)?.let { m ->
            val list = m.groupValues[1].split(", ").map { w -> KIND_BY_WORD[w]?.let { l.kinds[it]!! } ?: w }
            return fill(l.contains, mapOf("list" to list.joinToString(", ")))
        }
        RE_SEVERAL.find(s)?.let { m ->
            val rest = sentence(m.groupValues[3]) ?: return null
            return "${name(m.groupValues[1])} + ${name(m.groupValues[2])}: $rest"
        }
        return null
    }
    fun tr(s: String): String {
        if (lang == "en") return s
        val out = sentence(s)
        if (out == null) {
            untranslated.add(s)
            return s
        }
        return out
    }
    fun summary(s: String) = s.split(" · ").joinToString(" · ") { part -> if (lang == "en") part else sentence(part) ?: part }
    fun ruleLine(c: Citation): Citation = if (c.field != "rule" || lang == "en") c else c.copy(original = tr(c.original), language = lang)
    fun cites(list: List<Citation>) = list.map(::ruleLine)

    fun section(s: AskSection): AskSection = when (s) {
        is AskSection.Exposure -> s.copy(
            headline = tr(s.headline), notes = s.notes.map(::tr), emergency = s.emergency.map(::tr), citations = cites(s.citations),
        )
        is AskSection.Mix -> s.copy(
            headline = tr(s.headline), reasons = s.reasons.map(::tr),
            pairs = s.pairs.map { it.copy(reasons = it.reasons.map(::tr)) }, citations = cites(s.citations),
        )
        is AskSection.Storage -> s.copy(
            headline = tr(s.headline), notes = s.notes.map(::tr),
            apart = s.apart.map { it.copy(reasons = it.reasons.map(::tr)) }, citations = cites(s.citations),
        )
        is AskSection.Care -> s.copy(
            headline = tr(s.headline), notes = s.notes.map(::tr),
            dangerousPairs = s.dangerousPairs.map {
                it.copy(names = listOf(name(it.names[0]), name(it.names[1])), reasons = it.reasons.map(::tr), quote = ruleLine(it.quote))
            },
            signalProducts = s.signalProducts.map { it.copy(name = name(it.name)) },
            citations = cites(s.citations),
        )
        is AskSection.Info -> s.copy(
            headline = tr(s.headline), notes = s.notes.map(::tr),
            products = s.products.map { it.copy(name = name(it.name), summary = summary(it.summary)) },
            citations = cites(s.citations),
        )
        is AskSection.Choose -> s.copy(headline = tr(s.headline))
    }

    // Same evaluation order as the TS object literal: sections, then source.
    val sections = a.sections.map(::section)
    val answer = a.copy(lang = lang, sections = sections, source = tr(a.source))
    return Localized(answer, if (safetyStrings(lang) === EN_SAFETY && lang != "en") emptyList() else untranslated)
}
