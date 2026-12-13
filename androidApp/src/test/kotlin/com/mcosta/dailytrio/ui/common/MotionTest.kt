package com.mcosta.dailytrio.ui.common

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MotionTest {
    @Test
    fun `reduce motion disables animation`() {
        assertTrue(isReduceMotion(0f))
        assertFalse(isReduceMotion(1f))
        assertFalse(isReduceMotion(0.5f))
        assertFalse(isReduceMotion(10f))
    }

    @Test
    fun `stable ids keep identity when items are added and removed`() {
        val ids = StableIds()
        assertEquals(listOf(0, 1), ids.update(listOf("a", "b")))
        assertEquals(2, ids.initialCount)
        assertEquals(listOf(0, 1, 2), ids.update(listOf("a", "b", "a")))
        assertEquals(listOf(1, 2), ids.update(listOf("b", "a")))
        assertEquals(listOf(1, 3, 2), ids.update(listOf("b", "c", "a")))
        assertEquals(listOf(1, 3, 2), ids.update(listOf("b", "c", "a")))
        assertEquals(listOf(1, 2), ids.update(listOf("b", "a")))
    }
}
