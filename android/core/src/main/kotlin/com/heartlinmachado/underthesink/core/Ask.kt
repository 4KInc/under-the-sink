// Port of packages/sink-core/src/ask.ts. The on-device model only *understands* the question (no
// free text); every word of the answer comes from the safety core and the quoted labels.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.arr
import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import com.heartlinmachado.underthesink.core.JsonUtil.strs
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject

val INTENTS: List<String> = listOf("mixing", "first_aid", "storage", "general_care", "other")
val EXPOSURES: List<String> = listOf("eyes", "skin", "swallowed", "inhaled", "unknown")

/** Chemicals a question can name that may not be on the shelf (the dangerous-pair kinds). */
val CHEMICALS: List<String> = listOf("hypochlorite", "acid", "ammonia", "alcohol", "hydrogen_peroxide", "drain_cleaner")

/** What the answer was built from. `language` is detected by plain code, never by the model. */
data class Understanding(
    val intent: String,
    val products: List<String>,
    val chemicals: List<String>,
    val exposure: String,
    val language: String,
) {
    fun toJson(): JsonObject = obj(
        "intent" to str(intent), "products" to strs(products), "chemicals" to strs(chemicals),
        "exposure" to str(exposure), "language" to str(language),
    )

    companion object {
        fun fromJson(e: JsonElement): Understanding {
            val o = e.jsonObject
            return Understanding(o.s("intent"), o["products"]!!.jsonArray.strings(), o["chemicals"]!!.jsonArray.strings(), o.s("exposure"), o.s("language"))
        }
    }
}

/** What the model returns: no language, no free text. */
data class ModelUnderstanding(
    val intent: String,
    val products: List<String>,
    val chemicals: List<String>,
    val exposure: String,
) {
    fun toJson(): JsonObject = obj(
        "intent" to str(intent), "products" to strs(products), "chemicals" to strs(chemicals), "exposure" to str(exposure),
    )

    companion object {
        fun fromJson(e: JsonElement): ModelUnderstanding {
            val o = e.jsonObject
            return ModelUnderstanding(o.s("intent"), o["products"]!!.jsonArray.strings(), o["chemicals"]!!.jsonArray.strings(), o.s("exposure"))
        }
    }
}

val ASK_SYSTEM: String = """You read one question about the cleaning products on someone's shelf and return JSON that describes it. You never answer the question; the app answers from the labels.
Fields:
- intent: "mixing" (using two or more things together or one after another), "first_aid" (someone touched, swallowed, breathed or splashed a product, or feels unwell), "storage" (where or next to what to keep products), "general_care" (what to be careful with, what is dangerous or strongest), "other".
- products: ids from the shelf list that the question means. Match by meaning in any language ("bleek" is bleach, "WC" is toilet, "the spray for windows" is the glass cleaner). For a general question pick the products that fit. [] if none.
- chemicals: things named in the question that are one of these, whether or not they are on the shelf: hypochlorite (bleach, chlorine), acid (vinegar, descaler, lemon juice, citric acid), ammonia, alcohol (rubbing alcohol, spirits), hydrogen_peroxide, drain_cleaner. [] if none.
- exposure: for first_aid, how: "eyes", "skin", "swallowed", "inhaled"; otherwise "unknown".
Return only the JSON object."""

/** The JSON schema for one shelf: product ids are limited to that shelf. */
fun askSchema(shelf: List<LabelRecord>): JsonObject = obj(
    "type" to str("object"),
    "properties" to obj(
        "intent" to obj("type" to str("string"), "enum" to strs(INTENTS)),
        "products" to obj("type" to str("array"), "items" to obj("type" to str("string"), "enum" to strs(shelf.map { it.id }))),
        "chemicals" to obj("type" to str("array"), "items" to obj("type" to str("string"), "enum" to strs(CHEMICALS))),
        "exposure" to obj("type" to str("string"), "enum" to strs(EXPOSURES)),
    ),
    "required" to strs(listOf("intent", "products", "chemicals", "exposure")),
)

/** The shelf as text: id, generic name, what it is, plain hazard words, looks. Never the photos. */
fun askPrompt(question: String, shelf: List<LabelRecord>): String {
    val lines = shelf.map { r ->
        val kinds = kindsOf(r).filter { it != "unknown" }.map { KIND_WORDS[it]!! }
        val what = if (kinds.isNotEmpty()) " (contains: ${kinds.joinToString(", ")})" else ""
        val a = r.appearance
        val looks = if (a != null) {
            "; looks: " + (a.colors + Js.replaceFirst(a.container, "_", " ") + a.scent).filter { it.isNotEmpty() }.joinToString(", ")
        } else {
            ""
        }
        "- ${r.id}: ${r.name}, ${r.productType.value.ifEmpty { "unknown type" }}$what$looks"
    }
    return "Shelf:\n${lines.joinToString("\n")}\n\nQuestion: $question"
}

