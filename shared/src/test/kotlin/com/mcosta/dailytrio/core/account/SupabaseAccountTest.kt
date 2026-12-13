package com.mcosta.dailytrio.core.account

import com.mcosta.dailytrio.core.model.ReportWhat
import com.mcosta.dailytrio.core.play.GameError
import io.github.jan.supabase.auth.MemoryCodeVerifierCache
import io.github.jan.supabase.auth.MemorySessionManager
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.client.request.HttpResponseData
import io.ktor.content.TextContent
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.ByteArrayContent
import io.ktor.http.headersOf
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlin.test.assertTrue

class SupabaseAccountTest {
    private val base = "https://x.supabase.co"
    private val jsonHeaders = headersOf(HttpHeaders.ContentType, "application/json")

    private class Call(val method: HttpMethod, val path: String, val body: String)

    private val calls = mutableListOf<Call>()
    private val calledPaths get() = calls.map { "${it.method.value} ${it.path}" }

    private fun session(anonymous: Boolean, id: String = "u1", email: String? = null) =
        """{"access_token":"tok-$id","token_type":"bearer","expires_in":3600,"refresh_token":"r","user":{"id":"$id","aud":"authenticated","role":"authenticated","is_anonymous":$anonymous,"email":${email?.let { "\"$it\"" }},"app_metadata":{},"user_metadata":{},"created_at":"2026-01-01T00:00:00Z"}}"""

    private fun bodyText(r: HttpRequestData): String = when (val b = r.body) {
        is TextContent -> b.text
        is ByteArrayContent -> b.bytes().decodeToString()
        else -> ""
    }

    private fun MockRequestHandleScope.json(status: HttpStatusCode, body: String): HttpResponseData = respond(body, status, jsonHeaders)

    /** [routes] answer by "METHOD path"; an unknown call fails the test with a 500. */
    private fun account(routes: MockRequestHandleScope.(key: String, body: String) -> HttpResponseData?): SupabaseAccount {
        val engine = MockEngine { r ->
            val body = bodyText(r)
            calls += Call(r.method, r.url.encodedPath, body)
            routes("${r.method.value} ${r.url.encodedPath}", body) ?: json(HttpStatusCode.InternalServerError, """{"unmocked":"${r.method.value} ${r.url.encodedPath}"}""")
        }
        val client = createSupabase(base, "sb_publishable_test", engine) {
            sessionManager = MemorySessionManager()
            codeVerifierCache = MemoryCodeVerifierCache()
            autoLoadFromStorage = false
            alwaysAutoRefresh = false
        }
        return SupabaseAccount(client, base, "sb_publishable_test", HttpClient(engine))
    }

    private fun MockRequestHandleScope.rpcError(name: String) =
        json(HttpStatusCode.BadRequest, """{"code":"P0001","details":null,"hint":null,"message":"$name"}""")

    private fun profileJson(avatar: Int = 3, photo: String? = null, setAt: String? = null) =
        """{"user_id":"u1","username":"Ann_1","avatar_builtin":$avatar,"photo_path":${photo?.let { "\"$it\"" }},"photo_hidden":false,"username_hidden":false,"photo_set_at":${setAt?.let { "\"$it\"" }},"created_at":"2026-01-01T00:00:00Z"}"""

    /** Signs in as a real (non-anonymous) player u1. */
    private fun realAccount(extra: MockRequestHandleScope.(String, String) -> HttpResponseData?) =
        account { key, body ->
            if (key == "POST /auth/v1/signup") json(HttpStatusCode.OK, session(false, email = "a@b.c")) else extra(key, body)
        }

    @Test
    fun `maps username_taken from the rpc error`() = runBlocking {
        val api = realAccount { key, _ -> if (key == "POST /rest/v1/rpc/claim_username") rpcError("username_taken") else null }
        api.ensureSession()
        val e = assertFailsWith<AccountException> { api.claimUsername("Ann_1") }
        assertEquals(AccountError.USERNAME_TAKEN, e.error)
    }

