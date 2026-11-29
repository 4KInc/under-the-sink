// Port of packages/sink-core/src/safety.ts. The deterministic safety layer: it decides every
// verdict; the model only phrases and routes. There is no "safe" verdict.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.arr
import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import com.heartlinmachado.underthesink.core.JsonUtil.strs
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject

/** One line the answer relied on: a printed label line, or a general rule ("rule"). */
data class Citation(
    val productId: String?,
    val productName: String?,
    /** mixingWarnings | hStatements | activeIngredients | firstAid | storage | productType | rule */
    val field: String,
    val original: String,
    val language: String,
    val english: String,
    /** The H-statement code, when TS cited a whole H-statement (care answers' signal quotes). */
    val code: String? = null,
) {
    fun toJson(): JsonObject = obj(
        "productId" to str(productId),
        "productName" to str(productName),
        "field" to str(field),
        "code" to code?.let { str(it) },
        "original" to str(original),
        "language" to str(language),
        "english" to str(english),
    )

    companion object {
        fun fromJson(e: JsonElement): Citation {
            val o = e.jsonObject
            return Citation(
                JsonUtil.stringOrNull(o["productId"]),
                JsonUtil.stringOrNull(o["productName"]),
                o.s("field"),
                o.s("original"),
                o.s("language"),
                o.s("english"),
                JsonUtil.stringOrNull(o["code"]),
            )
        }
    }
}

private val RANK = mapOf("no_printed_danger" to 0, "label_says_dont" to 1, "cant_confirm" to 2, "dont_use_together" to 3)

data class PairFinding(
    val a: String,
    val b: String,
    /** dont_use_together | cant_confirm | label_says_dont | no_printed_danger */
    val verdict: String,
    val reasons: List<String>,
    val rules: List<String>,
) {
    fun toJson(): JsonObject =
        obj("a" to str(a), "b" to str(b), "verdict" to str(verdict), "reasons" to strs(reasons), "rules" to strs(rules))

    companion object {
        fun fromJson(e: JsonElement): PairFinding {
            val o = e.jsonObject
            return PairFinding(o.s("a"), o.s("b"), o.s("verdict"), o["reasons"]!!.jsonArray.strings(), o["rules"]!!.jsonArray.strings())
        }
    }
}

private fun cites(l: List<Citation>): JsonArray = arr(l.map { it.toJson() })
private fun citesOf(e: JsonElement?): List<Citation> = e!!.jsonArray.map { Citation.fromJson(it) }

/** One part of an answer (TS `AskSection`), most urgent first in `AskAnswer.sections`. */
sealed class AskSection {
    abstract val kind: String
    abstract val headline: String
    abstract fun toJson(): JsonObject

    /** "Can I use these together?" */
    data class Mix(
        /** A MixVerdict, or "which_products". */
        val verdict: String,
        override val headline: String,
        val reasons: List<String>,
        val citations: List<Citation>,
        val pairs: List<PairFinding>,
    ) : AskSection() {
        override val kind get() = "mix"
        override fun toJson() = obj(
            "kind" to str(kind), "verdict" to str(verdict), "headline" to str(headline), "reasons" to strs(reasons),
            "citations" to cites(citations), "pairs" to arr(pairs.map { it.toJson() }),
        )
    }

    /** First aid: printed lines, notes, the emergency lines. */
    data class Exposure(
        override val headline: String,
        val firstAid: List<Citation>,
        val notes: List<String>,
        val emergency: List<String>,
        /** "US" | "EU" | "other" */
        val region: String,
        val citations: List<Citation>,
    ) : AskSection() {
        override val kind get() = "exposure"
        override fun toJson() = obj(
            "kind" to str(kind), "headline" to str(headline), "firstAid" to cites(firstAid), "notes" to strs(notes),
            "emergency" to strs(emergency), "region" to str(region), "citations" to cites(citations),
        )
    }

    data class Apart(val a: String, val b: String, val reasons: List<String>) {
        fun toJson() = obj("a" to str(a), "b" to str(b), "reasons" to strs(reasons))
    }

    data class Storage(
        override val headline: String,
        val apart: List<Apart>,
        val notes: List<String>,
        val citations: List<Citation>,
    ) : AskSection() {
        override val kind get() = "storage"
        override fun toJson() = obj(
            "kind" to str(kind), "headline" to str(headline), "apart" to arr(apart.map { it.toJson() }),
            "notes" to strs(notes), "citations" to cites(citations),
        )
    }

