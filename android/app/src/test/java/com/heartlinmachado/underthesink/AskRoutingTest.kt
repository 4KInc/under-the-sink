package com.heartlinmachado.underthesink

import com.heartlinmachado.underthesink.ai.AskCall
import com.heartlinmachado.underthesink.ai.CallReply
import com.heartlinmachado.underthesink.ai.RanOn
import com.heartlinmachado.underthesink.ask.AskEnv
import com.heartlinmachado.underthesink.ask.AskPath
import com.heartlinmachado.underthesink.ask.askSink
import com.heartlinmachado.underthesink.core.AskSection
import com.heartlinmachado.underthesink.core.containsSafetyClaim
import com.heartlinmachado.underthesink.core.shownText
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * The Ask routing (port of apps/web/src/ask/pipeline.ts): where the model call runs, the stall
 * fallback, the first-aid shortcut, and the answer's label taken from where the call REALLY ran.
 */
class AskRoutingTest {
    private val mix = """{"intent":"mixing","products":["t-bleach","t-toilet"],"chemicals":[],"exposure":"unknown"}"""

    private class Env(
        val device: AskCall,
        val cloud: AskCall = AskCall { _, _, _ -> error("no cloud") },
        val ready: Boolean = true,
        val net: Boolean = true,
        val enabled: Boolean = true,
    ) : AskEnv {
        var deviceCalls = 0
        var cloudCalls = 0
        override val deviceCall = AskCall { s, p, sc -> deviceCalls++; device.call(s, p, sc) }
        override val cloudCall = AskCall { s, p, sc -> cloudCalls++; cloud.call(s, p, sc) }
        override fun deviceReady() = ready
        override fun online() = net
        override suspend fun cloudEnabled() = enabled
    }

    @Test fun onDeviceAnswerIsLabelledOfflineReady() = runTest {
        val env = Env(AskCall { _, _, _ -> CallReply(mix, RanOn.DEVICE, 900) })
        val r = askSink("can I use the bleach and the toilet cleaner together?", TestShelf.US, env)
        assertEquals(AskPath.DEVICE, r.path)
        assertEquals(RanOn.DEVICE, r.ranOn)
        assertEquals("Instant · offline-ready", r.answer.source)
        assertEquals("dont_use_together", (r.answer.sections.first() as AskSection.Mix).verdict)
    }

    @Test fun preferOnDeviceThatRanInTheCloudSaysAnsweredOnline() = runTest {
        // PREFER_ON_DEVICE asked, but the SDK reports the reply came from the cloud.
        val env = Env(AskCall { _, _, _ -> CallReply(mix, RanOn.CLOUD, 3000) })
        val r = askSink("can I use the bleach and the toilet cleaner together?", TestShelf.US, env)
        assertEquals(RanOn.CLOUD, r.ranOn)
        assertEquals("Answered online", r.answer.source)
    }

    @Test fun aStalledDeviceCallFallsBackToTheCloud() = runTest {
        val env = Env(
            device = AskCall { _, _, _ -> delay(60_000); CallReply(mix, RanOn.DEVICE, 0) },
            cloud = AskCall { _, _, _ -> CallReply(mix, RanOn.CLOUD, 4000) },
        )
        val r = askSink("bleach and toilet cleaner together?", TestShelf.US, env, deviceMs = 100)
        assertEquals(AskPath.CLOUD_AFTER_STALL, r.path)
        assertEquals("Answered online", r.answer.source)
        assertEquals(1, env.cloudCalls)
    }

    @Test fun offlineWithAStalledDeviceStillAnswersFromPlainCode() = runTest {
        val env = Env(device = AskCall { _, _, _ -> delay(60_000); CallReply(mix, RanOn.DEVICE, 0) }, net = false)
        val r = askSink("can I use the bleach and the toilet cleaner together?", TestShelf.US, env, deviceMs = 100)
        assertEquals(AskPath.CORE_ONLY, r.path)
        assertEquals(0, env.cloudCalls)
        assertEquals("dont_use_together", (r.answer.sections.first() as AskSection.Mix).verdict)
        assertEquals("Instant · offline-ready", r.answer.source)
    }

    @Test fun killSwitchOffMeansNoCloud() = runTest {
        val env = Env(device = AskCall { _, _, _ -> error("x") }, ready = false, enabled = false)
        val r = askSink("bleach and toilet cleaner together?", TestShelf.US, env)
        assertEquals(0, env.cloudCalls)
        assertEquals(AskPath.CORE_ONLY, r.path)
    }

    @Test fun firstAidNeverCallsAModel() = runTest {
        for (q in listOf("my kid got bleach in his eyes", "me cayó lejía en la piel", "mijn kind heeft wc-gel met bleek ingeslikt")) {
            val env = Env(AskCall { _, _, _ -> error("must not be called") })
            val r = askSink(q, TestShelf.US + TestShelf.NL, env)
            assertEquals(q, AskPath.FIRST_AID, r.path)
            assertEquals(0, env.deviceCalls)
            assertNull(r.ranOn)
            assertEquals(q, "exposure", r.answer.sections.first().let { if (it is AskSection.Exposure) "exposure" else "other" })
        }
    }

    @Test fun invalidModelJsonFallsBackToKeywords() = runTest {
        val env = Env(AskCall { _, _, _ -> CallReply("Sure! You can mix them.", RanOn.DEVICE, 500) })
        val r = askSink("can I use the bleach and the toilet cleaner together?", TestShelf.US, env)
        assertEquals(AskPath.CORE_ONLY, r.path)
        assertEquals("dont_use_together", (r.answer.sections.first() as AskSection.Mix).verdict)
        // The model's text is never shown.
        assertFalse(shownText(r.answer).any { it.contains("Sure") || containsSafetyClaim(it) })
    }
}
