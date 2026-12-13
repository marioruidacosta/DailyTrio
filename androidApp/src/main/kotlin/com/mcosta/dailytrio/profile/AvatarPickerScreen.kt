package com.mcosta.dailytrio.profile

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.core.avatar.BUILTIN_AVATARS
import com.mcosta.dailytrio.ui.common.AvatarImage
import com.mcosta.dailytrio.ui.common.BackHeader

/** The 24 built-in avatars, and the way into the photo avatar. */
@Composable
fun AvatarPickerScreen(
    state: ProfileUiState,
    viewModel: ProfileViewModel,
    onUsePhoto: () -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    LaunchedEffect(Unit) { viewModel.clearError() }
    LaunchedEffect(state.avatarSaved) {
        if (state.avatarSaved) {
            viewModel.avatarHandled()
            onBack()
        }
    }
    val current = state.profile?.avatarBuiltin
    Column(modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        BackHeader(stringResource(R.string.avatar_picker_title), onBack)
        ErrorText(state.error)
        OutlinedButton(onClick = onUsePhoto, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.avatar_use_photo))
        }
        LazyVerticalGrid(
            columns = GridCells.Adaptive(72.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(BUILTIN_AVATARS, key = { it.id }) { spec ->
                val selected = spec.id == current
                AvatarImage(
                    builtin = spec.id,
                    photoUrl = null,
                    size = 72.dp,
                    contentDescription = stringResource(R.string.avatar_option, spec.id),
                    modifier = Modifier
                        .border(
                            BorderStroke(if (selected) 3.dp else 0.dp, MaterialTheme.colorScheme.primary),
                            CircleShape,
                        )
                        .semantics { this.selected = selected }
                        .clickable(enabled = !state.busy, role = Role.RadioButton) {
                            viewModel.chooseAvatar(spec.id)
                        },
                )
            }
        }
    }
}
