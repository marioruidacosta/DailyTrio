package com.mcosta.dailytrio.core.account

import com.mcosta.dailytrio.core.model.BlockedPlayer
import com.mcosta.dailytrio.core.model.BoardRow
import com.mcosta.dailytrio.core.model.MyStats
import com.mcosta.dailytrio.core.model.Profile
import com.mcosta.dailytrio.core.model.ReportWhat
import com.mcosta.dailytrio.core.play.GameError
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.Auth
import io.github.jan.supabase.auth.AuthConfig
import io.github.jan.supabase.auth.OtpType
import io.github.jan.supabase.auth.SignOutScope
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.exception.AuthRestException
import io.github.jan.supabase.auth.providers.builtin.OTP
import io.github.jan.supabase.auth.status.SessionStatus
import io.github.jan.supabase.auth.user.UserInfo
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.exceptions.HttpRequestException
import io.github.jan.supabase.exceptions.RestException
import io.github.jan.supabase.postgrest.Postgrest
import io.github.jan.supabase.postgrest.exception.PostgrestRestException
import io.github.jan.supabase.postgrest.postgrest
import io.github.jan.supabase.storage.Storage
import io.github.jan.supabase.storage.storage
import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.network.sockets.ConnectTimeoutException
import io.ktor.client.network.sockets.SocketTimeoutException
import io.ktor.client.plugins.HttpRequestTimeoutException
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.content.TextContent
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.IOException
import java.time.OffsetDateTime
import kotlin.time.Duration.Companion.seconds

/**
 * The Supabase client for the Daily Trio project: Auth (auto refresh), Postgrest and Storage.
 * [configureAuth] lets the app choose where the session is kept (tests keep it in memory).
 */
fun createSupabase(
    url: String,
    key: String,
    engine: HttpClientEngine? = null,
    configureAuth: AuthConfig.() -> Unit = {},
): SupabaseClient = createSupabaseClient(supabaseUrl = url.trim(), supabaseKey = key.trim()) {
    if (engine != null) httpEngine = engine
    // Sending the sign-in email happens inside the request and can take longer than the 10 s default.
    requestTimeout = 30.seconds
    install(Auth) {
        alwaysAutoRefresh = true
        configureAuth()
    }
    install(Postgrest)
    install(Storage)
}

