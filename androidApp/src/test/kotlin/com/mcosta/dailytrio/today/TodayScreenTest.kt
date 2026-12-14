package com.mcosta.dailytrio.today

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.navigation.NavHostController
import androidx.navigation.compose.rememberNavController
import com.mcosta.dailytrio.DailyTrioApp
import com.mcosta.dailytrio.core.model.DayView
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.core.model.Status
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

    private fun show(day: () -> DayView) {
        compose.setContent {
            DailyTrioTheme {
                DailyTrioApp(FakePlay(day = day), FakeAccount(), { Instant.parse("2026-12-14T10:00:00Z") }, rememberNavController(), nudityCheck = object : NudityCheck {
                    override suspend fun scores(bitmap: android.graphics.Bitmap): Map<String, Float> = error("unused")
                })
            }
        }
        compose.waitUntil(5_000) { compose.onAllNodes(hasText("Glyph")).fetchSemanticsNodes().isNotEmpty() }
    }

    /** Card titles top to bottom; the tall screen keeps every card composed. */
    private fun titlesTopToBottom(): List<String> = Kind.entries.map(::titleOf)
        .map { it to compose.onNodeWithText(it).getBoundsInRoot().top }
        .sortedBy { it.second }
        .map { it.first }

    @Test
    @Config(sdk = [35], qualifiers = "w400dp-h3000dp")
    fun `shows five cards in order`() {
        show { DayView("2026-12-14", five()) }

        assertEquals(Kind.entries.map(::titleOf), titlesTopToBottom())
    }

    @Test
    @Config(sdk = [35], qualifiers = "w400dp-h3000dp")
    fun `cards stay in kind order when the server sends another`() {
        show { DayView("2026-12-14", five().reversed()) }

        assertEquals(Kind.entries.map(::titleOf), titlesTopToBottom())
    }

    @Test
    fun `on a normal screen the list scrolls down to the Shelf Order card`() {
        show { DayView("2026-12-14", five()) }

        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Shelf Order"))
        compose.onNodeWithText("Shelf Order").assertIsDisplayed()
    }

    @Test
    fun `ring counts out of five`() {
        show { DayView("2026-12-14", five().mapIndexed { i, p -> if (i < 2) solved(p) else p }) }

        compose.onNodeWithContentDescription("2 of 5 puzzles finished").assertExists()
    }

    @Test
    @Config(sdk = [35], qualifiers = "w400dp-h3000dp")
    fun `practice day with three puzzles shows three cards and n of 3`() {
        show { DayView("2026-12-14", trio().mapIndexed { i, p -> if (i < 1) solved(p) else p }) }

        compose.onNodeWithContentDescription("1 of 3 puzzles finished").assertExists()
        compose.onNodeWithText("Bridge").assertExists()
        compose.onAllNodes(hasText("First Line")).assertCountEquals(0)
        compose.onAllNodes(hasText("Shelf Order")).assertCountEquals(0)
    }

    private fun titleOf(kind: Kind) = when (kind) {
        Kind.SECRET_RULE -> "Secret Rule"
        Kind.GLYPH -> "Glyph"
        Kind.BRIDGE -> "Bridge"
        Kind.FIRST_LINE -> "First Line"
        Kind.SHELF_ORDER -> "Shelf Order"
    }

    private fun solved(p: PuzzleView): PuzzleView {
        val a = attempt(Status.SOLVED, 10)
        return when (p) {
            is PuzzleView.SecretRule -> p.copy(attempt = a)
            is PuzzleView.Glyph -> p.copy(attempt = a)
            is PuzzleView.Bridge -> p.copy(attempt = a)
            is PuzzleView.FirstLine -> p.copy(attempt = a)
            is PuzzleView.ShelfOrder -> p.copy(attempt = a)
        }
    }
}
