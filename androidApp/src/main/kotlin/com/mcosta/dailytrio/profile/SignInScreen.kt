package com.mcosta.dailytrio.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.mcosta.dailytrio.R
import com.mcosta.dailytrio.about.Links
import com.mcosta.dailytrio.core.account.AccountError

/** Step 1: email and terms. Step 2 (after a code was sent): the code from the email (6 to 10 digits). */
@Composable
fun SignInScreen(
    state: ProfileUiState,
    viewModel: ProfileViewModel,
    modifier: Modifier = Modifier,
) {
    val uri = LocalUriHandler.current
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.sign_in_title), style = MaterialTheme.typography.headlineMedium)
        Text(stringResource(R.string.sign_in_intro), color = MaterialTheme.colorScheme.onSurfaceVariant)
        OutlinedTextField(
            value = state.email,
            onValueChange = viewModel::setEmail,
            label = { Text(stringResource(R.string.sign_in_email)) },
            singleLine = true,
            enabled = state.codeMode == null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier.fillMaxWidth(),
        )
        if (state.codeMode == null) {
            Row(
                Modifier.fillMaxWidth().toggleable(
                    value = state.termsAccepted,
                    role = Role.Checkbox,
                    onValueChange = viewModel::setTermsAccepted,
                ),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Checkbox(checked = state.termsAccepted, onCheckedChange = null)
                Text(stringResource(R.string.sign_in_accept), Modifier.padding(start = 8.dp))
            }
            TextButton(onClick = { uri.openUri(Links.TERMS) }) { Text(stringResource(R.string.sign_in_terms)) }
            ErrorText(state.error)
            Button(onClick = viewModel::sendCode, enabled = state.canSendCode, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.sign_in_send_code))
            }
        } else {
            Text(stringResource(R.string.sign_in_code_sent, state.email.trim()))
            OutlinedTextField(
                value = state.code,
                onValueChange = viewModel::setCode,
                label = { Text(stringResource(R.string.sign_in_code)) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                modifier = Modifier.fillMaxWidth(),
            )
            ErrorText(state.error)
            Button(onClick = viewModel::verifyCode, enabled = state.canVerify, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.sign_in_verify))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TextButton(onClick = viewModel::sendCode, enabled = state.canSendCode) {
                    Text(stringResource(R.string.sign_in_resend))
                }
                TextButton(onClick = viewModel::changeEmail, enabled = !state.busy) {
                    Text(stringResource(R.string.sign_in_change_email))
                }
            }
        }
    }
}

@Composable
internal fun ErrorText(error: AccountError?, modifier: Modifier = Modifier) {
    if (error != null) {
        Text(stringResource(error.messageRes()), modifier, color = MaterialTheme.colorScheme.error)
    }
}

internal fun AccountError.messageRes(): Int = when (this) {
    AccountError.BAD_CODE -> R.string.account_error_bad_code
    AccountError.USERNAME_TAKEN -> R.string.account_error_username_taken
    AccountError.USERNAME_BLOCKED -> R.string.account_error_username_blocked
    AccountError.INVALID_USERNAME -> R.string.account_error_username_invalid
    AccountError.EMAIL_TAKEN -> R.string.account_error_email_taken
    AccountError.NETWORK -> R.string.error_network
    AccountError.NOT_SIGNED_IN -> R.string.error_unauthorized
    AccountError.INVALID_AVATAR, AccountError.NO_PHOTO, AccountError.NO_PROFILE,
    AccountError.BAD_REQUEST, AccountError.UNKNOWN -> R.string.error_generic
}
