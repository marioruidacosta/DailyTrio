package com.mcosta.dailytrio.board

import androidx.compose.ui.graphics.Color
import com.mcosta.dailytrio.ui.theme.BronzeRing
import com.mcosta.dailytrio.ui.theme.BronzeRingDark
import com.mcosta.dailytrio.ui.theme.GoldRing
import com.mcosta.dailytrio.ui.theme.GoldRingDark
import com.mcosta.dailytrio.ui.theme.InkNight
import com.mcosta.dailytrio.ui.theme.NightCard
import com.mcosta.dailytrio.ui.theme.Paper
import com.mcosta.dailytrio.ui.theme.PaperCard
import com.mcosta.dailytrio.ui.theme.SilverRing
import com.mcosta.dailytrio.ui.theme.SilverRingDark
import org.junit.Assert.assertTrue
import org.junit.Test

class RingColorsTest {
    @Test
    fun `position ring colours reach 3 to 1 on the backgrounds`() {
        for (ring in listOf(GoldRing, SilverRing, BronzeRing)) for (bg in listOf(Paper, PaperCard)) {
            assertTrue("$ring on $bg", contrast(ring, bg) >= 3.0)
        }
        for (ring in listOf(GoldRingDark, SilverRingDark, BronzeRingDark)) for (bg in listOf(InkNight, NightCard)) {
            assertTrue("$ring on $bg", contrast(ring, bg) >= 3.0)
        }
    }

    private fun luminance(c: Color): Double {
        fun lin(v: Float): Double = if (v <= 0.03928f) v / 12.92 else Math.pow((v + 0.055) / 1.055, 2.4)
        return 0.2126 * lin(c.red) + 0.7152 * lin(c.green) + 0.0722 * lin(c.blue)
    }

    private fun contrast(a: Color, b: Color): Double {
        val x = luminance(a)
        val y = luminance(b)
        return (maxOf(x, y) + 0.05) / (minOf(x, y) + 0.05)
    }
}
