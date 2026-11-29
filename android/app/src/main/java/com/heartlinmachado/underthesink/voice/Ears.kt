package com.heartlinmachado.underthesink.voice

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.util.concurrent.Executor

/** Recognition / speech language for an answer language ("nl" → "nl-NL"). */
fun speechTag(lang: String): String = when (lang) {
    "nl" -> "nl-NL"
    "es" -> "es-ES"
    "de" -> "de-DE"
    "fr" -> "fr-FR"
    "zh" -> "zh-CN"
    "ja" -> "ja-JP"
    "hi" -> "hi-IN"
    else -> "en-US"
}

/** One listen: words so far as they're heard, then the final words ("" if nothing). */
interface Ears {
    /** True when [lang] can be recognised on this phone (no audio leaves it). */
    fun onDevice(lang: String, done: (Boolean) -> Unit)
    /** Listen in [lang]; [onDevice] says which recognizer is used. */
    fun listen(lang: String, onDevice: Boolean, onWords: (String) -> Unit, onDone: (String) -> Unit)
    fun stop()
    /** Any recognizer at all on this phone. */
    fun available(): Boolean
}

/**
 * Android's speech recognition, preferring the on-device recognizer (EXTRA_PREFER_OFFLINE, and
 * createOnDeviceSpeechRecognizer when the language is installed). When it isn't, the phone's own
 * recognition service is used and the Ask screen says so once. The app never sends audio anywhere.
 */
class AndroidEars(private val ctx: Context) : Ears {
    private val main: Executor = Executor { r -> Handler(ctx.mainLooper).post(r) }
    private var live: SpeechRecognizer? = null

    private fun intent(lang: String) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, speechTag(lang))
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
    }

    override fun available(): Boolean = SpeechRecognizer.isRecognitionAvailable(ctx) ||
        (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx))

    override fun onDevice(lang: String, done: (Boolean) -> Unit) {
        if (Build.VERSION.SDK_INT < 33 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)) return done(false)
        val tag = speechTag(lang)
        val r = runCatching { SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx) }.getOrNull() ?: return done(false)
        r.checkRecognitionSupport(intent(lang), main, object : RecognitionSupportCallback {
            override fun onSupportResult(s: RecognitionSupport) {
                r.destroy()
                val base = tag.substringBefore('-')
                done(s.installedOnDeviceLanguages.any { it.equals(tag, true) || it.substringBefore('-').equals(base, true) })
            }

            override fun onError(error: Int) {
                r.destroy()
                done(false)
            }
        })
    }

    override fun listen(lang: String, onDevice: Boolean, onWords: (String) -> Unit, onDone: (String) -> Unit) {
        val r = runCatching {
            if (onDevice && Build.VERSION.SDK_INT >= 31) SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
            else SpeechRecognizer.createSpeechRecognizer(ctx)
        }.getOrNull() ?: return onDone("")
        live = r
        var heard = ""
        var finished = false
        fun finish() {
            if (finished) return
            finished = true
            live = null
            r.destroy()
            onDone(heard)
        }
        fun words(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
            override fun onPartialResults(partialResults: Bundle?) {
                val w = words(partialResults)
                if (w.isNotEmpty()) { heard = w; onWords(w) }
            }
            override fun onResults(results: Bundle?) {
                val w = words(results)
                if (w.isNotEmpty()) { heard = w; onWords(w) }
                finish()
            }
            override fun onError(error: Int) = finish()
        })
        r.startListening(intent(lang))
    }

    override fun stop() {
        live?.stopListening()
    }
}
