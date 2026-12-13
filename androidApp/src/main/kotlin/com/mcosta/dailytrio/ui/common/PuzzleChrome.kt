package com.mcosta.dailytrio.ui.common

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.model.AttemptView
import com.mcosta.dailytrio.core.model.Explanation
import com.mcosta.dailytrio.core.model.Hint
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.Status
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/**
 * What every puzzle screen shares: the practice banner (from the server's `attempt.practice`), title and score,
 * the puzzle itself, a hint and give-up button while playing, and the result with its explanation afterwards.
 * [revealAt] is when a give-up answer appears (`Days.revealAt(date)`), shown in the phone's zone.
 */
@Composable
fun PuzzleChrome(
    attempt: AttemptView,
    kind: Kind,
    revealAt: Instant,
    onHint: () -> Unit,
    onGiveUp: () -> Unit,
    busy: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    var confirmGiveUp by rememberSaveable { mutableStateOf(false) }
    Column(modifier) {
        if (attempt.practice) PracticeBanner()
        Column(
            Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(stringResource(kind.titleRes), style = MaterialTheme.typography.headlineMedium, color = kind.accent())
            if (attempt.status != Status.PLAYING) ResultPanel(attempt, revealAt)
            content()
            if (attempt.status == Status.PLAYING) {
                attempt.hint?.let { HintText(it) }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!attempt.hintUsed) {
                        OutlinedButton(onClick = onHint, enabled = !busy) { Text(stringResource(R.string.hint_button)) }
                    }
                    OutlinedButton(onClick = { confirmGiveUp = true }, enabled = !busy) {
                        Text(stringResource(R.string.give_up_button))
                    }
                }
            }
        }
    }
    if (confirmGiveUp) {
        AlertDialog(
            onDismissRequest = { confirmGiveUp = false },
            title = { Text(stringResource(R.string.give_up_title)) },
            text = { Text(stringResource(if (attempt.practice) R.string.give_up_message_practice else R.string.give_up_message)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmGiveUp = false
                    onGiveUp()
                }) { Text(stringResource(R.string.give_up_confirm)) }
            },
            dismissButton = { TextButton(onClick = { confirmGiveUp = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

@Composable
private fun HintText(hint: Hint) {
    val text = when (hint) {
        is Hint.Text -> hint.text
        is Hint.GlyphHint -> stringResource(R.string.hint_glyph, hint.glyph, hint.meaning)
    }
    Text(stringResource(R.string.hint_shown, text), style = MaterialTheme.typography.bodyLarge)
}

@Composable
private fun ResultPanel(attempt: AttemptView, revealAt: Instant) {
    Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val title = when (attempt.status) {
                Status.SOLVED -> R.string.result_solved
                Status.FAILED -> R.string.result_failed
                else -> R.string.result_gave_up
            }
            Text(stringResource(title), style = MaterialTheme.typography.titleLarge)
            Text(stringResource(R.string.points, attempt.score))
            val explanation = attempt.explanation
            if (explanation != null) {
                ExplanationText(explanation)
            } else if (attempt.status != Status.SOLVED) {
                val zone = ZoneId.systemDefault()
                val local = DateTimeFormatter.ofLocalizedDateTime(FormatStyle.SHORT).withZone(zone)
                Text(stringResource(R.string.answer_reveals_at, local.format(revealAt)))
            }
        }
    }
}

@Composable
private fun ExplanationText(explanation: Explanation) {
    when (explanation) {
        is Explanation.Rule -> Text(stringResource(R.string.explain_rule, explanation.rule))
        is Explanation.Glyph -> {
            Text(stringResource(R.string.explain_glyph, explanation.answer.joinToString(" ")))
            Text(explanation.order)
        }
        is Explanation.Bridge -> Text(stringResource(R.string.explain_bridge, explanation.examplePath.joinToString(" → ")))
    }
}
