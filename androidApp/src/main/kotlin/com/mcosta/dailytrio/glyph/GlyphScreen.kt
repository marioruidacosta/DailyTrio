package com.mcosta.dailytrio.glyph

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.game.Days
import com.mcosta.dailytrio.core.model.Explanation
import com.mcosta.dailytrio.core.model.GlyphExample
import com.mcosta.dailytrio.core.model.Hint
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.Status
import com.mcosta.dailytrio.core.play.GameError
import com.mcosta.dailytrio.ui.common.ErrorBanner
import com.mcosta.dailytrio.ui.common.GlyphView
import com.mcosta.dailytrio.ui.common.PuzzleChrome
import com.mcosta.dailytrio.ui.common.StableIds
import com.mcosta.dailytrio.ui.common.flipIn
import com.mcosta.dailytrio.ui.common.politeLive

@Composable
fun GlyphScreen(viewModel: GlyphViewModel, modifier: Modifier = Modifier) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val view = state.view
    if (view == null) {
        Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            val error = state.error
            if (error != null) ErrorBanner(error, onRetry = viewModel::retry) else CircularProgressIndicator()
        }
        return
    }
    val playing = view.attempt.status == Status.PLAYING
    PuzzleChrome(
        attempt = view.attempt,
        kind = Kind.GLYPH,
        revealAt = Days.revealAt(viewModel.date),
        onHint = viewModel::hint,
        onGiveUp = viewModel::giveUp,
        modifier = modifier.fillMaxSize(),
        busy = state.busy,
        solvedPulse = state.solvedPulse,
        wrongPulse = state.wrongPulse,
        onReload = viewModel::load,
    ) {
        state.error?.let { error ->
            if (error == GameError.InvalidItem) {
                Text(stringResource(R.string.error_invalid_item), Modifier.politeLive(), color = MaterialTheme.colorScheme.error)
            } else {
                ErrorBanner(error, onRetry = viewModel::retry)
            }
        }
        Text(stringResource(R.string.glyph_examples), style = MaterialTheme.typography.titleMedium)
        view.public.examples.forEach { ExampleRow(it) }
        Text(stringResource(R.string.glyph_target), style = MaterialTheme.typography.titleMedium)
        GlyphRow(view.public.target)
        (view.attempt.hint as? Hint.GlyphHint)?.let { hint ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                GlyphView(hint.glyph, 40.dp, MaterialTheme.colorScheme.primary)
                Text(stringResource(R.string.glyph_hint_meaning, hint.meaning))
            }
        }
        if (playing) {
            Answer(state, viewModel)
            Text(stringResource(R.string.glyph_tiles), style = MaterialTheme.typography.titleMedium)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                view.public.tiles.forEach { tile ->
                    AssistChip(onClick = { viewModel.addTile(tile) }, label = { Text(tile) })
                }
            }
            Button(onClick = viewModel::check, enabled = state.canCheck) { Text(stringResource(R.string.glyph_check)) }
        } else {
            Dictionary(view.attempt.explanation)
        }
    }
}

@Composable
private fun ColumnScope.Answer(state: GlyphUiState, viewModel: GlyphViewModel) {
    Text(stringResource(R.string.glyph_answer), style = MaterialTheme.typography.titleMedium)
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (state.answer.isEmpty()) Text(stringResource(R.string.glyph_answer_empty), style = MaterialTheme.typography.bodyMedium)
        val ids = remember { StableIds() }
        val chipIds = ids.update(state.answer)
        state.answer.forEachIndexed { index, word ->
            key(chipIds[index]) {
                AssistChip(
                    onClick = { viewModel.removeAt(index) },
                    label = { Text(word) },
                    modifier = Modifier.flipIn(animate = chipIds[index] >= ids.initialCount),
                )
            }
        }
    }
    if (state.lastWrong) {
        Text(stringResource(R.string.glyph_wrong, state.triesLeft, MAX_WRONG_TRIES), Modifier.politeLive(), color = MaterialTheme.colorScheme.error)
    }
}

@Composable
private fun ColumnScope.Dictionary(explanation: Explanation?) {
    val glyph = explanation as? Explanation.Glyph ?: return
    Text(stringResource(R.string.glyph_dictionary), style = MaterialTheme.typography.titleMedium)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        glyph.dictionary.forEach { (word, shape) ->
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                GlyphView(shape, 36.dp, MaterialTheme.colorScheme.onSurface)
                Text(word)
            }
        }
    }
}

@Composable
private fun ExampleRow(example: GlyphExample) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        GlyphRow(example.glyphs)
        Text(example.english.joinToString(" "), style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun GlyphRow(glyphs: List<Int>) {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        glyphs.forEach { GlyphView(it, 44.dp, MaterialTheme.colorScheme.onSurface) }
    }
}