sealed class ParseResult {
    abstract fun toJson(): JsonObject

    data class Ok(val value: ModelUnderstanding) : ParseResult() {
        override fun toJson() = obj("ok" to JsonPrimitive(true), "value" to value.toJson())
    }

    data class Problem(val problem: String) : ParseResult() {
        override fun toJson() = obj("ok" to JsonPrimitive(false), "problem" to str(problem))
    }
}

private fun isOneOf(list: List<String>, x: JsonElement?): Boolean = JsonUtil.stringOrNull(x)?.let { it in list } ?: false

/** Validate the model's JSON strictly (unknown ids dropped; none on the shelf → "unresolved"). */
fun parseUnderstanding(raw: JsonElement?, shelf: List<LabelRecord>): ParseResult {
    if (raw !is JsonObject) return ParseResult.Problem("not an object")
    val intent = raw["intent"]
    val exposure = raw["exposure"]
    val products = raw["products"]
    val chemicals = raw["chemicals"]
    if (!isOneOf(INTENTS, intent)) return ParseResult.Problem("bad intent")
    if (!isOneOf(EXPOSURES, exposure)) return ParseResult.Problem("bad exposure")
    if (products !is JsonArray || !products.all { JsonUtil.isString(it) }) return ParseResult.Problem("bad products")
    if (chemicals !is JsonArray || !chemicals.all { isOneOf(CHEMICALS, it) }) return ParseResult.Problem("bad chemicals")
    val ids = shelf.map { it.id }.toSet()
    val known = LinkedHashSet(products.strings().filter { it in ids }).toList()
    if (products.isNotEmpty() && known.isEmpty()) return ParseResult.Problem("unresolved")
    return ParseResult.Ok(
        ModelUnderstanding(
            intent = JsonUtil.stringOrNull(intent)!!,
            products = known,
            chemicals = LinkedHashSet(chemicals.strings()).toList(),
            exposure = JsonUtil.stringOrNull(exposure)!!,
        ),
    )
}

private val GENERAL_CARE = Js.re(
    """(?<![\p{L}\p{N}])(careful|danger[\p{L}\p{N}_]*|hazard[\p{L}\p{N}_]*|risk[\p{L}\p{N}_]*|watch out|strongest|harshest|toxic|poisonous|opletten|letten|gevaarlijk[\p{L}\p{N}_]*|voorzichtig|sterkste|giftig|cuidado|peligros[\p{L}\p{N}_]*|t[óo]xic[\p{L}\p{N}_]*|attention|dangereu[\p{L}\p{N}_]*|vorsicht[\p{L}\p{N}_]*|gef[äa]hrlich[\p{L}\p{N}_]*|giftig[\p{L}\p{N}_]*)(?![\p{L}\p{N}])|小心|危险|注意|気をつけ|危険|सावधान|खतरनाक""",
    "iu",
)

/** The plain-code understanding (the fallback, and the safety net under the model's). */
fun keywordUnderstanding(question: String, shelf: List<LabelRecord>): Understanding {
    @Suppress("NAME_SHADOWING") val question = nfc(question)
    val kinds = classifyQuestion(question)
    val resolved = resolveProducts(question, shelf)
    val intent = when {
        "exposure" in kinds -> "first_aid"
        "storage" in kinds -> "storage"
        GENERAL_CARE.containsMatchIn(question) -> "general_care"
        "mix" in kinds -> "mixing"
        else -> "other"
    }
    val chemicals = resolved.virtual.map { it.id.substring("virtual:".length) }.filter { it in CHEMICALS }
    return Understanding(
        intent = intent,
        products = resolved.shelf.map { it.id },
        chemicals = chemicals,
        exposure = routesIn(question).firstOrNull() ?: "unknown",
        language = detectLanguage(question),
    )
}

