package com.mcosta.dailytrio.shelf

import androidx.lifecycle.SavedStateHandle
import com.mcosta.dailytrio.core.model.ActionResult
import com.mcosta.dailytrio.core.model.AttemptView
import com.mcosta.dailytrio.core.model.DayView
import com.mcosta.dailytrio.core.model.Hint
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.core.model.ShelfCard
import com.mcosta.dailytrio.core.model.ShelfPublic
import com.mcosta.dailytrio.core.model.ShelfTry
import com.mcosta.dailytrio.core.model.Status
import com.mcosta.dailytrio.core.model.Verdict
import com.mcosta.dailytrio.core.play.GameError
import com.mcosta.dailytrio.core.play.PlayApi
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** The true publication order is a, b, c, d, e. */
private val right = listOf("a", "b", "c", "d", "e")
private val start = listOf("c", "a", "e", "b", "d")
private val cards = start.map { ShelfCard(it, "Book $it", "Author $it") }

private fun attempt(
    status: Status = Status.PLAYING,
    tries: List<ShelfTry> = emptyList(),
    hint: Hint? = null,
) = AttemptView(status = status, practice = false, score = 0, hintUsed = hint != null, hint = hint, tries = tries)

private fun positionsOf(order: List<String>) = order.mapIndexed { i, id -> right[i] == id }

private class ShelfPlay : PlayApi {
    var failure: Throwable? = null
    var gate: CompletableDeferred<Unit>? = null
    var hasPuzzle = true
    var tries = mutableListOf<ShelfTry>()
    var hint: Hint? = null
    val submitted = mutableListOf<List<String>>()
    val dayCalls = mutableListOf<String>()

    override suspend fun day(date: String): DayView {
        dayCalls += date
        val puzzle = PuzzleView.ShelfOrder(3, ShelfPublic(cards), attempt(tries = tries.toList(), hint = hint))
        return DayView(date, if (hasPuzzle) listOf(puzzle) else emptyList())
    }

    override suspend fun shelfSubmit(date: String, order: List<String>): ActionResult {
        submitted += order
        gate?.await()
        failure?.let { throw it }
        val positions = positionsOf(order)
        if (order == right) {
            return ActionResult(attempt(Status.SOLVED, tries + ShelfTry(order, positions)).copy(score = 100), Verdict.Shelf(true, positions))
        }
        tries += ShelfTry(order, positions)
        return ActionResult(attempt(tries = tries.toList(), hint = hint), Verdict.Shelf(false, positions))
    }

    override suspend fun hint(date: String, kind: Kind): ActionResult {
        // The server locks the first wrong position of the last try; here that is position 0 holding "a".
        hint = Hint.Lock("a", 0)
        return ActionResult(attempt(tries = tries.toList(), hint = hint), null)
    }

    override suspend fun giveUp(date: String, kind: Kind): ActionResult = ActionResult(attempt(Status.GAVE_UP, tries.toList()), null)

    override suspend fun today(): DayView = error("unused")
    override suspend fun ruleTest(date: String, item: String): ActionResult = error("unused")
    override suspend fun ruleClassify(date: String, answers: List<Boolean>): ActionResult = error("unused")
    override suspend fun glyphSubmit(date: String, tokens: List<String>): ActionResult = error("unused")
    override suspend fun bridgeLink(date: String, from: String, to: String): ActionResult = error("unused")
    override suspend fun bridgeSubmit(date: String, chain: List<String>): ActionResult = error("unused")
    override suspend fun firstLineGuess(date: String, book: String): ActionResult = error("unused")
}

@OptIn(ExperimentalCoroutinesApi::class)
class ShelfViewModelTest {
    private val play = ShelfPlay()

    @Before fun setUp() = Dispatchers.setMain(StandardTestDispatcher())

    @After fun tearDown() = Dispatchers.resetMain()

    private fun viewModel(saved: SavedStateHandle = SavedStateHandle()) = ShelfViewModel(play, "2026-12-14", saved)

