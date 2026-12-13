package com.mcosta.dailytrio.today

import androidx.annotation.StringRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.model.DayView
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.core.model.Status
import com.mcosta.dailytrio.glyph.MAX_WRONG_TRIES
import com.mcosta.dailytrio.ui.common.accent
import com.mcosta.dailytrio.ui.common.container
import com.mcosta.dailytrio.ui.common.hintRes
import com.mcosta.dailytrio.ui.common.icon
import com.mcosta.dailytrio.ui.common.kind
import com.mcosta.dailytrio.ui.common.titleRes

private const val PUZZLES_PER_DAY = 3

/** What the header ring and footer show; every number is the server's, never computed here. */
data class TodaySummary(val done: Int, val total: Int, val score: Int, val statuses: Map<Kind, Status>)

fun todaySummary(day: DayView): TodaySummary = TodaySummary(
    done = day.puzzles.count { it.attempt.status != Status.PLAYING },
    total = PUZZLES_PER_DAY,
    score = day.puzzles.sumOf { it.attempt.score },
    statuses = day.puzzles.associate { it.kind to it.attempt.status },
)

enum class ChipState(@StringRes val labelRes: Int) {
    PLAY(R.string.status_playing),
    CONTINUE(R.string.status_continue),
    SOLVED(R.string.status_solved),
    FAILED(R.string.status_failed),
    GAVE_UP(R.string.status_gave_up),
}

/** [triesLeft] is set only where the server reports tries (Glyph) and the player has already used some. */
data class PuzzleChip(val state: ChipState, val triesLeft: Int? = null)

fun puzzleChip(puzzle: PuzzleView): PuzzleChip {
    val attempt = puzzle.attempt
    return when (attempt.status) {
        Status.SOLVED -> PuzzleChip(ChipState.SOLVED)
        Status.FAILED -> PuzzleChip(ChipState.FAILED)
        Status.GAVE_UP -> PuzzleChip(ChipState.GAVE_UP)
        Status.PLAYING -> {
            val wrong = attempt.wrongTries ?: 0
            val started = !attempt.tests.isNullOrEmpty() || wrong > 0 || attempt.hintUsed
            when {
                !started -> PuzzleChip(ChipState.PLAY)
                puzzle is PuzzleView.Glyph && wrong > 0 ->
                    PuzzleChip(ChipState.CONTINUE, (MAX_WRONG_TRIES - wrong).coerceAtLeast(0))
                else -> PuzzleChip(ChipState.CONTINUE)
            }
        }
    }
}

/** Ring with "n/3" inside; the countdown beside it is the hero number of the screen. */
@Composable
fun ProgressRing(done: Int, total: Int, modifier: Modifier = Modifier) {
    val description = stringResource(R.string.today_progress_description, done, total)
    val track = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.2f)
    val progress = MaterialTheme.colorScheme.primary
    Box(modifier.size(88.dp).clearAndSetSemantics { contentDescription = description }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val stroke = Stroke(width = 10.dp.toPx(), cap = StrokeCap.Round)
            val inset = stroke.width / 2
            val arc = Size(size.width - stroke.width, size.height - stroke.width)
            drawArc(track, 0f, 360f, false, Offset(inset, inset), arc, style = stroke)
            if (done > 0) drawArc(progress, -90f, 360f * done / total, false, Offset(inset, inset), arc, style = stroke)
        }
        Text(stringResource(R.string.today_progress, done, total), style = MaterialTheme.typography.titleMedium)
    }
}

@Composable
fun PuzzleCard(puzzle: PuzzleView, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val kind = puzzle.kind
    val accent = kind.accent()
    val chip = puzzleChip(puzzle)
    Card(
        onClick = onClick,
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = kind.container()),
    ) {
        Row(Modifier.height(IntrinsicSize.Min), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.width(6.dp).fillMaxHeight().background(accent))
            Row(Modifier.weight(1f).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(kind.icon, contentDescription = null, tint = accent, modifier = Modifier.size(32.dp))
                Spacer(Modifier.size(16.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(stringResource(kind.titleRes), style = MaterialTheme.typography.titleLarge, color = accent)
                    Text(
                        stringResource(kind.hintRes),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (puzzle.attempt.status != Status.PLAYING) {
                        Text(
                            stringResource(R.string.card_result, stringResource(chip.state.labelRes), puzzle.attempt.score),
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                    Text(
                        stringResource(R.string.card_difficulty, puzzle.difficulty),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.size(12.dp))
                StatusChip(chip, accent)
            }
        }
    }
}

/**
 * Labels use onSurface on a surface or card tint (contrast pinned in ChipContrastTest); the kind accent
 * only colours the border and icon.
 */
@Composable
private fun StatusChip(chip: PuzzleChip, accent: Color) {
    val playable = chip.state == ChipState.PLAY || chip.state == ChipState.CONTINUE
    val label = if (chip.state == ChipState.CONTINUE && chip.triesLeft != null) {
        stringResource(R.string.status_continue_left, chip.triesLeft)
    } else {
        stringResource(chip.state.labelRes)
    }
    val icon: ImageVector? = when (chip.state) {
        ChipState.SOLVED -> Icons.Filled.Check
        ChipState.FAILED -> Icons.Filled.Close
        else -> null
    }
    Surface(
        shape = RoundedCornerShape(50),
        color = if (playable) MaterialTheme.colorScheme.surfaceVariant else Color.Transparent,
        contentColor = MaterialTheme.colorScheme.onSurface,
        border = BorderStroke(if (playable) 2.dp else 1.5.dp, accent),
    ) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) {
                Icon(icon, contentDescription = null, tint = accent, modifier = Modifier.size(16.dp))
                Spacer(Modifier.size(4.dp))
            }
            Text(label, style = MaterialTheme.typography.labelLarge, fontWeight = if (playable) FontWeight.Bold else null)
        }
    }
}

/** "Today 24 pts" and, for signed-in players with a known streak, the streak. */
@Composable
fun TodayFooter(score: Int, streak: Int?, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        Text(stringResource(R.string.today_points, score), style = MaterialTheme.typography.titleMedium)
        if (streak != null) {
            Spacer(Modifier.size(16.dp))
            Text(stringResource(R.string.today_streak, streak), style = MaterialTheme.typography.titleMedium)
        }
    }
}
