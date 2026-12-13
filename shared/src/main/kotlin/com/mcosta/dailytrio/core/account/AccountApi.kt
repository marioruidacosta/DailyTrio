package com.mcosta.dailytrio.core.account

import com.mcosta.dailytrio.core.model.BlockedPlayer
import com.mcosta.dailytrio.core.model.BoardRow
import com.mcosta.dailytrio.core.model.MyStats
import com.mcosta.dailytrio.core.model.Profile
import com.mcosta.dailytrio.core.model.ReportWhat
import kotlinx.coroutines.flow.StateFlow

data class SessionState(val userId: String?, val isAnonymous: Boolean, val email: String?)

enum class CodeMode { LINK, SIGN_IN }

/** Failures are [AccountException]; the delete-account call throws [com.mcosta.dailytrio.core.play.GameError]. */
interface AccountApi {
    val session: StateFlow<SessionState>
    /** Anonymous sign-in when there is no session. */
    suspend fun ensureSession()
    suspend fun accessToken(forceRefresh: Boolean = false): String
    /** [CodeMode.LINK]: an anonymous user gets the email on the same account; otherwise [CodeMode.SIGN_IN]. */
    suspend fun sendCode(email: String): CodeMode
    suspend fun verifyCode(email: String, code: String, mode: CodeMode)
    /** Then a fresh anonymous session. */
    suspend fun signOut()
    /** Null: signed in but no username yet. */
    suspend fun myProfile(): Profile?
    suspend fun claimUsername(name: String): Profile
    /** Also removes the Storage photo file. */
    suspend fun setAvatarBuiltin(id: Int): Profile
    suspend fun uploadPhoto(jpeg: ByteArray): Profile
    suspend fun boardToday(limit: Int = 50): List<BoardRow>
    suspend fun boardAllTime(limit: Int = 50): List<BoardRow>
    /** Null for anonymous players. */
    suspend fun myStats(): MyStats?
    suspend fun report(target: String, what: ReportWhat)
    suspend fun block(target: String)
    suspend fun unblock(target: String)
    suspend fun myBlocks(): List<BlockedPlayer>
    /** Returns `photoRemoved`. */
    suspend fun deleteAccount(): Boolean
}
