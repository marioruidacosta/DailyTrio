package com.mcosta.dailytrio.today

import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.account.CodeMode
import com.mcosta.dailytrio.core.account.SessionState
import com.mcosta.dailytrio.core.model.ActionResult
import com.mcosta.dailytrio.core.model.AttemptView
import com.mcosta.dailytrio.core.model.BlockedPlayer
import com.mcosta.dailytrio.core.model.BoardRow
import com.mcosta.dailytrio.core.model.BridgePublic
import com.mcosta.dailytrio.core.model.DayView
import com.mcosta.dailytrio.core.model.FirstLinePublic
import com.mcosta.dailytrio.core.model.GlyphPublic
import com.mcosta.dailytrio.core.model.Kind
import com.mcosta.dailytrio.core.model.MyStats
import com.mcosta.dailytrio.core.model.Profile
import com.mcosta.dailytrio.core.model.PuzzleView
import com.mcosta.dailytrio.core.model.ReportWhat
import com.mcosta.dailytrio.core.model.SecretRulePublic
import com.mcosta.dailytrio.core.model.ShelfPublic
import com.mcosta.dailytrio.core.model.Status
import com.mcosta.dailytrio.core.play.PlayApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

fun attempt(status: Status = Status.PLAYING, score: Int = 0) =
    AttemptView(status = status, practice = false, score = score, hintUsed = false)

/** The three puzzles of a day from before the book games (practice days), with the given scores. */
fun trio(vararg scores: Int): List<PuzzleView> = listOf(
    PuzzleView.SecretRule(3, SecretRulePublic("word", emptyList(), emptyList()), attempt(score = scores.getOrElse(0) { 0 })),
    PuzzleView.Glyph(6, GlyphPublic(emptyList(), emptyList(), emptyList()), attempt(score = scores.getOrElse(1) { 0 })),
    PuzzleView.Bridge(2, BridgePublic("cat", "moon", 4), attempt(score = scores.getOrElse(2) { 0 })),
)

/** The five puzzles of a day, in the backend's order, with the given scores. */
fun five(vararg scores: Int): List<PuzzleView> = trio(*scores) + listOf(
    PuzzleView.FirstLine(2, FirstLinePublic("It was the best of times", emptyList()), attempt(score = scores.getOrElse(3) { 0 })),
    PuzzleView.ShelfOrder(3, ShelfPublic(emptyList()), attempt(score = scores.getOrElse(4) { 0 })),
)

class FakePlay(
    private val events: MutableList<String> = mutableListOf(),
    var day: () -> DayView = { DayView("2026-12-14", five()) },
    var failure: Throwable? = null,
) : PlayApi {
    var todayCalls = 0
        private set

    override suspend fun today(): DayView {
        events += "today"
        todayCalls++
        failure?.let { throw it }
        return day()
    }

    override suspend fun day(date: String): DayView = DayView(date, trio())
    override suspend fun ruleTest(date: String, item: String): ActionResult = error("unused")
    override suspend fun ruleClassify(date: String, answers: List<Boolean>): ActionResult = error("unused")
    override suspend fun glyphSubmit(date: String, tokens: List<String>): ActionResult = error("unused")
    override suspend fun bridgeLink(date: String, from: String, to: String): ActionResult = error("unused")
    override suspend fun bridgeSubmit(date: String, chain: List<String>): ActionResult = error("unused")
    override suspend fun hint(date: String, kind: Kind): ActionResult = error("unused")
    override suspend fun firstLineGuess(date: String, book: String): ActionResult = error("unused")
    override suspend fun shelfSubmit(date: String, order: List<String>): ActionResult = error("unused")
    override suspend fun giveUp(date: String, kind: Kind): ActionResult = error("unused")
}

class FakeAccount(
    private val events: MutableList<String> = mutableListOf(),
    var stats: MyStats? = null,
    var statsFailure: Throwable? = null,
) : AccountApi {
    override val session: StateFlow<SessionState> = MutableStateFlow(SessionState(null, true, null))

    override suspend fun ensureSession() { events += "ensureSession" }
    override suspend fun accessToken(forceRefresh: Boolean): String = "token"
    override suspend fun sendCode(email: String): CodeMode = error("unused")
    override suspend fun verifyCode(email: String, code: String, mode: CodeMode) = error("unused")
    override suspend fun signOut() = error("unused")
    override suspend fun myProfile(): Profile? = error("unused")
    override suspend fun claimUsername(name: String): Profile = error("unused")
    override suspend fun setAvatarBuiltin(id: Int): Profile = error("unused")
    override suspend fun uploadPhoto(jpeg: ByteArray): Profile = error("unused")
    override suspend fun boardToday(limit: Int): List<BoardRow> = error("unused")
    override suspend fun boardAllTime(limit: Int): List<BoardRow> = error("unused")
    override suspend fun myStats(): MyStats? {
        statsFailure?.let { throw it }
        return stats
    }
    override suspend fun report(target: String, what: ReportWhat) = error("unused")
    override suspend fun block(target: String) = error("unused")
    override suspend fun unblock(target: String) = error("unused")
    override suspend fun myBlocks(): List<BlockedPlayer> = error("unused")
    override suspend fun deleteAccount(): Boolean = error("unused")
}