/** One answer: sections most urgent first, with who understood the question and the source label. */
data class AskAnswer(
    val question: String,
    val understanding: Understanding,
    /** "model" | "keywords" */
    val understoodBy: String,
    /** Shelf ids used; virtual ids ("virtual:acid") for chemicals not on the shelf. */
    val productIds: List<String>,
    val sections: List<AskSection>,
    /** "Instant · offline-ready" or "Answered online" (localized by localizeAnswer). */
    val source: String,
    /** The language of the answer's words (set by localizeAnswer; English when null). */
    val lang: String? = null,
) {
    fun toJson(): JsonObject = obj(
        "question" to str(question),
        "understanding" to understanding.toJson(),
        "understoodBy" to str(understoodBy),
        "productIds" to strs(productIds),
        "sections" to arr(sections.map { it.toJson() }),
        "source" to str(source),
        "lang" to lang?.let { str(it) },
    )

    companion object {
        fun fromJson(e: JsonElement): AskAnswer {
            val o = e.jsonObject
            return AskAnswer(
                question = o.s("question"),
                understanding = Understanding.fromJson(o["understanding"]!!),
                understoodBy = o.s("understoodBy"),
                productIds = o["productIds"]!!.jsonArray.strings(),
                sections = o["sections"]!!.jsonArray.map { AskSection.fromJson(it) },
                source = o.s("source"),
                lang = JsonUtil.stringOrNull(o["lang"]),
            )
        }
    }
}

private fun infoAnswer(products: List<LabelRecord>): InfoAnswer {
    val real = products.filter { !isVirtual(it) }
    val citations = ArrayList<Citation>()
    for (p in real) {
        p.mixingWarnings.value.firstOrNull()?.let { citations.add(cite(p, "mixingWarnings", it)) }
        p.storage.value.firstOrNull()?.let { citations.add(cite(p, "storage", it)) }
    }
    if (citations.isEmpty()) citations.add(ruleCitation(WORDS.infoNote))
    return AskSection.Info(
        headline = if (real.isNotEmpty()) WORDS.infoHeadline else WORDS.whichProducts,
        notes = listOf(WORDS.infoNote),
        products = real.map { p ->
            val kinds = kindsOf(p).filter { it != "unknown" }.map { KIND_WORDS[it]!! }
            val summary = if (isUncertain(p)) {
                WORDS.cantConfirm(p.name)
            } else {
                listOf(p.signalWord.printed, if (kinds.isNotEmpty()) "contains ${kinds.joinToString(", ")}" else null)
                    .filter { !it.isNullOrEmpty() }
                    .joinToString(" · ")
            }
            AskSection.InfoProduct(p.id, p.name, summary)
        },
        citations = citations,
    )
}

private val STRONG_SIGNALS = SIGNAL_WORDS.filter { it != "CAUTION" }

/** "What should I be careful with?": dangerous pairs and DANGER/WARNING labels, quoted. */
fun careAnswer(products: List<LabelRecord>): CareAnswer {
    val real = products.filter { !isVirtual(it) }
    val citations = ArrayList<Citation>()
    val dangerousPairs = ArrayList<AskSection.DangerousPair>()
    for (i in real.indices) for (j in i + 1 until real.size) {
        val a = real[i]
        val b = real[j]
        val m = checkMix(listOf(a, b))
        if (m.verdict != "dont_use_together") continue
        val printed = m.citations.firstOrNull { it.field == "mixingWarnings" || it.field == "hStatements" }
        val quote = printed ?: m.citations.firstOrNull { it.field != "rule" } ?: m.citations.firstOrNull()
        val q = quote ?: ruleCitation(m.reasons.firstOrNull() ?: WORDS.dontUseTogether)
        dangerousPairs.add(AskSection.DangerousPair(a.id, b.id, listOf(a.name, b.name), m.reasons, q))
        citations.add(q)
    }
    val signalProducts = ArrayList<AskSection.SignalProduct>()
    for (p in real) {
        val v = p.signalWord.value
        if (v.isNullOrEmpty() || v !in STRONG_SIGNALS) continue
        val h = p.hStatements.value.firstOrNull()
        val mw = p.mixingWarnings.value.firstOrNull()
        val quote = if (h != null) cite(p, "hStatements", h.line).copy(code = h.code) else if (mw != null) cite(p, "mixingWarnings", mw) else null
        signalProducts.add(AskSection.SignalProduct(p.id, p.name, v, p.signalWord.printed ?: v, quote))
        if (quote != null) citations.add(quote)
    }
    val notes = ArrayList<String>()
    if (dangerousPairs.isEmpty() && signalProducts.isEmpty()) notes.add(WORDS.careNothingPrinted)
    for (p in real) if (isUncertain(p)) notes.add(WORDS.cantConfirm(p.name))
    val uniq = dedupe(citations)
    return AskSection.Care(
        WORDS.careHeadline, dangerousPairs, signalProducts, notes,
        if (uniq.isNotEmpty()) uniq else listOf(ruleCitation(WORDS.careNothingPrinted)),
    )
}

/** Real questions name one or two chemicals; more than this from the model is ignored. */
const val MAX_MODEL_CHEMICALS = 2

