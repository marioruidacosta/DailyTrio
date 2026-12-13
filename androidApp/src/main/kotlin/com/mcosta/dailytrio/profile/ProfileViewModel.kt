package com.mcosta.dailytrio.profile

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.account.AccountError
import com.mcosta.dailytrio.core.account.AccountException
import com.mcosta.dailytrio.core.account.CodeMode
import com.mcosta.dailytrio.core.account.SessionState
import com.mcosta.dailytrio.core.model.BlockedPlayer
import com.mcosta.dailytrio.core.model.MyStats
import com.mcosta.dailytrio.core.model.Profile
import com.mcosta.dailytrio.core.play.GameError
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

private val USERNAME = Regex("^[A-Za-z0-9_]{3,20}$")
private val EMAIL = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
/** Supabase lets a project set its email code length anywhere from 6 to 10 digits (ours sends 8). */
private val CODE_LENGTHS = 6..10

data class ProfileUiState(
    val session: SessionState = SessionState(null, true, null),
    val profile: Profile? = null,
    /** True once `myProfile` answered for the current signed-in player; null profile then means "no username yet". */
    val profileLoaded: Boolean = false,
    val stats: MyStats? = null,
    val email: String = "",
    val code: String = "",
    val codeMode: CodeMode? = null,
    val termsAccepted: Boolean = false,
    val username: String = "",
    val blocked: List<BlockedPlayer> = emptyList(),
    /** Null until the first block list answers; [blockedError] set when that call failed. */
    val blockedLoaded: Boolean = false,
    val blockedError: AccountError? = null,
    val renaming: Boolean = false,
    val busy: Boolean = false,
    val error: AccountError? = null,
) {
    val signedIn: Boolean get() = session.userId != null && !session.isAnonymous
    val needsUsername: Boolean get() = signedIn && profileLoaded && profile == null
    val emailValid: Boolean get() = EMAIL.matches(email.trim())
    val canSendCode: Boolean get() = !busy && emailValid && termsAccepted
    val canVerify: Boolean get() = !busy && codeMode != null && code.length in CODE_LENGTHS
    val usernameValid: Boolean get() = USERNAME.matches(username)
    val canClaim: Boolean get() = !busy && usernameValid
}

