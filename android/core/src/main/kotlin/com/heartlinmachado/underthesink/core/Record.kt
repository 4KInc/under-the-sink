// Port of packages/sink-core/src/record.ts. The label record: what the cloud read from one
// product's front and back photos. toJson()/fromJson() use exactly the web's JSON format.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.arr
import com.heartlinmachado.underthesink.core.JsonUtil.bool
import com.heartlinmachado.underthesink.core.JsonUtil.num
import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.str
import com.heartlinmachado.underthesink.core.JsonUtil.strs
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

val HAZARD_CLASSES: List<String> = listOf(
    "hypochlorite", "acid", "ammonia", "alcohol", "hydrogen_peroxide", "quaternary_ammonium",
    "solvent", "pesticide", "enzyme_or_surfactant", "unknown",
)

val SIGNAL_WORDS: List<String> = listOf("DANGER", "WARNING", "CAUTION")

/** The safety layer treats any confidence below this as unknown. */
const val LOW_CONFIDENCE = 0.7

val COLORS: List<String> = listOf(
    "red", "orange", "yellow", "green", "blue", "purple", "pink", "white", "clear", "black",
    "brown", "silver", "gray",
)

val CONTAINERS: List<String> = listOf(
    "spray", "squeeze_bottle", "bottle", "jug", "gel_bottle", "aerosol", "pump", "wipes", "pods",
    "tub", "box", "refill_pouch", "other",
)

/** Printed text kept exactly as on the label, plus a short English meaning. */
data class PrintedLine(val original: String, val language: String, val english: String) {
    fun toJson(): JsonObject = obj("original" to str(original), "language" to str(language), "english" to str(english))

    companion object {
        fun fromJson(e: JsonElement): PrintedLine {
            val o = e.jsonObject
            return PrintedLine(o.s("original"), o.s("language"), o.s("english"))
        }
    }
}

/** An EU H-statement: a printed line with its code ("EUH031"). */
data class HStatement(val code: String, val original: String, val language: String, val english: String) {
    val line: PrintedLine get() = PrintedLine(original, language, english)

    fun toJson(): JsonObject =
        obj("code" to str(code), "original" to str(original), "language" to str(language), "english" to str(english))

    companion object {
        fun fromJson(e: JsonElement): HStatement {
            val o = e.jsonObject
            return HStatement(o.s("code"), o.s("original"), o.s("language"), o.s("english"))
        }
    }
}

/** `{ value, confidence }`. */
data class Conf<T>(val value: T, val confidence: Double)

data class SignalWordField(val value: String?, val printed: String?, val confidence: Double) {
    fun toJson(): JsonObject = obj("value" to str(value), "printed" to str(printed), "confidence" to num(confidence))
}

/** What the front looks like. Never used for safety. */
data class Appearance(val colors: List<String>, val container: String, val scent: String, val sizeMl: Double?) {
    fun toJson(): JsonObject =
        obj("colors" to strs(colors), "container" to str(container), "scent" to str(scent), "sizeMl" to num(sizeMl))

    companion object {
        fun fromJson(e: JsonElement): Appearance {
            val o = e.jsonObject
            return Appearance(
                o["colors"]!!.jsonArray.map { it.jsonPrimitive.content },
                o.s("container"),
                o.s("scent"),
                JsonUtil.numberOrNull(o["sizeMl"]),
            )
        }
    }
}

/**
 * One product's label. `hazardEvidence` and `unreadable` are what only the scan knows (TS
 * `ScannedLabel`); they are null on records that didn't come straight from `fromRawLabel`.
 */