    @Test
    fun `maps every backend exception name`() = runBlocking {
        val names = mapOf(
            "not_signed_in" to AccountError.NOT_SIGNED_IN, "invalid_username" to AccountError.INVALID_USERNAME,
            "username_blocked" to AccountError.USERNAME_BLOCKED, "invalid_avatar" to AccountError.INVALID_AVATAR,
            "no_photo" to AccountError.NO_PHOTO, "no_profile" to AccountError.NO_PROFILE, "bad_request" to AccountError.BAD_REQUEST,
        )
        for ((name, expected) in names) {
            val api = realAccount { key, _ -> if (key == "POST /rest/v1/rpc/claim_username") rpcError(name) else null }
            api.ensureSession()
            assertEquals(expected, assertFailsWith<AccountException> { api.claimUsername("Ann_1") }.error, name)
        }
    }

    @Test
    fun `no_profile means no profile yet`() = runBlocking {
        val api = realAccount { key, _ -> if (key == "POST /rest/v1/rpc/my_profile") rpcError("no_profile") else null }
        api.ensureSession()
        assertNull(api.myProfile())
    }

    @Test
    fun `a row of nulls from my_profile means no profile yet`() = runBlocking {
        val api = realAccount { key, _ ->
            if (key == "POST /rest/v1/rpc/my_profile") json(HttpStatusCode.OK, """{"user_id":null,"username":null,"avatar_builtin":null}""") else null
        }
        api.ensureSession()
        assertNull(api.myProfile())
    }

    @Test
    fun `reads my profile`() = runBlocking {
        val api = realAccount { key, _ -> if (key == "POST /rest/v1/rpc/my_profile") json(HttpStatusCode.OK, profileJson(photo = "u1/avatar.jpg")) else null }
        api.ensureSession()
        val p = api.myProfile()!!
        assertEquals("Ann_1", p.username)
        assertEquals("u1/avatar.jpg", p.photoPath)
    }

    @Test
    fun `falls back to plain sign-in when the email is taken`() = runBlocking {
        val api = account { key, _ ->
            when (key) {
                "POST /auth/v1/signup" -> json(HttpStatusCode.OK, session(true))
                "PUT /auth/v1/user" -> json(HttpStatusCode.UnprocessableEntity, """{"code":422,"error_code":"email_exists","msg":"A user with this email address has already been registered"}""")
                "POST /auth/v1/otp" -> json(HttpStatusCode.OK, "{}")
                else -> null
            }
        }
        api.ensureSession()
        assertEquals(CodeMode.SIGN_IN, api.sendCode(" a@b.c "))
        assertEquals(listOf("POST /auth/v1/signup", "PUT /auth/v1/user", "POST /auth/v1/otp"), calledPaths)
        assertTrue(calls.last().body.contains("\"email\":\"a@b.c\""), calls.last().body)
        assertTrue(calls.last().body.contains("\"create_user\":true"), calls.last().body)
    }

    @Test
    fun `falls back on the older already registered message`() = runBlocking {
        val api = account { key, _ ->
            when (key) {
                "POST /auth/v1/signup" -> json(HttpStatusCode.OK, session(true))
                "PUT /auth/v1/user" -> json(HttpStatusCode.UnprocessableEntity, """{"code":422,"msg":"A user with this email address has already been registered"}""")
                "POST /auth/v1/otp" -> json(HttpStatusCode.OK, "{}")
                else -> null
            }
        }
        api.ensureSession()
        assertEquals(CodeMode.SIGN_IN, api.sendCode("a@b.c"))
    }

    @Test
    fun `an anonymous player gets the email on the same account`() = runBlocking {
        val api = account { key, _ ->
            when (key) {
                "POST /auth/v1/signup" -> json(HttpStatusCode.OK, session(true))
                "PUT /auth/v1/user" -> json(HttpStatusCode.OK, """{"id":"u1","aud":"authenticated","is_anonymous":true,"new_email":"a@b.c","app_metadata":{},"user_metadata":{},"created_at":"2026-01-01T00:00:00Z"}""")
                else -> null
            }
        }
        api.ensureSession()
        assertEquals(CodeMode.LINK, api.sendCode("a@b.c"))
        assertEquals(listOf("POST /auth/v1/signup", "PUT /auth/v1/user"), calledPaths)
    }

    @Test
    fun `no session means plain sign-in`() = runBlocking {
        val api = account { key, _ -> if (key == "POST /auth/v1/otp") json(HttpStatusCode.OK, "{}") else null }
        assertEquals(CodeMode.SIGN_IN, api.sendCode("a@b.c"))
        assertEquals(listOf("POST /auth/v1/otp"), calledPaths)
    }

