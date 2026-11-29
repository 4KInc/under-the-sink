package com.heartlinmachado.underthesink

import com.heartlinmachado.underthesink.core.LabelRecord
import com.heartlinmachado.underthesink.core.fromRawLabel
import com.heartlinmachado.underthesink.core.withNames
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

/**
 * A synthetic shelf in the raw scan format (as the cloud label reader returns it). Generic names and
 * paraphrased lines, never copied from a real label.
 */
object TestShelf {
    private const val CONF = """"confidence":{"productType":0.95,"activeIngredients":0.95,"hazardClasses":0.95,"isDrainCleaner":0.95,"signalWord":0.95,"pictograms":0.95,"hStatements":0.95,"mixingWarnings":0.95,"firstAid":0.95,"storage":0.95}"""

    private fun en(t: String) = """{"original":"$t","language":"en","english":"$t"}"""
    private fun nl(t: String, e: String) = """{"original":"$t","language":"nl","english":"$e"}"""

    val RAW: Map<String, String> = linkedMapOf(
        "t-bleach" to """{"name":"chlorine bleach","productType":"bleach cleaner","activeIngredients":["sodium hypochlorite"],"hazardClasses":["hypochlorite"],"hazardEvidence":"sodium hypochlorite","isDrainCleaner":false,"signalWord":"WARNING","pictograms":[],"hStatements":[],
            "mixingWarnings":[${en("Do not mix with acids or ammonia: this releases chlorine gas.")}],
            "firstAid":[${en("IF IN EYES: Rinse with water for 15 minutes.")},${en("IF ON SKIN: Rinse with plenty of water.")},${en("IF SWALLOWED: Drink a glass of water. Call a poison control center or doctor.")}],
            "storage":[${en("Store upright in a cool, dry place.")}],"language":"en","region":"US",$CONF}""",
        "t-toilet" to """{"name":"toilet bowl cleaner","productType":"toilet cleaner","activeIngredients":["hydrochloric acid"],"hazardClasses":["acid"],"hazardEvidence":"hydrochloric acid","isDrainCleaner":false,"signalWord":"DANGER","pictograms":[],"hStatements":[],
            "mixingWarnings":[${en("Do not use with bleach or other cleaners.")}],
            "firstAid":[${en("IF IN EYES: Rinse cautiously with water for several minutes.")}],
            "storage":[],"language":"en","region":"US",$CONF}""",
        "t-glass" to """{"name":"glass cleaner","productType":"glass cleaner","activeIngredients":["ammonia"],"hazardClasses":["ammonia"],"hazardEvidence":"ammonia","isDrainCleaner":false,"signalWord":"CAUTION","pictograms":[],"hStatements":[],
            "mixingWarnings":[],"firstAid":[${en("IF IN EYES: Rinse with water.")}],"storage":[],"language":"en","region":"US",$CONF}""",
        "t-gel" to """{"name":"bleach toilet gel","productType":"toilet gel","activeIngredients":["natriumhypochloriet"],"hazardClasses":["hypochlorite"],"hazardEvidence":"natriumhypochloriet","isDrainCleaner":false,"signalWord":"Gevaar","pictograms":["GHS05"],"hStatements":[],
            "mixingWarnings":[${nl("Niet mengen met andere producten. Er kunnen gevaarlijke gassen (chloor) vrijkomen.", "Do not mix with other products. Dangerous gases (chlorine) may be released.")}],
            "firstAid":[${nl("BIJ CONTACT MET DE OGEN: voorzichtig afspoelen met water gedurende 15 minuten.", "IF IN EYES: Rinse cautiously with water for 15 minutes.")}],
            "storage":[],"language":"nl","region":"EU",$CONF}""",
        "t-descaler" to """{"name":"toilet descaler","productType":"descaler","activeIngredients":["citroenzuur"],"hazardClasses":["acid"],"hazardEvidence":"citroenzuur","isDrainCleaner":false,"signalWord":"Waarschuwing","pictograms":["GHS07"],"hStatements":[],
            "mixingWarnings":[${nl("Niet gebruiken met bleekmiddel.", "Do not use with bleach.")}],
            "firstAid":[${nl("BIJ CONTACT MET DE OGEN: afspoelen met water.", "IF IN EYES: Rinse with water.")}],
            "storage":[],"language":"nl","region":"EU",$CONF}""",
        "t-soap" to """{"name":"hand soap","productType":"hand soap","activeIngredients":[],"hazardClasses":[],"hazardEvidence":"","isDrainCleaner":false,"signalWord":"","pictograms":[],"hStatements":[],
            "mixingWarnings":[],"firstAid":[],"storage":[],"language":"nl","region":"EU",$CONF}""",
    )

    val NAMES = mapOf(
        "t-bleach" to mapOf("es" to "lejía", "nl" to "bleek"),
        "t-toilet" to mapOf("es" to "limpiador de inodoros", "nl" to "wc-reiniger"),
        "t-gel" to mapOf("es" to "gel de inodoro con lejía", "nl" to "wc-gel met bleek"),
        "t-descaler" to mapOf("es" to "desincrustante", "nl" to "wc-ontkalker"),
    )

    fun raw(id: String): JsonElement = Json.parseToJsonElement(RAW.getValue(id))
    fun record(id: String): LabelRecord = withNames(fromRawLabel(raw(id), id), NAMES[id].orEmpty())

    val US: List<LabelRecord> get() = listOf("t-bleach", "t-toilet", "t-glass").map(::record)
    val NL: List<LabelRecord> get() = listOf("t-gel", "t-descaler", "t-soap").map(::record)
}