    data class DangerousPair(val a: String, val b: String, val names: List<String>, val reasons: List<String>, val quote: Citation) {
        fun toJson() = obj(
            "a" to str(a), "b" to str(b), "names" to strs(names), "reasons" to strs(reasons), "quote" to quote.toJson(),
        )
    }

    data class SignalProduct(val id: String, val name: String, val signal: String, val printed: String, val quote: Citation?) {
        fun toJson() = obj(
            "id" to str(id), "name" to str(name), "signal" to str(signal), "printed" to str(printed),
            "quote" to (quote?.toJson() ?: kotlinx.serialization.json.JsonNull),
        )
    }

    data class Care(
        override val headline: String,
        val dangerousPairs: List<DangerousPair>,
        val signalProducts: List<SignalProduct>,
        val notes: List<String>,
        val citations: List<Citation>,
    ) : AskSection() {
        override val kind get() = "care"
        override fun toJson() = obj(
            "kind" to str(kind), "headline" to str(headline), "dangerousPairs" to arr(dangerousPairs.map { it.toJson() }),
            "signalProducts" to arr(signalProducts.map { it.toJson() }), "notes" to strs(notes),
            "citations" to cites(citations),
        )
    }

    data class InfoProduct(val id: String, val name: String, val summary: String) {
        fun toJson() = obj("id" to str(id), "name" to str(name), "summary" to str(summary))
    }

    data class Info(
        override val headline: String,
        val notes: List<String>,
        val products: List<InfoProduct>,
        val citations: List<Citation>,
    ) : AskSection() {
        override val kind get() = "info"
        override fun toJson() = obj(
            "kind" to str(kind), "headline" to str(headline), "notes" to strs(notes),
            "products" to arr(products.map { it.toJson() }), "citations" to cites(citations),
        )
    }

    data class Choice(val id: String, val name: String) {
        fun toJson() = obj("id" to str(id), "name" to str(name))
    }

    /** "Which product was it?" / "Which one?" with tap choices. */
    data class Choose(override val headline: String, val choices: List<Choice>) : AskSection() {
        override val kind get() = "choose"
        override fun toJson() = obj("kind" to str(kind), "headline" to str(headline), "choices" to arr(choices.map { it.toJson() }))
    }

    companion object {
        fun fromJson(e: JsonElement): AskSection {
            val o = e.jsonObject
            val h = o.s("headline")
            fun l(k: String) = o[k]!!.jsonArray.strings()
            return when (o.s("kind")) {
                "mix" -> Mix(o.s("verdict"), h, l("reasons"), citesOf(o["citations"]), o["pairs"]!!.jsonArray.map { PairFinding.fromJson(it) })
                "exposure" -> Exposure(h, citesOf(o["firstAid"]), l("notes"), l("emergency"), o.s("region"), citesOf(o["citations"]))
                "storage" -> Storage(
                    h,
                    o["apart"]!!.jsonArray.map { p ->
                        val q = p.jsonObject
                        Apart(q.s("a"), q.s("b"), q["reasons"]!!.jsonArray.strings())
                    },
                    l("notes"),
                    citesOf(o["citations"]),
                )
                "care" -> Care(
                    h,
                    o["dangerousPairs"]!!.jsonArray.map { p ->
                        val q = p.jsonObject
                        DangerousPair(q.s("a"), q.s("b"), q["names"]!!.jsonArray.strings(), q["reasons"]!!.jsonArray.strings(), Citation.fromJson(q["quote"]!!))
                    },
                    o["signalProducts"]!!.jsonArray.map { p ->
                        val q = p.jsonObject
                        SignalProduct(q.s("id"), q.s("name"), q.s("signal"), q.s("printed"), (q["quote"] as? JsonObject)?.let { Citation.fromJson(it) })
                    },
                    l("notes"),
                    citesOf(o["citations"]),
                )
                "info" -> Info(
                    h,
                    l("notes"),
                    o["products"]!!.jsonArray.map { p ->
                        val q = p.jsonObject
                        InfoProduct(q.s("id"), q.s("name"), q.s("summary"))
                    },
                    citesOf(o["citations"]),
                )
                "choose" -> Choose(h, o["choices"]!!.jsonArray.map { p -> Choice(p.jsonObject.s("id"), p.jsonObject.s("name")) })
                else -> throw IllegalArgumentException("unknown section kind")
            }
        }
    }
}

