package com.heartlinmachado.underthesink.core

import java.io.File
import kotlin.coroutines.Continuation
import kotlin.coroutines.EmptyCoroutineContext
import kotlin.coroutines.startCoroutine
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.test.fail
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Runs every case in shared/sink-vectors/vectors.json (made from the TypeScript) through Kotlin. */
class VectorsTest {
    companion object {
        val root: JsonObject by lazy {
            val path = System.getProperty("sink.vectors") ?: error("system property sink.vectors not set")
            Json.parseToJsonElement(File(path).readText()).jsonObject
        }
        val products: Map<String, LabelRecord> by lazy {
            root["fixtures"]!!.jsonObject["products"]!!.jsonObject.mapValues { LabelRecord.fromJson(it.value) }
        }
        val shelves: Map<String, List<LabelRecord>> by lazy {
            root["fixtures"]!!.jsonObject["shelves"]!!.jsonObject.mapValues { (_, v) -> v.jsonArray.map { products[it.jsonPrimitive.content]!! } }
        }
        fun section(name: String): JsonArray = root["sections"]!!.jsonObject[name]?.jsonArray ?: error("no section $name")

        fun <T> runSuspend(block: suspend () -> T): T {
            var out: Result<T>? = null
            block.startCoroutine(Continuation(EmptyCoroutineContext) { out = it })
            return out!!.getOrThrow()
        }
    }

    private fun j(s: String?): JsonElement = if (s == null) JsonNull else JsonPrimitive(s)
    private fun j(b: Boolean): JsonElement = JsonPrimitive(b)
    private fun j(d: Double?): JsonElement = JsonUtil.num(d)
    private fun jl(l: List<String>): JsonElement = JsonUtil.strs(l)
    private fun s(e: JsonElement?): String? = JsonUtil.stringOrNull(e)
    private fun shelf(e: JsonElement?): List<LabelRecord> = shelves[s(e)!!]!!
    private fun strMap(e: JsonElement?): Map<String, String> =
        if (e is JsonObject) e.mapValues { it.value.jsonPrimitive.content } else emptyMap()

    /** Runs one section; `run` returns the actual output for a case's input. Every field must match. */
    private fun check(name: String, run: (JsonElement) -> JsonElement): Int {
        val cases = section(name)
        val fails = ArrayList<String>()
        for (c in cases) {
            val input = c.jsonObject["in"]
            val want = c.jsonObject["out"]
            val got = try {
                run(input!!)
            } catch (e: Throwable) {
                fails.add("${JsonUtil.stringify(input).take(300)}\n  threw $e")
                continue
            }
            if (!JsonUtil.same(want, got)) {
                fails.add(diff(JsonUtil.stringify(input).take(300), want, got))
            }
        }
        if (fails.isNotEmpty()) {
            fail("$name: ${fails.size}/${cases.size} cases differ\n" + fails.take(8).joinToString("\n---\n"))
        }
        assertTrue(cases.isNotEmpty(), "$name has no cases")
        return cases.size
    }

    private fun diff(input: String, want: JsonElement?, got: JsonElement?): String {
        fun walk(a: JsonElement?, b: JsonElement?, path: String): String? {
            if (JsonUtil.same(a, b)) return null
            if (a is JsonObject && b is JsonObject) {
                for (k in a.keys + b.keys) walk(a[k], b[k], "$path.$k")?.let { return it }
                return "$path"
            }
            if (a is JsonArray && b is JsonArray) {
                for (i in 0 until maxOf(a.size, b.size)) walk(a.getOrNull(i), b.getOrNull(i), "$path[$i]")?.let { return it }
            }
            return "$path: want ${JsonUtil.stringify(a).take(400)}\n        got  ${JsonUtil.stringify(b).take(400)}"
        }
        return "$input\n  ${walk(want, got, "out")}"
    }

