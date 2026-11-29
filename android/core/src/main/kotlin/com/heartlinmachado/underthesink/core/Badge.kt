// Port of packages/sink-core/src/badge.ts. The one hazard badge on a shelf card. Display only.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import kotlinx.serialization.json.JsonObject

data class HazardBadge(
    /** "danger" | "warning" | "plain" | "uncertain" */
    val tone: String,
    /** What the badge says ("DANGER", "Corrosive", "Check label"). */
    val label: String,
    /** The signal word exactly as printed when it differs from `label` ("Gevaar"). */
    val printed: String?,
    /** "diamond" | "triangle" | null: shape cue so colour is never the only signal. */
    val icon: String?,
) {
    fun toJson(): JsonObject = obj("tone" to str(tone), "label" to str(label), "printed" to str(printed), "icon" to str(icon))
}

private val PICTOGRAMS = listOf(
    Triple("GHS06", "Toxic", "danger"),
    Triple("GHS05", "Corrosive", "danger"),
    Triple("GHS08", "Health hazard", "danger"),
    Triple("GHS07", "Irritant", "warning"),
    Triple("GHS09", "Environment", "warning"),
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
    if (isUncertain(r)) return HazardBadge("uncertain", "Can't confirm", null, null)
    val s = r.signalWord
    if (!s.value.isNullOrEmpty()) {
        val tone = if (s.value == "DANGER") "danger" else if (s.value == "WARNING") "warning" else "plain"
        val printed = if (!s.printed.isNullOrEmpty() && Js.upper(s.printed) != s.value) s.printed else null
        return HazardBadge(tone, s.value, printed, icon(tone))
    }
    val codes = r.pictograms.value.map(::ghs).toSet()
    val pic = PICTOGRAMS.firstOrNull { it.first in codes }
    if (pic != null) return HazardBadge(pic.third, pic.second, null, icon(pic.third))
    val strong = r.hazardClasses.value.any { it == "hypochlorite" || it == "acid" || it == "ammonia" }
    if (strong || r.isDrainCleaner.value) return HazardBadge("warning", "Check label", null, "triangle")
    return null
}
