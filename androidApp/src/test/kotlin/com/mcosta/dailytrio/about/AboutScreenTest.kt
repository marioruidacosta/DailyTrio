package com.mcosta.dailytrio.about

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import com.mcosta.dailytrio.ui.theme.DailyTrioTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AboutScreenTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun `credits the book sources`() {
        compose.setContent { DailyTrioTheme { AboutScreen(onBack = {}) } }
        compose.onNodeWithText("Wikidata (CC0)", substring = true).assertExists()
        compose.onNodeWithText("Project Gutenberg", substring = true).assertExists()
    }
}