    @Test
    fun `link mode verifies as email change`() = runBlocking {
        val api = account { key, _ -> if (key == "POST /auth/v1/verify") json(HttpStatusCode.OK, session(false, email = "a@b.c")) else null }
        api.verifyCode("a@b.c", " 123456 ", CodeMode.LINK)
        val body = calls.single().body
        assertTrue(body.contains("\"type\":\"email_change\""), body)
        assertTrue(body.contains("\"token\":\"123456\""), body)
    }

    @Test
    fun `sign-in mode verifies as email`() = runBlocking {
        val api = account { key, _ -> if (key == "POST /auth/v1/verify") json(HttpStatusCode.OK, session(false, email = "a@b.c")) else null }
        api.verifyCode("a@b.c", "123456", CodeMode.SIGN_IN)
        assertTrue(calls.single().body.contains("\"type\":\"email\""), calls.single().body)
    }

    @Test
    fun `a wrong code is BAD_CODE`() = runBlocking {
        val api = account { key, _ ->
            if (key == "POST /auth/v1/verify") json(HttpStatusCode.Forbidden, """{"code":403,"error_code":"otp_expired","msg":"Token has expired or is invalid"}""") else null
        }
        assertEquals(AccountError.BAD_CODE, assertFailsWith<AccountException> { api.verifyCode("a@b.c", "000000", CodeMode.SIGN_IN) }.error)
    }

    @Test
    fun `my profile carries the photo version as epoch seconds`() = runBlocking {
        val api = realAccount { key, _ ->
            if (key == "POST /rest/v1/rpc/my_profile") json(HttpStatusCode.OK, profileJson(photo = "u1/avatar.jpg", setAt = "2026-12-13T10:00:00.123456+00:00")) else null
        }

        assertEquals(1797156000L, api.myProfile()!!.photoSetAt)
    }

    @Test
    fun `photo version rounds a half second up like postgres`() = runBlocking {
        val api = realAccount { key, _ ->
            if (key == "POST /rest/v1/rpc/my_profile") json(HttpStatusCode.OK, profileJson(photo = "u1/avatar.jpg", setAt = "2026-12-13T10:00:00.600000+00:00")) else null
        }

        assertEquals(1797156001L, api.myProfile()!!.photoSetAt)
    }

    @Test
    fun `photo version rounds exactly half a second up and just under it down`() = runBlocking {
        fun versionOf(setAt: String) = runBlocking {
            realAccount { key, _ ->
                if (key == "POST /rest/v1/rpc/my_profile") json(HttpStatusCode.OK, profileJson(photo = "u1/avatar.jpg", setAt = setAt)) else null
            }.myProfile()!!.photoSetAt
        }

        assertEquals(1797156001L, versionOf("2026-12-13T10:00:00.500000+00:00"))
        assertEquals(1797156000L, versionOf("2026-12-13T10:00:00.499999+00:00"))
    }

    @Test
    fun `switching to a built-in avatar removes the photo file`() = runBlocking {
        val api = realAccount { key, _ ->
            when (key) {
                "POST /rest/v1/rpc/set_avatar_builtin" -> json(HttpStatusCode.OK, profileJson(avatar = 7))
                "DELETE /storage/v1/object/avatars" -> json(HttpStatusCode.OK, "[]")
                else -> null
            }
        }
        api.ensureSession()
        assertEquals(7, api.setAvatarBuiltin(7).avatarBuiltin)
        val rpc = calls.indexOfFirst { it.path.endsWith("set_avatar_builtin") }
        val del = calls.indexOfFirst { it.method == HttpMethod.Delete }
        assertTrue(rpc in 0 until del, "rpc first, then delete: $calledPaths")
        assertTrue(calls[rpc].body.contains("\"p_id\":7"), calls[rpc].body)
        assertTrue(calls[del].body.contains("\"u1/avatar.jpg\""), calls[del].body)
    }