    @Test
    fun `starts in the server's order`() = runTest {
        val vm = viewModel()
        assertNull(vm.state.value.puzzle)
        runCurrent()

        val state = vm.state.value
        assertEquals(start, state.draft.order)
        assertTrue(state.draft.locked.isEmpty())
        assertNull(state.lastPositions)
        assertEquals(4, state.triesLeft)
        assertNull(state.error)
        assertFalse(state.busy)
    }

    @Test
    fun `a missing puzzle shows no puzzle`() = runTest {
        play.hasPuzzle = false
        val vm = viewModel()
        runCurrent()
        assertEquals(GameError.NoPuzzle, vm.state.value.error)
    }

    @Test
    fun `starts from the last try when there are tries`() = runTest {
        val tried = listOf("a", "c", "b", "d", "e")
        play.tries += ShelfTry(tried, positionsOf(tried))
        val vm = viewModel()
        runCurrent()

        assertEquals(tried, vm.state.value.draft.order)
        assertEquals(positionsOf(tried), vm.state.value.lastPositions)
        assertEquals(3, vm.state.value.triesLeft)
    }

    @Test
    fun `move reorders the draft`() = runTest {
        val saved = SavedStateHandle()
        val vm = viewModel(saved)
        runCurrent()
        vm.move(0, 3)

        assertEquals(listOf("a", "e", "b", "c", "d"), vm.state.value.draft.order)
        assertEquals(listOf("a", "e", "b", "c", "d"), saved.get<ArrayList<String>>("order"))
    }

    @Test
    fun `a locked book stays put`() = runTest {
        play.hint = Hint.Lock("a", 0)
        val vm = viewModel()
        runCurrent()

        // "a" sat at position 1; the lock swaps it with the book that was at 0.
        assertEquals(listOf("a", "c", "e", "b", "d"), vm.state.value.draft.order)
        assertEquals(mapOf(0 to "a"), vm.state.value.draft.locked)

        vm.move(0, 3)
        vm.move(2, 0)
        assertEquals(listOf("a", "c", "e", "b", "d"), vm.state.value.draft.order)
        vm.move(1, 4)
        assertEquals(listOf("a", "e", "b", "d", "c"), vm.state.value.draft.order)
    }

    @Test
    fun `move up and down skip a locked book`() = runTest {
        val draft = com.mcosta.dailytrio.core.game.ShelfDraft(listOf("a", "b", "c", "d", "e"), mapOf(2 to "c"))
        assertEquals(1, draft.moveUpTarget(3))
        assertEquals(3, draft.moveDownTarget(1))
        assertNull(draft.moveUpTarget(0))
        assertNull(draft.moveDownTarget(4))
        // Moving across the lock leaves it in place.
        assertEquals(listOf("a", "d", "c", "b", "e"), draft.move(1, draft.moveDownTarget(1)!!).order)
        assertEquals(listOf("a", "d", "c", "b", "e"), draft.move(3, draft.moveUpTarget(3)!!).order)
        // Nothing to move to when everything on one side is locked.
        val edge = com.mcosta.dailytrio.core.game.ShelfDraft(listOf("a", "b", "c"), mapOf(0 to "a"))
        assertNull(edge.moveUpTarget(1))
    }

    @Test
    fun `a wrong try marks positions`() = runTest {
        val vm = viewModel()
        runCurrent()
        vm.move(1, 0)
        vm.submit()
        runCurrent()

        val state = vm.state.value
        assertEquals(listOf(listOf("a", "c", "e", "b", "d")), play.submitted)
        assertEquals(positionsOf(listOf("a", "c", "e", "b", "d")), state.lastPositions)
        assertEquals(3, state.triesLeft)
        assertEquals(1, state.wrongPulse)
        assertEquals(0, state.solvedPulse)
        assertEquals(listOf("a", "c", "e", "b", "d"), state.draft.order)
        assertFalse(state.busy)
    }

