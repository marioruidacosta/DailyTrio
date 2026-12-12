package com.mcosta.dailytrio

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AssetsTest {
    private fun lines(name: String): List<String> {
        val context = ApplicationProvider.getApplicationContext<Context>()
        return context.assets.open(name).bufferedReader().useLines { seq -> seq.filter { it.isNotBlank() }.toList() }
    }

    @Test
    fun `bridge word list is bundled`() {
        val words = lines("words.txt")
        assertTrue("words.txt has ${words.size} lines", words.size > 25_000)
        assertTrue(words.contains("ocean"))
    }

    @Test
    fun `common word list is bundled`() {
        val words = lines("common-words.txt")
        assertTrue("common-words.txt has ${words.size} lines", words.size > 10_000)
    }
}
