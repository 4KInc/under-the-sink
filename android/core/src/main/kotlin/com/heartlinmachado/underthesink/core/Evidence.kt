// Port of packages/sink-core/src/evidence.ts. The evidence rule, run on every cloud label record in
// fromRawLabel: a claimed hazard class is kept only with printed evidence for it (signal word, a
// pictogram that covers it, a hazard statement or "do not mix" warning naming it, or a printed
// ingredient that maps to it); anything else becomes "unknown". Never upgrades.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Why a class was kept: the printed thing that supports it. */
data class HazardBasis(val hazardClass: String, val source: String, val text: String) {
    fun toJson(): JsonObject = obj("hazardClass" to str(hazardClass), "source" to str(source), "text" to str(text))

    companion object {
        fun fromJson(e: JsonElement): HazardBasis {
            val o = e.jsonObject
            return HazardBasis(o["hazardClass"]!!.jsonPrimitive.content, o["source"]!!.jsonPrimitive.content, o["text"]!!.jsonPrimitive.content)
        }
    }
}

/** Printed ingredient words → class (same patterns as the web). */
val INGREDIENT_WORDS: Map<String, String> = linkedMapOf(
    "hypochlorite" to """hypochlori|chlorine[ -]based bleach|op chloor gebaseerde|chloorbleek|aktivchlor|actief chloor|chlore actif|cloro activo|(?<!oxygen[ -])(?<!zuurstof)bleach(?!ing)|javel|lej[ií]a""",
    "acid" to """(?<![\p{L}])acid(?!ity)|acide|[áa]cido|zuur(?!stof)|zure(?!n?stof)|s[äa]ure|vinegar|azijn|vinaigre|essig|vinagre|hydrogeenchloride|hydrogen chloride|chlorwasserstoff|chlorure d'hydrog""",
    "ammonia" to """(?<![\p{L}])(?:ammonia|ammoniak|ammoniaque|amon[ií]aco)(?![\p{L}])|ammonium ?hydroxide|ammoniumhydroxide|hydroxyde d'ammonium""",
    "alcohol" to """ethanol|isopropanol|propan-2-ol|isopropyl alcohol|alcohol denat|ethylalcohol|ethyl alcohol|spiritus|(?<![\p{L}])(?:alcohol|alkohol|alcool)(?![\p{L}])""",
    "hydrogen_peroxide" to """peroxid|peroxyd|per[óo]xido|percarbona|perborat|zuurstofbleek|oxygen[ -]?(?:based )?bleach|op zuurstof gebaseerde|sauerstoffbleich|actieve zuurstof|active oxygen""",
    "quaternary_ammonium" to """quaternar|(?<![\p{L}])quats?(?![\p{L}])|benzalkonium|ammonium ?chlorid|ammoniumchlorid|chlorure d.{0,30}ammonium|didecyl|dimethyl ?benzyl|cationic surfact|kationische|kationogene|cationische""",
    "solvent" to """solvent|oplosmiddel|l[öo]sungsmittel|disolvente|glycol|butoxy|methoxy|phenoxy|naphtha|petroleum distillate|hydrocarbon|koolwaterstof|isoparaffin|acetone|aceton|limonene""",
    "pesticide" to """pesticid|insecticid|insektizid|insect|permethrin|pyrethr|piperonyl|tetramethrin|imiprothrin|deltamethrin|bifenthrin|geraniol|peppermint oil|cedarwood oil""",
    "enzyme_or_surfactant" to """surfact|tensid|tensio|oppervlakteactie|agents? de surface|anionogen|niet-ionogen|nonionic|non-ionic|anionic|amphoter|sulfonat|sulfate|sulphate|sulfaat|laureth|lauryl|betain|glucosid|ethoxyl|alketh|pareth|enzym|protease|amylase|subtilisin|lipase|detergent""",
)

/** The classes each GHS pictogram can stand for on a household cleaner. */
val PICTOGRAM_CLASSES: Map<String, List<String>> = mapOf(
    "GHS02" to listOf("alcohol", "solvent", "pesticide"),
    "GHS03" to listOf("hypochlorite", "hydrogen_peroxide"),
    "GHS05" to listOf("hypochlorite", "acid", "ammonia", "hydrogen_peroxide", "quaternary_ammonium", "enzyme_or_surfactant"),
    "GHS06" to listOf("pesticide", "ammonia"),
    "GHS07" to listOf(
        "hypochlorite", "acid", "ammonia", "alcohol", "hydrogen_peroxide", "quaternary_ammonium", "solvent", "pesticide",
        "enzyme_or_surfactant",
    ),
    "GHS08" to listOf("solvent", "pesticide"),
    "GHS09" to listOf("hypochlorite", "quaternary_ammonium", "pesticide", "solvent", "ammonia", "acid"),
)

private fun printedLines(r: LabelRecord, cited: String): List<Pair<String, String>> =
    r.hStatements.value.map { h -> "hStatements" to listOf(h.code, h.original, h.english).filter { it.isNotEmpty() }.joinToString(" ") } +
        r.mixingWarnings.value.map { l -> "mixingWarnings" to "${l.original} ${l.english}" } +
        r.activeIngredients.value.map { "activeIngredients" to it } +
        (if (cited.isNotEmpty()) listOf("hazardEvidence" to cited) else emptyList())

/** The first printed evidence for one class (source, text), or null. */
fun evidenceFor(r: LabelRecord, c: String, cited: String = ""): Pair<String, String>? {
    if (c == "unknown") return null
    if (!r.signalWord.printed.isNullOrEmpty() && r.signalWord.value != null) return "signalWord" to r.signalWord.printed
    r.pictograms.value.firstOrNull { c in PICTOGRAM_CLASSES[it].orEmpty() }?.let { return "pictogram" to it }
    val re = Js.re(INGREDIENT_WORDS.getValue(c), "iu")
    for ((source, raw) in printedLines(r, cited)) {
        val text = nfc(raw)
        val named = (source == "hStatements" || source == "mixingWarnings") && c in namedKinds(text)
        if (named || re.containsMatchIn(text)) return source to raw
    }
    return null
}

/** Keep only the claimed classes with printed evidence; the rest become "unknown". */
fun requireEvidence(r: LabelRecord, cited: String = ""): LabelRecord {
    val kept = ArrayList<String>()
    val basis = ArrayList<HazardBasis>()
    val dropped = ArrayList<String>()
    var unknown = false
    for (c in r.hazardClasses.value) {
        if (c == "unknown") { unknown = true; continue }
        val e = evidenceFor(r, c, cited)
        if (e != null) { kept.add(c); basis.add(HazardBasis(c, e.first, e.second)) } else { dropped.add(c); unknown = true }
    }
    val value = kept + (if (unknown) listOf("unknown") else emptyList())
    return r.copy(
        hazardClasses = Conf(value, if (kept.isEmpty()) 0.0 else r.hazardClasses.confidence),
        hazardBasis = basis,
        hazardDropped = dropped,
    )
}
