package com.mcosta.dailytrio.today

import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.navigation.NavHostController
import androidx.navigation.compose.rememberNavController
import com.mcosta.dailytrio.DailyTrioApp
import com.mcosta.dailytrio.photo.NudityCheck
import com.mcosta.dailytrio.ui.theme.DailyTrioTheme
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class TodayScreenTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun `shows three cards and tapping glyph opens its puzzle`() {
        lateinit var nav: NavHostController
        compose.setContent {
            nav = rememberNavController()
            DailyTrioTheme {
                DailyTrioApp(FakePlay(), FakeAccount(), { Instant.parse("2026-12-14T10:00:00Z") }, nav, nudityCheck = object : NudityCheck {
                    override suspend fun scores(bitmap: android.graphics.Bitmap): Map<String, Float> = error("unused")
                })
            }
        }
        compose.waitUntil(5_000) { compose.onAllNodes(hasText("Glyph")).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Secret Rule").assertExists()
        // The taller header can push the last card below the test screen; scroll the list to it.
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Bridge"))
        compose.onNodeWithText("Bridge").assertExists()

        compose.onNodeWithText("Glyph").performClick()
        compose.waitForIdle()

        val entry = nav.currentBackStackEntry!!
        assertEquals("puzzle/{date}/{kind}", entry.destination.route)
        assertEquals("2026-12-14", entry.arguments?.getString("date"))
        assertEquals("glyph", entry.arguments?.getString("kind"))
    }
}
