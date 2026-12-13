package com.mcosta.dailytrio.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.model.DayView
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.ui.common.Countdown
import com.mcosta.dailytrio.ui.common.ErrorBanner
import com.mcosta.dailytrio.ui.common.kind
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun TodayScreen(
    viewModel: TodayViewModel,
    clock: () -> Instant,
    onOpenPuzzle: (date: String, kind: Kind) -> Unit,
    onPractice: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { viewModel.refresh() }
    TodayContent(state, clock, viewModel::refresh, onOpenPuzzle, onPractice, modifier)
}

@Composable
internal fun TodayContent(
    state: TodayUiState,
    clock: () -> Instant,
    onRetry: () -> Unit,
    onOpenPuzzle: (date: String, kind: Kind) -> Unit,
    onPractice: () -> Unit,
    modifier: Modifier = Modifier,
) {
    LazyColumn(
        modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item { Header(state, clock) }
        state.error?.let { error -> item { ErrorBanner(error, onRetry) } }
        if (state.loading && state.puzzles.isEmpty() && state.error == null) {
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { CircularProgressIndicator() }
            }
        }
        val date = state.date
        if (date != null) {
            items(state.puzzles, key = { it.kind }) { puzzle ->
                PuzzleCard(puzzle, onClick = { onOpenPuzzle(date, puzzle.kind) })
            }
            if (state.puzzles.isNotEmpty()) item { TodayFooter(state.dayScore, state.streak) }
        }
        item {
            OutlinedButton(onClick = onPractice, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.practice_open))
            }
        }
    }
}

@Composable
private fun Header(state: TodayUiState, clock: () -> Instant) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(
                stringResource(R.string.app_name),
                modifier = Modifier.weight(1f),
                style = MaterialTheme.typography.headlineMedium,
            )
            state.date?.let {
                Text(shortDate(it, stringResource(R.string.date_short_pattern)), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        val date = state.date
        if (date != null && state.puzzles.isNotEmpty()) {
            val summary = todaySummary(DayView(date, state.puzzles))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                ProgressRing(summary.done, summary.total)
                Spacer(Modifier.size(24.dp))
                state.nextTrioAt?.let { Countdown(it, clock) }
            }
        }
    }
}

/** "Sun 13 Dec" for a "2026-12-13" date. */
private fun shortDate(date: String, pattern: String): String =
    LocalDate.parse(date).format(DateTimeFormatter.ofPattern(pattern, Locale.getDefault()))

