package com.mcosta.dailytrio.board

import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.account.AccountError
import com.mcosta.dailytrio.core.account.AccountException
import com.mcosta.dailytrio.core.account.SessionState
import com.mcosta.dailytrio.core.model.BoardRow
import com.mcosta.dailytrio.core.model.ReportWhat
import com.mcosta.dailytrio.core.play.GameError
import com.mcosta.dailytrio.today.FakeAccount
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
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

private fun row(rank: Int, id: String, score: Int, isMe: Boolean = false) =
    BoardRow(rank, id, "user$rank", 1, null, score, 2, isMe)

private val signedIn = SessionState("me", false, "me@example.com")
private val anonymous = SessionState("anon", true, null)

private class BoardAccount(initial: SessionState) : AccountApi by FakeAccount() {
    val sessionFlow = MutableStateFlow(initial)
    override val session: StateFlow<SessionState> get() = sessionFlow
    var today = listOf(row(1, "a", 90), row(2, "me", 70, isMe = true))
    var allTime = listOf(row(1, "b", 900))
    var failure: Throwable? = null
    var actionFailure: Throwable? = null
    var todayCalls = 0
    var allTimeCalls = 0
    val reports = mutableListOf<Pair<String, ReportWhat>>()
    val blocks = mutableListOf<String>()

    override suspend fun boardToday(limit: Int): List<BoardRow> {
        todayCalls++
        failure?.let { throw it }
        return today
    }

    override suspend fun boardAllTime(limit: Int): List<BoardRow> {
        allTimeCalls++
        failure?.let { throw it }
        return allTime
    }

    override suspend fun report(target: String, what: ReportWhat) {
        actionFailure?.let { throw it }
        reports += target to what
    }

    override suspend fun block(target: String) {
        actionFailure?.let { throw it }
        blocks += target
        today = today.filterNot { it.userId == target }
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class BoardViewModelTest {
    private val dispatcher = StandardTestDispatcher()

    @Before fun setUp() = Dispatchers.setMain(dispatcher)
    @After fun tearDown() = Dispatchers.resetMain()

    @Test
    fun `today tab loads board_today`() = runTest(dispatcher) {
        val account = BoardAccount(signedIn)
        val vm = BoardViewModel(account)
        runCurrent()
        assertEquals(BoardTab.TODAY, vm.state.value.tab)
        assertEquals(listOf("a", "me"), vm.state.value.rows.map { it.userId })
        assertFalse(vm.state.value.loading)
        assertEquals(1, account.todayCalls)
        assertEquals(0, account.allTimeCalls)
    }

    @Test
    fun `all time tab loads board_all_time`() = runTest(dispatcher) {
        val account = BoardAccount(signedIn)
        val vm = BoardViewModel(account)
        runCurrent()
        vm.selectTab(BoardTab.ALL_TIME)
        runCurrent()
        assertEquals(listOf("b"), vm.state.value.rows.map { it.userId })
        assertEquals(BoardTab.ALL_TIME, vm.state.value.tab)
    }

    @Test
    fun `block reloads the board`() = runTest(dispatcher) {
        val account = BoardAccount(signedIn)
        val vm = BoardViewModel(account)
        runCurrent()
        vm.block(vm.state.value.rows.first())
        runCurrent()
        assertEquals(listOf("a"), account.blocks)
        assertEquals(2, account.todayCalls)
        assertEquals(listOf("me"), vm.state.value.rows.map { it.userId })
    }

    @Test
    fun `report confirms and a failed report changes nothing`() = runTest(dispatcher) {
        val account = BoardAccount(signedIn)
        val vm = BoardViewModel(account)
        runCurrent()
        val other = vm.state.value.rows.first()
        vm.report(other, ReportWhat.USERNAME)
        runCurrent()
        assertEquals(listOf("a" to ReportWhat.USERNAME), account.reports)
        assertEquals(BoardNotice.REPORTED, vm.state.value.notice)

        vm.dismissNotice()
        account.actionFailure = AccountException(AccountError.NETWORK)
        vm.block(other)
        runCurrent()
        assertEquals(BoardNotice.FAILED, vm.state.value.notice)
        assertEquals(1, account.todayCalls)
        assertEquals(listOf("a", "me"), vm.state.value.rows.map { it.userId })
    }

    @Test
    fun `anonymous players cannot report or block`() = runTest(dispatcher) {
        val account = BoardAccount(anonymous)
        val vm = BoardViewModel(account)
        runCurrent()
        val other = vm.state.value.rows.first()
        assertFalse(vm.state.value.signedIn)
        assertFalse(vm.state.value.canModerate(other))
        vm.report(other, ReportWhat.USERNAME)
        vm.block(other)
        runCurrent()
        assertTrue(account.reports.isEmpty())
        assertTrue(account.blocks.isEmpty())
    }

    @Test
    fun `own row has no menu`() = runTest(dispatcher) {
        val account = BoardAccount(signedIn)
        val vm = BoardViewModel(account)
        runCurrent()
        val rows = vm.state.value.rows
        assertTrue(vm.state.value.canModerate(rows.first { !it.isMe }))
        assertFalse(vm.state.value.canModerate(rows.first { it.isMe }))
        vm.block(rows.first { it.isMe })
        runCurrent()
        assertTrue(account.blocks.isEmpty())
    }

    @Test
    fun `load failure shows an error and retry loads again`() = runTest(dispatcher) {
        val account = BoardAccount(signedIn).apply { failure = AccountException(AccountError.NETWORK) }
        val vm = BoardViewModel(account)
        runCurrent()
        assertEquals(GameError.Network, vm.state.value.error)
        account.failure = null
        vm.refresh()
        runCurrent()
        assertNull(vm.state.value.error)
        assertEquals(2, vm.state.value.rows.size)
    }

    @Test
    fun `board reloads after sign in`() = runTest(dispatcher) {
        val account = BoardAccount(anonymous)
        val vm = BoardViewModel(account)
        runCurrent()
        account.sessionFlow.value = signedIn
        runCurrent()
        assertTrue(vm.state.value.signedIn)
        assertEquals(2, account.todayCalls)
    }
}
