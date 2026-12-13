package com.mcosta.dailytrio.photo

import android.graphics.Bitmap
import androidx.lifecycle.SavedStateHandle
import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.account.AccountError
import com.mcosta.dailytrio.core.account.AccountException
import com.mcosta.dailytrio.core.model.Profile
import com.mcosta.dailytrio.today.FakeAccount
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

private val PROFILE = Profile("u1", "mario", 1, "u1/avatar.jpg", false, false)

private class RecordingAccount(
    var failure: Throwable? = null,
    var gate: CompletableDeferred<Unit>? = null,
) : AccountApi by FakeAccount() {
    val uploads = mutableListOf<ByteArray>()

    override suspend fun uploadPhoto(jpeg: ByteArray): Profile {
        uploads += jpeg
        gate?.await()
        failure?.let { throw it }
        return PROFILE
    }
}

private class FakeCheck(
    var scores: Map<String, Float> = NEUTRAL,
    var failure: Throwable? = null,
) : NudityCheck {
    var calls = 0

    override suspend fun scores(bitmap: Bitmap): Map<String, Float> {
        calls++
        failure?.let { throw it }
        return scores
    }

    companion object {
        val NEUTRAL = mapOf("drawings" to 0f, "hentai" to 0f, "neutral" to 1f, "porn" to 0f, "sexy" to 0f)
        val PORN = mapOf("drawings" to 0f, "hentai" to 0f, "neutral" to 0.2f, "porn" to 0.8f, "sexy" to 0f)
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class PhotoViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val account = RecordingAccount()
    private val check = FakeCheck()
    private var loadFailure: Throwable? = null

    @Before
    fun setUp() = Dispatchers.setMain(dispatcher)

    @After
    fun tearDown() = Dispatchers.resetMain()

    private var encoder: (Bitmap) -> ByteArray = ::encodeJpeg

    private fun viewModel(saved: SavedStateHandle = SavedStateHandle()) = PhotoViewModel(
        account, check,
        load = { loadFailure?.let { throw it }; Bitmap.createBitmap(600, 400, Bitmap.Config.ARGB_8888) },
        savedState = saved,
        worker = Dispatchers.Main,
        encode = { encoder(it) },
    )

    private fun TestScope.use(vm: PhotoViewModel) {
        vm.use()
        runCurrent()
    }

    @Test
    fun `refused photo is never uploaded`() = kotlinx.coroutines.test.runTest(dispatcher) {
        check.scores = FakeCheck.PORN
        val vm = viewModel().apply { choose("content://photo/1") }

        use(vm)

        assertTrue(account.uploads.isEmpty())
        assertEquals(PhotoProblem.Refused, vm.state.value.problem)
        assertEquals("content://photo/1", vm.state.value.uri)
        assertFalse(vm.state.value.busy)
        assertFalse(vm.state.value.uploaded)
    }

    @Test
    fun `accepted photo uploads once`() = kotlinx.coroutines.test.runTest(dispatcher) {
        val vm = viewModel().apply { choose("content://photo/1") }

        use(vm)

        assertEquals(1, account.uploads.size)
        assertTrue(vm.state.value.uploaded)
        assertNull(vm.state.value.problem)
        assertFalse(vm.state.value.busy)
        assertEquals(0xFF.toByte(), account.uploads[0][0])
        assertEquals(0xD8.toByte(), account.uploads[0][1])
    }

    @Test
    fun `upload failure keeps the chosen photo`() = kotlinx.coroutines.test.runTest(dispatcher) {
        account.failure = AccountException(AccountError.NETWORK)
        val vm = viewModel().apply { choose("content://photo/1") }

        use(vm)

        assertEquals(PhotoProblem.Upload(AccountError.NETWORK), vm.state.value.problem)
        assertEquals("content://photo/1", vm.state.value.uri)
        assertFalse(vm.state.value.busy)
        assertFalse(vm.state.value.uploaded)
    }

    @Test
    fun `check failure does not upload and keeps the photo`() = kotlinx.coroutines.test.runTest(dispatcher) {
        check.failure = IllegalStateException("model missing")
        val vm = viewModel().apply { choose("content://photo/1") }

        use(vm)

        assertTrue(account.uploads.isEmpty())
        assertEquals(PhotoProblem.CheckFailed, vm.state.value.problem)
        assertEquals("content://photo/1", vm.state.value.uri)
        assertFalse(vm.state.value.busy)
    }

    @Test
    fun `an unreadable photo is not checked or uploaded`() = kotlinx.coroutines.test.runTest(dispatcher) {
        loadFailure = java.io.IOException("gone")
        val vm = viewModel().apply { choose("content://photo/1") }

        use(vm)

        assertEquals(PhotoProblem.Unreadable, vm.state.value.problem)
        assertNull(vm.state.value.uri)
        assertEquals(0, check.calls)
        assertTrue(account.uploads.isEmpty())
    }

    @Test
    fun `a photo that stays too large is not uploaded`() = kotlinx.coroutines.test.runTest(dispatcher) {
        encoder = { throw PhotoTooLargeException() }
        val vm = viewModel().apply { choose("content://photo/1") }

        use(vm)

        assertEquals(PhotoProblem.TooLarge, vm.state.value.problem)
        assertTrue(account.uploads.isEmpty())
        assertEquals("content://photo/1", vm.state.value.uri)
    }

    @Test
    fun `an unreadable photo is forgotten after rotation too`() = kotlinx.coroutines.test.runTest(dispatcher) {
        loadFailure = java.io.IOException("gone")
        val saved = SavedStateHandle()
        use(viewModel(saved).apply { choose("content://photo/1") })

        assertNull(viewModel(saved).state.value.uri)
    }

    @Test
    fun `ignores a second use while busy`() = kotlinx.coroutines.test.runTest(dispatcher) {
        account.gate = CompletableDeferred()
        val vm = viewModel().apply { choose("content://photo/1") }

        vm.use()
        runCurrent()
        assertTrue(vm.state.value.busy)
        vm.use()
        runCurrent()
        account.gate!!.complete(Unit)
        runCurrent()

        assertEquals(1, account.uploads.size)
        assertEquals(1, check.calls)
        assertTrue(vm.state.value.uploaded)
    }

    @Test
    fun `the upload flag is cleared once the screen handled it`() = kotlinx.coroutines.test.runTest(dispatcher) {
        val vm = viewModel().apply { choose("content://photo/1") }
        use(vm)
        assertTrue(vm.state.value.uploaded)

        vm.uploadHandled()
        assertFalse(vm.state.value.uploaded)
    }

    @Test
    fun `choosing a new photo clears the problem`() = kotlinx.coroutines.test.runTest(dispatcher) {
        check.scores = FakeCheck.PORN
        val vm = viewModel().apply { choose("content://photo/1") }
        use(vm)

        vm.choose("content://photo/2")

        assertNull(vm.state.value.problem)
        assertEquals("content://photo/2", vm.state.value.uri)
    }

    @Test
    fun `a cancelled picker keeps the current photo`() = kotlinx.coroutines.test.runTest(dispatcher) {
        val vm = viewModel().apply { choose("content://photo/1") }

        vm.choose(null)

        assertEquals("content://photo/1", vm.state.value.uri)
    }

    @Test
    fun `restores the chosen photo from saved state`() = kotlinx.coroutines.test.runTest(dispatcher) {
        val saved = SavedStateHandle()
        viewModel(saved).choose("content://photo/1")

        assertEquals("content://photo/1", viewModel(saved).state.value.uri)
    }
}
