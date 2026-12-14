package com.mcosta.dailytrio.today

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.model.DayView
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.Status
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
    val context = LocalContext.current
    val shareLabels = remember(context) { ResourceShareLabels(context) }
    val shareMessage = remember(state.date, state.puzzles, state.streak, shareLabels) {
        state.date?.let { shareText(DayView(it, state.puzzles), state.streak, shareLabels) }
    }
    val ordered = remember(state.puzzles) { state.puzzles.sortedBy { it.kind } }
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
            items(ordered, key = { it.kind }) { puzzle ->
                PuzzleCard(puzzle, onClick = { onOpenPuzzle(date, puzzle.kind) })
            }
            if (state.puzzles.isNotEmpty()) item { TodayFooter(state.dayScore, state.streak) }
            if (shareMessage != null) item { ShareButton(shareMessage) }
        }
        item {
            OutlinedButton(onClick = onPractice, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.practice_open))
            }
        }
    }
}

/** Shown only once every puzzle of the day is finished; sends the plain-text result through the system chooser. */
@Composable
private fun ShareButton(text: String) {
    val context = LocalContext.current
    val chooserTitle = stringResource(R.string.share_chooser_title)
    Button(
        onClick = {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
            context.startActivity(Intent.createChooser(send, chooserTitle))
        },
        modifier = Modifier.fillMaxWidth(),
    ) {
        Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(18.dp))
        Spacer(Modifier.size(8.dp))
        Text(stringResource(R.string.share_button))
    }
}

private class ResourceShareLabels(private val context: Context) : ShareLabels {
    override fun title(number: Int) = context.getString(R.string.share_title, number)
    override fun points(score: Int) = context.getString(R.string.share_points, score)
    override fun streak(days: Int) = context.getString(R.string.share_streak, days)
    override val link: String get() = context.getString(R.string.share_link)
    override fun mark(status: Status) = context.getString(
        when (status) {
            Status.SOLVED -> R.string.share_mark_solved
            Status.FAILED -> R.string.share_mark_failed
            Status.GAVE_UP -> R.string.share_mark_gave_up
            Status.PLAYING -> error("unfinished puzzles are never shared")
        },
    )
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

