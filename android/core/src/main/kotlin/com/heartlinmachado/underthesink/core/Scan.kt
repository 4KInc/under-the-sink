// Port of packages/sink-core/src/scan.ts. The cloud reads one product's photos into a record;
// fromRawLabel() validates and normalises whatever comes back (missing or malformed → "unknown"
// with confidence 0, never a guess).
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

val LABEL_PROMPT: String = """You are reading the label of ONE household cleaning or pest-control product from its photos (front, back, sometimes a side). Read only what is printed. Never use what you remember about a brand.

Return JSON with:
- name: a short generic name in English, NEVER a brand ("chlorine bleach", "toilet descaler", "glass cleaner").
- productType: what the product is for, in plain English.
- activeIngredients: ingredients as printed (any list headed active ingredients, ingredients, contains, bevat, ingrediënten). Copy names exactly. Empty if none is printed.
- hazardClasses: every class that applies, from the printed ingredients and warnings:
  hypochlorite (sodium/calcium hypochlorite, "bleach", "chlorine", "javel", "bleek", "chloor"),
  acid (hydrochloric, sulfuric, phosphoric, citric, lactic, formic, sulfamic, acetic acid, vinegar, "zuur", "ontkalker"/descaler, toilet bowl acids),
  ammonia (ammonia, ammonium hydroxide; NOT quaternary ammonium compounds),
  alcohol (ethanol, isopropanol, "alcohol" as a solvent). NOT alcohol: ethoxylated alcohols, alcohol ethoxylates, "alcoholen … geëthoxyleerd", fatty alcohols, C9-C15 alcohols ethoxylated; these are surfactants (enzyme_or_surfactant).
  hydrogen_peroxide (hydrogen peroxide, "waterstofperoxide", peroxide bleach),
  quaternary_ammonium (benzalkonium chloride, alkyl dimethyl benzyl ammonium chloride, didecyldimethylammonium chloride, "quats"),
  solvent (glycol ethers, petroleum distillates, propellants such as butane/propane, limonene used as a solvent),
  pesticide (any insecticide or pesticide active, including plant oils sold as insect control),
  enzyme_or_surfactant (only soaps, surfactants or enzymes and nothing in the classes above),
  unknown (you cannot tell from what is printed).
  A product can have several classes. Use unknown rather than guessing.
- hazardEvidence: the exact printed words that made you choose each class, e.g. "sodium hypochlorite" or "contains hydrochloric acid". Empty string if unknown.
- isDrainCleaner: true only if the label says it unclogs or opens drains.
- signalWord: the hazard signal word exactly as printed, in its own language: US DANGER, WARNING or CAUTION; EU (printed on its own, usually under or beside the pictograms) e.g. Gevaar, Waarschuwing, Danger, Attention, Gefahr, Achtung, Peligro, Atención. Only a standalone signal word, not "Attention!" or "Let op!" starting a sentence. null if none is printed.
- pictograms: GHS pictogram codes you can SEE (GHS01 explosive, GHS02 flame, GHS03 oxidiser, GHS04 gas cylinder, GHS05 corrosion, GHS06 skull, GHS07 exclamation mark, GHS08 health hazard, GHS09 environment). Empty if none.
- hStatements: EU hazard statements printed with or without their code (H314, H318, H319, H315, H400, H411, EUH031, EUH206, EUH208…). code (or "" if no code is printed), original text exactly as printed, english meaning.
- mixingWarnings: every printed warning about mixing or using with other products or releasing gas ("Do not mix with…", "Niet gebruiken in combinatie met andere producten", "Kan gevaarlijke gassen (chloor) vrijkomen", EUH206, EUH031). original exactly as printed, language (BCP 47), english meaning. If the label is bilingual, give each language version.
- firstAid: printed first-aid instructions (FIRST AID, "Bij inslikken", "Bij contact met de ogen"…), one entry per printed sentence or line. original, language, english.
- storage: printed storage and keep-away text ("Keep out of reach of children", "Buiten bereik van kinderen houden", "Store in a cool place"…). original, language, english.
- language: the main language of the label (BCP 47).
- region: "US" if the label shows US-style signal words/EPA/Poison Control or US units; "EU" if it shows EU pictograms, H-statements or an EU address; else "other".
- appearance: what the FRONT of the product looks like, so a person can say "the orange one" or "the spray": colors (1–3 main colours of the bottle, liquid or main print, from: ${COLORS.joinToString(", ")}; "clear" for see-through), container (${CONTAINERS.joinToString(", ")}), scent (a printed scent or flavour word in English, lower case, e.g. "lemon", "lavender"; "" if none), size (the printed net amount exactly as printed, e.g. "750 ml", "32 FL OZ", "1 L"; "" if none).
- confidence: for each field above, 0 to 1: how sure you are that you read it fully and correctly. Use below 0.5 if the text is blurred, cut off, curved out of view or too small to read.
- unreadable: describe any part of the label you could not read (blurred, cut off, glare), or "".

Copy printed text exactly, including accents and capitals. Do not translate inside "original". Do not summarise warnings into one line when the label prints several."""

