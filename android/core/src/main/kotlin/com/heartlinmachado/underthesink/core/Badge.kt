// Port of packages/sink-core/src/badge.ts. The one hazard badge on a shelf card. Display only.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import kotlinx.serialization.json.JsonObject

data class HazardBadge(
    /** "danger" | "warning" | "plain" | "uncertain" */
    val tone: String,
    /** What the badge says in English ("DANGER", "Corrosive", "Check label"). */
    val label: String,
    /** The same in the app language: a `SafetyStrings` key ("badgeDanger"). */
    val word: String,
    /** The signal word exactly as printed on this label ("Gevaar", "DANGER"), if it was read. */
    val printed: String?,
    /** "diamond" | "triangle" | null: shape cue so colour is never the only signal. */
    val icon: String?,
) {
    fun toJson(): JsonObject =
        obj("tone" to str(tone), "label" to str(label), "word" to str(word), "printed" to str(printed), "icon" to str(icon))
}

data class BadgeLines(val main: String, val sub: String?) {
    fun toJson(): JsonObject = obj("main" to str(main), "sub" to str(sub))
}

private data class Pic(val code: String, val label: String, val tone: String, val word: String)

private val PICTOGRAMS = listOf(
    Pic("GHS06", "Toxic", "danger", "badgeToxic"),
    Pic("GHS05", "Corrosive", "danger", "badgeCorrosive"),
    Pic("GHS08", "Health hazard", "danger", "badgeHealth"),
    Pic("GHS07", "Irritant", "warning", "badgeIrritant"),
    Pic("GHS09", "Environment", "warning", "badgeEnvironment"),
)

private val DIGITS = Js.re("(\\d{1,2})")

private fun ghs(code: String): String {
    val n = DIGITS.find(code)?.groupValues?.get(1) ?: return ""
    return "GHS" + n.padStart(2, '0')
}

private fun icon(tone: String): String? = when (tone) {
    "danger" -> "diamond"
    "warning" -> "triangle"
    else -> null
}

fun hazardBadge(r: LabelRecord): HazardBadge? {
    if (isUncertain(r)) return HazardBadge("uncertain", "Can't confirm", "badgeCantConfirm", null, null)
    val s = r.signalWord
    if (!s.value.isNullOrEmpty()) {
        val tone = if (s.value == "DANGER") "danger" else if (s.value == "WARNING") "warning" else "plain"
        val word = if (s.value == "DANGER") "badgeDanger" else if (s.value == "WARNING") "badgeWarning" else "badgeCaution"
        val printed = s.printed?.let { Js.trim(it) }?.takeIf { it.isNotEmpty() }
        return HazardBadge(tone, s.value, word, printed, icon(tone))
    }
    val codes = r.pictograms.value.map(::ghs).toSet()
    val pic = PICTOGRAMS.firstOrNull { it.code in codes }
    if (pic != null) return HazardBadge(pic.tone, pic.label, pic.word, null, icon(pic.tone))
    val strong = r.hazardClasses.value.any { it == "hypochlorite" || it == "acid" || it == "ammonia" }
    if (strong || r.isDrainCleaner.value) return HazardBadge("warning", "Check label", "badgeCheck", null, "triangle")
    return null
}

/** The printed signal word first; the app language's word underneath when it differs (TS `badgeLines`). */
fun badgeLines(b: HazardBadge, safety: SafetyStrings): BadgeLines {
    val own = safety.plain()[b.word] ?: error("no badge word ${b.word}")
    val printed = b.printed ?: return BadgeLines(own, null)
    fun fold(t: String) = Js.lower(nfc(t))
    return BadgeLines(printed, if (fold(printed) == fold(own)) null else own)
}
