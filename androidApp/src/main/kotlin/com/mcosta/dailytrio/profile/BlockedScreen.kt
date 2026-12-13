package com.mcosta.dailytrio.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.ui.common.BackHeader

@Composable
fun BlockedScreen(
    state: ProfileUiState,
    viewModel: ProfileViewModel,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    LaunchedEffect(Unit) { viewModel.loadBlocked() }
    Column(modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        BackHeader(stringResource(R.string.blocked_title), onBack)
        ErrorText(state.error)
        when {
            state.blockedError != null -> {
                ErrorText(state.blockedError)
                Button(onClick = viewModel::loadBlocked) { Text(stringResource(R.string.retry)) }
            }
            !state.blockedLoaded -> Text(stringResource(R.string.blocked_loading))
            state.blocked.isEmpty() -> Text(stringResource(R.string.blocked_empty))
        }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(state.blocked, key = { it.userId }) { player ->
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(player.username, Modifier.weight(1f))
                    OutlinedButton(onClick = { viewModel.unblock(player.userId) }, enabled = !state.busy) {
                        Text(stringResource(R.string.blocked_unblock))
                    }
                }
            }
        }
    }
}