    @Test
    fun `moving a book clears the check marks`() = runTest {
        val vm = viewModel()
        runCurrent()
        vm.submit()
        runCurrent()
        assertTrue(vm.state.value.lastPositions != null)

        vm.move(0, 1)
        assertNull(vm.state.value.lastPositions)
    }

    @Test
    fun `the right order solves`() = runTest {
        val vm = viewModel()
        runCurrent()
        vm.move(1, 0)
        vm.move(3, 1)
        vm.move(4, 3)
        assertEquals(right, vm.state.value.draft.order)
        vm.submit()
        runCurrent()

        val state = vm.state.value
        assertEquals(Status.SOLVED, state.puzzle!!.attempt.status)
        assertEquals(100, state.puzzle.attempt.score)
        assertEquals(1, state.solvedPulse)
        assertEquals(0, state.wrongPulse)
        // A finished puzzle cannot be rearranged.
        vm.move(0, 1)
        assertEquals(right, vm.state.value.draft.order)
    }

    @Test
    fun `ignores a second submit while busy`() = runTest {
        val vm = viewModel()
        runCurrent()
        play.gate = CompletableDeferred()
        vm.submit()
        vm.submit()
        runCurrent()
        assertTrue(vm.state.value.busy)
        vm.move(0, 1)
        play.gate!!.complete(Unit)
        runCurrent()

        assertEquals(listOf(start), play.submitted)
        assertEquals(start, vm.state.value.draft.order)
    }

    @Test
    fun `keeps the draft when the call fails`() = runTest {
        val vm = viewModel()
        runCurrent()
        vm.move(0, 4)
        play.failure = GameError.Network
        vm.submit()
        runCurrent()

        var state = vm.state.value
        assertEquals(listOf("a", "e", "b", "d", "c"), state.draft.order)
        assertEquals(GameError.Network, state.error)
        assertFalse(state.busy)

        play.failure = null
        vm.retry()
        runCurrent()
        state = vm.state.value
        assertNull(state.error)
        assertEquals(2, play.submitted.size)
        assertEquals(1, state.puzzle!!.attempt.tries!!.size)
    }

    @Test
    fun `restores the draft from saved state`() = runTest {
        val order = listOf("e", "d", "c", "b", "a")
        val vm = viewModel(SavedStateHandle(mapOf("order" to ArrayList(order))))
        runCurrent()
        assertEquals(order, vm.state.value.draft.order)
    }

    @Test
    fun `a saved order that is not a permutation is ignored`() = runTest {
        val vm = viewModel(SavedStateHandle(mapOf("order" to arrayListOf("a", "a", "c", "d", "e"))))
        runCurrent()
        assertEquals(start, vm.state.value.draft.order)
    }

    @Test
    fun `hint locks the book from the reply`() = runTest {
        val vm = viewModel()
        runCurrent()
        vm.hint()
        runCurrent()

        val state = vm.state.value
        assertTrue(state.puzzle!!.attempt.hintUsed)
        assertEquals(mapOf(0 to "a"), state.draft.locked)
        assertEquals("a", state.draft.order[0])
        assertEquals(listOf("a", "c", "e", "b", "d"), state.draft.order)
    }

    @Test
    fun `give up ends the puzzle and freezes the draft`() = runTest {
        val vm = viewModel()
        runCurrent()
        vm.giveUp()
        runCurrent()
        assertEquals(Status.GAVE_UP, vm.state.value.puzzle!!.attempt.status)
        vm.move(0, 1)
        assertEquals(start, vm.state.value.draft.order)
    }

    @Test
    fun `finished error reloads the day instead of repeating`() = runTest {
        val vm = viewModel()
        runCurrent()
        play.failure = GameError.Finished
        vm.submit()
        runCurrent()
        assertEquals(GameError.Finished, vm.state.value.error)

        vm.retry()
        runCurrent()
        assertEquals(2, play.dayCalls.size)
        assertEquals(1, play.submitted.size)
        assertNull(vm.state.value.error)
    }
}