/** Shared by the profile screens; only the unsent drafts (email, code, username) go to [savedState]. */
class ProfileViewModel(
    private val account: AccountApi,
    private val savedState: SavedStateHandle,
) : ViewModel() {
    private val _state = MutableStateFlow(
        ProfileUiState(
            email = savedState.get<String>(EMAIL_KEY).orEmpty(),
            code = savedState.get<String>(CODE_KEY).orEmpty(),
            username = savedState.get<String>(USERNAME_KEY).orEmpty(),
            termsAccepted = savedState.get<Boolean>(TERMS_KEY) ?: false,
            codeMode = savedState.get<String>(MODE_KEY)?.let { runCatching { CodeMode.valueOf(it) }.getOrNull() },
        ),
    )
    val state: StateFlow<ProfileUiState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            var last: Pair<String?, Boolean>? = null
            account.session.collect { session ->
                val key = session.userId to (session.userId != null && !session.isAnonymous)
                _state.update { it.copy(session = session) }
                if (key != last) {
                    val wasSignedIn = last?.second == true
                    last = key
                    if (key.second) safeLoadProfile() else if (wasSignedIn) reset()
                }
            }
        }
    }

    fun setEmail(value: String) {
        savedState[EMAIL_KEY] = value
        _state.update { it.copy(email = value, error = null) }
    }

    fun setTermsAccepted(value: Boolean) {
        savedState[TERMS_KEY] = value
        _state.update { it.copy(termsAccepted = value) }
    }

    fun setCode(value: String) {
        val digits = value.filter { it.isDigit() }.take(CODE_LENGTHS.last)
        savedState[CODE_KEY] = digits
        _state.update { it.copy(code = digits, error = null) }
    }

    fun setUsername(value: String) {
        savedState[USERNAME_KEY] = value
        _state.update { it.copy(username = value, error = null) }
    }

    fun clearError() = _state.update { it.copy(error = null) }

    /** Also the "resend" action: asks for a new code for the same email. */
    fun sendCode() {
        val s = _state.value
        if (!s.canSendCode) return
        run {
            val mode = account.sendCode(s.email.trim())
            savedState[MODE_KEY] = mode.name
            _state.update { it.copy(codeMode = mode, code = "") }
            savedState[CODE_KEY] = ""
        }
    }

    fun verifyCode() {
        val s = _state.value
        val mode = s.codeMode
        if (!s.canVerify || mode == null) return
        run {
            account.verifyCode(s.email.trim(), s.code, mode)
            savedState[MODE_KEY] = null
            savedState[CODE_KEY] = ""
            _state.update { it.copy(codeMode = null, code = "") }
        }
    }

    /** Back to the email step, keeping the email. */
    fun changeEmail() {
        savedState[MODE_KEY] = null
        savedState[CODE_KEY] = ""
        _state.update { it.copy(codeMode = null, code = "", error = null) }
    }

    fun claimUsername() {
        val s = _state.value
        if (s.busy) return
        if (!s.usernameValid) {
            _state.update { it.copy(error = AccountError.INVALID_USERNAME) }
            return
        }
        run {
            val profile = account.claimUsername(s.username)
            _state.update { it.copy(profile = profile, profileLoaded = true, renaming = false) }
            loadStats()
        }
    }

    /** The current avatar stays until the server confirms; [onDone] runs only on success. */
    fun chooseAvatar(id: Int, onDone: () -> Unit = {}) {
        if (_state.value.busy) return
        run {
            val profile = account.setAvatarBuiltin(id)
            _state.update { it.copy(profile = profile) }
            onDone()
        }
    }

    fun refresh() {
        if (_state.value.busy || !_state.value.signedIn) return
        run { loadProfile() }
    }

    /** Not behind the busy guard, so it is never skipped; also the retry after a failed load. */
    fun loadBlocked() {
        _state.update { it.copy(blockedError = null) }
        viewModelScope.launch {
            try {
                val list = account.myBlocks()
                _state.update { it.copy(blocked = list, blockedLoaded = true) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                _state.update { it.copy(blockedError = e.toAccountError()) }
            }
        }
    }

    /** Opens the username form on the signed-in profile, prefilled with the current name. */
    fun startRename() {
        val name = _state.value.profile?.username ?: return
        savedState[USERNAME_KEY] = name
        _state.update { it.copy(renaming = true, username = name, error = null) }
    }

    fun cancelRename() = _state.update { it.copy(renaming = false, error = null) }

    /** Re-reads profile and stats when the profile screen comes back (e.g. after playing). Silent when it fails. */
    fun reload() {
        if (!_state.value.signedIn) return
        viewModelScope.launch {
            try {
                loadProfile()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                if (!_state.value.profileLoaded) _state.update { it.copy(error = e.toAccountError()) }
            }
        }
    }

    fun unblock(userId: String) {
        if (_state.value.busy) return
        run {
            account.unblock(userId)
            _state.update { s -> s.copy(blocked = s.blocked.filterNot { it.userId == userId }) }
        }
    }

    fun signOut() {
        if (_state.value.busy) return
        run {
            account.signOut()
            reset()
        }
    }

    fun deleteAccount() {
        if (_state.value.busy) return
        run {
            account.deleteAccount()
            reset()
        }
    }

    private fun reset() {
        savedState[MODE_KEY] = null
        savedState[CODE_KEY] = ""
        savedState[EMAIL_KEY] = ""
        savedState[USERNAME_KEY] = ""
        _state.update {
            it.copy(
                profile = null, profileLoaded = false, stats = null, blocked = emptyList(), blockedLoaded = false,
                blockedError = null, renaming = false,
                email = "", code = "", codeMode = null, username = "", termsAccepted = false,
            )
        }
    }

    /** Used by the session watcher, which must not be blocked by (or crash on) an action in flight. */
    private suspend fun safeLoadProfile() {
        try {
            loadProfile()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            _state.update { it.copy(error = e.toAccountError()) }
        }
    }

    private suspend fun loadProfile() {
        val profile = account.myProfile()
        _state.update { it.copy(profile = profile, profileLoaded = true) }
        if (profile != null) loadStats()
    }

    /** Stats are decoration: a failure just leaves them out. */
    private suspend fun loadStats() {
        val stats = try {
            account.myStats()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            return // keep the stats already shown rather than flicker
        }
        _state.update { it.copy(stats = stats) }
    }

    /** Busy guard plus error mapping for every action. */
    private fun run(block: suspend () -> Unit) {
        if (_state.value.busy) return
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try {
                block()
                _state.update { it.copy(busy = false) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                _state.update { it.copy(busy = false, error = e.toAccountError()) }
            }
        }
    }

    private companion object {
        const val EMAIL_KEY = "email"
        const val CODE_KEY = "code"
        const val MODE_KEY = "codeMode"
        const val USERNAME_KEY = "username"
        const val TERMS_KEY = "terms"
    }
}

internal fun Throwable.toAccountError(): AccountError = when (this) {
    is AccountException -> error
    GameError.Network -> AccountError.NETWORK
    GameError.Unauthorized -> AccountError.NOT_SIGNED_IN
    else -> AccountError.UNKNOWN
}
