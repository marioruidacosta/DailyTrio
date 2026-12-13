package com.mcosta.dailytrio.profile

import androidx.lifecycle.SavedStateHandle
import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.account.AccountError
import com.mcosta.dailytrio.core.account.AccountException
import com.mcosta.dailytrio.core.account.CodeMode
import com.mcosta.dailytrio.core.account.SessionState
import com.mcosta.dailytrio.core.model.BlockedPlayer
import com.mcosta.dailytrio.core.model.MyStats
import com.mcosta.dailytrio.core.model.Profile
import com.mcosta.dailytrio.core.play.GameError
import com.mcosta.dailytrio.today.FakeAccount
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private val anonymous = SessionState("anon", true, null)
private val stats = MyStats(40, 500, 3, 9, 2, 14)

private fun profile(name: String = "mario", avatar: Int = 1) = Profile("anon", name, avatar, null, false, false)

private class ProfileAccount(initial: SessionState = anonymous) : AccountApi by FakeAccount() {
    val sessionFlow = MutableStateFlow(initial)
    override val session: StateFlow<SessionState> get() = sessionFlow

    var mode = CodeMode.LINK
    var profile: Profile? = null
    var verifyFailure: Throwable? = null
    var claimFailure: Throwable? = null
    var avatarFailure: Throwable? = null
    var deleteFailure: Throwable? = null
    var blocks = listOf(BlockedPlayer("b1", "bob"), BlockedPlayer("b2", "bea"))
    var blocksFailure: Throwable? = null
    var currentStats = stats
    var statsFailure: Throwable? = null
    var verifyGate: CompletableDeferred<Unit>? = null
    val sent = mutableListOf<String>()
    val verified = mutableListOf<String>()
    var verifyCalls = 0
    var signOutCalls = 0
    var claimCalls = 0
    val avatars = mutableListOf<Int>()

    override suspend fun sendCode(email: String): CodeMode {
        sent += email
        return mode
    }

    override suspend fun verifyCode(email: String, code: String, mode: CodeMode) {
        verifyCalls++
        verified += email
        verifyGate?.await()
        verifyFailure?.let { throw it }
        // LINK keeps the user id (same account gains an email); SIGN_IN switches to the old account.
        val id = if (mode == CodeMode.LINK) sessionFlow.value.userId else "old"
        sessionFlow.value = SessionState(id, false, email)
    }

    override suspend fun myProfile(): Profile? = profile
    override suspend fun myStats(): MyStats? {
        statsFailure?.let { throw it }
        return if (sessionFlow.value.isAnonymous) null else currentStats
    }

    override suspend fun claimUsername(name: String): Profile {
        claimCalls++
        claimFailure?.let { throw it }
        return profile(name).also { profile = it }
    }

    override suspend fun setAvatarBuiltin(id: Int): Profile {
        avatarFailure?.let { throw it }
        avatars += id
        return (profile ?: profile()).copy(avatarBuiltin = id).also { profile = it }
    }

    override suspend fun myBlocks(): List<BlockedPlayer> {
        blocksFailure?.let { throw it }
        return blocks
    }
    override suspend fun unblock(target: String) { blocks = blocks.filterNot { it.userId == target } }

    override suspend fun signOut() {
        signOutCalls++
        sessionFlow.value = SessionState("fresh", true, null)
    }

