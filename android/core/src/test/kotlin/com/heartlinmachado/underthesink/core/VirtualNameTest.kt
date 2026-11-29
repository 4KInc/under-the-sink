package com.heartlinmachado.underthesink.core

import kotlin.test.Test
import kotlin.test.assertEquals

class VirtualNameTest {
    @Test
    fun usesTheWordTheQuestionUsed() {
        assertEquals("vinegar", virtualName("virtual:acid", "Is it fine to mix bleach and Vinegar?"))
        assertEquals("azijn", virtualName("virtual:acid", "Mag ik bleek en azijn mengen?"))
        assertEquals("amoníaco", virtualName("virtual:ammonia", "¿Lejía con amoníaco?"))
    }

    @Test
    fun fallsBackToTheKind() {
        assertEquals("acid", virtualName("virtual:acid", "Can I mix these?"))
        assertEquals("hydrogen peroxide", virtualName("virtual:hydrogen_peroxide", ""))
    }
}