private val CONF_FIELDS = listOf(
    "productType", "activeIngredients", "hazardClasses", "isDrainCleaner", "signalWord", "pictograms",
    "hStatements", "mixingWarnings", "firstAid", "storage",
)

private fun t(type: String) = obj("type" to str(type))
private fun enumOf(values: List<String>) = obj("type" to str("string"), "enum" to JsonUtil.strs(values))
private val LINE_PROPS = listOf("original" to t("string"), "language" to t("string"), "english" to t("string"))
private val LINE = obj(
    "type" to str("object"),
    "properties" to obj(*LINE_PROPS.toTypedArray()),
    "required" to JsonUtil.strs(listOf("original", "language", "english")),
)

val LABEL_SCHEMA: JsonObject = obj(
    "type" to str("object"),
    "properties" to obj(
        "name" to t("string"),
        "productType" to t("string"),
        "activeIngredients" to obj("type" to str("array"), "items" to t("string")),
        "hazardClasses" to obj("type" to str("array"), "items" to enumOf(HAZARD_CLASSES)),
        "hazardEvidence" to t("string"),
        "isDrainCleaner" to t("boolean"),
        "signalWord" to obj("type" to JsonUtil.strs(listOf("string", "null"))),
        "pictograms" to obj("type" to str("array"), "items" to t("string")),
        "hStatements" to obj(
            "type" to str("array"),
            "items" to obj(
                "type" to str("object"),
                "properties" to obj("code" to t("string"), *LINE_PROPS.toTypedArray()),
                "required" to JsonUtil.strs(listOf("code", "original", "language", "english")),
            ),
        ),
        "mixingWarnings" to obj("type" to str("array"), "items" to LINE),
        "firstAid" to obj("type" to str("array"), "items" to LINE),
        "storage" to obj("type" to str("array"), "items" to LINE),
        "language" to t("string"),
        "region" to enumOf(listOf("US", "EU", "other")),
        "appearance" to obj(
            "type" to str("object"),
            "properties" to obj(
                "colors" to obj("type" to str("array"), "items" to enumOf(COLORS)),
                "container" to enumOf(CONTAINERS),
                "scent" to t("string"),
                "size" to t("string"),
            ),
            "required" to JsonUtil.strs(listOf("colors", "container", "scent", "size")),
        ),
        "confidence" to obj(
            "type" to str("object"),
            "properties" to obj(*CONF_FIELDS.map { it to t("number") }.toTypedArray()),
            "required" to JsonUtil.strs(CONF_FIELDS),
        ),
        "unreadable" to t("string"),
    ),
    "required" to JsonUtil.strs(
        listOf(
            "name", "productType", "activeIngredients", "hazardClasses", "hazardEvidence", "isDrainCleaner",
            "signalWord", "pictograms", "hStatements", "mixingWarnings", "firstAid", "storage", "language",
            "region", "appearance", "confidence", "unreadable",
        ),
    ),
)

private fun jstr(v: JsonElement?): String = JsonUtil.stringOrNull(v)?.let { Js.trim(nfc(it)) } ?: ""
private fun jstrs(v: JsonElement?): List<String> =
    if (v is JsonArray) v.map { jstr(it) }.filter { it.isNotEmpty() } else emptyList()

private fun conf(raw: JsonElement?, field: String): Double {
    val c = if (raw is JsonObject) JsonUtil.numberOrNull(raw[field]) else null
    if (c == null || c.isNaN() || c.isInfinite()) return 0.0
    val v = if (c > 1) c / 100 else c
    return Math.min(1.0, Math.max(0.0, v))
}

private fun line(v: JsonElement?, fallbackLang: String): PrintedLine? {
    if (v !is JsonObject) return null
    val original = jstr(v["original"])
    if (original.isEmpty()) return null
    val language = jstr(v["language"]).ifEmpty { fallbackLang }
    val english = jstr(v["english"]).ifEmpty { if (language.startsWith("en")) original else "" }
    return PrintedLine(original, language, english)
}

private fun lines(v: JsonElement?, lang: String): List<PrintedLine> =
    if (v is JsonArray) v.mapNotNull { line(it, lang) } else emptyList()

private val GHS = Js.re("^GHS0[1-9]$")

private val SIGNAL_MAP: Map<String, String> = mapOf(
    "danger" to "DANGER", "gevaar" to "DANGER", "gefahr" to "DANGER", "peligro" to "DANGER",
    "pericolo" to "DANGER", "perigo" to "DANGER", "fara" to "DANGER", "niebezpieczeństwo" to "DANGER",
    "warning" to "WARNING", "waarschuwing" to "WARNING", "attention" to "WARNING", "achtung" to "WARNING",
    "atención" to "WARNING", "atencion" to "WARNING", "attenzione" to "WARNING", "atenção" to "WARNING",
    "varning" to "WARNING", "uwaga" to "WARNING",
    "caution" to "CAUTION", "precaución" to "CAUTION", "precaucion" to "CAUTION",
)

