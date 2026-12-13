package com.mcosta.dailytrio

import android.content.Context
import com.mcosta.dailytrio.core.account.AccountApi
import com.mcosta.dailytrio.core.account.SupabaseAccount
import com.mcosta.dailytrio.core.account.createSupabase
import com.mcosta.dailytrio.core.game.WordIndex
import com.mcosta.dailytrio.core.play.HttpPlayApi
import com.mcosta.dailytrio.core.play.PlayApi
import com.mcosta.dailytrio.photo.LiteRtNudityCheck
import com.mcosta.dailytrio.photo.NudityCheck
import io.ktor.client.HttpClient
import io.ktor.client.engine.okhttp.OkHttp
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Manual dependency wiring: one OkHttp engine and one `HttpClient` serve the play client and the account client. */
class AppContainer(context: Context) {
    private val appContext = context.applicationContext
    private val engine = OkHttp.create()
    private val http = HttpClient(engine)

    val account: AccountApi = SupabaseAccount(
        client = createSupabase(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_PUBLISHABLE_KEY, engine),
        baseUrl = BuildConfig.SUPABASE_URL,
        publishableKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY,
        http = http,
    )

    val play: PlayApi = HttpPlayApi(
        baseUrl = BuildConfig.SUPABASE_URL,
        publishableKey = BuildConfig.SUPABASE_PUBLISHABLE_KEY,
        token = { force -> account.accessToken(force) },
        client = http,
    )

    /** Autocomplete over the bundled word lists; read on first use, not at start-up. */
    private val wordIndex: WordIndex by lazy {
        fun lines(name: String) = appContext.assets.open(name).bufferedReader().useLines { seq ->
            seq.map { it.trim() }.filter { it.isNotEmpty() }.toList()
        }
        WordIndex(lines("words.txt"), lines("common-words.txt").toSet())
    }

    /** The first call reads the asset files, so it runs on the IO dispatcher; later calls return the cached index. */
    suspend fun words(): WordIndex = withContext(Dispatchers.IO) { wordIndex }

    /** The nudity model loads on the first photo check, not at start-up. */
    val nudityCheck: NudityCheck = LiteRtNudityCheck(appContext)

    val clock: () -> Instant = { Instant.now() }
}
