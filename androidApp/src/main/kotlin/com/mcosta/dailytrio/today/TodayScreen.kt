package com.mcosta.dailytrio.today

import androidx.compose.foundation.clickable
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
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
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
import com.mcosta.dailytrio.ui.common.weekdayName
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.core.model.Status
import com.mcosta.dailytrio.ui.common.Countdown
import com.mcosta.dailytrio.ui.common.ErrorBanner
import com.mcosta.dailytrio.ui.common.accent
import com.mcosta.dailytrio.ui.common.icon
import com.mcosta.dailytrio.ui.common.kind
import com.mcosta.dailytrio.ui.common.titleRes
import java.time.Instant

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
                PuzzleCard(date, puzzle, onClick = { onOpenPuzzle(date, puzzle.kind) })
            }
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
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(stringResource(R.string.today_title), style = MaterialTheme.typography.headlineMedium)
        if (state.puzzles.isNotEmpty()) {
            Text(
                stringResource(R.string.day_score, state.dayScore),
                style = MaterialTheme.typography.titleMedium,
            )
        }
        state.streak?.let { streak ->
            Text(stringResource(R.string.streak_days, streak), style = MaterialTheme.typography.bodyMedium)
        }
        state.nextTrioAt?.let { Countdown(it, clock) }
    }
}

@Composable
private fun PuzzleCard(date: String, puzzle: PuzzleView, onClick: () -> Unit) {
    val kind = puzzle.kind
    val attempt = puzzle.attempt
    Card(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(kind.icon, contentDescription = null, tint = kind.accent(), modifier = Modifier.size(32.dp))
            Spacer(Modifier.size(16.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(kind.titleRes), style = MaterialTheme.typography.titleMedium, color = kind.accent())
                Text(
                    stringResource(R.string.weekday_difficulty, weekdayName(date), puzzle.difficulty),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(stringResource(statusRes(attempt.status)), style = MaterialTheme.typography.labelLarge)
                if (attempt.status != Status.PLAYING) {
                    Text(stringResource(R.string.points, attempt.score), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

private fun statusRes(status: Status): Int = when (status) {
    Status.PLAYING -> R.string.status_playing
    Status.SOLVED -> R.string.status_solved
    Status.FAILED -> R.string.status_failed
    Status.GAVE_UP -> R.string.status_gave_up
}
