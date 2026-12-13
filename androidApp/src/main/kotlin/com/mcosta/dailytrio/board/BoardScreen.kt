package com.mcosta.dailytrio.board

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.BuildConfig
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.avatar.photoUrl
import com.mcosta.dailytrio.core.model.BoardRow
import com.mcosta.dailytrio.core.model.ReportWhat
import com.mcosta.dailytrio.ui.common.AvatarImage
import com.mcosta.dailytrio.ui.common.ErrorBanner

@Composable
fun BoardScreen(viewModel: BoardViewModel, modifier: Modifier = Modifier, onSignIn: (() -> Unit)? = null) {
    val state by viewModel.state.collectAsStateWithLifecycle()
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
                else -> LazyColumn(Modifier.fillMaxSize()) {
                    items(state.rows, key = { it.userId }) { row ->
                        BoardRowItem(
                            row,
                            showMenu = state.canModerate(row),
                            onReport = { what -> viewModel.report(row, what) },
                            onBlock = { viewModel.block(row) },
                        )
                    }
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter))
    }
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
            AvatarImage(
                builtin = row.avatarBuiltin,
                photoUrl = row.photoUrl?.let { photoUrl(BuildConfig.SUPABASE_URL, it) },
                size = 40.dp,
            )
            Column(Modifier.weight(1f)) {
                Text(row.username, fontWeight = if (row.isMe) FontWeight.Bold else FontWeight.Normal)
                Text(stringResource(R.string.streak_days, row.streak), style = MaterialTheme.typography.bodySmall)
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
