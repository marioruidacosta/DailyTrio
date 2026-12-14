package com.mcosta.dailytrio.firstline

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.game.Days
import com.mcosta.dailytrio.core.model.BookChoice
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.ui.common.ErrorBanner
import com.mcosta.dailytrio.ui.common.PuzzleChrome
import com.mcosta.dailytrio.ui.common.politeLive

@Composable
fun FirstLineScreen(viewModel: FirstLineViewModel, modifier: Modifier = Modifier) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val puzzle = state.puzzle
    if (puzzle == null) {
        Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            val error = state.error
            if (error != null) ErrorBanner(error, onRetry = viewModel::retry) else CircularProgressIndicator()
        }
        return
    }
    PuzzleChrome(
        attempt = puzzle.attempt,
        kind = Kind.FIRST_LINE,
        revealAt = Days.revealAt(viewModel.date),
        onHint = viewModel::hint,
        onGiveUp = viewModel::giveUp,
        modifier = modifier.fillMaxSize(),
        busy = state.busy,
        solvedPulse = state.solvedPulse,
        wrongPulse = state.wrongPulse,
        onReload = viewModel::load,
    ) {
        state.error?.let { ErrorBanner(it, onRetry = viewModel::retry) }
        // Once the answer shows, its full opening replaces the cut quote.
        if (puzzle.attempt.explanation == null) QuoteCard(puzzle.public.text)
        Clues(puzzle.attempt.clues.orEmpty())
        WrongGuesses(state.wrongGuesses, puzzle.public.choices)
        if (state.playing) Search(state, viewModel)
    }
}

@Composable
private fun QuoteCard(text: String) {
    Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
        Text(
            text,
            Modifier.padding(20.dp),
            style = MaterialTheme.typography.headlineSmall,
            fontStyle = FontStyle.Italic,
        )
    }
}

@Composable
private fun Clues(clues: List<String>) {
    if (clues.isEmpty()) return
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.politeLive()) {
        clues.forEach { SuggestionChip(onClick = {}, enabled = false, label = { Text(it) }) }
    }
}

@Composable
private fun WrongGuesses(ids: List<String>, choices: List<BookChoice>) {
    if (ids.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(stringResource(R.string.first_line_wrong_label), style = MaterialTheme.typography.labelMedium)
        ids.forEach { id ->
            val title = choices.firstOrNull { it.id == id }?.title ?: stringResource(R.string.first_line_unknown_book)
            val description = stringResource(R.string.first_line_wrong_item, title)
            Text(
                title,
                Modifier.semantics { contentDescription = description },
                textDecoration = TextDecoration.LineThrough,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun ColumnScope.Search(state: FirstLineUiState, viewModel: FirstLineViewModel) {
    var pending by rememberSaveable { mutableStateOf<String?>(null) }
    Text(
        stringResource(R.string.first_line_guesses_left, state.guessesLeft, FIRST_LINE_GUESSES),
        Modifier.politeLive(),
        style = MaterialTheme.typography.titleMedium,
    )
    OutlinedTextField(
        value = state.query,
        onValueChange = viewModel::query,
        label = { Text(stringResource(R.string.first_line_search_label)) },
        singleLine = true,
        readOnly = state.busy,
        modifier = Modifier.fillMaxWidth(),
    )
    if (state.query.isNotBlank() && state.results.isEmpty()) {
        Text(stringResource(R.string.first_line_no_match), style = MaterialTheme.typography.bodyMedium)
    }
    state.results.forEach { book ->
        Column(
            Modifier.fillMaxWidth()
                .clickable(enabled = state.canGuess, role = Role.Button) { pending = book.id }
                .padding(vertical = 8.dp),
        ) {
            Text(book.title, style = MaterialTheme.typography.titleMedium)
            Text(book.author, style = MaterialTheme.typography.bodyMedium)
        }
    }
    val book = state.puzzle?.public?.choices?.firstOrNull { it.id == pending }
    if (book != null) {
        AlertDialog(
            onDismissRequest = { pending = null },
            title = { Text(stringResource(R.string.first_line_confirm_title, book.title)) },
            text = { Text(book.author) },
            confirmButton = {
                TextButton(onClick = {
                    pending = null
                    viewModel.guess(book)
                }) { Text(stringResource(R.string.first_line_confirm_yes)) }
            },
            dismissButton = { TextButton(onClick = { pending = null }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}
