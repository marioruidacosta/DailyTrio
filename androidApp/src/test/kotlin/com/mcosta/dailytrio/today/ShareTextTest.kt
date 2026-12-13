package com.mcosta.dailytrio.today

import com.mcosta.dailytrio.core.model.AttemptView
import com.mcosta.dailytrio.core.model.BridgePublic
import com.mcosta.dailytrio.core.model.DayView
import com.mcosta.dailytrio.core.model.GlyphPublic
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.core.model.SecretRulePublic
import com.mcosta.dailytrio.core.model.Status
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ShareTextTest {
    private val labels = object : ShareLabels {
        override fun title(number: Int) = "Daily Trio #$number"
        override fun points(score: Int) = "$score pts"
        override fun streak(days: Int) = "F$days"
        override val link = "https://example.test/"
        override fun mark(status: Status) = when (status) {
            Status.SOLVED -> "V"
            Status.FAILED -> "X"
            Status.GAVE_UP -> "-"
            Status.PLAYING -> error("never shared")
        }
    }

    private fun attempt(status: Status, score: Int = 0, practice: Boolean = false) =
        AttemptView(status, practice = practice, score = score, hintUsed = true)

    private fun day(
        date: String,
        rule: AttemptView,
        glyph: AttemptView = attempt(Status.SOLVED),
        bridge: AttemptView = attempt(Status.SOLVED),
    ) = DayView(
        date,
        listOf(
            PuzzleView.SecretRule(3, SecretRulePublic("word", emptyList(), emptyList()), rule),
            PuzzleView.Glyph(6, GlyphPublic(emptyList(), emptyList(), emptyList()), glyph),
            PuzzleView.Bridge(2, BridgePublic("cat", "moon", 4), bridge),
        ),
    )

    @Test
    fun `first day is number 1`() {
        val text = shareText(day("2026-12-12", attempt(Status.SOLVED, 10)), null, labels)

        assertTrue(text, text!!.startsWith("Daily Trio #1 "))
        assertTrue(shareText(day("2026-12-13", attempt(Status.SOLVED)), null, labels)!!.startsWith("Daily Trio #2 "))
    }

    @Test
    fun `marks follow the fixed order`() {
        val text = shareText(
            day("2026-12-13", attempt(Status.SOLVED, 10), attempt(Status.FAILED, 2), attempt(Status.GAVE_UP)),
            5,
            labels,
        )

        assertEquals("Daily Trio #2 VX- 12 pts F5\nhttps://example.test/", text)
    }

    @Test
    fun `no streak when anonymous`() {
        val text = shareText(day("2026-12-13", attempt(Status.SOLVED, 10)), null, labels)

        assertEquals("Daily Trio #2 VVV 10 pts\nhttps://example.test/", text)
        assertFalse(text!!.contains("F"))
    }

    @Test
    fun `practice days are not shareable`() {
        assertNull(shareText(day("2026-12-13", attempt(Status.SOLVED, practice = true)), null, labels))
    }

    @Test
    fun `unfinished days are not shareable`() {
        assertNull(shareText(day("2026-12-13", attempt(Status.PLAYING)), null, labels))
    }
}