    @Test
    fun `a missing photo file is ignored`() = runBlocking {
        val api = realAccount { key, _ ->
            when (key) {
                "POST /rest/v1/rpc/set_avatar_builtin" -> json(HttpStatusCode.OK, profileJson())
                "DELETE /storage/v1/object/avatars" -> json(HttpStatusCode.NotFound, """{"statusCode":"404","error":"not_found","message":"Object not found"}""")
                else -> null
            }
        }
        api.ensureSession()
        assertEquals("Ann_1", api.setAvatarBuiltin(3).username)
    }

    @Test
    fun `uploading a photo stores the file then marks it on the profile`() = runBlocking {
        val api = realAccount { key, _ ->
            when (key) {
                "POST /storage/v1/object/avatars/u1/avatar.jpg" -> json(HttpStatusCode.OK, """{"Key":"avatars/u1/avatar.jpg","Id":"x"}""")
                "PUT /storage/v1/object/avatars/u1/avatar.jpg" -> json(HttpStatusCode.OK, """{"Key":"avatars/u1/avatar.jpg","Id":"x"}""")
                "POST /rest/v1/rpc/set_avatar_photo" -> json(HttpStatusCode.OK, profileJson(photo = "u1/avatar.jpg"))
                else -> null
            }
        }
        api.ensureSession()
        assertEquals("u1/avatar.jpg", api.uploadPhoto(byteArrayOf(1, 2, 3)).photoPath)
        assertTrue(calls[1].path.endsWith("/u1/avatar.jpg"), calledPaths.toString())
        assertTrue(calls[2].path.endsWith("set_avatar_photo"), calledPaths.toString())
    }

    @Test
    fun `an anonymous player cannot upload`() = runBlocking {
        val api = account { key, _ -> if (key == "POST /auth/v1/signup") json(HttpStatusCode.OK, session(true)) else null }
        api.ensureSession()
        assertEquals(AccountError.NOT_SIGNED_IN, assertFailsWith<AccountException> { api.uploadPhoto(byteArrayOf(1)) }.error)
    }

    @Test
    fun `board rows decode`() = runBlocking {
        val rows = """[{"rank":1,"user_id":"u2","username":"Bo","avatar_builtin":5,"photo_url":"/storage/v1/object/public/avatars/u2/avatar.jpg?v=9","score":30,"streak":4,"is_me":false},
            {"rank":2,"user_id":"u1","username":"Ann_1","avatar_builtin":3,"photo_url":null,"score":20,"streak":0,"is_me":true}]"""
        val api = realAccount { key, body ->
            if (key == "POST /rest/v1/rpc/board_today") json(HttpStatusCode.OK, rows).also { assertTrue(body.contains("\"p_limit\":25"), body) } else null
        }
        api.ensureSession()
        val list = api.boardToday(25)
        assertEquals(2, list.size)
        assertEquals("/storage/v1/object/public/avatars/u2/avatar.jpg?v=9", list[0].photoUrl)
        assertNull(list[1].photoUrl)
        assertTrue(list[1].isMe)
        assertEquals(30, list[0].score)
    }

    @Test
    fun `my stats is null for an anonymous player without a call`() = runBlocking {
        val api = account { key, _ -> if (key == "POST /auth/v1/signup") json(HttpStatusCode.OK, session(true)) else null }
        api.ensureSession()
        assertNull(api.myStats())
        assertEquals(listOf("POST /auth/v1/signup"), calledPaths)
    }

    @Test
    fun `my stats decodes for a real player`() = runBlocking {
        val api = realAccount { key, _ ->
            if (key == "POST /rest/v1/rpc/my_stats") json(HttpStatusCode.OK, """[{"today_score":12,"total":90,"current_streak":3,"best_streak":5,"today_rank":2,"all_time_rank":null}]""") else null
        }
        api.ensureSession()
        val s = api.myStats()!!
        assertEquals(12, s.todayScore)
        assertEquals(5, s.bestStreak)
        assertNull(s.allTimeRank)
    }

    @Test
    fun `report sends the wire name and blocks round trip`() = runBlocking {
        val api = realAccount { key, _ ->
            when (key) {
                "POST /rest/v1/rpc/report_player", "POST /rest/v1/rpc/block_player", "POST /rest/v1/rpc/unblock_player" -> json(HttpStatusCode.OK, "")
                "POST /rest/v1/rpc/my_blocks" -> json(HttpStatusCode.OK, """[{"user_id":"u2","username":"Bo"}]""")
                else -> null
            }
        }
        api.ensureSession()
        api.report("u2", ReportWhat.USERNAME)
        api.block("u2")
        api.unblock("u2")
        assertTrue(calls[1].body.contains("\"p_what\":\"username\"") && calls[1].body.contains("\"p_target\":\"u2\""), calls[1].body)
        assertEquals("Bo", api.myBlocks().single().username)
    }

