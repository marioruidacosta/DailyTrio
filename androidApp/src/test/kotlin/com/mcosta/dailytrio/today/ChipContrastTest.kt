package com.mcosta.dailytrio.today

import androidx.compose.ui.graphics.Color
import com.mcosta.dailytrio.ui.theme.AmberContainer
import com.mcosta.dailytrio.ui.theme.AmberContainerDark
import com.mcosta.dailytrio.ui.theme.Indigo
import com.mcosta.dailytrio.ui.theme.IndigoContainer
import com.mcosta.dailytrio.ui.theme.IndigoContainerDark
import com.mcosta.dailytrio.ui.theme.IndigoLight
import com.mcosta.dailytrio.ui.theme.Ink
import com.mcosta.dailytrio.ui.theme.Moss
import com.mcosta.dailytrio.ui.theme.MossContainer
import com.mcosta.dailytrio.ui.theme.MossContainerDark
import com.mcosta.dailytrio.ui.theme.MossLight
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
        val light = listOf(PaperCard, TealContainer, PlumContainer, AmberContainer, IndigoContainer, MossContainer).map { Ink to it }
        val dark = listOf(NightCard, TealContainerDark, PlumContainerDark, AmberContainerDark, IndigoContainerDark, MossContainerDark).map { PaperText to it }
        (light + dark).forEach { (label, background) ->
            val r = ratio(label, background)
            assertTrue("contrast $r for $label on $background", r >= 4.5)
        }
    }

    @Test
    fun `new kind accents reach 3 to 1 on their card tint and on the page`() {
        // Non-text contrast (icon, border, title weight): accent against its own card and the page.
        val light = listOf(Indigo to IndigoContainer, Moss to MossContainer).flatMap { (a, c) -> listOf(a to c, a to PaperCard) }
        val dark = listOf(IndigoLight to IndigoContainerDark, MossLight to MossContainerDark).flatMap { (a, c) -> listOf(a to c, a to NightCard) }
        (light + dark).forEach { (accent, background) ->
            val r = ratio(accent, background)
            assertTrue("contrast $r for $accent on $background", r >= 3.0)
        }
    }
}
