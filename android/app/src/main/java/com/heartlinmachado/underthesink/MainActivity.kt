package com.heartlinmachado.underthesink

import android.os.Bundle
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import com.heartlinmachado.underthesink.ai.DeviceAi
import com.heartlinmachado.underthesink.ai.DeviceState
import com.heartlinmachado.underthesink.ai.TAG
import com.heartlinmachado.underthesink.ask.AskEnv
import com.heartlinmachado.underthesink.ask.AskResult
import com.heartlinmachado.underthesink.ask.askSink
import com.heartlinmachado.underthesink.core.LABEL_PROMPT
import com.heartlinmachado.underthesink.core.LABEL_SCHEMA
import com.heartlinmachado.underthesink.core.LabelRecord
import com.heartlinmachado.underthesink.data.SampleShelf
import com.heartlinmachado.underthesink.data.ShelfStore
import com.heartlinmachado.underthesink.data.loadSamples
import com.heartlinmachado.underthesink.ui.SinkRoot
import com.heartlinmachado.underthesink.voice.AndroidEars
import com.heartlinmachado.underthesink.voice.Ears
import com.heartlinmachado.underthesink.voice.LineTranslator
import com.heartlinmachado.underthesink.voice.MlKitTranslator
import com.heartlinmachado.underthesink.voice.ReadAloud
import com.heartlinmachado.underthesink.voice.Speaker
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as SinkApp
        setContent {
            val speaker = remember { ReadAloud(this) }
            DisposableEffect(speaker) { onDispose { speaker.shutdown() } }
            val services = remember { RealServices(app, speaker) }
            SinkRoot(services)
        }
    }
}

/** The real services: Firebase AI Logic, the phone's speech, ML Kit translation. */
class RealServices(private val app: SinkApp, override val speaker: Speaker) : Services {
    override val store: ShelfStore get() = app.store
    override val device: DeviceAi get() = app.ai
    override val ears: Ears = AndroidEars(app)
    override val translator: LineTranslator = MlKitTranslator()
    override val languages: List<String> =
        app.resources.configuration.locales.let { l -> (0 until l.size()).map { l[it].toLanguageTag() } }

    override fun samples(): List<SampleShelf> = loadSamples(app)

    private val env = object : AskEnv {
        override val deviceCall = app.ai.deviceCall
        override val cloudCall = app.ai.cloudCall
        override fun deviceReady() = app.ai.state.value == DeviceState.READY
        override fun online() = app.online()
        override suspend fun cloudEnabled() = app.remote.cloudEnabled()
    }

    override suspend fun ask(question: String, shelf: List<LabelRecord>, selected: List<String>): AskResult {
        val r = askSink(question, shelf, env, selected = selected)
        Log.i(TAG, "ASK path=${r.path} ranOn=${r.ranOn} ms=${r.latencyMs} problem=${r.modelProblem}")
        return r
    }

    override suspend fun scan(photos: List<ByteArray>): JsonElement {
        if (!app.online()) throw ScanError("Reading a label needs the internet. Try again when you're online.")
        if (!app.remote.cloudEnabled()) throw ScanError("Reading labels is paused right now. Try again later.")
        val text = try {
            withTimeout(180_000) { app.ai.readLabel(photos, LABEL_PROMPT, LABEL_SCHEMA) }
        } catch (e: TimeoutCancellationException) {
            throw ScanError("Reading the label took too long. Try again.")
        } catch (e: Exception) {
            Log.w(TAG, "scan failed: ${e.javaClass.simpleName}")
            val appCheck = (e.message ?: "").contains("App Check", ignoreCase = true)
            throw ScanError(
                if (appCheck) "Reading new labels needs the cloud, which isn't available right now. Your shelf still works, and questions are answered on this phone."
                else "I couldn't read that label. Try again with the back label flat and in focus.",
            )
        }
        return try {
            Json.parseToJsonElement(text.trim().removePrefix("```json").removePrefix("```").removeSuffix("```").trim())
        } catch (e: Exception) {
            throw ScanError("I couldn't read that label. Try again with the back label flat and in focus.")
        }
    }
}
