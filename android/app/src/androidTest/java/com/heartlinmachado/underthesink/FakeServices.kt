package com.heartlinmachado.underthesink

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.heartlinmachado.underthesink.ai.AskCall
import com.heartlinmachado.underthesink.ai.CallReply
import com.heartlinmachado.underthesink.ai.DeviceAi
import com.heartlinmachado.underthesink.ai.DeviceState
import com.heartlinmachado.underthesink.ai.RanOn
import com.heartlinmachado.underthesink.ask.AskEnv
import com.heartlinmachado.underthesink.ask.AskResult
import com.heartlinmachado.underthesink.ask.askSink
import com.heartlinmachado.underthesink.core.LabelRecord
import com.heartlinmachado.underthesink.data.SampleShelf
import com.heartlinmachado.underthesink.data.ShelfItem
import com.heartlinmachado.underthesink.data.ShelfStore
import com.heartlinmachado.underthesink.voice.Ears
import com.heartlinmachado.underthesink.voice.LineTranslator
import com.heartlinmachado.underthesink.voice.Segment
import com.heartlinmachado.underthesink.voice.Speaker
import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonElement

class FakeDevice(s: DeviceState = DeviceState.READY) : DeviceAi {
    override val state: StateFlow<DeviceState> = MutableStateFlow(s)
    override suspend fun refresh(warm: Boolean) {}
    override suspend fun download() {}
}

class FakeSpeaker(private val langs: Set<String>) : Speaker {
    var said: List<Segment>? = null
    override var speaking by mutableStateOf(false)
    override fun hasVoice(lang: String) = lang in langs
    override fun speak(parts: List<Segment>) { said = parts }
    override fun stop() {}
}

/** Ears that "hear" [transcript]; on-device or the phone's service. */
class FakeEars(var transcript: String, private val local: Boolean) : Ears {
    var listenedIn: String? = null
    override fun available() = true
    override fun onDevice(lang: String, done: (Boolean) -> Unit) = done(local)
    override fun listen(lang: String, onDevice: Boolean, onWords: (String) -> Unit, onDone: (String) -> Unit) {
        listenedIn = lang
        onWords(transcript)
        onDone(transcript)
    }
    override fun stop() {}
}

/** Translation "on the device": adds a marker so tests can see it ran; keeps placeholders. */
class FakeTranslator : LineTranslator {
    override suspend fun prepare(pairs: Set<Pair<String, String>>) {}
    override suspend fun translate(text: String, from: String, to: String): String? = "[$to] $text"
}

private fun item(r: LabelRecord) = ShelfItem(r, TestShelf.raw(r.id), TestShelf.NAMES[r.id].orEmpty(), null, emptyList(), true)

/**
 * No Firebase, no model: questions are answered by the safety core (plain code), as with no
 * on-device AI and no network; [ranOn] makes a fake model answer from the device or the cloud.
 */
class FakeServices(
    dir: File,
    override val speaker: Speaker? = FakeSpeaker(setOf("en", "es", "nl")),
    override val ears: Ears? = null,
    override val translator: LineTranslator? = null,
    override val languages: List<String> = listOf("en-US"),
    private val ranOn: RanOn? = null,
    private val understanding: String? = null,
) : Services {
    override val store = ShelfStore(dir)
    override val device: DeviceAi = FakeDevice()
    var scans = 0

    override fun samples() = listOf(
        SampleShelf("us", "US sample shelf", TestShelf.US.map(::item)),
        SampleShelf("nl", "Dutch sample shelf", TestShelf.NL.map(::item)),
    )

    override suspend fun ask(question: String, shelf: List<LabelRecord>, selected: List<String>): AskResult {
        val reply = understanding
        val env = object : AskEnv {
            override val deviceCall = AskCall { _, _, _ -> CallReply(reply ?: "{}", ranOn ?: RanOn.DEVICE, 5) }
            override val cloudCall = AskCall { _, _, _ -> CallReply(reply ?: "{}", RanOn.CLOUD, 5) }
            override fun deviceReady() = reply != null
            override fun online() = false
            override suspend fun cloudEnabled() = false
        }
        return askSink(question, shelf, env, selected = selected)
    }

    override suspend fun scan(photos: List<ByteArray>): JsonElement {
        scans++
        return TestShelf.raw("t-bleach")
    }
}
