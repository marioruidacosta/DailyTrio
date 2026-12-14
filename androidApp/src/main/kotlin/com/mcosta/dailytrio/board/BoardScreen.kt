package com.mcosta.dailytrio.board

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.BuildConfig
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.avatar.photoUrl
import com.mcosta.dailytrio.core.model.BoardRow
import com.mcosta.dailytrio.core.model.ReportWhat
import com.mcosta.dailytrio.ui.common.AvatarImage
import com.mcosta.dailytrio.ui.common.ErrorBanner
import com.mcosta.dailytrio.ui.theme.BronzeRing
import com.mcosta.dailytrio.ui.theme.BronzeRingDark
import com.mcosta.dailytrio.ui.theme.GoldRing
import com.mcosta.dailytrio.ui.theme.GoldRingDark
import com.mcosta.dailytrio.ui.theme.SilverRing
import com.mcosta.dailytrio.ui.theme.SilverRingDark

@Composable
fun BoardScreen(viewModel: BoardViewModel, modifier: Modifier = Modifier, onSignIn: (() -> Unit)? = null) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    // The back-stack entry keeps its view model, so the board is fetched again whenever the player comes back.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { viewModel.refresh() }
    val snackbar = remember { SnackbarHostState() }
    val notice = state.notice
    val noticeText = when (notice) {
        BoardNotice.REPORTED -> stringResource(R.string.board_reported)
        BoardNotice.FAILED -> stringResource(R.string.board_action_failed)
        null -> null
    }
    LaunchedEffect(notice) {
        if (noticeText != null) {
            snackbar.showSnackbar(noticeText)
            viewModel.dismissNotice()
        }
    }

    Box(modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            TabRow(selectedTabIndex = state.tab.ordinal) {
                Tab(
                    selected = state.tab == BoardTab.TODAY,
                    onClick = { viewModel.selectTab(BoardTab.TODAY) },
                    text = { Text(stringResource(R.string.board_tab_today)) },
                )
                Tab(
                    selected = state.tab == BoardTab.ALL_TIME,
                    onClick = { viewModel.selectTab(BoardTab.ALL_TIME) },
                    text = { Text(stringResource(R.string.board_tab_all_time)) },
                )
            }
            if (!state.signedIn) {
                Text(
                    stringResource(R.string.board_sign_in_prompt),
                    modifier = Modifier.fillMaxWidth()
                        .then(if (onSignIn != null) Modifier.clickable(onClick = onSignIn) else Modifier)
                        .padding(16.dp),
                    style = MaterialTheme.typography.titleSmall,
                    color = if (onSignIn != null) MaterialTheme.colorScheme.primary else Color.Unspecified,
                )
            }
            val error = state.error
            when {
                error != null -> ErrorBanner(error, onRetry = viewModel::refresh, modifier = Modifier.padding(16.dp))
                state.loading && state.rows.isEmpty() ->
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                state.rows.isEmpty() ->
                    Text(stringResource(R.string.board_empty), Modifier.padding(16.dp))
                else -> BoardList(state, viewModel, Modifier.weight(1f))
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun BoardList(state: BoardUiState, viewModel: BoardViewModel, modifier: Modifier = Modifier) {
    val split = remember(state.rows) { splitPodium(state.rows) }
    val listState = rememberLazyListState()
    val pinned by remember(state.rows, state.signedIn) {
        derivedStateOf {
            if (state.signedIn) pinnedOwnRow(state.rows, listState.layoutInfo.visibleItemsInfo.map { it.key }) else null
        }
    }
    var barHeightPx by remember { mutableIntStateOf(0) }
    val bottomPadding = if (pinned != null) with(LocalDensity.current) { barHeightPx.toDp() } else 0.dp
    Box(modifier.fillMaxWidth()) {
        LazyColumn(Modifier.fillMaxSize(), state = listState, contentPadding = PaddingValues(bottom = bottomPadding)) {
            item(key = PODIUM_KEY) {
                Podium(
                    split.podium,
                    canModerate = state::canModerate,
                    onReport = viewModel::report,
                    onBlock = viewModel::block,
                )
            }
            split.rest.forEachIndexed { i, row ->
                // The server appends the own row after a gap when it is outside the top N.
                if (gapBefore(state.rows, i + 3)) {
                    item(key = gapKey(row)) {
                        Text(
                            stringResource(R.string.board_gap),
                            Modifier.fillMaxWidth().padding(vertical = 4.dp).clearAndSetSemantics {},
                            textAlign = TextAlign.Center,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                item(key = row.userId) {
                    BoardRowItem(
                        row,
                        showMenu = state.canModerate(row),
                        onReport = { what -> viewModel.report(row, what) },
                        onBlock = { viewModel.block(row) },
                    )
                }
            }
        }
        pinned?.let { row ->
            Surface(Modifier.align(Alignment.BottomCenter).fillMaxWidth().onSizeChanged { barHeightPx = it.height }, tonalElevation = 6.dp, shadowElevation = 6.dp) {
                BoardRowItem(row, showMenu = false, onReport = {}, onBlock = {})
            }
        }
    }
}

/** Avatar size for each podium column, left to right in visual order. */
private val PODIUM_SIZES = listOf(88.dp, 76.dp, 64.dp)

@Composable
private fun Podium(
    podium: List<BoardRow>,
    canModerate: (BoardRow) -> Boolean,
    onReport: (BoardRow, ReportWhat) -> Unit,
    onBlock: (BoardRow) -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 16.dp),
        verticalAlignment = Alignment.Bottom,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        for ((index, row) in podiumVisualOrder(podium).withIndex()) {
            val place = stringResource(placeText(row.rank))
            val background = if (row.isMe) MaterialTheme.colorScheme.primaryContainer else Color.Transparent
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(background).padding(vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                RingedAvatar(
                    row,
                    size = PODIUM_SIZES[index],
                    ring = positionRing(row),
                    description = if (row.isMe) stringResource(R.string.podium_place_you, place) else place,
                )
                Text(
                    row.username,
                    Modifier.padding(top = 8.dp),
                    fontWeight = if (row.isMe) FontWeight.Bold else FontWeight.Normal,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(stringResource(R.string.points, row.score), style = MaterialTheme.typography.titleMedium)
                if (row.streak > 0) {
                    Text(stringResource(R.string.board_streak, row.streak), style = MaterialTheme.typography.bodySmall)
                }
                if (canModerate(row)) {
                    RowMenu(row, onReport = { onReport(row, it) }, onBlock = { onBlock(row) })
                } else {
                    Spacer(Modifier.height(48.dp))
                }
            }
        }
    }
}

private fun placeText(rank: Int): Int = when (rank) {
    1 -> R.string.podium_place_1
    2 -> R.string.podium_place_2
    else -> R.string.podium_place_3
}

/** Keyed on rank, not position, so tied players share a colour. Gold, silver and bronze for the podium; the own row and everyone else get a calmer ring. */
@Composable
private fun positionRing(row: BoardRow): Color {
    val dark = isSystemInDarkTheme()
    return when {
        row.rank == 1 -> if (dark) GoldRingDark else GoldRing
        row.rank == 2 -> if (dark) SilverRingDark else SilverRing
        row.rank == 3 -> if (dark) BronzeRingDark else BronzeRing
        row.isMe -> MaterialTheme.colorScheme.primary
        else -> MaterialTheme.colorScheme.outlineVariant
    }
}

@Composable
private fun RingedAvatar(row: BoardRow, size: Dp, ring: Color, description: String? = null) {
    AvatarImage(
        builtin = row.avatarBuiltin,
        photoUrl = row.photoUrl?.let { photoUrl(BuildConfig.SUPABASE_URL, it) },
        size = size,
        modifier = Modifier.border(3.dp, ring, CircleShape).padding(3.dp),
        contentDescription = description,
    )
}

@Composable
private fun BoardRowItem(row: BoardRow, showMenu: Boolean, onReport: (ReportWhat) -> Unit, onBlock: () -> Unit) {
    val background = if (row.isMe) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
    Row(
        Modifier.fillMaxWidth().background(background).padding(horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            Modifier.weight(1f).padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                stringResource(R.string.board_rank, row.rank),
                Modifier.width(36.dp).padding(start = 12.dp),
                style = MaterialTheme.typography.titleMedium,
            )
            RingedAvatar(row, size = 40.dp, ring = positionRing(row))
            Column(Modifier.weight(1f)) {
                Text(row.username, fontWeight = if (row.isMe) FontWeight.Bold else FontWeight.Normal)
                if (row.streak > 0) {
                    Text(stringResource(R.string.board_streak, row.streak), style = MaterialTheme.typography.bodySmall)
                }
            }
            Text(stringResource(R.string.points, row.score), style = MaterialTheme.typography.titleMedium)
        }
        if (showMenu) RowMenu(row, onReport, onBlock) else Box(Modifier.width(48.dp))
    }
}

@Composable
private fun RowMenu(row: BoardRow, onReport: (ReportWhat) -> Unit, onBlock: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    val description = stringResource(R.string.board_row_menu, row.username)
    Box {
        IconButton(onClick = { open = true }) {
            Icon(Icons.Default.MoreVert, contentDescription = description)
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (row.photoUrl != null) {
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.board_report_photo)) },
                    onClick = { open = false; onReport(ReportWhat.PHOTO) },
                )
            }
            DropdownMenuItem(
                text = { Text(stringResource(R.string.board_report_username)) },
                onClick = { open = false; onReport(ReportWhat.USERNAME) },
            )
            DropdownMenuItem(text = { Text(stringResource(R.string.board_block)) }, onClick = { open = false; onBlock() })
        }
    }
}
