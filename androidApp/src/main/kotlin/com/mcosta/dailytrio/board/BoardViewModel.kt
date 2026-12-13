package com.mcosta.dailytrio.board

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.game.Days
import com.mcosta.dailytrio.core.model.BoardRow
import com.mcosta.dailytrio.core.model.ReportWhat
import com.mcosta.dailytrio.core.play.GameError
import com.mcosta.dailytrio.today.toGameError
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class BoardTab { TODAY, ALL_TIME }

enum class BoardNotice { REPORTED, FAILED }

data class BoardUiState(
    val tab: BoardTab = BoardTab.TODAY,
    val rows: List<BoardRow> = emptyList(),
    val loading: Boolean = true,
    val error: GameError? = null,
    val signedIn: Boolean = false,
    val notice: BoardNotice? = null,
) {
    /** Only signed-in players may report or block, and never their own row. */
    fun canModerate(row: BoardRow): Boolean = signedIn && !row.isMe
}

class BoardViewModel(private val account: AccountApi, private val clock: () -> Instant) : ViewModel() {
    private val _state = MutableStateFlow(BoardUiState())
    val state: StateFlow<BoardUiState> = _state.asStateFlow()

    private var loadJob: Job? = null

    init {
        viewModelScope.launch {
            var last: Pair<String?, Boolean>? = null
            account.session.collect { session ->
                val signedIn = session.userId != null && !session.isAnonymous
                _state.update { it.copy(signedIn = signedIn) }
                // The own-row flag changes with the player: a sign-in, a sign-out, or an anonymous player
                // linking an email (same id, no longer anonymous) all need a fresh board.
                val key = session.userId to signedIn
                if (last != null && key != last) load()
                last = key
            }
        }
        viewModelScope.launch {
            while (true) {
                waitForNextDay()
                if (_state.value.tab == BoardTab.TODAY) load()
            }
        }
        load()
    }

    /** Waits in short slices that re-read the wall clock, because the delay stops counting while the phone sleeps. */
    private suspend fun waitForNextDay() {
        val target = Days.nextTrioAt(clock()).plusSeconds(2)
        while (clock() < target) {
            delay(minOf(SLICE_MILLIS, Duration.between(clock(), target).toMillis().coerceAtLeast(1)))
        }
    }

    fun selectTab(tab: BoardTab) {
        if (tab == _state.value.tab) return
        _state.update { it.copy(tab = tab, rows = emptyList(), error = null) }
        load()
    }

    fun refresh() = load()

    fun report(row: BoardRow, what: ReportWhat) = moderate(row) {
        account.report(row.userId, what)
        _state.update { it.copy(notice = BoardNotice.REPORTED) }
    }

    fun block(row: BoardRow) = moderate(row) {
        account.block(row.userId)
        load()
    }

    fun dismissNotice() = _state.update { it.copy(notice = null) }

    private fun moderate(row: BoardRow, action: suspend () -> Unit) {
        if (!_state.value.canModerate(row)) return
        viewModelScope.launch {
            try {
                action()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(notice = BoardNotice.FAILED) }
            }
        }
    }

    private fun load() {
        loadJob?.cancel()
        val tab = _state.value.tab
        _state.update { it.copy(loading = true) }
        loadJob = viewModelScope.launch {
            try {
                val rows = when (tab) {
                    BoardTab.TODAY -> account.boardToday()
                    BoardTab.ALL_TIME -> account.boardAllTime()
                }
                _state.update { it.copy(rows = rows, loading = false, error = null) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                _state.update { it.copy(loading = false, error = e.toGameError()) }
            }
        }
    }

    private companion object {
        const val SLICE_MILLIS = 30_000L
    }
}
