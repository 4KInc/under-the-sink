package com.heartlinmachado.underthesink

import com.heartlinmachado.underthesink.ai.DeviceAi
import com.heartlinmachado.underthesink.ask.AskResult
import com.heartlinmachado.underthesink.core.LabelRecord
import com.heartlinmachado.underthesink.data.SampleShelf
import com.heartlinmachado.underthesink.data.ShelfStore
import com.heartlinmachado.underthesink.voice.Ears
import com.heartlinmachado.underthesink.voice.LineTranslator
import com.heartlinmachado.underthesink.voice.Speaker
import kotlinx.serialization.json.JsonElement

/** A label couldn't be read; [message] is shown as is (calm, with what to do). */
class ScanError(message: String) : Exception(message)

/** Everything the screens use, so Compose tests can swap in fakes (no Firebase, no model). */
interface Services {
    val store: ShelfStore
    val device: DeviceAi
    val speaker: Speaker?
    val ears: Ears?
    val translator: LineTranslator?
    /** The phone's languages (best first), for the first answer language. */
    val languages: List<String>
    fun samples(): List<SampleShelf>
    suspend fun ask(question: String, shelf: List<LabelRecord>, selected: List<String> = emptyList()): AskResult
    /** Front + back photos (JPEG, already downscaled) → the raw label JSON. Throws [ScanError]. */
    suspend fun scan(photos: List<ByteArray>): JsonElement
}
