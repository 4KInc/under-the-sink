package com.heartlinmachado.underthesink.ask

import android.util.Log
import com.heartlinmachado.underthesink.ai.AskCall
import com.heartlinmachado.underthesink.ai.CallReply
import com.heartlinmachado.underthesink.ai.RanOn
import com.heartlinmachado.underthesink.ai.TAG
import com.heartlinmachado.underthesink.core.ASK_SYSTEM
import com.heartlinmachado.underthesink.core.AskAnswer
import com.heartlinmachado.underthesink.core.LabelRecord
import com.heartlinmachado.underthesink.core.ModelUnderstanding
import com.heartlinmachado.underthesink.core.ParseResult
import com.heartlinmachado.underthesink.core.askPrompt
import com.heartlinmachado.underthesink.core.askSchema
import com.heartlinmachado.underthesink.core.composeAnswer
import com.heartlinmachado.underthesink.core.isFirstAid
import com.heartlinmachado.underthesink.core.parseUnderstanding
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

/**
 * Ask (the port of apps/web/src/ask/pipeline.ts): one model call that returns structured
 * understanding only (intent, products, chemicals, exposure; no free text), then the safety core
 * builds every word of the answer.
 *   on-device AI ready      → PREFER_ON_DEVICE (works offline; the kill switch doesn't apply)
 *   on-device call hangs    → thrown away; online + kill switch on: the same question in the cloud
 *   no on-device AI, online → in the cloud behind the kill switch
 *   otherwise / any failure → no model: the safety core answers from plain code
 * First aid skips the model entirely. Invalid JSON or unresolved products → keyword understanding.
 * The label under the answer comes from where the call REALLY ran (inferenceSource): one call that
 * ran in the cloud makes it "Answered online", whatever mode was asked for.
 */
interface AskEnv {
    val deviceCall: AskCall
    val cloudCall: AskCall
    fun deviceReady(): Boolean
    fun online(): Boolean
    suspend fun cloudEnabled(): Boolean
}

enum class AskPath { DEVICE, CLOUD, CLOUD_AFTER_STALL, CORE_ONLY, FIRST_AID }

data class AskResult(
    val answer: AskAnswer,
    val path: AskPath,
    /** Model time, including a call that hung before the fallback. */
    val latencyMs: Long,
    /** Where the model call that was used really ran (null: no model answer was used). */
    val ranOn: RanOn?,
    /** Why the model's output wasn't used, if it wasn't. */
    val modelProblem: String?,
    val model: ModelUnderstanding?,
)

const val DEVICE_CALL_MS = 10_000L
const val CLOUD_CALL_MS = 20_000L

private val json = Json { ignoreUnknownKeys = true }

private fun parse(text: String, shelf: List<LabelRecord>): ParseResult {
    val raw: JsonElement = try {
        json.parseToJsonElement(text.trim().removePrefix("```json").removePrefix("```").removeSuffix("```").trim())
    } catch (e: Exception) {
        return ParseResult.Problem("not JSON")
    }
    return parseUnderstanding(raw, shelf)
}

/** The source label key the safety core uses: "in_cloud" only when a call really ran in the cloud. */
fun sourceFor(ranOn: RanOn?): String = if (ranOn == RanOn.CLOUD) "in_cloud" else "on_device"

suspend fun askSink(
    question: String,
    shelf: List<LabelRecord>,
    env: AskEnv,
    deviceMs: Long = DEVICE_CALL_MS,
    cloudMs: Long = CLOUD_CALL_MS,
    /** Shelf ids the person selected: they settle a name the words can't tell apart. */
    selected: List<String> = emptyList(),
): AskResult {
    // First aid never waits for a model: the emergency line and the printed first aid come from code.
    if (isFirstAid(question)) {
        return AskResult(composeAnswer(question, shelf, null, "on_device", selected), AskPath.FIRST_AID, 0, null, null, null)
    }
    val prompt = askPrompt(question, shelf)
    val schema = askSchema(shelf)
    val t0 = System.nanoTime()
    suspend fun cloudAllowed() = env.online() && runCatching { env.cloudEnabled() }.getOrDefault(false)
    suspend fun timed(call: AskCall, ms: Long): CallReply = withTimeout(ms) { call.call(ASK_SYSTEM, prompt, schema) }

    var problem: String? = null
    var reply: CallReply? = null
    var path = AskPath.CORE_ONLY
    if (env.deviceReady()) {
        try {
            reply = timed(env.deviceCall, deviceMs)
            path = AskPath.DEVICE
        } catch (e: Exception) {
            problem = if (e is TimeoutCancellationException) "timeout" else "error"
            Log.w(TAG, "ask: on-device call failed ($problem: ${e.javaClass.simpleName})")
            if (cloudAllowed()) {
                try {
                    reply = timed(env.cloudCall, cloudMs)
                    path = AskPath.CLOUD_AFTER_STALL
                } catch (e2: Exception) {
                    problem = if (e2 is TimeoutCancellationException) "timeout" else "error"
                }
            }
        }
    } else if (cloudAllowed()) {
        try {
            reply = timed(env.cloudCall, cloudMs)
            path = AskPath.CLOUD
        } catch (e: Exception) {
            problem = if (e is TimeoutCancellationException) "timeout" else "error"
        }
    } else {
        problem = "no-model"
    }
    val latencyMs = (System.nanoTime() - t0) / 1_000_000
    val parsed = reply?.let { parse(it.text, shelf) }
    val model = (parsed as? ParseResult.Ok)?.value
    if (parsed is ParseResult.Problem) problem = if (parsed.problem == "unresolved") "unresolved" else "invalid"
    if (model == null) path = AskPath.CORE_ONLY else problem = null
    if (problem != null) Log.w(TAG, "ask: keyword fallback ($problem)")
    val ranOn = if (model != null) reply?.ranOn else null
    return AskResult(composeAnswer(question, shelf, model, sourceFor(ranOn), selected), path, latencyMs, ranOn, problem, model)
}