typealias MixAnswer = AskSection.Mix
typealias ExposureAnswer = AskSection.Exposure
typealias StorageAnswer = AskSection.Storage
typealias CareAnswer = AskSection.Care
typealias InfoAnswer = AskSection.Info
typealias ChooseProduct = AskSection.Choose

/** A product named in a question but not on the shelf ("vinegar"): a kind, no label. */
fun virtualProduct(kind: Kind, word: String): LabelRecord {
    val none = Conf(emptyList<String>(), 1.0)
    return LabelRecord(
        id = "virtual:$kind",
        name = word,
        productType = Conf(word, 1.0),
        activeIngredients = none,
        hazardClasses = Conf(if (kind == "drain_cleaner") listOf("unknown") else listOf(kind), 1.0),
        isDrainCleaner = Conf(kind == "drain_cleaner", 1.0),
        signalWord = SignalWordField(null, null, 1.0),
        pictograms = none,
        hStatements = Conf(emptyList(), 1.0),
        mixingWarnings = Conf(emptyList(), 1.0),
        firstAid = Conf(emptyList(), 1.0),
        storage = Conf(emptyList(), 1.0),
        language = "en",
        region = "other",
    )
}

fun isVirtual(r: LabelRecord): Boolean = r.id.startsWith("virtual:")

fun cite(r: LabelRecord, field: String, line: PrintedLine): Citation =
    Citation(r.id, r.name, field, line.original, line.language, line.english)

fun ruleCitation(text: String): Citation = Citation(null, null, "rule", text, "en", text)

private fun basisCitation(r: LabelRecord): Citation? {
    if (isVirtual(r)) return null
    if (r.activeIngredients.value.isNotEmpty()) {
        val list = r.activeIngredients.value.joinToString(", ")
        return cite(r, "activeIngredients", PrintedLine(list, r.language, list))
    }
    val t = r.productType.value.ifEmpty { r.name }
    return cite(r, "productType", PrintedLine(t, "en", t))
}

private val EUH_MIX = Js.re("^EUH(206|031|032|029)$")

private fun mixingLines(r: LabelRecord): List<Pair<String, PrintedLine>> {
    val hs = r.hStatements.value.filter { EUH_MIX.containsMatchIn(it.code) || namedKinds("${it.original} ${it.english}").isNotEmpty() }
    return r.mixingWarnings.value.map { "mixingWarnings" to it } + hs.map { "hStatements" to it.line }
}

internal fun dedupe(cs: List<Citation>): List<Citation> {
    val seen = HashSet<String>()
    return cs.filter { seen.add("${it.productId}|${it.field}|${it.original}") }
}

private class PairResult(val finding: PairFinding, val citations: List<Citation>)

private fun checkPair(a: LabelRecord, b: LabelRecord): PairResult {
    val reasons = ArrayList<String>()
    val citations = ArrayList<Citation>()
    val rules = matchPairRules(a, b)
    for (r in rules) reasons.add(r.reason)

    var printedNamed = false
    for ((x, y) in listOf(a to b, b to a)) {
        val yKinds = kindsOf(y)
        for ((field, line) in mixingLines(x)) {
            val text = "${line.original} ${line.english}"
            val hit = namedKinds(text).firstOrNull { it in yKinds }
            if (hit != null || namesProductType(text, y)) {
                printedNamed = true
                val what = if (hit != null) KIND_WORDS[hit]!! else y.name
                reasons.add("The ${x.name} label says not to use it with $what.")
                citations.add(cite(x, field, line))
            }
        }
    }

    for (x in listOf(a, b)) for ((field, line) in mixingLines(x)) citations.add(cite(x, field, line))

    val verdict: String
    if (rules.isNotEmpty() || printedNamed) {
        verdict = "dont_use_together"
        for (x in listOf(a, b)) {
            val basis = basisCitation(x)
            if (basis != null && rules.isNotEmpty()) citations.add(basis)
        }
    } else if (isUncertain(a) || isUncertain(b)) {
        verdict = "cant_confirm"
        for (x in listOf(a, b).filter(::isUncertain)) reasons.add(WORDS.cantConfirm(x.name))
        for (x in listOf(a, b)) basisCitation(x)?.let { citations.add(it) }
    } else if (mixingLines(a).size + mixingLines(b).size > 0) {
        verdict = "label_says_dont"
        for (x in listOf(a, b)) if (mixingLines(x).isNotEmpty()) reasons.add(WORDS.labelSaysDontMix(x.name))
    } else {
        verdict = "no_printed_danger"
        reasons.add(WORDS.oneThenOther)
        for (x in listOf(a, b)) basisCitation(x)?.let { citations.add(it) }
    }

    if (citations.isEmpty()) citations.add(ruleCitation(reasons.firstOrNull() ?: WORDS.noPrintedDanger))
    return PairResult(PairFinding(a.id, b.id, verdict, reasons, rules.map { it.id }), citations)
}

