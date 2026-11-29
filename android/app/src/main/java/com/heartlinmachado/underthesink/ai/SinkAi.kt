@file:OptIn(com.google.firebase.ai.type.PublicPreviewAPI::class)

package com.heartlinmachado.underthesink.ai

import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.ondevice.FirebaseAIOnDevice
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonObject

const val TAG = "SINK"

/** The cloud model behind every Firebase AI Logic call (the same as the web app). */
const val CLOUD_MODEL = "gemini-3.8-flash"

/** On-device AI, as the Ask screen shows it. */
enum class DeviceState { CHECKING, DOWNLOADABLE, DOWNLOADING, WARMING, READY, UNAVAILABLE }

fun ranOnOf(source: InferenceSource?): RanOn =
    if (source == InferenceSource.ON_DEVICE) RanOn.DEVICE else RanOn.CLOUD

/** What the Ask screen needs from on-device AI (a fake in tests). */
interface DeviceAi {
    val state: StateFlow<DeviceState>
    suspend fun refresh(warm: Boolean)
    suspend fun download()
}

/**
 * Firebase AI Logic. Scan: ONLY_IN_CLOUD (photos → label record). Ask: PREFER_ON_DEVICE (Gemini
 * Nano on this phone); the stall fallback: ONLY_IN_CLOUD. Every reply's RanOn comes from
 * response.inferenceSource, never from the requested mode.
 */
class SinkAi : DeviceAi {
    private val ai = Firebase.ai(backend = GenerativeBackend.googleAI())
    private val _state = MutableStateFlow(DeviceState.CHECKING)
    override val state: StateFlow<DeviceState> = _state
    @Volatile var warmUpMs: Long? = null
        private set

    private fun model(mode: InferenceMode, system: String?, schema: JsonObject?): GenerativeModel =
        ai.generativeModel(
            modelName = CLOUD_MODEL,
            generationConfig =
                generationConfig {
                    temperature = 0f
                    if (schema != null) {
                        responseMimeType = "application/json"
                        responseJsonSchema = toJsonSchema(schema)
                    }
                },
            systemInstruction = system?.let { content { text(it) } },
            onDeviceConfig = OnDeviceConfig(mode = mode, temperature = 0f),
        )

    /** Ask on the device (PREFER_ON_DEVICE): the system text and schema go in the prompt for Nano. */
    val deviceCall = AskCall { system, prompt, schema ->
        val t = System.nanoTime()
        val r = model(InferenceMode.PREFER_ON_DEVICE, null, schema).generateContent(devicePrompt(system, prompt, schema))
        CallReply(r.text.orEmpty(), ranOnOf(r.inferenceSource), (System.nanoTime() - t) / 1_000_000)
    }

    /** Ask in the cloud: sink-core's system text and prompt unchanged, the schema enforced. */
    val cloudCall = AskCall { system, prompt, schema ->
        val t = System.nanoTime()
        val r = model(InferenceMode.ONLY_IN_CLOUD, system, schema).generateContent(prompt)
        CallReply(r.text.orEmpty(), ranOnOf(r.inferenceSource), (System.nanoTime() - t) / 1_000_000)
    }

    /**
     * Scan: front + back label photos (JPEG) → the raw label JSON text. ONLY_IN_CLOUD with
     * sink-core's LABEL_PROMPT and LABEL_SCHEMA, temperature 0: the same call as the web app.
     */
    suspend fun readLabel(photos: List<ByteArray>, prompt: String, schema: JsonObject): String {
        val m = model(InferenceMode.ONLY_IN_CLOUD, null, schema)
        val r = m.generateContent(
            content {
                text(prompt)
                photos.forEachIndexed { i, p ->
                    text("Photo ${i + 1} of ${photos.size}:")
                    inlineData(p, "image/jpeg")
                }
            },
        )
        return r.text.orEmpty()
    }

    /** Check the model; load it into memory when available (the Ask screen is open). */
    override suspend fun refresh(warm: Boolean) {
        val st =
            try {
                FirebaseAIOnDevice.checkStatus()
            } catch (e: Throwable) {
                Log.w(TAG, "on-device status failed: ${e.javaClass.simpleName}")
                _state.value = DeviceState.UNAVAILABLE
                return
            }
        _state.value =
            when (st) {
                OnDeviceModelStatus.AVAILABLE -> if (warmUpMs != null) DeviceState.READY else DeviceState.WARMING
                OnDeviceModelStatus.DOWNLOADABLE -> DeviceState.DOWNLOADABLE
                OnDeviceModelStatus.DOWNLOADING -> DeviceState.DOWNLOADING
                else -> DeviceState.UNAVAILABLE
            }
        if (st == OnDeviceModelStatus.AVAILABLE && warm && warmUpMs == null) warmUp()
    }

    /** Start the on-device model download (only from a tap). */
    override suspend fun download() {
        _state.value = DeviceState.DOWNLOADING
        runCatching { FirebaseAIOnDevice.download().collect { } }
            .onFailure { Log.w(TAG, "download failed: ${it.javaClass.simpleName}") }
        refresh(warm = true)
    }

    /** Pre-warm: load Nano so the first question doesn't pay for it. Called when Ask opens. */
    private suspend fun warmUp() {
        val t = System.nanoTime()
        try {
            model(InferenceMode.PREFER_ON_DEVICE, null, null).onDeviceExtension?.warmUp()
            warmUpMs = (System.nanoTime() - t) / 1_000_000
            Log.i(TAG, "warmUp ms=$warmUpMs")
            _state.value = DeviceState.READY
        } catch (e: Throwable) {
            Log.w(TAG, "warmUp failed: ${e.javaClass.simpleName}")
            // Stays WARMING: questions are answered by plain code (or online, labelled) until Nano is up.
        }
    }
}