    override suspend fun deleteAccount(): Boolean {
        deleteFailure?.let { throw it }
        sessionFlow.value = SessionState("fresh", true, null)
        return true
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class ProfileViewModelTest {
    private val dispatcher = StandardTestDispatcher()

    @Before fun setUp() = Dispatchers.setMain(dispatcher)
    @After fun tearDown() = Dispatchers.resetMain()

    private fun TestScope0.vm(account: ProfileAccount, saved: SavedStateHandle = SavedStateHandle()) =
        ProfileViewModel(account, saved).also { dispatcher.scheduler.runCurrent() }

    @Test
    fun `send code needs a valid email and accepted terms`() = runTest(dispatcher) {
        val account = ProfileAccount()
        val vm = vm(account)
        vm.setEmail("not-an-email")
        vm.setTermsAccepted(true)
        assertFalse(vm.state.value.canSendCode)
        vm.sendCode(); runCurrent()
        assertTrue(account.sent.isEmpty())

        vm.setEmail("me@example.com")
        vm.setTermsAccepted(false)
        assertFalse(vm.state.value.canSendCode)
        vm.sendCode(); runCurrent()
        assertTrue(account.sent.isEmpty())

        vm.setTermsAccepted(true)
        assertTrue(vm.state.value.canSendCode)
        vm.sendCode(); runCurrent()
        assertEquals(listOf("me@example.com"), account.sent)
        assertEquals(CodeMode.LINK, vm.state.value.codeMode)
    }

    @Test
    fun `keeps today's attempts after linking`() = runTest(dispatcher) {
        val account = ProfileAccount()
        val vm = vm(account)
        vm.setEmail("me@example.com"); vm.setTermsAccepted(true)
        vm.sendCode(); runCurrent()
        vm.setCode("123456")
        vm.verifyCode(); runCurrent()
        // LINK mode: same user id, so the server still holds today's attempts under it.
        assertEquals("anon", vm.state.value.session.userId)
        assertFalse(vm.state.value.session.isAnonymous)
        assertEquals("me@example.com", vm.state.value.session.email)
        assertNull(vm.state.value.codeMode)
    }

    @Test
    fun `wrong code shows bad code and keeps the email`() = runTest(dispatcher) {
        val account = ProfileAccount().apply { verifyFailure = AccountException(AccountError.BAD_CODE) }
        val vm = vm(account)
        vm.setEmail("me@example.com"); vm.setTermsAccepted(true)
        vm.sendCode(); runCurrent()
        vm.setCode("000000")
        vm.verifyCode(); runCurrent()
        val s = vm.state.value
        assertEquals(AccountError.BAD_CODE, s.error)
        assertEquals("me@example.com", s.email)
        assertEquals(CodeMode.LINK, s.codeMode)
        assertFalse(s.busy)
        // Retry works after the error.
        account.verifyFailure = null
        vm.setCode("123456")
        assertNull(vm.state.value.error)
        vm.verifyCode(); runCurrent()
        assertFalse(vm.state.value.session.isAnonymous)
    }

    @Test
    fun `verify needs six to ten digits`() = runTest(dispatcher) {
        val vm = vm(ProfileAccount())
        vm.setCode("12a4-5")
        assertEquals("1245", vm.state.value.code)
        assertFalse(vm.state.value.canVerify)
        vm.setCode("123456")
        assertFalse(vm.state.value.canVerify) // no code was sent yet
    }

    @Test
    fun `accepts the 6 to 10 digit codes supabase can send`() = runTest(dispatcher) {
        val vm = vm(ProfileAccount())
        vm.setEmail("me@example.com"); vm.setTermsAccepted(true)
        vm.sendCode(); runCurrent()
        vm.setCode("12345")
        assertFalse(vm.state.value.canVerify)
        vm.setCode("123456")
        assertTrue(vm.state.value.canVerify)
        vm.setCode("1234 5678") // the live project sends 8 digits
        assertEquals("12345678", vm.state.value.code)
        assertTrue(vm.state.value.canVerify)
        vm.setCode("123456789012")
        assertEquals("1234567890", vm.state.value.code)
        assertTrue(vm.state.value.canVerify)
    }

    @Test
    fun `no profile after sign-in opens the username step`() = runTest(dispatcher) {
        val account = ProfileAccount().apply { profile = null }
        val vm = vm(account)
        vm.setEmail("me@example.com"); vm.setTermsAccepted(true)
        vm.sendCode(); runCurrent()
        vm.setCode("123456")
        vm.verifyCode(); runCurrent()
        assertTrue(vm.state.value.needsUsername)

        vm.setUsername("mario_1")
        vm.claimUsername(); runCurrent()
        assertFalse(vm.state.value.needsUsername)
        assertEquals("mario_1", vm.state.value.profile?.username)
        assertEquals(stats, vm.state.value.stats)
    }

    @Test
    fun `username is checked on the phone before any call`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "a@b.co"))
        val vm = vm(account)
        for (bad in listOf("ab", "has space", "waytoolongusername_12345", "bad-dash")) {
            vm.setUsername(bad)
            assertFalse(bad, vm.state.value.usernameValid)
            vm.claimUsername(); runCurrent()
        }
        assertEquals(0, account.claimCalls)
        vm.setUsername("abc")
        assertTrue(vm.state.value.usernameValid)
    }

    @Test
    fun `username taken keeps the name for editing`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "a@b.co"))
            .apply { claimFailure = AccountException(AccountError.USERNAME_TAKEN) }
        val vm = vm(account)
        vm.setUsername("mario")
        vm.claimUsername(); runCurrent()
        assertEquals(AccountError.USERNAME_TAKEN, vm.state.value.error)
        assertEquals("mario", vm.state.value.username)
        assertTrue(vm.state.value.needsUsername)
        vm.setUsername("mario2")
        assertNull(vm.state.value.error)
    }

    @Test
    fun `failed avatar change shows the error and keeps the current avatar`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("anon", false, "a@b.co")).apply { profile = profile(avatar = 1) }
        val vm = vm(account)
        account.avatarFailure = AccountException(AccountError.NETWORK)
        vm.chooseAvatar(5); runCurrent()
        assertEquals(AccountError.NETWORK, vm.state.value.error)
        assertEquals(1, vm.state.value.profile?.avatarBuiltin)
        assertFalse(vm.state.value.avatarSaved)

        account.avatarFailure = null
        vm.chooseAvatar(5); runCurrent()
        assertNull(vm.state.value.error)
        assertEquals(5, vm.state.value.profile?.avatarBuiltin)
        assertTrue(vm.state.value.avatarSaved)
        vm.avatarHandled()
        assertFalse(vm.state.value.avatarSaved)
    }

    @Test
    fun `email is trimmed and lower cased before sending and verifying`() = runTest(dispatcher) {
        val account = ProfileAccount()
        val vm = vm(account)
        vm.setEmail("  Owner+Trio2@Gmail.com ")
        vm.setTermsAccepted(true)
        vm.sendCode(); runCurrent()
        vm.setCode("12345678")
        vm.verifyCode(); runCurrent()

        assertEquals(listOf("owner+trio2@gmail.com"), account.sent)
        assertEquals(listOf("owner+trio2@gmail.com"), account.verified)
    }

    @Test
    fun `ignores a second verify while busy`() = runTest(dispatcher) {
        val gate = CompletableDeferred<Unit>()
        val account = ProfileAccount().apply { verifyGate = gate }
        val vm = vm(account)
        vm.setEmail("me@example.com"); vm.setTermsAccepted(true)
        vm.sendCode(); runCurrent()
        vm.setCode("123456")
        vm.verifyCode(); runCurrent()
        vm.verifyCode(); runCurrent()
        assertEquals(1, account.verifyCalls)
        gate.complete(Unit); runCurrent()
        assertFalse(vm.state.value.busy)
    }

    @Test
    fun `restores drafts from saved state`() = runTest(dispatcher) {
        val saved = SavedStateHandle()
        val first = vm(ProfileAccount(), saved)
        first.setEmail("me@example.com"); first.setTermsAccepted(true); first.setCode("1234"); first.setUsername("zed")
        val second = vm(ProfileAccount(), saved)
        val s = second.state.value
        assertEquals("me@example.com", s.email)
        assertTrue(s.termsAccepted)
        assertEquals("", s.code) // the short-lived code is never saved
        assertEquals("zed", s.username)
    }

    @Test
    fun `unblock removes the player`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "a@b.co"))
        val vm = vm(account)
        vm.loadBlocked(); runCurrent()
        assertEquals(listOf("b1", "b2"), vm.state.value.blocked.map { it.userId })
        vm.unblock("b1"); runCurrent()
        assertEquals(listOf("b2"), vm.state.value.blocked.map { it.userId })
    }

    @Test
    fun `sign out returns to anonymous`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "a@b.co")).apply { profile = profile() }
        val vm = vm(account)
        assertEquals("mario", vm.state.value.profile?.username)
        vm.signOut(); runCurrent()
        assertEquals(1, account.signOutCalls)
        assertTrue(vm.state.value.session.isAnonymous)
        assertNull(vm.state.value.profile)
        assertNull(vm.state.value.stats)
    }

    @Test
    fun `delete account signs out and returns to anonymous`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "a@b.co")).apply { profile = profile() }
        val vm = vm(account)
        vm.deleteAccount(); runCurrent()
        val s = vm.state.value
        assertTrue(s.session.isAnonymous)
        assertEquals("fresh", s.session.userId)
        assertNull(s.profile)
        assertNull(s.stats)
        assertEquals("", s.email)
        assertNull(s.error)
    }

    @Test
    fun `failed delete keeps the account and shows the error`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "a@b.co")).apply {
            profile = profile()
            deleteFailure = GameError.Network
        }
        val vm = vm(account)
        vm.deleteAccount(); runCurrent()
        assertEquals(AccountError.NETWORK, vm.state.value.error)
        assertFalse(vm.state.value.session.isAnonymous)
        assertEquals("mario", vm.state.value.profile?.username)
    }

    @Test
    fun `renames the username`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("anon", false, "a@b.co")).apply { profile = profile("mario") }
        val vm = vm(account)
        vm.startRename()
        assertTrue(vm.state.value.renaming)
        assertEquals("mario", vm.state.value.username)

        vm.setUsername("x")
        vm.claimUsername(); runCurrent()
        assertEquals(AccountError.INVALID_USERNAME, vm.state.value.error)
        assertEquals(0, account.claimCalls)

        account.claimFailure = AccountException(AccountError.USERNAME_BLOCKED)
        vm.setUsername("badname")
        vm.claimUsername(); runCurrent()
        assertEquals(AccountError.USERNAME_BLOCKED, vm.state.value.error)
        assertTrue(vm.state.value.renaming)
        assertEquals("badname", vm.state.value.username)

        account.claimFailure = null
        vm.setUsername("luigi_2")
        vm.claimUsername(); runCurrent()
        assertFalse(vm.state.value.renaming)
        assertEquals("luigi_2", vm.state.value.profile?.username)
    }

    @Test
    fun `cancel rename keeps the name`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("anon", false, "a@b.co")).apply { profile = profile("mario") }
        val vm = vm(account)
        vm.startRename()
        vm.cancelRename()
        assertFalse(vm.state.value.renaming)
        assertEquals("mario", vm.state.value.profile?.username)
    }

    @Test
    fun `reload picks up changed stats`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("anon", false, "a@b.co")).apply { profile = profile() }
        val vm = vm(account)
        assertEquals(stats, vm.state.value.stats)
        val newer = stats.copy(total = 600, currentStreak = 4)
        account.currentStats = newer
        vm.reload(); runCurrent()
        assertEquals(newer, vm.state.value.stats)
    }

    @Test
    fun `a failed stats reload keeps the stats on screen`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("anon", false, "a@b.co")).apply { profile = profile() }
        val vm = vm(account)
        assertEquals(stats, vm.state.value.stats)
        account.statsFailure = AccountException(AccountError.NETWORK)
        vm.reload(); runCurrent()
        assertEquals(stats, vm.state.value.stats)
    }

    @Test
    fun `delete failing with unauthorized maps to not signed in`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "a@b.co")).apply {
            profile = profile()
            deleteFailure = GameError.Unauthorized
        }
        val vm = vm(account)
        vm.deleteAccount(); runCurrent()
        assertEquals(AccountError.NOT_SIGNED_IN, vm.state.value.error)
    }

    @Test
    fun `session turning anonymous clears the drafts`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "me@example.com")).apply { profile = profile() }
        val vm = vm(account)
        vm.setEmail("me@example.com"); vm.setUsername("zed")
        // The delete call failed client-side but the server had already ended the session.
        account.sessionFlow.value = SessionState("fresh", true, null)
        runCurrent()
        val s = vm.state.value
        assertEquals("", s.email)
        assertEquals("", s.username)
        assertNull(s.profile)
    }

    @Test
    fun `failed blocked load shows an error and retry loads the list`() = runTest(dispatcher) {
        val account = ProfileAccount(SessionState("u", false, "a@b.co")).apply {
            blocksFailure = AccountException(AccountError.NETWORK)
        }
        val vm = vm(account)
        vm.loadBlocked(); runCurrent()
        assertEquals(AccountError.NETWORK, vm.state.value.blockedError)
        assertFalse(vm.state.value.blockedLoaded)

        account.blocksFailure = null
        vm.loadBlocked(); runCurrent()
        assertNull(vm.state.value.blockedError)
        assertTrue(vm.state.value.blockedLoaded)
        assertEquals(2, vm.state.value.blocked.size)
    }
}

private typealias TestScope0 = kotlinx.coroutines.test.TestScope