    @Test
    fun constants() {
        val c = root["constants"]!!.jsonObject
        val fails = ArrayList<String>()
        fun eq(name: String, got: JsonElement) {
            if (!JsonUtil.same(c[name], got)) fails.add(diff(name, c[name], got))
        }
        eq("LOCALES", JsonObject(LOCALES.mapValues { it.value.toJson() }))
        eq("ENGLISH_SAFETY", ENGLISH_SAFETY.toJson())
        eq("LABEL_PROMPT", j(LABEL_PROMPT))
        eq("LABEL_SCHEMA", LABEL_SCHEMA)
        eq("ASK_SYSTEM", j(ASK_SYSTEM))
        eq("WORDS", JsonUtil.strMap(WORDS.strings))
        eq("WORDS_cantConfirm", j(WORDS.cantConfirm("{name}")))
        eq("WORDS_labelSaysDontMix", j(WORDS.labelSaysDontMix("{name}")))
        eq(
            "DANGEROUS_PAIRS",
            JsonArray(DANGEROUS_PAIRS.map { JsonUtil.obj("id" to j(it.id), "a" to j(it.a), "b" to j(it.b), "reason" to j(it.reason)) }),
        )
        eq("KIND_WORDS", JsonUtil.strMap(KIND_WORDS))
        eq("HAZARD_CLASSES", jl(HAZARD_CLASSES))
        eq("SIGNAL_WORDS", jl(SIGNAL_WORDS))
        eq("COLORS", jl(COLORS))
        eq("CONTAINERS", jl(CONTAINERS))
        eq("LOW_CONFIDENCE", j(LOW_CONFIDENCE))
        eq("INTENTS", jl(INTENTS))
        eq("EXPOSURES", jl(EXPOSURES))
        eq("CHEMICALS", jl(CHEMICALS))
        eq("MAX_MODEL_CHEMICALS", j(MAX_MODEL_CHEMICALS.toDouble()))
        eq("ANSWER_LANGS", jl(ANSWER_LANGS))
        eq("LANGUAGES", jl(LANGUAGES))
        eq(
            "NEVER_SAFE_BY_LANG",
            JsonObject(NEVER_SAFE_BY_LANG.mapValues { (_, l) -> JsonArray(l.map { JsonUtil.obj("source" to j(it.source), "flags" to j(it.flags)) }) }),
        )
        eq("DETECTOR_MIN", j(DETECTOR_MIN))
        eq("DETECTOR_SURE", j(DETECTOR_SURE))
        eq("isAnswerLang", JsonObject(c["isAnswerLang"]!!.jsonObject.keys.associateWith { j(isAnswerLang(it)) }))
        eq("safetyStrings", JsonObject(ANSWER_LANGS.associateWith { j(if (safetyStrings(it) === ENGLISH_SAFETY) "en" else it) }))
        if (fails.isNotEmpty()) fail(fails.joinToString("\n---\n"))
    }

    @Test
    fun fixturesRoundTrip() {
        val raw = root["fixtures"]!!.jsonObject["products"]!!.jsonObject
        for ((id, r) in products) assertTrue(JsonUtil.same(raw[id], r.toJson()), "record JSON round trip: $id")
    }

    @Test
    fun text() {
        check("text") { input ->
            val t = s(input)!!
            JsonUtil.obj(
                "isFirstAid" to j(isFirstAid(t)),
                "routesIn" to jl(routesIn(t)),
                "classifyQuestion" to jl(classifyQuestion(t)),
                "isStorageQuestion" to j(isStorageQuestion(t)),
                "containsSafetyClaim" to j(containsSafetyClaim(t)),
                "guessLanguage" to guessLanguage(t).toJson(),
                "detectLanguage" to j(detectLanguage(t)),
                "namedKinds" to jl(namedKinds(t).toList()),
                "isChemicalWord" to j(isChemicalWord(t)),
                "displayName" to j(displayName(t)),
                "fits2" to j(fits(t)),
                "fits3" to j(fits(t, 3)),
                "protect" to protect(t).toJson(),
                "signalWordFor" to j(signalWordFor(t)),
                "sizeToMl" to j(sizeToMl(t)),
                "sourceLabel" to j(sourceLabel(t)),
            )
        }
    }

    @Test
    fun words() {
        check("word") { JsonUtil.obj("isChemicalWord" to j(isChemicalWord(s(it)!!))) }
        check("displayName") {
            val n = s(it)!!
            JsonUtil.obj("displayName" to j(displayName(n)), "fits" to j(fits(n)), "fits1" to j(fits(n, 1)), "fitsWide" to j(fits(n, 2, 20)))
        }
        check("sizeToMl") { j(sizeToMl(s(it)!!)) }
        check("signalWordFor") { j(signalWordFor(s(it))) }
        check("sourceLabel") { j(sourceLabel(s(it))) }
    }

