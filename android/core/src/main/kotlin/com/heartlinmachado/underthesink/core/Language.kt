// Port of packages/sink-core/src/language.ts. The question's language by plain code (never the
// model): the script first, then a stop-word count for the Latin-script languages.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.num
import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import kotlinx.serialization.json.JsonObject

val LANGUAGES: List<String> = listOf("en", "nl", "de", "fr", "es", "it", "pt", "zh", "ja", "hi", "other")

private val STOP: Map<String, List<String>> = linkedMapOf(
    "en" to listOf(
        "the", "and", "can", "i", "my", "with", "is", "it", "what", "do", "of", "these", "to", "a", "on", "in",
        "together", "use", "should",
    ),
    "nl" to listOf(
        "de", "het", "een", "en", "ik", "mijn", "mag", "met", "is", "wat", "moet", "samen", "gebruiken", "kan",
        "van", "niet", "kind", "naast", "welke", "deze", "aan", "heeft", "er", "iets",
    ),
    "de" to listOf(
        "der", "die", "das", "und", "ich", "mein", "kann", "mit", "ist", "was", "zusammen", "nicht", "darf", "kind",
        "ein", "eine", "den", "dem", "auf", "wenn", "tun", "soll", "sollte", "diese", "welche", "man", "es", "in",
        "etwas", "hat", "benutzen", "verwenden",
    ),
    "fr" to listOf(
        "le", "la", "les", "et", "je", "mon", "ma", "avec", "est", "que", "ensemble", "peut", "puis", "enfant",
        "un", "une", "des", "du", "je", "dois", "faire", "quoi", "si", "il", "elle", "dans", "sur", "ces",
        "lesquels", "quelque", "chose", "faut", "utiliser", "mélanger",
    ),
    "es" to listOf(
        "el", "la", "los", "y", "yo", "mi", "con", "es", "que", "juntos", "puedo", "niño", "niña", "hijo", "hija",
        "un", "una", "usar", "qué", "hago", "si", "del", "las", "estos", "estas", "cuáles", "cuál", "se", "le",
        "lo", "pasa", "debo", "hay", "algo", "tengo", "cuidado", "mezclar", "guardar",
    ),
    "it" to listOf("il", "lo", "la", "e", "io", "mio", "con", "è", "che", "insieme", "posso", "bambino", "un", "una", "usare"),
    "pt" to listOf("o", "a", "os", "e", "eu", "meu", "com", "é", "que", "juntos", "posso", "criança", "um", "uma", "usar"),
)

data class LanguageGuess(
    val language: String,
    /** Stop words matched (non-Latin scripts: 9, a script is decisive). */
    val score: Int,
    /** How far ahead of the runner-up (0 = a tie: not decided). */
    val margin: Int,
) {
    fun toJson(): JsonObject = obj("language" to str(language), "score" to num(score.toDouble()), "margin" to num(margin.toDouble()))
}

private val NOT_LETTER = Js.re("[^\\p{L}]", "gu")
private val KANA = Js.re("[\\p{Script=Hiragana}\\p{Script=Katakana}]", "gu")
private val HAN = Js.re("\\p{Script=Han}", "gu")
private val DEVA = Js.re("\\p{Script=Devanagari}", "gu")
private val LATIN = Js.re("\\p{Script=Latin}", "gu")
private val NOT_LETTER_RUN = Js.re("[^\\p{L}]+", "u")

/** The language plus how sure plain code is ("short or ambiguous" = score < 2 or margin 0). */
fun guessLanguage(text: String): LanguageGuess {
    @Suppress("NAME_SHADOWING") val text = nfc(text)
    val none = LanguageGuess("other", 0, 0)
    val letters = Js.replaceAll(text, NOT_LETTER, "")
    if (letters.isEmpty()) return none
    fun count(re: Regex) = Js.replaceAll(letters, re, "").length
    val n = letters.length.toDouble()
    val kana = letters.length - count(KANA)
    val han = letters.length - count(HAN)
    val deva = letters.length - count(DEVA)
    val latin = letters.length - count(LATIN)
    if (deva / n >= 0.5) return LanguageGuess("hi", 9, 9)
    if ((kana + han) / n >= 0.5) return LanguageGuess(if (kana > 0) "ja" else "zh", 9, 9)
    if (latin / n < 0.5) return none
    val words = Js.split(Js.lower(text), NOT_LETTER_RUN).filter { it.isNotEmpty() }
    val scores = STOP.entries.map { (lang, list) -> lang to words.count { it in list } }.sortedWith { x, y -> y.second - x.second }
    val first = scores[0]
    if (first.second == 0) return none
    return LanguageGuess(first.first, first.second, first.second - scores[1].second)
}

fun detectLanguage(text: String): String = guessLanguage(text).language
