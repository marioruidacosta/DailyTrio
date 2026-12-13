package com.mcosta.dailytrio.photo

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.SingletonImageLoader
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.profile.messageRes
import com.mcosta.dailytrio.ui.common.AvatarImage
import com.mcosta.dailytrio.ui.common.BackHeader

/** Pick a photo, see it in a circle, check it on the phone, upload it. */
@Composable
fun PhotoScreen(
    viewModel: PhotoViewModel,
    currentBuiltin: Int,
    onBack: () -> Unit,
    onUploaded: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        viewModel.choose(uri?.toString())
    }
    val pick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        BackHeader(stringResource(R.string.photo_title), onBack)
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            AvatarImage(
                builtin = currentBuiltin,
                photoUrl = state.uri,
                size = 200.dp,
                contentDescription = stringResource(R.string.photo_preview),
            )
        }
        Text(stringResource(R.string.photo_privacy_note), color = MaterialTheme.colorScheme.onSurfaceVariant)
        state.problem?.let { Text(stringResource(it.messageRes()), color = MaterialTheme.colorScheme.error) }
        OutlinedButton(onClick = pick, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(if (state.uri == null) R.string.photo_choose else R.string.photo_choose_another))
        }
        Button(
            onClick = {
                viewModel.use {
                    // The photo keeps the same address, so a cached older picture would otherwise stay on screen.
                    SingletonImageLoader.get(context).apply { memoryCache?.clear(); diskCache?.clear() }
                    onUploaded()
                }
            },
            enabled = state.uri != null && !state.busy,
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (state.busy) CircularProgressIndicator(Modifier.padding(end = 8.dp).size(18.dp), strokeWidth = 2.dp)
            Text(stringResource(R.string.photo_use))
        }
    }
}

private fun PhotoProblem.messageRes(): Int = when (this) {
    PhotoProblem.Refused -> R.string.photo_refused
    PhotoProblem.CheckFailed -> R.string.photo_check_failed
    PhotoProblem.Unreadable -> R.string.photo_unreadable
    is PhotoProblem.Upload -> error.messageRes()
}