    @Test
    fun mixing() {
        check("checkMix") { input ->
            val ids = input.jsonArray.map { it.jsonPrimitive.content }
            val recs = ids.map { products[it]!! }
            if (recs.size == 2) {
                val (a, b) = recs
                JsonUtil.obj(
                    "checkMix" to checkMix(recs).toJson(),
                    "matchPairRules" to jl(matchPairRules(a, b).map { it.id }),
                    "namesProductType" to JsonArray(a.mixingWarnings.value.map { j(namesProductType("${it.original} ${it.english}", b)) }),
                )
            } else {
                JsonUtil.obj("checkMix" to checkMix(recs).toJson())
            }
        }
        fun recs(e: JsonElement) = e.jsonArray.map { products[it.jsonPrimitive.content] ?: virtualProduct("acid", "vinegar") }
        check("storageAnswer") { storageAnswer(recs(it)).toJson() }
        check("careAnswer") { careAnswer(recs(it)).toJson() }
        check("exposureAnswer") { input ->
            val o = input.jsonObject
            val opts = o["opts"]!!.jsonObject
            exposureAnswer(
                s(o["record"])?.let { products[it]!! },
                s(o["q"])!!,
                region = s(opts["region"]),
                routes = (opts["routes"] as? JsonArray)?.map { it.jsonPrimitive.content },
            ).toJson()
        }
        check("preferLanguage") { input ->
            val o = input.jsonObject
            JsonArray(preferLanguage(o["list"]!!.jsonArray.map { Citation.fromJson(it) }, s(o["lang"])!!, shelf(o["shelf"])).map { it.toJson() })
        }
    }

    @Test
    fun records() {
        check("record") { input ->
            val r = LabelRecord.fromJson(input)
            JsonUtil.obj(
                "hazardBadge" to (hazardBadge(r)?.toJson() ?: JsonNull),
                "badgeLines" to (hazardBadge(r)?.let { b -> JsonObject(ANSWER_LANGS.associateWith { badgeLines(b, safetyStrings(it)).toJson() }) } ?: JsonNull),
                "kindsOf" to jl(kindsOf(r).toList()),
                "isUncertain" to j(isUncertain(r)),
                "isVirtual" to j(isVirtual(r)),
                "nameIn" to JsonObject(ANSWER_LANGS.associateWith { j(nameIn(r, it)) }),
            )
        }
        check("virtualProduct") { virtualProduct(it.jsonArray[0].jsonPrimitive.content, it.jsonArray[1].jsonPrimitive.content).toJson() }
        check("withNames") { input ->
            val o = input.jsonObject
            withNames(products[s(o["record"])]!!, o["names"]).toJson()
        }
        check("sameProduct") { j(sameProduct(products[s(it.jsonArray[0])]!!, products[s(it.jsonArray[1])]!!)) }
        check("duplicateOf") { input ->
            val o = input.jsonObject
            j(duplicateOf(products[s(o["record"])]!!, o["shelf"]!!.jsonArray.map { products[s(it)]!! })?.id)
        }
        check("fromRawLabel") { input ->
            val o = input.jsonObject
            try {
                JsonUtil.obj("ok" to fromRawLabel(o["raw"], s(o["id"])!!).toJson())
            } catch (e: IllegalArgumentException) {
                JsonUtil.obj("error" to j(e.message))
            }
        }
    }

    private fun model(e: JsonElement?) = if (e is JsonObject) ModelUnderstanding.fromJson(e) else null

    @Test
    fun compose() {
        check("composeAnswer") { input ->
            val o = input.jsonObject
            val selected = o["selected"]?.jsonArray?.map { it.jsonPrimitive.content } ?: emptyList()
            val a = composeAnswer(s(o["q"])!!, shelf(o["shelf"]), model(o["model"]), s(o["source"]), selected)
            val json = a.toJson()
            assertTrue(JsonUtil.same(json, AskAnswer.fromJson(json).toJson()), "answer JSON round trip")
            JsonUtil.obj("answer" to json, "shownText" to jl(shownText(a)))
        }
    }

    private fun localized(l: Localized) =
        JsonUtil.obj("answer" to l.answer.toJson(), "untranslated" to jl(l.untranslated), "shownText" to jl(shownText(l.answer)))

    @Test
    fun localize() {
        val composed = section("composeAnswer").associate { JsonUtil.stringify(it.jsonObject["in"]) to it.jsonObject["out"]!!.jsonObject["answer"]!! }
        check("localizeAnswer") { input ->
            val o = input.jsonObject
            val raw = composed[JsonUtil.stringify(o["compose"])] ?: error("compose case not found")
            localized(localizeAnswer(AskAnswer.fromJson(raw), s(o["lang"])!!, strMap(o["names"])))
        }
        check("pairQuestion") { input ->
            val o = input.jsonObject
            val lang = s(o["lang"])!!
            val q = fill(LOCALES[lang]!!.ui.pairQuestion, mapOf("a" to products[s(o["a"])]!!.name, "b" to products[s(o["b"])]!!.name))
            val l = localizeAnswer(composeAnswer(q, shelves["ALL"]!!, null, null), lang)
            JsonUtil.obj("question" to j(q), "answer" to l.answer.toJson(), "untranslated" to jl(l.untranslated), "shownText" to jl(shownText(l.answer)))
        }
        check("askLocalized") { input ->
            val o = input.jsonObject
            localized(localizeAnswer(composeAnswer(s(o["q"])!!, shelf(o["shelf"]), null, null), s(o["lang"])!!, strMap(o["names"])))
        }
        check("fill") { input ->
            val o = input.jsonObject
            val values = o["values"]!!.jsonObject.mapValues { (_, v) ->
                val p = v.jsonPrimitive
                if (p.isString) p.content else p.content.toDouble()
            }
            j(fill(s(o["template"])!!, values))
        }
    }