data class LabelRecord(
    val id: String,
    /** Generic working name, never a brand. */
    val name: String,
    val productType: Conf<String>,
    val activeIngredients: Conf<List<String>>,
    val hazardClasses: Conf<List<String>>,
    val isDrainCleaner: Conf<Boolean>,
    val signalWord: SignalWordField,
    val pictograms: Conf<List<String>>,
    val hStatements: Conf<List<HStatement>>,
    val mixingWarnings: Conf<List<PrintedLine>>,
    val firstAid: Conf<List<PrintedLine>>,
    val storage: Conf<List<PrintedLine>>,
    val language: String,
    /** "US" | "EU" | "other". */
    val region: String,
    val appearance: Appearance? = null,
    /** Generic name in other languages ({ es: "lejía con cloro" }). Display only. */
    val names: Map<String, String>? = null,
    val hazardEvidence: String? = null,
    val unreadable: String? = null,
    /** Set by the evidence rule on cloud reads: what justified each kept class. */
    val hazardBasis: List<HazardBasis>? = null,
    /** Claimed classes without printed evidence (now "unknown"). */
    val hazardDropped: List<String>? = null,
) {
    fun toJson(): JsonObject {
        fun lines(c: Conf<List<PrintedLine>>) = obj("value" to arr(c.value.map { it.toJson() }), "confidence" to num(c.confidence))
        fun list(c: Conf<List<String>>) = obj("value" to strs(c.value), "confidence" to num(c.confidence))
        return obj(
            "id" to str(id),
            "name" to str(name),
            "productType" to obj("value" to str(productType.value), "confidence" to num(productType.confidence)),
            "activeIngredients" to list(activeIngredients),
            "hazardClasses" to list(hazardClasses),
            "isDrainCleaner" to obj("value" to bool(isDrainCleaner.value), "confidence" to num(isDrainCleaner.confidence)),
            "signalWord" to signalWord.toJson(),
            "pictograms" to list(pictograms),
            "hStatements" to obj("value" to arr(hStatements.value.map { it.toJson() }), "confidence" to num(hStatements.confidence)),
            "mixingWarnings" to lines(mixingWarnings),
            "firstAid" to lines(firstAid),
            "storage" to lines(storage),
            "language" to str(language),
            "region" to str(region),
            "hazardEvidence" to hazardEvidence?.let { str(it) },
            "unreadable" to unreadable?.let { str(it) },
            "appearance" to appearance?.toJson(),
            "names" to names?.let { JsonUtil.strMap(it) },
            "hazardBasis" to hazardBasis?.let { b -> arr(b.map { it.toJson() }) },
            "hazardDropped" to hazardDropped?.let { strs(it) },
        )
    }

    companion object {
        /** A record in the web's JSON format (saved shelves, sample shelves' records). */
        fun fromJson(e: JsonElement): LabelRecord {
            val o = e.jsonObject
            fun conf(k: String) = o[k]!!.jsonObject["confidence"]!!.jsonPrimitive.content.toDouble()
            fun value(k: String) = o[k]!!.jsonObject["value"]!!
            fun strList(k: String) = value(k).jsonArray.map { it.jsonPrimitive.content }
            fun lines(k: String) = Conf(value(k).jsonArray.map { PrintedLine.fromJson(it) }, conf(k))
            val sw = o["signalWord"]!!.jsonObject
            return LabelRecord(
                id = o.s("id"),
                name = o.s("name"),
                productType = Conf(value("productType").jsonPrimitive.content, conf("productType")),
                activeIngredients = Conf(strList("activeIngredients"), conf("activeIngredients")),
                hazardClasses = Conf(strList("hazardClasses"), conf("hazardClasses")),
                isDrainCleaner = Conf(JsonUtil.isTrue(value("isDrainCleaner")), conf("isDrainCleaner")),
                signalWord = SignalWordField(
                    JsonUtil.stringOrNull(sw["value"]),
                    JsonUtil.stringOrNull(sw["printed"]),
                    sw["confidence"]!!.jsonPrimitive.content.toDouble(),
                ),
                pictograms = Conf(strList("pictograms"), conf("pictograms")),
                hStatements = Conf(value("hStatements").jsonArray.map { HStatement.fromJson(it) }, conf("hStatements")),
                mixingWarnings = lines("mixingWarnings"),
                firstAid = lines("firstAid"),
                storage = lines("storage"),
                language = o.s("language"),
                region = o.s("region"),
                appearance = (o["appearance"] as? JsonObject)?.let { Appearance.fromJson(it) },
                names = (o["names"] as? JsonObject)?.let { n ->
                    n.entries.filter { JsonUtil.isString(it.value) }.associate { it.key to it.value.jsonPrimitive.content }
                },
                hazardEvidence = JsonUtil.stringOrNull(o["hazardEvidence"]),
                unreadable = JsonUtil.stringOrNull(o["unreadable"]),
                hazardBasis = (o["hazardBasis"] as? JsonArray)?.map { HazardBasis.fromJson(it) },
                hazardDropped = (o["hazardDropped"] as? JsonArray)?.map { it.jsonPrimitive.content },
            )
        }
    }
}

internal fun JsonObject.s(k: String): String = (this[k] as JsonPrimitive).content

internal fun JsonArray.strings(): List<String> = map { it.jsonPrimitive.content }
