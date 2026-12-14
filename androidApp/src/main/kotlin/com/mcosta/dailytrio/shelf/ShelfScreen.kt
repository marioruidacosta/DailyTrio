package com.mcosta.dailytrio.shelf

import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.game.Days
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.ShelfCard
import com.mcosta.dailytrio.ui.common.ErrorBanner
import com.mcosta.dailytrio.ui.common.PuzzleChrome
import com.mcosta.dailytrio.ui.common.politeLive

private val CARD_GAP = 8.dp

@Composable
fun ShelfScreen(viewModel: ShelfViewModel, modifier: Modifier = Modifier) {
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
        kind = Kind.SHELF_ORDER,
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
        if (state.playing) {
            Text(
                stringResource(R.string.shelf_tries_left, state.triesLeft, MAX_SHELF_TRIES),
                Modifier.politeLive(),
                style = MaterialTheme.typography.titleMedium,
            )
            Text(stringResource(R.string.shelf_drag_hint), style = MaterialTheme.typography.bodyMedium)
        }
        Shelf(state, puzzle.public.books, viewModel::move)
        if (state.playing) {
            Button(onClick = viewModel::submit, enabled = state.canSubmit, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.shelf_submit))
            }
        }
    }
}

@Composable
private fun Shelf(state: ShelfUiState, books: List<ShelfCard>, onMove: (Int, Int) -> Unit) {
    val byId = books.associateBy { it.id }
    var dragging by remember { mutableIntStateOf(-1) }
    var dragOffset by remember { mutableFloatStateOf(0f) }
    // Each card's own height in px, by book id: wrapped titles make cards differ.
    val heights = remember { mutableStateMapOf<String, Int>() }
    val move by rememberUpdatedState(onMove)
    val draft by rememberUpdatedState(state.draft)
    val count = state.draft.order.size
    val gapPx = with(LocalDensity.current) { CARD_GAP.toPx() }
    Column(verticalArrangement = Arrangement.spacedBy(CARD_GAP)) {
        Text(stringResource(R.string.shelf_oldest), style = MaterialTheme.typography.labelLarge)
        state.draft.order.forEachIndexed { index, id ->
            val book = byId[id] ?: return@forEachIndexed
            val locked = index in state.draft.locked
            val movable = state.canMove && !locked
            val right = state.lastPositions?.getOrNull(index) == true
            val description = stringResource(R.string.shelf_book_description, book.title, book.author, index + 1, count) +
                (if (right) ", " + stringResource(R.string.shelf_right_place) else "") +
                (if (locked) ", " + stringResource(R.string.shelf_locked) else "")
            val up = stringResource(R.string.shelf_move_up)
            val down = stringResource(R.string.shelf_move_down)
            key(id) {
                val lifted = dragging == index
                Card(
                    Modifier
                        .fillMaxWidth()
                        .onSizeChanged { heights[id] = it.height }
                        .zIndex(if (lifted) 1f else 0f)
                        .graphicsLayer { translationY = if (lifted) dragOffset else 0f }
                        .alpha(if (lifted) 0.85f else 1f)
                        .pointerInput(id, index, movable) {
                            if (!movable) return@pointerInput
                            detectDragGesturesAfterLongPress(
                                onDragStart = {
                                    dragging = index
                                    dragOffset = 0f
                                },
                                onDrag = { change, amount ->
                                    change.consume()
                                    dragOffset += amount.y
                                },
                                onDragEnd = {
                                    val sizes = draft.order.map { heights[it]?.toFloat() ?: 0f }
                                    val target = draft.dropTarget(index, dragOffset, sizes, gapPx)
                                    dragging = -1
                                    dragOffset = 0f
                                    if (target != index) move(index, target)
                                },
                                onDragCancel = {
                                    dragging = -1
                                    dragOffset = 0f
                                },
                            )
                        }
                        .semantics(mergeDescendants = true) {
                            contentDescription = description
                            if (movable) {
                                customActions = buildList {
                                    state.draft.moveUpTarget(index)?.let { to -> add(CustomAccessibilityAction(up) { move(index, to); true }) }
                                    state.draft.moveDownTarget(index)?.let { to -> add(CustomAccessibilityAction(down) { move(index, to); true }) }
                                }
                            }
                        },
                    colors = CardDefaults.cardColors(
                        containerColor = if (locked) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                    ),
                ) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(book.title, style = MaterialTheme.typography.titleMedium)
                            Text(book.author, style = MaterialTheme.typography.bodyMedium)
                        }
                        if (right) Icon(Icons.Filled.Check, contentDescription = null, modifier = Modifier.size(24.dp), tint = MaterialTheme.colorScheme.primary)
                        if (locked) Icon(Icons.Filled.Lock, contentDescription = null, modifier = Modifier.size(24.dp))
                    }
                }
            }
        }
        Text(stringResource(R.string.shelf_newest), style = MaterialTheme.typography.labelLarge)
    }
}