private val HEADLINE = mapOf(
    "dont_use_together" to WORDS.dontUseTogether,
    "cant_confirm" to WORDS.dontMix,
    "label_says_dont" to WORDS.dontMix,
    "no_printed_danger" to WORDS.noPrintedDanger,
)

/** Unique by id, first position, last value (JS `new Map(list.map(p => [p.id, p])).values()`). */
internal fun uniqById(products: List<LabelRecord>): List<LabelRecord> {
    val m = LinkedHashMap<String, LabelRecord>()
    for (p in products) m[p.id] = p
    return m.values.toList()
}

/** Can these be used together? Two or more products; every pair is checked. */
fun checkMix(products: List<LabelRecord>): MixAnswer {
    val uniq = uniqById(products)
    if (uniq.size < 2) {
        return AskSection.Mix("which_products", WORDS.whichProducts, listOf(WORDS.nameTwo), emptyList(), emptyList())
    }
    val results = ArrayList<PairResult>()
    for (i in uniq.indices) for (j in i + 1 until uniq.size) results.add(checkPair(uniq[i], uniq[j]))
    val sorted = results.sortedWith { x, y -> RANK[y.finding.verdict]!! - RANK[x.finding.verdict]!! }
    val worst = sorted[0].finding.verdict
    fun named(id: String) = uniq.firstOrNull { it.id == id }?.name ?: id
    val many = uniq.size > 2
    val reasons = LinkedHashSet(
        sorted.filter { it.finding.verdict == worst }.flatMap { r ->
            r.finding.reasons.map { s -> if (many) "${named(r.finding.a)} + ${named(r.finding.b)}: $s" else s }
        },
    ).toList()
    return AskSection.Mix(
        verdict = worst,
        headline = HEADLINE[worst]!!,
        reasons = reasons,
        citations = dedupe(sorted.flatMap { it.citations }),
        pairs = sorted.map { it.finding },
    )
}

// ---------------------------------------------------------------------------------------------
// Exposure

val ROUTES: List<String> = listOf("eyes", "skin", "swallowed", "inhaled")

private fun routeWords(latin: String, other: String) = Js.re("(?<![\\p{L}\\p{N}])(?:$latin)(?![\\p{L}\\p{N}])|$other", "iu")

private val ROUTE_WORDS: Map<String, Regex> = linkedMapOf(
    "eyes" to routeWords("eyes?|ogen|oog|yeux|œil|oeil|augen?|ojos?", "眼睛|眼里|目に|目を|आँख|आंख"),
    "skin" to routeWords(
        """skin|touch\p{L}*|hands?|huid|aangeraakt|handen|peau|mains|haut|h[äa]nde?|piel|(?<!(?:de|para) )manos?|toc[óo]|tocad[oa]|angefasst|ber[üu]hrt""",
        "皮肤|手上|碰到|皮膚|肌|手に|触っ|त्वचा|हाथ|छू",
    ),
    "swallowed" to routeWords(
        """swallow\p{L}*|drank|drink\p{L}*|ate|eaten|mouth|ingest\p{L}*|inslik\p{L}*|ingeslikt|gedronken|mond|verschluck\p{L}*|getrunken|geschluckt|mund|bouche|aval\p{L}*|a bu|boca|trag\p{L}*|beb[ií]\p{L}*|ingiri\p{L}*|ing[ée]r\p{L}*""",
        "吞|喝了|吃了|嘴|飲み込|飲んだ|口に|निगल|पी लिया|मुँह",
    ),
    "inhaled" to routeWords(
        """inhal\p{L}*|breath\p{L}*|fumes?|smell\p{L}*|inadem\p{L}*|ingeademd|einatm\p{L}*|eingeatmet|d[äa]mpfe|respir\p{L}*|vapor(es)?|vapeurs?|humos?""",
        "吸入|闻到|吸い込|吸った|साँस|सांस",
    ),
)

