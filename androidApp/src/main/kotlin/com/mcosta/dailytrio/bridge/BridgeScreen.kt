package com.mcosta.dailytrio.bridge

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.game.BridgeDraft
import com.mcosta.dailytrio.core.game.Days
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.Status
import com.mcosta.dailytrio.core.play.GameError
import com.mcosta.dailytrio.ui.common.ErrorBanner
import com.mcosta.dailytrio.ui.common.PuzzleChrome
import com.mcosta.dailytrio.ui.common.politeLive
import com.mcosta.dailytrio.ui.common.slideFadeIn

@Composable
fun BridgeScreen(viewModel: BridgeViewModel, modifier: Modifier = Modifier) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val view = state.view
    val draft = state.draft
    if (view == null || draft == null) {
        Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            val error = state.error
            if (error != null) ErrorBanner(error, onRetry = viewModel::retry) else CircularProgressIndicator()
        }
        return
    }
    PuzzleChrome(
        attempt = view.attempt,
        kind = Kind.BRIDGE,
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
        Chain(draft, view.public.maxLinks)
        if (view.attempt.status == Status.PLAYING) Entry(state, viewModel)
    }
}

@Composable
private fun ColumnScope.Chain(draft: BridgeDraft, maxLinks: Int) {
    Text(stringResource(R.string.bridge_links, draft.links, maxLinks), style = MaterialTheme.typography.titleMedium)
    WordCard(stringResource(R.string.bridge_start), draft.start)
    // The start is the first word of the draft; the target shows once at the bottom, filled in when reached.
    // Links present when the screen opened (or restored) just appear; only links added later slide in.
    val atStart = remember { draft.words.toMutableSet() }
    atStart.retainAll(draft.words.toSet())
    draft.words.drop(1).filter { it != draft.target }.forEach { word ->
        key(word) { WordCard(null, word, Modifier.slideFadeIn(animate = word !in atStart)) }
    }
    WordCard(stringResource(R.string.bridge_target), draft.target, reached = draft.isComplete)
}

@Composable
private fun WordCard(label: String?, word: String, modifier: Modifier = Modifier, reached: Boolean = false) {
    val colors = if (reached) CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
    else CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
    Card(modifier.fillMaxWidth(), colors = colors) {
        Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            if (label != null) Text(label, style = MaterialTheme.typography.labelMedium)
            Text(word, style = MaterialTheme.typography.titleLarge)
        }
    }
}

@Composable
private fun ColumnScope.Entry(state: BridgeUiState, viewModel: BridgeViewModel) {
    state.message?.let { Text(it.text(), Modifier.politeLive(), color = MaterialTheme.colorScheme.error) }
    if (state.needsUndo) Text(stringResource(R.string.bridge_full), style = MaterialTheme.typography.bodyMedium)
    OutlinedTextField(
        value = state.input,
        onValueChange = viewModel::setInput,
        label = { Text(stringResource(R.string.bridge_input_label)) },
        singleLine = true,
        readOnly = state.busy,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.None, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions(onDone = { viewModel.add() }),
        modifier = Modifier.fillMaxWidth(),
    )
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        state.suggestions.forEach { word ->
            AssistChip(onClick = { viewModel.pickSuggestion(word) }, enabled = state.canEdit, label = { Text(word) })
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(onClick = viewModel::add, enabled = state.canAdd) { Text(stringResource(R.string.bridge_add)) }
        OutlinedButton(onClick = viewModel::undo, enabled = state.canUndo) { Text(stringResource(R.string.bridge_undo)) }
    }
}

@Composable
private fun BridgeMessage.text(): String = when (this) {
    is BridgeMessage.NoLink -> stringResource(R.string.bridge_no_link, from, to)
    BridgeMessage.UnknownWord -> stringResource(R.string.bridge_unknown_word)
    BridgeMessage.CheckFailed -> stringResource(R.string.bridge_check_failed)
    is BridgeMessage.AlreadyUsed -> stringResource(R.string.bridge_already_used, word)
    is BridgeMessage.ChainRejected -> stringResource(
        when (reason) {
            "too_long" -> R.string.bridge_reject_too_long
            "broken_link", "unknown_word", "repeated_word" -> R.string.bridge_reject_broken
            else -> R.string.bridge_reject_other
        },
    )
}
