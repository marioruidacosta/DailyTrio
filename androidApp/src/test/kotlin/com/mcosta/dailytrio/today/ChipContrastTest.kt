package com.mcosta.dailytrio.today

import androidx.compose.ui.graphics.Color
import com.mcosta.dailytrio.ui.theme.AmberContainer
import com.mcosta.dailytrio.ui.theme.AmberContainerDark
import com.mcosta.dailytrio.ui.theme.Ink
import com.mcosta.dailytrio.ui.theme.NightCard
import com.mcosta.dailytrio.ui.theme.PaperCard
import com.mcosta.dailytrio.ui.theme.PaperText
import com.mcosta.dailytrio.ui.theme.PlumContainer
import com.mcosta.dailytrio.ui.theme.PlumContainerDark
import com.mcosta.dailytrio.ui.theme.TealContainer
import com.mcosta.dailytrio.ui.theme.TealContainerDark
import kotlin.math.pow
import org.junit.Assert.assertTrue
import org.junit.Test

class ChipContrastTest {
    private fun channel(c: Float) = if (c <= 0.03928f) c / 12.92 else ((c + 0.055) / 1.055).pow(2.4)
    private fun luminance(c: Color) = 0.2126 * channel(c.red) + 0.7152 * channel(c.green) + 0.0722 * channel(c.blue)
    private fun ratio(a: Color, b: Color): Double {
        val (hi, lo) = listOf(luminance(a), luminance(b)).sortedDescending()
        return (hi + 0.05) / (lo + 0.05)
    }

    @Test
    fun `chip labels reach 4_5 to 1 in light and dark`() {
        // Label colour (onSurface) against: the filled chip (surfaceVariant) and each card tint (outlined chips).
        val light = listOf(PaperCard, TealContainer, PlumContainer, AmberContainer).map { Ink to it }
        val dark = listOf(NightCard, TealContainerDark, PlumContainerDark, AmberContainerDark).map { PaperText to it }
        (light + dark).forEach { (label, background) ->
            val r = ratio(label, background)
            assertTrue("contrast $r for $label on $background", r >= 4.5)
        }
    }
}
