package com.heartlinmachado.underthesink.data

import android.content.Context
import com.heartlinmachado.underthesink.core.LabelRecord
import com.heartlinmachado.underthesink.core.fromRawLabel
import com.heartlinmachado.underthesink.core.withNames
import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/**
 * One product on the shelf: the label record (re-read from the raw scan JSON with today's rules on
 * every load, as on web), its front photo (the card) and back-label photos (proof next to quoted
 * lines). Photos are "asset:…" (sample shelves) or files in app storage.
 */
data class ShelfItem(
    val record: LabelRecord,
    val raw: JsonElement,
    val names: Map<String, String>,
    val front: String?,
    val backs: List<String>,
    val sample: Boolean,
)

data class SampleShelf(val id: String, val name: String, val items: List<ShelfItem>)

private val json = Json { ignoreUnknownKeys = true; prettyPrint = false }

private fun namesOf(e: JsonElement?): Map<String, String> =
    (e as? JsonObject)?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.contentOrNull?.let { k to it } }?.toMap().orEmpty()

private fun item(id: String, raw: JsonElement, names: Map<String, String>, front: String?, backs: List<String>, sample: Boolean) =
    ShelfItem(withNames(fromRawLabel(raw, id), names), raw, names, front, backs, sample)

/** The bundled sample shelves (assets/samples/shelves.json, the web's format), or none. */
fun loadSamples(ctx: Context): List<SampleShelf> = runCatching {
    val text = ctx.assets.open("samples/shelves.json").use { it.readBytes().decodeToString() }
    json.parseToJsonElement(text).jsonArray.map { s ->
        val o = s.jsonObject
        SampleShelf(
            o["id"]!!.jsonPrimitive.content,
            o["name"]!!.jsonPrimitive.content,
            o["items"]!!.jsonArray.mapNotNull { x ->
                runCatching {
                    val i = x.jsonObject
                    item(
                        i["id"]!!.jsonPrimitive.content,
                        i["raw"]!!,
                        namesOf(i["names"]),
                        (i["front"] as? JsonPrimitive)?.contentOrNull?.let { "asset:samples/$it" },
                        (i["backs"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.let { f -> "asset:samples/$f" } }.orEmpty(),
                        true,
                    )
                }.getOrNull()
            },
        )
    }
}.getOrDefault(emptyList())

/** The shelf, saved on this phone only (shelf.json + photos/ in app storage). */
class ShelfStore(private val dir: File) {
    private val file = File(dir, "shelf.json")
    val photos = File(dir, "photos").apply { mkdirs() }
    private val _items = MutableStateFlow(load())
    val items: StateFlow<List<ShelfItem>> = _items

    private fun load(): List<ShelfItem> = runCatching {
        json.parseToJsonElement(file.readText()).jsonArray.mapNotNull { x ->
            runCatching {
                val i = x.jsonObject
                item(
                    i["id"]!!.jsonPrimitive.content,
                    i["raw"]!!,
                    namesOf(i["names"]),
                    (i["front"] as? JsonPrimitive)?.contentOrNull,
                    (i["backs"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.orEmpty(),
                    (i["sample"] as? JsonPrimitive)?.contentOrNull == "true",
                )
            }.getOrNull()
        }
    }.getOrDefault(emptyList())

    private fun save(list: List<ShelfItem>) {
        val out = buildJsonArray {
            for (i in list) add(
                buildJsonObject {
                    put("id", i.record.id)
                    put("raw", i.raw)
                    put("names", JsonObject(i.names.mapValues { JsonPrimitive(it.value) }))
                    put("front", i.front?.let { JsonPrimitive(it) } ?: JsonNull)
                    put("backs", JsonArray(i.backs.map { JsonPrimitive(it) }))
                    put("sample", i.sample)
                },
            )
        }
        dir.mkdirs()
        val tmp = File(dir, "shelf.json.tmp")
        tmp.writeText(out.toString())
        tmp.renameTo(file)
    }

    fun set(list: List<ShelfItem>) {
        // Photos of products no longer on the shelf are deleted (never the bundled samples).
        val keep = list.flatMap { listOfNotNull(it.front) + it.backs }.toSet()
        _items.value.flatMap { listOfNotNull(it.front) + it.backs }
            .filter { !it.startsWith("asset:") && it !in keep }
            .forEach { File(it).delete() }
        _items.value = list
        save(list)
    }

    fun add(item: ShelfItem, replace: String? = null) {
        val cur = _items.value
        set(if (replace != null) cur.map { if (it.record.id == replace) item else it } else cur + item)
    }

    fun remove(id: String) = set(_items.value.filter { it.record.id != id })

    /** Saves a photo in app storage and returns its path. */
    fun savePhoto(name: String, bytes: ByteArray): String {
        val f = File(photos, name)
        f.writeBytes(bytes)
        return f.absolutePath
    }
}
