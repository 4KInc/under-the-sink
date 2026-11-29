package com.heartlinmachado.underthesink

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertWidthIsAtLeast
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.Density
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import com.heartlinmachado.underthesink.ai.RanOn
import com.heartlinmachado.underthesink.ui.SinkRoot
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SinkUiTest {
    @get:Rule val rule = createComposeRule()
    // The mic asks for RECORD_AUDIO; grant it so tests don't stop at the system dialog.
    @get:Rule val mic: GrantPermissionRule = GrantPermissionRule.grant(android.Manifest.permission.RECORD_AUDIO)

    private fun dir(): File {
        val ctx = InstrumentationRegistry.getInstrumentation().targetContext
        return File(ctx.cacheDir, "t-${System.nanoTime()}").apply { deleteRecursively(); mkdirs() }
    }

    private fun start(s: FakeServices, sample: String = "US sample shelf"): FakeServices {
        rule.setContent { SinkRoot(s) }
        rule.onNodeWithText(sample).performClick()
        return s
    }

    private fun ask(q: String) {
        rule.onNodeWithTag("tab-Ask").performClick()
        rule.onNodeWithTag("question").performTextInput(q)
        rule.onNodeWithTag("send").performClick()
        rule.waitForIdle()
    }

    private fun answers() = rule.onNodeWithTag("answers")

    @Test fun emptyShelfOffersTheSampleShelves() {
        rule.setContent { SinkRoot(FakeServices(dir())) }
        rule.onNodeWithText("Your cleaning shelf is empty").assertIsDisplayed()
        rule.onNodeWithText("Add a product").assertHeightIsAtLeast(48.dp)
        rule.onNodeWithText("US sample shelf").performClick()
        rule.onNodeWithContentDescription("chlorine bleach").assertIsDisplayed()
    }

    @Test fun spanishQuestionGetsASpanishAnswer() {
        start(FakeServices(dir()))
        ask("¿Puedo usar la lejía y el limpiador de inodoros juntos?")
        answers().performScrollToNode(hasText("No los use juntos"))
        rule.onNodeWithText("No los use juntos").assertIsDisplayed()
        rule.onNodeWithTag("langChip").assertContentDescriptionContains("Español")
        rule.onNodeWithTag("disclaimer").assertTextContains("Solo me baso en lo que dicen las etiquetas")
        rule.onAllNodesWithText("Don't use these together").assertCountEquals(0)
    }

    @Test fun dutchFirstAidCallsOneOneTwoFirst() {
        start(FakeServices(dir()), "Dutch sample shelf")
        ask("Mijn kind heeft wc-gel met bleek in de ogen gekregen, wat moet ik doen?")
        val calls = rule.onAllNodesWithText("Bel", substring = true).fetchSemanticsNodes()
        assertTrue("call buttons: ${calls.size}", calls.size >= 2)
        val first = calls.minBy { it.boundsInRoot.left + it.boundsInRoot.top * 10 }
        assertTrue(first.config[SemanticsProperties.Text].joinToString().contains("112"))
        rule.onNodeWithText("Bel 112").assertHeightIsAtLeast(48.dp)
    }

    @Test fun answerLabelComesFromWhereTheModelRan() {
        val mix = """{"intent":"mixing","products":["t-bleach","t-toilet"],"chemicals":[],"exposure":"unknown"}"""
        start(FakeServices(dir(), ranOn = RanOn.CLOUD, understanding = mix))
        ask("can I use the bleach and the toilet cleaner together?")
        answers().performScrollToNode(hasText("Answered online"))
        rule.onNodeWithText("Answered online").assertIsDisplayed()
    }

    @Test fun noVoiceForTheLanguageHidesReadAloud() {
        start(FakeServices(dir(), speaker = FakeSpeaker(setOf("en"))))
        ask("Est-ce que je peux utiliser l'eau de javel et le nettoyant WC ensemble ?")
        answers().performScrollToNode(hasText("Aucune voix pour Français", substring = true))
        rule.onAllNodesWithText("Lire à voix haute").assertCountEquals(0)
    }

    @Test fun readAloudSpeaksTheAnswerLanguage() {
        val sp = FakeSpeaker(setOf("en", "es"))
        start(FakeServices(dir(), speaker = sp))
        ask("¿Puedo usar la lejía y el limpiador de inodoros juntos?")
        answers().performScrollToNode(hasText("Leer en voz alta"))
        rule.onNodeWithText("Leer en voz alta").performClick()
        assertEquals("es", sp.said?.first()?.lang)
    }

    @Test fun anAnswerForAnotherSelectionBecomesAnEarlierRow() {
        start(FakeServices(dir()))
        ask("can I use the bleach and the toilet cleaner together?")
        rule.onNodeWithTag("tab-Shelf").performClick()
        rule.onNodeWithContentDescription("glass cleaner").performClick()
        rule.onNodeWithTag("tab-Ask").performClick()
        answers().performScrollToNode(hasText("Earlier answer", substring = true))
        rule.onNodeWithText("Earlier answer", substring = true).assertIsDisplayed()
        // The old answer is folded: its verdict isn't shown until the row is opened.
        rule.onAllNodesWithText("Don't use these together").assertCountEquals(0)
    }

    @Test fun spokenSpanishSwitchesTheChipAndSaysSo() {
        val ears = FakeEars("puedo usar la lejía y el limpiador del inodoro juntos", local = true)
        start(FakeServices(dir(), ears = ears))
        rule.onNodeWithTag("tab-Ask").performClick()
        rule.onNodeWithTag("mic").performClick()
        rule.waitForIdle()
        assertEquals("en", ears.listenedIn)
        rule.onNodeWithText("Cambiado a Español", substring = true).assertIsDisplayed()
        answers().performScrollToNode(hasText("No los use juntos"))
    }

    @Test fun phoneSpeechServiceIsSaidOnce() {
        val ears = FakeEars("bleach and toilet cleaner together", local = false)
        start(FakeServices(dir(), ears = ears))
        rule.onNodeWithTag("tab-Ask").performClick()
        rule.onNodeWithTag("mic").performClick()
        rule.waitForIdle()
        rule.onNodeWithText("speech service", substring = true).assertExists()
    }

    @Test fun printedWarningInAnotherLanguageIsTranslatedOnTheDevice() {
        start(FakeServices(dir(), translator = FakeTranslator()), "Dutch sample shelf")
        ask("¿Puedo usar el gel de inodoro con lejía y el desincrustante juntos?")
        answers().performScrollToNode(hasText("Traducido en su dispositivo", substring = true))
        // The original stays, as printed.
        answers().performScrollToNode(hasText("Niet gebruiken met bleekmiddel.", substring = true))
    }

    @Test fun languageChipAndMicHaveNamesAndBigTargets() {
        start(FakeServices(dir(), ears = FakeEars("", true)))
        rule.onNodeWithTag("tab-Ask").performClick()
        rule.onNodeWithTag("langChip").assertHeightIsAtLeast(48.dp).assertWidthIsAtLeast(48.dp)
        rule.onNodeWithTag("mic").assertHeightIsAtLeast(48.dp).assertWidthIsAtLeast(48.dp)
        rule.onNode(hasTestTag("mic") and hasContentDescription("Speak", substring = true, ignoreCase = true)).assertExists()
        rule.onNodeWithTag("langChip").performClick()
        rule.onNodeWithText("NL   Nederlands").performClick()
        rule.onNodeWithTag("langChip").assertContentDescriptionContains("Nederlands")
    }

    @Test fun largeTextStillFitsAndTargetsStayBig() {
        val s = FakeServices(dir(), ears = FakeEars("", true))
        rule.setContent {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, fontScale = 1.3f)) { SinkRoot(s) }
        }
        rule.onNodeWithText("Dutch sample shelf").performClick()
        ask("¿Puedo usar el gel de inodoro con lejía y el desincrustante juntos?")
        answers().performScrollToNode(hasText("No los use juntos"))
        rule.onNodeWithText("No los use juntos").assertIsDisplayed()
        for (tag in listOf("langChip", "mic", "send", "tab-Shelf", "tab-Ask")) rule.onNodeWithTag(tag).assertHeightIsAtLeast(48.dp)
        // The verdict wraps instead of being cut off at the bottom (ExtraBold glyphs may overhang
        // their advance width by a pixel or two, so only a cut-off height counts).
        val n = rule.onNodeWithText("No los use juntos").fetchSemanticsNode()
        val layout = mutableListOf<androidx.compose.ui.text.TextLayoutResult>()
        n.config[androidx.compose.ui.semantics.SemanticsActions.GetTextLayoutResult].action?.invoke(layout)
        val l = layout.first()
        assertTrue("verdict clipped: w=${l.didOverflowWidth} h=${l.didOverflowHeight} size=${l.size} lines=${l.lineCount} bounds=${n.boundsInRoot}", !l.didOverflowHeight && n.boundsInRoot.right <= rule.onRoot().fetchSemanticsNode().boundsInRoot.right)
    }

    @Test fun addProductFromTheGalleryFlowIsReachable() {
        rule.setContent { SinkRoot(FakeServices(dir())) }
        rule.onNodeWithText("Add a product").performClick()
        rule.onNodeWithText("Add a product").assertIsDisplayed()
        rule.onNodeWithTag("gallery").assertIsDisplayed().assertHeightIsAtLeast(48.dp)
    }
}

private fun androidx.compose.ui.test.SemanticsNodeInteraction.assertContentDescriptionContains(s: String) =
    assert(SemanticsMatcher("content description contains $s") { n ->
        n.config.getOrElseNullable(SemanticsProperties.ContentDescription) { null }?.any { it.contains(s) } == true
    })

private fun androidx.compose.ui.test.SemanticsNodeInteraction.assertTextContains(s: String) =
    assert(androidx.compose.ui.test.hasText(s, substring = true))

private fun androidx.compose.ui.test.SemanticsNodeInteractionCollection.assertCountEquals(n: Int) =
    assertEquals(n, fetchSemanticsNodes().size)
