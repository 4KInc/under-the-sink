package com.heartlinmachado.underthesink.ai

import kotlinx.serialization.json.JsonObject

/** Where one model call actually ran: always taken from the response's inferenceSource. */
enum class RanOn { DEVICE, CLOUD }

/** One model call's reply: the text, where it really ran, and how long it took. */
data class CallReply(val text: String, val ranOn: RanOn, val ms: Long)

/** One JSON model call (system, prompt, schema) → reply. */
fun interface AskCall {
    suspend fun call(system: String, prompt: String, schema: JsonObject): CallReply
}

/**
 * The routing table (as apps/web/src/ai/routing.ts). One entry per model call; the safety core is
 * plain code and calls no model.
 *   scan        photos → label record           ONLY_IN_CLOUD
 *   ask         question + records → structure  PREFER_ON_DEVICE (Nano on this phone)
 *   askFallback the same, after a stall          ONLY_IN_CLOUD (online + kill switch on)
 */
enum class Step(val mode: String) { SCAN("ONLY_IN_CLOUD"), ASK("PREFER_ON_DEVICE"), ASK_FALLBACK("ONLY_IN_CLOUD") }