/** The account side of the app on a real Supabase project. */
class SupabaseAccount(
    private val client: SupabaseClient,
    baseUrl: String,
    private val publishableKey: String,
    private val http: HttpClient,
) : AccountApi {
    private val auth get() = client.auth
    private val deleteUrl = baseUrl.trimEnd('/') + "/functions/v1/delete-account"
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    override val session: StateFlow<SessionState> = client.auth.sessionStatus.map { status ->
        when (status) {
            is SessionStatus.Authenticated -> status.session.user.toState()
            // Expired token and no network: the session is kept and refreshed later, so stay signed in.
            is SessionStatus.RefreshFailure -> client.auth.currentSessionOrNull()?.user.toState()
            else -> SessionState(null, false, null)
        }
    }.stateIn(scope, SharingStarted.Eagerly, SessionState(null, false, null))

    private fun UserInfo?.toState() =
        if (this == null) SessionState(null, false, null) else SessionState(id, isAnonymous == true, email)

    private fun currentUser(): UserInfo? = auth.currentSessionOrNull()?.user

    private fun requireRealUserId(): String {
        val user = currentUser()
        if (user == null || user.isAnonymous == true) throw AccountException(AccountError.NOT_SIGNED_IN)
        return user.id
    }

    /** One lock for every path that may sign in anonymously, so concurrent callers create one user. */
    private val anonymousLock = Mutex()

    private suspend fun ensureSessionLocked() = anonymousLock.withLock {
        auth.awaitInitialization()
        if (auth.currentSessionOrNull() == null) auth.signInAnonymously()
    }

    override suspend fun ensureSession() = call { ensureSessionLocked() }

    override suspend fun accessToken(forceRefresh: Boolean): String = call {
        ensureSessionLocked()
        if (forceRefresh) auth.refreshCurrentSession()
        auth.currentSessionOrNull()?.accessToken ?: throw AccountException(AccountError.NOT_SIGNED_IN)
    }

    override suspend fun sendCode(email: String): CodeMode = call {
        val address = email.trim()
        auth.awaitInitialization()
        if (currentUser()?.isAnonymous == true) {
            try {
                auth.updateUser { this.email = address }
                return@call CodeMode.LINK
            } catch (e: RestException) {
                if (!isEmailTaken(e)) throw e
            }
        }
        auth.signInWith(OTP) {
            this.email = address
            createUser = true
        }
        CodeMode.SIGN_IN
    }

    private fun isEmailTaken(e: RestException): Boolean =
        (e as? AuthRestException)?.errorCode?.value == "email_exists" ||
            "${e.error} ${e.description.orEmpty()} ${e.message.orEmpty()}".let {
                it.contains("email_exists") || it.contains("already been registered", ignoreCase = true)
            }

    override suspend fun verifyCode(email: String, code: String, mode: CodeMode) {
        val type = if (mode == CodeMode.LINK) OtpType.Email.EMAIL_CHANGE else OtpType.Email.EMAIL
        call {
            try {
                auth.verifyEmailOtp(type, email.trim(), code.trim())
            } catch (e: RestException) {
                // A wrong or expired code arrives as a 4xx auth error (403 otp_expired, 400/422 invalid).
                if (e.statusCode !in 400..499 || e.statusCode == 429) throw e
                throw AccountException(AccountError.BAD_CODE, e)
            }
        }
    }

    override suspend fun signOut() {
        endSession()
        ensureSession()
    }

    /** Ends the local session; offline, or with the account already gone, it is only cleared. */
    private suspend fun endSession() {
        try {
            auth.signOut(SignOutScope.LOCAL)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            auth.clearSession()
        }
    }

    override suspend fun myProfile(): Profile? = try {
        val body = rpc("my_profile")
        // A missing row comes back as null or as a row of nulls, depending on the server.
        (body as? JsonObject)?.takeIf { it["user_id"] !is JsonNull && it["user_id"] != null }?.toProfile()
    } catch (e: AccountException) {
        if (e.error == AccountError.NO_PROFILE) null else throw e
    }

    override suspend fun claimUsername(name: String): Profile =
        rpc("claim_username", buildJsonObject { put("p_username", name) }).toProfile()

    override suspend fun setAvatarBuiltin(id: Int): Profile {
        val uid = requireRealUserId()
        val profile = rpc("set_avatar_builtin", buildJsonObject { put("p_id", id) }).toProfile()
        try {
            call { client.storage.from(AVATARS).delete(listOf(photoObject(uid))) }
        } catch (e: AccountException) {
            val notFound = (e.cause as? RestException)?.let { it.statusCode == 404 || it.error.contains("not found", true) } == true
            if (!notFound) throw e
        }
        return profile
    }

    override suspend fun uploadPhoto(jpeg: ByteArray): Profile {
        val uid = requireRealUserId()
        call { client.storage.from(AVATARS).upload(photoObject(uid), jpeg) { upsert = true; contentType = ContentType.Image.JPEG } }
        return rpc("set_avatar_photo").toProfile()
    }

    private fun photoObject(uid: String) = "$uid/avatar.jpg"

    override suspend fun boardToday(limit: Int): List<BoardRow> = board("board_today", limit)

    override suspend fun boardAllTime(limit: Int): List<BoardRow> = board("board_all_time", limit)

    private suspend fun board(fn: String, limit: Int): List<BoardRow> =
        rows(rpc(fn, buildJsonObject { put("p_limit", limit) })).map { it.toBoardRow() }

    override suspend fun myStats(): MyStats? {
        if (currentUser()?.isAnonymous != false) return null
        val row = rows(rpc("my_stats")).firstOrNull() ?: return null
        return decode<StatsRow>(row).let { MyStats(it.todayScore, it.total, it.currentStreak, it.bestStreak, it.todayRank, it.allTimeRank) }
    }

    override suspend fun report(target: String, what: ReportWhat) {
        rpc("report_player", buildJsonObject {
            put("p_target", target)
            put("p_what", what.wire)
        })
    }

    override suspend fun block(target: String) {
        rpc("block_player", buildJsonObject { put("p_target", target) })
    }

    override suspend fun unblock(target: String) {
        rpc("unblock_player", buildJsonObject { put("p_target", target) })
    }

    override suspend fun myBlocks(): List<BlockedPlayer> =
        rows(rpc("my_blocks")).map { row ->
            val o = row.jsonObject
            BlockedPlayer(o.getValue("user_id").jsonPrimitive.content, o.getValue("username").jsonPrimitive.content)
        }

    override suspend fun deleteAccount(): Boolean {
        var reply = postDelete(accessToken(false))
        if (reply.first == 401) reply = postDelete(accessToken(true))
        val (status, text) = reply
        if (status !in 200..299) throw deleteError(status, text)
        val fields = try {
            json.parseToJsonElement(text).jsonObject
        } catch (e: IllegalArgumentException) {
            null
        }
        if (fields?.get("deleted")?.jsonPrimitive?.booleanOrNull != true) throw GameError.Unknown(status, "bad_reply")
        val photoRemoved = fields["photoRemoved"]?.jsonPrimitive?.booleanOrNull ?: false
        endSession()
        // A fresh anonymous session is a courtesy; the account is already gone, so a failure here is not one.
        try {
            ensureSession()
        } catch (e: AccountException) {
            // Offline: the next ensureSession() creates it.
        }
        return photoRemoved
    }

    private suspend fun postDelete(bearer: String): Pair<Int, String> {
        val response: HttpResponse = try {
            http.post(deleteUrl) {
                header("apikey", publishableKey)
                header(HttpHeaders.Authorization, "Bearer $bearer")
                setBodyJson()
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            throw GameError.Network
        } catch (e: HttpRequestTimeoutException) {
            throw GameError.Network
        }
        val text = try {
            response.bodyAsText()
        } catch (e: IOException) {
            throw GameError.Network
        }
        return response.status.value to text
    }

    private fun HttpRequestBuilder.setBodyJson() =
        setBody(TextContent("{}", ContentType.Application.Json))

    private fun deleteError(status: Int, text: String): GameError {
        val code = try {
            json.parseToJsonElement(text).jsonObject["error"]?.jsonPrimitive?.contentOrNull
        } catch (e: IllegalArgumentException) {
            null
        }
        return when {
            status == 401 -> GameError.Unauthorized
            status == 503 && code == "auth_unavailable" -> GameError.AuthUnavailable
            else -> GameError.Unknown(status, code)
        }
    }

    // ---- RPC plumbing ----

    private suspend fun rpc(fn: String, params: JsonObject? = null): JsonElement = call {
        val result = if (params == null) client.postgrest.rpc(fn) else client.postgrest.rpc(fn, params)
        val text = result.data.trim()
        if (text.isEmpty()) JsonNull else json.parseToJsonElement(text)
    }

    private fun rows(body: JsonElement): List<JsonElement> = (body as? kotlinx.serialization.json.JsonArray) ?: emptyList()

    private inline fun <reified T> decode(element: JsonElement): T = try {
        json.decodeFromJsonElement<T>(element)
    } catch (e: SerializationException) {
        throw AccountException(AccountError.UNKNOWN, e)
    }

    /** Rounds half up like Postgres `extract(epoch from photo_set_at)::bigint`, so the profile and board `?v=` agree (hardening.sql:124-126). */
    private fun epochSecondsRounded(timestamp: String?): Long? = timestamp?.let {
        runCatching { OffsetDateTime.parse(it) }.getOrNull()?.let { at -> at.toEpochSecond() + if (at.nano >= 500_000_000) 1 else 0 }
    }

    private fun JsonElement.toProfile(): Profile = decode<ProfileRow>(this).let {
        Profile(it.userId, it.username, it.avatarBuiltin, it.photoPath, it.photoHidden, it.usernameHidden, epochSecondsRounded(it.photoSetAt))
    }

    private fun JsonElement.toBoardRow(): BoardRow = decode<BoardRowDto>(this).let {
        BoardRow(it.rank, it.userId, it.username, it.avatarBuiltin, it.photoUrl, it.score, it.streak, it.isMe)
    }

    private suspend fun <T> call(block: suspend () -> T): T = try {
        block()
    } catch (e: CancellationException) {
        throw e
    } catch (e: AccountException) {
        throw e
    } catch (e: GameError) {
        throw e
    } catch (e: Throwable) {
        throw mapError(e)
    }

    private fun mapError(e: Throwable): AccountException {
        val chain = generateSequence(e) { it.cause }.take(10).toList()
        return when {
            chain.any { it is HttpRequestTimeoutException || it is SocketTimeoutException || it is ConnectTimeoutException } ||
                e is HttpRequestException || e is IOException -> AccountException(AccountError.NETWORK, e)
            e is PostgrestRestException -> AccountException(serverName(e) ?: AccountError.UNKNOWN, e)
            e is RestException && isEmailTaken(e) -> AccountException(AccountError.EMAIL_TAKEN, e)
            else -> AccountException(AccountError.UNKNOWN, e)
        }
    }

    private fun serverName(e: RestException): AccountError? {
        val text = "${e.error} ${e.description.orEmpty()}"
        return NAMES.entries.firstOrNull { (name, _) -> Regex("\\b$name\\b").containsMatchIn(text) }?.value
    }

    private companion object {
        const val AVATARS = "avatars"
        val json = Json { ignoreUnknownKeys = true }
        val NAMES = mapOf(
            "not_signed_in" to AccountError.NOT_SIGNED_IN,
            "invalid_username" to AccountError.INVALID_USERNAME,
            "username_blocked" to AccountError.USERNAME_BLOCKED,
            "username_taken" to AccountError.USERNAME_TAKEN,
            "invalid_avatar" to AccountError.INVALID_AVATAR,
            "no_photo" to AccountError.NO_PHOTO,
            "no_profile" to AccountError.NO_PROFILE,
            "bad_request" to AccountError.BAD_REQUEST,
        )
    }
}

@Serializable
private class ProfileRow(
    @SerialName("user_id") val userId: String,
    val username: String,
    @SerialName("avatar_builtin") val avatarBuiltin: Int,
    @SerialName("photo_path") val photoPath: String? = null,
    @SerialName("photo_hidden") val photoHidden: Boolean = false,
    @SerialName("username_hidden") val usernameHidden: Boolean = false,
    @SerialName("photo_set_at") val photoSetAt: String? = null,
)

@Serializable
private class BoardRowDto(
    val rank: Int,
    @SerialName("user_id") val userId: String,
    val username: String,
    @SerialName("avatar_builtin") val avatarBuiltin: Int,
    @SerialName("photo_url") val photoUrl: String? = null,
    val score: Int,
    val streak: Int,
    @SerialName("is_me") val isMe: Boolean,
)

@Serializable
private class StatsRow(
    @SerialName("today_score") val todayScore: Int? = null,
    val total: Int,
    @SerialName("current_streak") val currentStreak: Int,
    @SerialName("best_streak") val bestStreak: Int,
    @SerialName("today_rank") val todayRank: Int? = null,
    @SerialName("all_time_rank") val allTimeRank: Int? = null,
)