    @Test
    fun `delete account posts with the bearer then signs out`() = runBlocking {
        val api = account { key, _ ->
            when (key) {
                "POST /auth/v1/signup" -> json(HttpStatusCode.OK, session(true))
                "POST /functions/v1/delete-account" -> json(HttpStatusCode.OK, """{"deleted":true,"photoRemoved":false}""")
                "POST /auth/v1/logout" -> json(HttpStatusCode.NoContent, "")
                else -> null
            }
        }
        api.ensureSession()
        assertEquals(false, api.deleteAccount())
        assertTrue("POST /functions/v1/delete-account" in calledPaths)
        assertEquals("POST /auth/v1/signup", calledPaths.last(), "a fresh anonymous session follows")
    }

    @Test
    fun `delete account failure maps to GameError`() = runBlocking {
        val api = realAccount { key, _ ->
            if (key == "POST /functions/v1/delete-account") json(HttpStatusCode.ServiceUnavailable, """{"error":"auth_unavailable"}""") else null
        }
        api.ensureSession()
        assertEquals(GameError.AuthUnavailable, assertFailsWith<GameError> { api.deleteAccount() })
    }

    @Test
    fun `a dropped connection is a network error`() = runBlocking {
        val api = account { _, _ -> throw java.io.IOException("offline") }
        assertEquals(AccountError.NETWORK, assertFailsWith<AccountException> { api.ensureSession() }.error)
    }

    @Test
    fun `delete account retries once with a refreshed token after a 401`() = runBlocking {
        var deletes = 0
        val api = account { key, _ ->
            when (key) {
                "POST /auth/v1/signup" -> json(HttpStatusCode.OK, session(true))
                "POST /auth/v1/token" -> json(HttpStatusCode.OK, session(true))
                "POST /functions/v1/delete-account" ->
                    if (++deletes == 1) json(HttpStatusCode.Unauthorized, """{"error":"unauthorized"}""")
                    else json(HttpStatusCode.OK, """{"deleted":true,"photoRemoved":true}""")
                "POST /auth/v1/logout" -> json(HttpStatusCode.NoContent, "")
                else -> null
            }
        }
        api.ensureSession()
        assertEquals(true, api.deleteAccount())
        assertEquals(2, deletes)
        assertTrue("POST /auth/v1/token" in calledPaths, "the token was refreshed between the two tries")
    }

    @Test
    fun `concurrent callers create one anonymous user`() = runBlocking {
        val api = account { key, _ ->
            if (key == "POST /auth/v1/signup") { Thread.sleep(50); json(HttpStatusCode.OK, session(true)) } else null
        }
        listOf(async { api.ensureSession() }, async { api.accessToken() }, async { api.accessToken() }).awaitAll()
        assertEquals(1, calledPaths.count { it == "POST /auth/v1/signup" })
    }

    @Test
    fun `a rate limited verify is not a bad code`() = runBlocking {
        val api = account { key, _ ->
            if (key == "POST /auth/v1/verify") json(HttpStatusCode.TooManyRequests, """{"code":429,"error_code":"over_request_rate_limit","msg":"rate limit"}""") else null
        }
        assertEquals(AccountError.UNKNOWN, assertFailsWith<AccountException> { api.verifyCode("a@b.c", "123456", CodeMode.SIGN_IN) }.error)
    }

    @Test
    fun `delete account without photoRemoved still ends the session`() = runBlocking {
        val api = account { key, _ ->
            when (key) {
                "POST /auth/v1/signup" -> json(HttpStatusCode.OK, session(true))
                "POST /functions/v1/delete-account" -> json(HttpStatusCode.OK, """{"deleted":true}""")
                "POST /auth/v1/logout" -> json(HttpStatusCode.NoContent, "")
                else -> null
            }
        }
        api.ensureSession()
        assertEquals(false, api.deleteAccount())
        assertTrue("POST /auth/v1/logout" in calledPaths, calledPaths.toString())
    }
}
