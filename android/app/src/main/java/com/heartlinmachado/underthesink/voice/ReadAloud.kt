package com.heartlinmachado.underthesink.voice

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.util.Locale

/** A TextToSpeech voice, as far as choosing one goes. */
data class TtsVoice(val name: String, val locale: Locale, val networkRequired: Boolean, val latency: Int = 0)

/** The best voice for [lang]: same base language, one that needs no network first. Null: none. */
fun pickVoice(voices: List<TtsVoice>, lang: String): TtsVoice? =
    voices.filter { it.locale.language == Locale(lang).language }
        .sortedWith(compareBy<TtsVoice> { it.networkRequired }.thenBy { it.latency })
        .firstOrNull()

/** One piece to say, in its own language (label lines are read in the label's language). */
data class Segment(val text: String, val lang: String)

/** What the answer card needs: which languages have a voice, speak, stop. */
interface Speaker {
    fun hasVoice(lang: String): Boolean
    val speaking: Boolean
    fun speak(parts: List<Segment>)
    fun stop()
}

/**
 * Read aloud with the phone's TextToSpeech, a voice matching each piece's language (one that needs
 * no network first). The Ask screen hides Read aloud when the answer language has no voice.
 */
class ReadAloud(context: Context) : Speaker {
    override var speaking by mutableStateOf(false)
        private set
    private var voices by mutableStateOf<List<TtsVoice>>(emptyList())
    private var tts: TextToSpeech? = null

    init {
        tts = TextToSpeech(context.applicationContext) { status ->
            val t = tts ?: return@TextToSpeech
            if (status != TextToSpeech.SUCCESS) return@TextToSpeech
            voices = runCatching {
                t.voices.orEmpty().filter { !it.features.orEmpty().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) }
                    .map { TtsVoice(it.name, it.locale, it.isNetworkConnectionRequired, it.latency) }
            }.getOrDefault(emptyList())
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) { speaking = true }
                override fun onDone(id: String?) { if (id == "last") speaking = false }
                @Deprecated("Required override") override fun onError(id: String?) { speaking = false }
            })
        }
    }

    override fun hasVoice(lang: String): Boolean = pickVoice(voices, lang) != null

    override fun speak(parts: List<Segment>) {
        val t = tts ?: return
        t.stop()
        parts.forEachIndexed { i, p ->
            val v = pickVoice(voices, p.lang) ?: return@forEachIndexed
            runCatching { t.voices?.firstOrNull { it.name == v.name }?.let { t.voice = it } }
            t.speak(p.text, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, if (i == parts.lastIndex) "last" else "p$i")
        }
    }

    override fun stop() {
        tts?.stop()
        speaking = false
    }

    fun shutdown() {
        tts?.shutdown()
        tts = null
    }
}