private val COMMON = setOf(
    "not", "with", "mix", "use", "used", "other", "any", "products", "product", "and", "the", "may", "can", "this",
    "into", "from", "for", "you", "your", "are", "together", "never", "avoid",
)
private val NOT_ALNUM_RUN = Js.re("[^\\p{L}\\p{N}]+", "u")
private val SUFFIX = Js.re("(es|s|d)$")

private fun contentWords(t: String): Set<String> = LinkedHashSet(
    Js.split(Js.lower(t), NOT_ALNUM_RUN).filter { it.length > 2 && it !in COMMON }.map { Js.replaceFirst(it, SUFFIX, "") },
)

/** One line per meaning (same product, field and English), preferring the question's language. */
fun preferLanguage(list: List<Citation>, lang: String, shelf: List<LabelRecord>): List<Citation> {
    val own = HashMap<String, String>()
    for (r in shelf) own[r.id] = r.language
    fun norm(t: String) = contentWords(t).joinToString(" ")
    fun same(a: Citation, b: Citation): Boolean {
        if (a.productId != b.productId || a.field != b.field) return false
        if (a.language == b.language) return norm(a.original) == norm(b.original)
        val x = contentWords(a.english)
        val y = contentWords(b.english)
        val shared = x.count { it in y }
        return shared.toDouble() / Math.max(1, (x + y).size) >= 0.6
    }
    fun rank(c: Citation) =
        if (c.language.startsWith(lang)) 0 else if (!c.productId.isNullOrEmpty() && c.language == own[c.productId]) 1 else 2
    val groups = ArrayList<Citation>()
    for (c in list) {
        val i = groups.indexOfFirst { same(it, c) }
        if (i < 0) groups.add(c) else if (rank(c) < rank(groups[i])) groups[i] = c
    }
    return groups
}

private fun localize(s: AskSection, lang: String, shelf: List<LabelRecord>): AskSection {
    fun pick(l: List<Citation>) = preferLanguage(l, lang, shelf)
    return when (s) {
        is AskSection.Exposure -> s.copy(firstAid = pick(s.firstAid), citations = pick(s.citations))
        is AskSection.Care -> s.copy(
            citations = pick(s.citations),
            dangerousPairs = s.dangerousPairs.map { it.copy(quote = pick(listOf(it.quote))[0]) },
        )
        is AskSection.Choose -> s
        is AskSection.Mix -> s.copy(citations = pick(s.citations))
        is AskSection.Storage -> s.copy(citations = pick(s.citations))
        is AskSection.Info -> s.copy(citations = pick(s.citations))
    }
}

private fun routeOf(e: String): List<String> = if (e == "unknown") emptyList() else listOf(e)

private fun List<LabelRecord>.hasSame(r: LabelRecord) = any { it === r }

/**
 * Build the answer from an understanding (the model's, or null → keywords). `source` is the SDK's
 * inferenceSource ("in_cloud" → "Answered online"; anything else → on device).
 */
