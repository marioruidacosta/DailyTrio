package com.mcosta.dailytrio.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.mcosta.dailytrio.BuildConfig
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.avatar.avatarPublicPath
import com.mcosta.dailytrio.core.avatar.photoUrl
import com.mcosta.dailytrio.core.model.MyStats
import com.mcosta.dailytrio.ui.common.AvatarImage

/** Signed out: sign-in. Signed in without a username: the username step. Otherwise the profile. */
@Composable
fun ProfileScreen(
    viewModel: ProfileViewModel,
    onChangeAvatar: () -> Unit,
    onBlocked: () -> Unit,
    onAbout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { viewModel.reload() }
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        when {
            !state.signedIn -> SignInScreen(state, viewModel)
            state.needsUsername -> UsernameScreen(state, viewModel)
            state.renaming -> UsernameScreen(state, viewModel, onCancel = viewModel::cancelRename)
            !state.profileLoaded -> {
                ErrorText(state.error)
                if (state.error != null) {
                    Button(onClick = viewModel::refresh) { Text(stringResource(R.string.retry)) }
                } else {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                }
            }
            else -> ProfileContent(state, viewModel, onChangeAvatar, onBlocked)
        }
        TextButton(onClick = onAbout) { Text(stringResource(R.string.profile_about)) }
    }
}

@Composable
private fun ProfileContent(
    state: ProfileUiState,
    viewModel: ProfileViewModel,
    onChangeAvatar: () -> Unit,
    onBlocked: () -> Unit,
) {
    val profile = state.profile ?: return
    var confirmDelete by rememberSaveable { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        AvatarImage(
            builtin = profile.avatarBuiltin,
            photoUrl = profile.photoPath?.let { photoUrl(BuildConfig.SUPABASE_URL, avatarPublicPath(it, profile.photoSetAt)) },
            size = 72.dp,
            contentDescription = stringResource(R.string.avatar_description, profile.username),
        )
        Column(Modifier.weight(1f)) {
            Text(profile.username, style = MaterialTheme.typography.headlineMedium)
            state.session.email?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
        IconButton(onClick = viewModel::startRename, enabled = !state.busy) {
            Icon(Icons.Default.Edit, contentDescription = stringResource(R.string.username_edit))
        }
    }
    state.stats?.let { StatsBlock(it) }
    ErrorText(state.error)
    OutlinedButton(onClick = onChangeAvatar, modifier = Modifier.fillMaxWidth()) {
        Text(stringResource(R.string.profile_change_avatar))
    }
    OutlinedButton(onClick = onBlocked, modifier = Modifier.fillMaxWidth()) {
        Text(stringResource(R.string.profile_blocked))
    }
    OutlinedButton(onClick = viewModel::signOut, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) {
        Text(stringResource(R.string.profile_sign_out))
    }
    TextButton(onClick = { confirmDelete = true }, enabled = !state.busy) {
        Text(stringResource(R.string.profile_delete), color = MaterialTheme.colorScheme.error)
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.delete_title)) },
            text = { Text(stringResource(R.string.delete_message)) },
            confirmButton = {
                TextButton(onClick = { confirmDelete = false; viewModel.deleteAccount() }) {
                    Text(stringResource(R.string.delete_confirm), color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

@Composable
private fun StatsBlock(stats: MyStats) {
    val dash = stringResource(R.string.stats_none)
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(stringResource(R.string.stats_title), style = MaterialTheme.typography.titleMedium)
        Text(stringResource(R.string.stats_today, stats.todayScore?.toString() ?: dash))
        Text(stringResource(R.string.stats_total, stats.total))
        Text(stringResource(R.string.stats_streak, stats.currentStreak, stats.bestStreak))
        Text(stringResource(R.string.stats_rank_today, stats.todayRank?.toString() ?: dash))
        Text(stringResource(R.string.stats_rank_all_time, stats.allTimeRank?.toString() ?: dash))
    }
}