    @Test
    fun understanding() {
        check("understand") { input ->
            val o = input.jsonObject
            val q = s(o["q"])!!
            val sh = shelf(o["shelf"])
            JsonUtil.obj(
                "keywordUnderstanding" to keywordUnderstanding(q, sh).toJson(),
                "resolveProducts" to resolveProducts(q, sh).toJson(),
                "resolveNarrow" to (if (s(o["shelf"]) == "LOOKS") resolveProducts(q, sh, narrow = true).toJson() else JsonNull),
                "appearanceScore" to JsonArray(sh.map { j(appearanceScore(q, it, sh).toDouble()) }),
            )
        }
        check("askSchema") { askSchema(shelf(it)) }
        check("askPrompt") { j(askPrompt(s(it.jsonObject["q"])!!, shelf(it.jsonObject["shelf"]))) }
        check("parseUnderstanding") { parseUnderstanding(it.jsonObject["raw"], shelf(it.jsonObject["shelf"])).toJson() }
    }

    @Test
    fun languageChoice() {
        check("chooseLanguage") { input ->
            val o = input.jsonObject
            val second = (o["second"] as? JsonObject)?.let { SecondOpinion(s(it["lang"])!!, it["confidence"]!!.jsonPrimitive.content.toDouble()) }
            chooseLanguage(s(o["text"])!!, s(o["current"])!!, second).toJson()
        }
        check("startLanguage") { j(startLanguage(it.jsonArray.map { t -> t.jsonPrimitive.content })) }
        check("suggestions") { input ->
            val o = input.jsonObject
            val sh = when (val n = s(o["shelf"])) {
                null -> emptyList()
                "ONE" -> listOf(products["us-dish"]!!)
                else -> shelves[n]!!
            }
            jl(suggestions(sh, o["selected"]!!.jsonArray.map { products[s(it)]!! }, s(o["lang"])!!))
        }
    }

    private val fakes: Map<String, (String) -> String> = mapOf(
        "identity" to { m -> m },
        "upper" to { m -> Js.upper(m) },
        "dropFirst" to { m -> Js.replaceFirst(m, "⟦0⟧", "") },
        "doubleFirst" to { m -> Js.replaceFirst(m, "⟦0⟧", "⟦0⟧ ⟦0⟧") },
        "addDigit" to { m -> "$m 5" },
        "invent" to { m -> "$m ⟦99⟧" },
        "empty" to { _ -> "" },
        "spaces" to { m -> "  $m\n " },
        "throws" to { _ -> throw IllegalStateException("no translator") },
        "reverseWords" to { m -> m.split(" ").reversed().joinToString(" ") },
    )

    @Test
    fun translation() {
        check("protect") { protect(s(it)!!).toJson() }
        check("restore") { j(restore(s(it.jsonObject["translated"])!!, it.jsonObject["kept"]!!.jsonArray.map { k -> k.jsonPrimitive.content })) }
        check("translateLine") { input ->
            val o = input.jsonObject
            val f = fakes[s(o["fake"])]!!
            j(runSuspend { translateLine(s(o["text"])!!, "en", "es") { t, _, _ -> f(t) } })
        }
    }

    @Test
    fun everySectionIsChecked() {
        val known = setOf(
            "text", "word", "displayName", "sizeToMl", "signalWordFor", "sourceLabel", "checkMix", "storageAnswer",
            "careAnswer", "exposureAnswer", "preferLanguage", "record", "virtualProduct", "withNames", "sameProduct",
            "duplicateOf", "fromRawLabel", "composeAnswer", "localizeAnswer", "pairQuestion", "askLocalized", "fill",
            "understand", "askSchema", "askPrompt", "parseUnderstanding", "chooseLanguage", "startLanguage",
            "suggestions", "protect", "restore", "translateLine",
        )
        assertEquals(known, root["sections"]!!.jsonObject.keys, "a vector section has no Kotlin check")
    }
}
