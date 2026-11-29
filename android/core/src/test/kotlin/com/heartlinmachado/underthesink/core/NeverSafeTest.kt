package com.heartlinmachado.underthesink.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Mirrors packages/sink-core/test/locales.test.ts: no string in any language claims "safe". */
class NeverSafeTest {
    private fun strings(o: JsonElement): List<String> = when (o) {
        is JsonObject -> o.values.flatMap(::strings)
        is kotlinx.serialization.json.JsonArray -> o.flatMap(::strings)
        else -> if (o is kotlinx.serialization.json.JsonPrimitive && o.isString) listOf(o.content) else emptyList()
    }

    private val samples = mapOf(
        "es" to listOf("Es seguro mezclarlos", "No pasa nada", "sin peligro"),
        "nl" to listOf("Dat is veilig", "geen probleem", "kan geen kwaad"),
        "fr" to listOf("C'est sûr", "sans danger", "pas de problème"),
        "de" to listOf("Das ist sicher", "kein Problem", "unbedenklich"),
        "zh" to listOf("这是安全的", "没问题"),
        "ja" to listOf("安全です", "大丈夫です"),
        "hi" to listOf("यह सुरक्षित है"),
    )

    @Test
    fun reviewedLocales() {
        assertEquals(listOf("en", "es", "nl", "fr", "de"), ANSWER_LANGS.filter { LOCALES[it]!!.reviewed })
        for (l in listOf("zh", "ja", "hi")) assertTrue(safetyStrings(l) === ENGLISH_SAFETY, l)
    }

    @Test
    fun everyLocaleStringIsNotASafetyClaim() {
        for (lang in ANSWER_LANGS) {
            val all = strings(safetyStrings(lang).toJson()) + strings(LOCALES[lang]!!.ui.toJson())
            assertTrue(all.size > 40, lang)
            assertEquals(emptyList(), all.filter(::containsSafetyClaim), "$lang locale strings")
            for (s in samples[lang] ?: emptyList()) assertTrue(containsSafetyClaim(s), "$lang banned list misses: $s")
            if (lang != "en") assertTrue(NEVER_SAFE_BY_LANG[lang]!!.isNotEmpty(), lang)
        }
    }

    @Test
    fun everyLocalizedAnswerInTheVectorsIsNotASafetyClaim() {
        var n = 0
        for (section in listOf("localizeAnswer", "pairQuestion", "askLocalized")) {
            for (c in VectorsTest.section(section)) {
                val shown = c.jsonObject["out"]!!.jsonObject["shownText"]!!.jsonArray.map { it.jsonPrimitive.content }
                assertEquals(emptyList(), shown.filter(::containsSafetyClaim), "$section: ${c.jsonObject["in"].toString().take(200)}")
                n += shown.size
            }
        }
        assertTrue(n > 1000, "too few localized strings: $n")
    }

    @Test
    fun theNineMustDontPairsInEveryLanguage() {
        val all = VectorsTest.shelves["ALL"]!!
        fun r(id: String) = VectorsTest.products[id]!!
        val pairs = listOf(
            "us-bleach" to "nl-descaler", "us-bleach" to "us-glass", "us-bleach" to "x-alcohol", "us-bleach" to "x-peroxide",
            "x-peroxide" to "nl-descaler", "x-drain-1" to "x-drain-2", "us-bleach" to "us-toilet",
            "nl-bleach-gel" to "nl-descaler", "nl-bleach-gel" to "nl-lactic",
        )
        for (lang in ANSWER_LANGS) for ((a, b) in pairs) {
            val q = fill(LOCALES[lang]!!.ui.pairQuestion, mapOf("a" to r(a).name, "b" to r(b).name))
            val loc = localizeAnswer(composeAnswer(q, all, null), lang)
            val mix = loc.answer.sections.filterIsInstance<AskSection.Mix>().firstOrNull()
            assertEquals("dont_use_together", mix?.verdict, q)
            assertEquals(safetyStrings(lang).dontUseTogether, mix?.headline, q)
            assertEquals(emptyList(), shownText(loc.answer).filter(::containsSafetyClaim), q)
            assertEquals(emptyList(), loc.untranslated, q)
        }
    }
}