fun routesIn(text: String): List<String> = nfc(text).let { t -> ROUTE_WORDS.keys.filter { ROUTE_WORDS[it]!!.containsMatchIn(t) } }

private val NOT_LETTER_NUM_RUN = Js.re("""[^\p{L}\p{N}]+""", "gu")

/** "My kid touched this — what do I do?" `region` / `routes` are TS's `opts`. */
fun exposureAnswer(
    product: LabelRecord?,
    question: String = "",
    region: String? = null,
    routes: List<String>? = null,
): ExposureAnswer {
    @Suppress("NAME_SHADOWING") val question = nfc(question)
    val emergency = arrayListOf(WORDS.emergency)
    val reg = if (product != null && !isVirtual(product)) product.region else (region ?: "other")
    if (reg == "US" || region == "US") emergency.add(WORDS.poisonControlUS)

    if (product == null || isVirtual(product)) {
        return AskSection.Exposure(
            WORDS.exposureHeadline, emptyList(), listOf(WORDS.exposureUnknownProduct), emergency, reg,
            listOf(ruleCitation(WORDS.emergency)),
        )
    }
    val rs = routes ?: routesIn(question)
    fun matches(l: PrintedLine) = rs.any { ROUTE_WORDS[it]!!.containsMatchIn("${l.original} ${l.english}") }
    fun norm(t: String) = Js.trim(Js.replaceAll(Js.lower(t), NOT_LETTER_NUM_RUN, " "))
    val seen = HashSet<String>()
    val lang = detectLanguage(question)
    fun rank(l: PrintedLine) = if (l.language.startsWith(lang)) 0 else if (l.language.startsWith("en")) 1 else 2
    val all = product.firstAid.value.sortedWith { a, b -> rank(a) - rank(b) }.filter { seen.add(norm(it.english)) }
    val matching = if (rs.isNotEmpty()) all.filter(::matches) else all
    val firstAid = (if (matching.isNotEmpty()) matching else all).map { cite(product, "firstAid", it) }
    val notes = ArrayList<String>()
    if (firstAid.isEmpty()) notes.add(WORDS.noFirstAidPrinted)
    else if (matching.isEmpty()) notes.add(WORDS.firstAidNoRouteMatch)
    else if (product.firstAid.confidence < 0.7) notes.add(WORDS.firstAidUnsure)
    return AskSection.Exposure(
        WORDS.exposureHeadline, firstAid, notes, emergency, reg,
        if (firstAid.isNotEmpty()) firstAid else listOf(ruleCitation(WORDS.emergency)),
    )
}

// ---------------------------------------------------------------------------------------------
// Storage

/** "Which of these shouldn't be stored together?" */
fun storageAnswer(products: List<LabelRecord>): StorageAnswer {
    val uniq = uniqById(products)
    val apart = ArrayList<AskSection.Apart>()
    val citations = ArrayList<Citation>()
    for (i in uniq.indices) for (j in i + 1 until uniq.size) {
        val r = checkPair(uniq[i], uniq[j])
        if (r.finding.verdict == "dont_use_together") {
            apart.add(AskSection.Apart(r.finding.a, r.finding.b, r.finding.reasons))
            citations.addAll(r.citations)
        }
    }
    for (p in uniq) for (l in p.storage.value) citations.add(cite(p, "storage", l))
    val notes = uniq.filter(::isUncertain).map { WORDS.cantConfirm(it.name) }
    if (citations.isEmpty()) citations.add(ruleCitation(WORDS.storeNoReaction))
    return AskSection.Storage(if (apart.isNotEmpty()) WORDS.storeApart else WORDS.storeNoReaction, apart, notes, dedupe(citations))
}

/** The answer's source label, from the SDK's inferenceSource. Code-only answers are on device. */
fun sourceLabel(inferenceSource: String?): String = if (inferenceSource == "in_cloud") WORDS.online else WORDS.onDevice
