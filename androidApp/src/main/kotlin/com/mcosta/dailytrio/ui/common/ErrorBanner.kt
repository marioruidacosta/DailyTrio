package com.mcosta.dailytrio.ui.common

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.play.GameError

@StringRes
fun GameError.messageRes(): Int = when (this) {
    GameError.Network -> R.string.error_network
    GameError.NotGenerated -> R.string.error_not_generated
    GameError.AuthUnavailable -> R.string.error_auth_unavailable
    GameError.Unauthorized -> R.string.error_unauthorized
    GameError.FutureDay -> R.string.error_future_day
    GameError.Finished -> R.string.error_finished
    GameError.Conflict -> R.string.error_conflict
    GameError.InvalidItem, GameError.BadRequest, GameError.NoPuzzle, is GameError.Unknown -> R.string.error_generic
}

/** A retry message that sits above the content, so what the player typed stays on screen. */
@Composable
fun ErrorBanner(error: GameError, onRetry: () -> Unit, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(stringResource(error.messageRes()), Modifier.politeLive(), color = MaterialTheme.colorScheme.onErrorContainer)
            Button(onClick = onRetry) { Text(stringResource(R.string.retry)) }
        }
    }
}
