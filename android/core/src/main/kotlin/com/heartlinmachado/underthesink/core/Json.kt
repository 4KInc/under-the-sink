// Support for the port (no TS counterpart): building and reading JSON with the JsonElement API in
// the web's exact shapes, plus JS-style comparisons (JSON.stringify numbers, typeof checks).
package com.heartlinmachado.underthesink.core

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

/** Helpers for the JSON forms of the records and answers. */
object JsonUtil {
    /** An object; Kotlin `null` values are left out (JS `undefined`), JsonNull is kept. */
    fun obj(vararg pairs: Pair<String, JsonElement?>): JsonObject {
        val m = LinkedHashMap<String, JsonElement>()
        for ((k, v) in pairs) if (v != null) m[k] = v
        return JsonObject(m)
    }

    fun str(s: String?): JsonElement = if (s == null) JsonNull else JsonPrimitive(s)

    /** A number as JSON prints it in JS: integral values without ".0". */
    fun num(d: Double?): JsonElement = when {
        d == null -> JsonNull
        d.isNaN() || d.isInfinite() -> JsonNull
        d == Math.floor(d) && Math.abs(d) < 9.007199254740992E15 -> JsonPrimitive(d.toLong())
        else -> JsonPrimitive(d)
    }

    fun bool(b: Boolean): JsonElement = JsonPrimitive(b)

    fun strs(l: List<String>): JsonArray = JsonArray(l.map { JsonPrimitive(it) })

    fun arr(l: List<JsonElement>): JsonArray = JsonArray(l)

    fun strMap(m: Map<String, String>): JsonObject = JsonObject(m.mapValues { JsonPrimitive(it.value) })

    // ---- reading, with JS typeof semantics

    fun isObj(e: JsonElement?): Boolean = e is JsonObject

    fun isString(e: JsonElement?): Boolean = e is JsonPrimitive && e !is JsonNull && e.isString

    fun isNumber(e: JsonElement?): Boolean =
        e is JsonPrimitive && e !is JsonNull && !e.isString && e.booleanOrNull == null

    fun stringOrNull(e: JsonElement?): String? = if (isString(e)) (e as JsonPrimitive).content else null

    fun numberOrNull(e: JsonElement?): Double? = if (isNumber(e)) (e as JsonPrimitive).content.toDouble() else null

    fun isTrue(e: JsonElement?): Boolean = e is JsonPrimitive && e !is JsonNull && !e.isString && e.booleanOrNull == true

    /** JSON.stringify with JS number formatting (compact). */
    fun stringify(e: JsonElement?): String = buildString { write(e, this) }

    private fun write(e: JsonElement?, sb: StringBuilder) {
        when (e) {
            null, is JsonNull -> sb.append("null")
            is JsonObject -> {
                sb.append('{')
                var first = true
                for ((k, v) in e) {
                    if (!first) sb.append(',')
                    first = false
                    sb.append(JsonPrimitive(k).toString()).append(':')
                    write(v, sb)
                }
                sb.append('}')
            }
            is JsonArray -> {
                sb.append('[')
                e.forEachIndexed { i, v ->
                    if (i > 0) sb.append(',')
                    write(v, sb)
                }
                sb.append(']')
            }
            is JsonPrimitive ->
                if (isNumber(e)) sb.append(Js.num(e.content.toDouble())) else sb.append(e.toString())
        }
    }

    /** Structural equality: objects by key set (order-free), numbers by value. */
    fun same(a: JsonElement?, b: JsonElement?): Boolean = when {
        a == null || a is JsonNull -> b == null || b is JsonNull
        b == null || b is JsonNull -> false
        a is JsonObject -> b is JsonObject && a.keys == b.keys && a.all { (k, v) -> same(v, b[k]) }
        a is JsonArray -> b is JsonArray && a.size == b.size && a.indices.all { same(a[it], b[it]) }
        isNumber(a) -> isNumber(b) && (a as JsonPrimitive).content.toDouble() == (b as JsonPrimitive).content.toDouble()
        else -> a == b
    }
}
