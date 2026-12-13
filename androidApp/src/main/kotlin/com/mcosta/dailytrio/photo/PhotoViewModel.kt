package com.mcosta.dailytrio.photo

import android.graphics.Bitmap
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.account.AccountError
import com.mcosta.dailytrio.core.avatar.PhotoPolicy
import com.mcosta.dailytrio.profile.toAccountError
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface PhotoProblem {
    /** The check said no. Nothing was uploaded. */
    data object Refused : PhotoProblem

    /** The check could not run (model or inference failure). Nothing was uploaded. */
    data object CheckFailed : PhotoProblem

    /** The picked file could not be read as an image. */
    data object Unreadable : PhotoProblem

    /** Even the lowest JPEG quality stays over the size limit. Nothing was uploaded. */
    data object TooLarge : PhotoProblem

    data class Upload(val error: AccountError) : PhotoProblem
}

data class PhotoUiState(
    /** The picked image, as a content Uri string; kept across rotation and after a failure. */
    val uri: String? = null,
    val busy: Boolean = false,
    val problem: PhotoProblem? = null,
    /** True once the server accepted the photo; the screen leaves, then calls [PhotoViewModel.uploadHandled]. */
    val uploaded: Boolean = false,
)

/** Pick, check on the phone, then upload. The image is checked before anything leaves the phone. */
class PhotoViewModel(
    private val account: AccountApi,
    private val check: NudityCheck,
    private val load: suspend (String) -> Bitmap,
    private val savedState: SavedStateHandle,
    private val worker: CoroutineDispatcher = Dispatchers.Default,
    private val encode: (Bitmap) -> ByteArray = ::encodeJpeg,
) : ViewModel() {
    private val _state = MutableStateFlow(PhotoUiState(uri = savedState.get<String>(URI_KEY)))
    val state: StateFlow<PhotoUiState> = _state.asStateFlow()

    /** The Photo Picker's answer; null (picker dismissed) keeps the current choice. */
    fun choose(uri: String?) {
        if (uri == null || _state.value.busy) return
        savedState[URI_KEY] = uri
        _state.update { it.copy(uri = uri, problem = null) }
    }

    /** Sets [PhotoUiState.uploaded] once the server accepted the photo; a rotation mid-upload loses nothing. */
    fun use() {
        val uri = _state.value.uri ?: return
        if (_state.value.busy) return
        _state.update { it.copy(busy = true, problem = null) }
        viewModelScope.launch {
            val uploaded = send(uri)
            val problem = uploaded.problem
            // A picked image that cannot be read any more (e.g. its access grant died) is forgotten.
            if (problem == PhotoProblem.Unreadable) savedState[URI_KEY] = null
            _state.update {
                it.copy(
                    busy = false,
                    problem = problem,
                    uri = if (problem == PhotoProblem.Unreadable) null else it.uri,
                    uploaded = problem == null,
                )
            }
        }
    }

    fun uploadHandled() = _state.update { it.copy(uploaded = false) }

    private class Outcome(val problem: PhotoProblem? = null)

    /** No problem means the photo was accepted and uploaded. */
    private suspend fun send(uri: String): Outcome {
        val square = try {
            withContext(worker) { squareThumbnail(load(uri)) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            return Outcome(PhotoProblem.Unreadable)
        }
        val scores = try {
            withContext(worker) { check.scores(square) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            return Outcome(PhotoProblem.CheckFailed)
        }
        if (PhotoPolicy.refused(scores)) return Outcome(PhotoProblem.Refused)
        val jpeg = try {
            withContext(worker) { encode(square) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: PhotoTooLargeException) {
            return Outcome(PhotoProblem.TooLarge)
        } catch (e: Throwable) {
            return Outcome(PhotoProblem.Unreadable)
        }
        return try {
            account.uploadPhoto(jpeg)
            Outcome()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            Outcome(PhotoProblem.Upload(e.toAccountError()))
        }
    }

    private companion object {
        const val URI_KEY = "photoUri"
    }
}