private val NOT_LETTER = Js.re("[^\\p{L}]", "gu")

/** Printed signal words → the US scale; anything not listed is null. */
fun signalWordFor(printed: String?): String? {
    @Suppress("NAME_SHADOWING") val printed = printed?.let(::nfc)
    if (printed.isNullOrEmpty()) return null
    val key = Js.replaceAll(Js.lower(printed), NOT_LETTER, "")
    return SIGNAL_MAP[key]
}

private val SIZE = Js.re("""(\d+(?:[.,]\d+)?)\s*(ml|l|liter|litre|fl\.?\s*oz|oz)(?![\p{L}\p{N}])""", "iu")
private val DOT_SPACE = Js.re("""[.\s]""", "g")

/** "750 ml", "32 FL OZ", "1,5 L" → millilitres; null if there is no amount. */
fun sizeToMl(printed: String): Double? {
    @Suppress("NAME_SHADOWING") val printed = nfc(printed)
    val m = SIZE.find(printed) ?: return null
    val n = Js.replaceFirst(m.groupValues[1], ",", ".").toDouble()
    val unit = Js.replaceAll(Js.lower(m.groupValues[2]), DOT_SPACE, "")
    val ml = if (unit == "ml") n else if (unit.startsWith("l")) n * 1000 else n * 29.5735
    return Js.round(ml)
}

private fun appearance(v: JsonElement?): Appearance? {
    if (v !is JsonObject) return null
    val colors = LinkedHashSet(jstrs(v["colors"]).map { Js.lower(it) }).filter { it in COLORS }
    val ct = jstr(v["container"])
    return Appearance(
        colors = colors,
        container = if (ct in CONTAINERS) ct else "other",
        scent = Js.lower(jstr(v["scent"])),
        sizeMl = sizeToMl(jstr(v["size"])),
    )
}

/**
 * Validate and normalise the model's JSON (TS returns a `ScannedLabel`: the record plus
 * `hazardEvidence` and `unreadable`, set here). Never throws on bad content; only on a non-object.
 */
fun fromRawLabel(raw: JsonElement?, id: String): LabelRecord {
    if (raw !is JsonObject) throw IllegalArgumentException("The label reader returned no record.")
    val c = raw["confidence"]
    val language = jstr(raw["language"]).ifEmpty { "und" }

    var classes = LinkedHashSet(jstrs(raw["hazardClasses"]).filter { it in HAZARD_CLASSES }).toList()
    if (classes.isEmpty()) classes = listOf("unknown")
    val classConf = if (classes.size == 1 && classes[0] == "unknown") 0.0 else conf(c, "hazardClasses")

    val printedSignal = jstr(raw["signalWord"]).ifEmpty { null }
    val signal = signalWordFor(printedSignal)

    val hsRaw = raw["hStatements"]
    val hs = if (hsRaw is JsonArray) {
        hsRaw.mapNotNull { h ->
            val l = line(h, language)
            if (l != null && h is JsonObject) HStatement(Js.upper(jstr(h["code"])), l.original, l.language, l.english) else null
        }
    } else {
        emptyList()
    }

    val region = JsonUtil.stringOrNull(raw["region"])
    val cited = jstr(raw["hazardEvidence"])
    return requireEvidence(LabelRecord(
        id = id,
        name = jstr(raw["name"]).ifEmpty { "unnamed product" },
        productType = Conf(jstr(raw["productType"]), conf(c, "productType")),
        activeIngredients = Conf(jstrs(raw["activeIngredients"]), conf(c, "activeIngredients")),
        hazardClasses = Conf(classes, classConf),
        isDrainCleaner = Conf(JsonUtil.isTrue(raw["isDrainCleaner"]), conf(c, "isDrainCleaner")),
        signalWord = SignalWordField(signal, printedSignal, conf(c, "signalWord")),
        pictograms = Conf(
            LinkedHashSet(jstrs(raw["pictograms"]).map { Js.upper(it) }).filter { GHS.containsMatchIn(it) },
            conf(c, "pictograms"),
        ),
        hStatements = Conf(hs, conf(c, "hStatements")),
        mixingWarnings = Conf(lines(raw["mixingWarnings"], language), conf(c, "mixingWarnings")),
        firstAid = Conf(lines(raw["firstAid"], language), conf(c, "firstAid")),
        storage = Conf(lines(raw["storage"], language), conf(c, "storage")),
        language = language,
        region = if (region == "US" || region == "EU") region else "other",
        hazardEvidence = cited,
        unreadable = jstr(raw["unreadable"]),
        appearance = appearance(raw["appearance"]),
    ), cited)
}