fun composeAnswer(
    question: String,
    shelf: List<LabelRecord>,
    model: ModelUnderstanding?,
    source: String? = "on_device",
    /** Shelf ids the person selected before asking. They settle a name the words can't. */
    selected: List<String> = emptyList(),
): AskAnswer {
    @Suppress("NAME_SHADOWING") val question = nfc(question)
    // Defence in depth (port of ask.ts): the model's output is checked here too, not only by
    // callers; anything outside the schema → plain code alone.
    @Suppress("NAME_SHADOWING") val model = model?.let { (parseUnderstanding(it.toJson(), shelf) as? ParseResult.Ok)?.value }
    val words = keywordUnderstanding(question, shelf)
    val m: Understanding? = model?.let { mo ->
        Understanding(
            intent = if (isStorageQuestion(question)) {
                "storage"
            } else if (words.intent == "other" && words.products.isNotEmpty() && (mo.intent == "general_care" || mo.intent == "storage")) {
                "other"
            } else {
                mo.intent
            },
            products = mo.products,
            chemicals = mo.chemicals,
            exposure = mo.exposure,
            language = words.language,
        )
    }
    val u = m ?: words
    val byId = HashMap<String, LabelRecord>()
    for (r in shelf) byId[r.id] = r
    fun recs(ids: List<String>) = ids.mapNotNull { byId[it] }
    // Products the person selected settle a name the words can't tell apart ("the hand soap" with
    // two on the shelf): the group's other candidates drop out. A selection never adds a product, and
    // a group with nothing selected is left as it is (every candidate checked).
    val sel = selected.toSet()
    val allTies = resolveProducts(question, shelf).ambiguous
    val notMeant = allTies.filter { g -> g.any { it.id in sel } }.flatten().map { it.id }.filter { it !in sel }.toSet()
    fun meant(rs: List<LabelRecord>) = rs.filter { it.id !in notMeant }
    val named = meant(recs(words.products))
    val modelPicked = meant(recs(m?.products ?: emptyList()))

    fun withVirtual(real: List<LabelRecord>, chems: List<String>): List<LabelRecord> {
        val have = real.flatMap { kindsOf(it) }.toSet()
        val v = LinkedHashSet(chems).filter { it !in have }.map { virtualProduct(it, KIND_WORDS[it] ?: it) }
        return real + v
    }
    val union = uniqById(modelPicked + named)
    val ties = allTies.map { meant(it) }.filter { it.size > 1 }
    val refs = named.size - ties.sumOf { it.size - 1 } + words.chemicals.size
    val mixBase = if (refs >= 2) named else union
    val modelChems = if (mixBase.size < 2 && (m?.chemicals?.size ?: 0) <= MAX_MODEL_CHEMICALS) m?.chemicals ?: emptyList() else emptyList()
    val mixProducts = withVirtual(mixBase, modelChems + words.chemicals)
    val region = union.firstOrNull()?.region ?: shelf.firstOrNull()?.region ?: "other"

    val sections = ArrayList<AskSection>()
    var used: List<LabelRecord> = emptyList()

    if (u.intent == "first_aid" || words.intent == "first_aid") {
        val both = modelPicked.filter { named.hasSame(it) }
        val who = if (both.isNotEmpty()) both else named
        val exposure = if (u.exposure != "unknown") u.exposure else words.exposure
        if (who.isEmpty()) {
            sections.add(exposureAnswer(null, question, region = region, routes = routeOf(exposure)))
            val order = modelPicked + shelf.filter { !modelPicked.hasSame(it) }
            sections.add(AskSection.Choose(WORDS.whichProductWasIt, order.map { AskSection.Choice(it.id, it.name) }))
        }
        for (p in who) sections.add(exposureAnswer(p, question, routes = routeOf(exposure)))
        used = who
    }

    val modelMix = u.intent == "mixing" && (words.intent != "other" || mixProducts.size >= 2)
    if (modelMix || (words.intent == "mixing" && mixProducts.size >= 2)) {
        sections.add(checkMix(mixProducts))
        used = mixProducts
    }

    if (u.intent == "storage") {
        val scope = if (named.size >= 2) union else shelf
        sections.add(storageAnswer(scope))
        used = scope.toList()
    }

    if (u.intent == "general_care") {
        val scope = if (named.size >= 2) union else shelf
        sections.add(careAnswer(scope))
        used = scope.toList()
    }

    val plainQuestion = words.intent == "other" && u.intent != "mixing" && u.intent != "first_aid"
    if (plainQuestion && ties.isNotEmpty()) {
        sections.clear()
        val group = ties.flatten()
        sections.add(AskSection.Choose(WORDS.whichOne, group.map { AskSection.Choice(it.id, it.name) }))
        used = group
    }

    if (sections.isEmpty()) {
        val about = if (plainQuestion && named.isNotEmpty()) named else union
        sections.add(infoAnswer(about))
        val care = if (about.size >= 2) careAnswer(about) else null
        if (care != null && care.dangerousPairs.isNotEmpty()) sections.add(care)
        used = about
    }

    return AskAnswer(
        question = question,
        understanding = u,
        understoodBy = if (m != null) "model" else "keywords",
        productIds = used.map { it.id },
        sections = sections.map { localize(it, u.language, shelf) },
        source = sourceLabel(source),
    )
}

/** Every string the person would see (for the "never safe" check), label quotes excluded. */
fun shownText(a: AskAnswer): List<String> {
    val out = arrayListOf(a.source)
    for (s in a.sections) {
        out.add(s.headline)
        when (s) {
            is AskSection.Mix -> out.addAll(s.reasons)
            is AskSection.Exposure -> {
                out.addAll(s.notes)
                out.addAll(s.emergency)
            }
            is AskSection.Storage -> {
                out.addAll(s.notes)
                out.addAll(s.apart.flatMap { it.reasons })
            }
            is AskSection.Care -> {
                out.addAll(s.notes)
                out.addAll(s.dangerousPairs.flatMap { listOf(it.names.joinToString(" + ")) + it.reasons })
                out.addAll(s.signalProducts.map { "${it.name}: ${it.printed}" })
            }
            is AskSection.Info -> {
                out.addAll(s.notes)
                out.addAll(s.products.map { "${it.name}: ${it.summary}" })
            }
            is AskSection.Choose -> out.addAll(s.choices.map { it.name })
        }
    }
    return out
}
