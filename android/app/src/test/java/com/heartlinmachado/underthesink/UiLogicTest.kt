package com.heartlinmachado.underthesink

import com.heartlinmachado.underthesink.core.AskAnswer
import com.heartlinmachado.underthesink.core.composeAnswer
import com.heartlinmachado.underthesink.core.localizeAnswer
import com.heartlinmachado.underthesink.ui.callOrder
import com.heartlinmachado.underthesink.ui.earlierLabel
import com.heartlinmachado.underthesink.ui.isCurrent
import com.heartlinmachado.underthesink.ui.spokenParts
import com.heartlinmachado.underthesink.ui.stillOnShelf
import com.heartlinmachado.underthesink.voice.TtsVoice
import com.heartlinmachado.underthesink.voice.pickVoice
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UiLogicTest {
    @Test fun emergencyNumbersPutOneOneTwoFirstForEuLabels() {
        val lines = listOf("If someone swallowed it, is having trouble breathing, or got it in their eyes: call emergency services now (911 / 112).")
        assertEquals(listOf("112", "911"), callOrder("EU", lines).map { it.first })
        assertEquals(listOf("911", "112"), callOrder("US", lines).map { it.first })
        val us = lines + "Poison Control: 1-800-222-1222"
        assertEquals(listOf("911", "112", "1-800-222-1222"), callOrder("US", us).map { it.first })
    }

    @Test fun anAnswerIsCurrentOnlyForItsSelection() {
        assertTrue(isCurrent(setOf("a", "b"), setOf("b", "a")))
        assertFalse(isCurrent(setOf("a"), setOf("a", "b")))
    }

    @Test fun earlierLabelNamesTheProducts() {
        val a = composeAnswer("can I use the bleach and the toilet cleaner together?", TestShelf.US, null)
        val label = earlierLabel(a, TestShelf.US.associate { it.id to it.name })
        assertTrue(label, label.contains("chlorine bleach") && label.contains("toilet bowl cleaner"))
        assertTrue(stillOnShelf(a, TestShelf.US.map { it.id }.toSet()))
        assertFalse(stillOnShelf(a, setOf("t-glass")))
    }

    @Test fun pickVoicePrefersAVoiceThatNeedsNoNetwork() {
        val vs = listOf(TtsVoice("net", Locale("es", "ES"), true), TtsVoice("local", Locale("es", "US"), false), TtsVoice("en", Locale.US, false))
        assertEquals("local", pickVoice(vs, "es")?.name)
        assertNull(pickVoice(vs, "nl"))
    }

    @Test fun readAloudReadsLabelLinesInTheirOwnLanguageOrSkipsThem() {
        val raw: AskAnswer = composeAnswer("mag ik de wc-gel met bleek en de ontkalker samen gebruiken?", TestShelf.NL, null)
        val a = localizeAnswer(raw, "es").answer
        val (withNl, skipped0) = spokenParts(a) { it == "es" || it == "nl" }
        assertEquals(0, skipped0)
        assertEquals("es", withNl.first().lang)
        assertTrue(withNl.any { it.lang == "nl" })
        val (noNl, skipped) = spokenParts(a) { it == "es" }
        assertTrue(skipped > 0)
        assertFalse(noNl.any { it.lang == "nl" })
    }
}
