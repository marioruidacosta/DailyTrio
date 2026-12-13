package com.mcosta.dailytrio.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.TextButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R

/** Shown after sign-in while the player has no username. The typed name stays after a server refusal. */
@Composable
fun UsernameScreen(
    state: ProfileUiState,
    viewModel: ProfileViewModel,
    modifier: Modifier = Modifier,
    onCancel: (() -> Unit)? = null,
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.username_title), style = MaterialTheme.typography.headlineMedium)
        Text(stringResource(R.string.username_rules), color = MaterialTheme.colorScheme.onSurfaceVariant)
        OutlinedTextField(
            value = state.username,
            onValueChange = viewModel::setUsername,
            label = { Text(stringResource(R.string.username_label)) },
            singleLine = true,
            isError = state.username.isNotEmpty() && !state.usernameValid,
            modifier = Modifier.fillMaxWidth(),
        )
        ErrorText(state.error)
        Button(onClick = viewModel::claimUsername, enabled = state.canClaim, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.username_save))
        }
        if (onCancel != null) {
            TextButton(onClick = onCancel, enabled = !state.busy) { Text(stringResource(R.string.cancel)) }
        }
    }
}
