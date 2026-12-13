# Daily Trio Android App Implementation Plan (Plan 2 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A native Android app that plays the daily trio against the live Plan 1 backend: the three puzzles, practice days, email sign-in, username and avatar (built-in or checked photo), leaderboards with report and block, and account deletion.

**Architecture:** Two Gradle modules in the existing repo. `:shared` is a plain Kotlin/JVM library with every rule a test can pin without a phone: API models, the `play` HTTP client, the account client on supabase-kt, autocomplete, the Bridge draft, glyph geometry, day maths, avatar specs. `:androidApp` is Jetpack Compose with one ViewModel per screen and manual dependency wiring. The server judges and scores everything; the app only sends guesses and shows replies.

**Tech Stack:** Kotlin 2.4.21, AGP 9.5.0, Gradle 9.8.2 (wrapper copied from MyBooks NG), Java 25 on the PC, compileSdk/targetSdk 37, minSdk 26, Compose BOM 2026.09.00, Navigation 2.10.2, Lifecycle 2.11.0, kotlinx.serialization 1.12.0, coroutines 1.11.0, Ktor 3.6.1 (OkHttp engine, MockEngine in tests), supabase-kt 3.8.0 (auth-kt, postgrest-kt, storage-kt), Coil 3.6.3, LiteRT for the photo check, JUnit 4.13.2, Robolectric 4.17. Versions are the ones MyBooks NG builds with today (`C:\Users\mcosta\GIT\MyBooksNewGeneration\gradle\libs.versions.toml`).

**Spec:** `docs/superpowers/specs/2026-12-12-daily-trio-design.md`. **Backend contract:** `docs/superpowers/plans/2026-12-12-daily-trio-backend.md` (Task 8 API, "Notes for Plan 2"), `supabase/functions/play/handler.ts`, `supabase/migrations/*.sql`.

**Later:** Plan 3 — release signing, store listing, Google Play closed test. Out of scope here: daily reminder notification (spec: nice to have), offline play, the website, the admin page.

## Global Constraints

- Free services only. English only, but every user-facing string lives in `strings.xml` (ready for Portuguese).
- App id `com.mcosta.dailytrio`, name "Daily Trio", package root `com.mcosta.dailytrio` (`.core` in `:shared`).
- The day changes at **00:00 UTC**; the app shows times in the phone's zone but never computes "today" from it.
- The app never computes a score and never holds an answer; it shows what `play` returns.
- Signed-out players play through Supabase anonymous sign-in; only signed-in players reach the board.
- Username `^[A-Za-z0-9_]{3,20}$` (checked on the phone for fast feedback; the server decides).
- Avatars: 24 built-ins, ids `1..24`. Photo: JPEG, about **256 × 256**, **≤ 204,800 bytes**, at `avatars/<uid>/avatar.jpg`, nudity-checked on the phone before upload.
- Board `photo_url` is relative; prefix `SUPABASE_URL` (backend ruling R9).
- Switching to a built-in avatar also deletes `avatars/<uid>/avatar.jpg` from Storage (backend note; privacy page promises it).
- Bridge: at most **4 links**; a rejected link or chain costs nothing.
- Attribution shown in the app: ConceptNet 5.7 (CC BY-SA 4.0), wordfreq (CC BY-SA 4.0), LDNOOBW (CC BY 4.0), the nudity model's licence.
- Secrets: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`, public by design) come from `local.properties` into `BuildConfig`; never the secret key. CI builds with placeholders.
- Build lean (16 GB PC): `gradle.properties` sets `org.gradle.jvmargs=-Xmx2g`, `org.gradle.workers.max=1`, `kotlin.compiler.execution.strategy=in-process`. Run tests and `lintDebug` as separate Gradle runs; `./gradlew --stop` first if memory is low.
- LF line endings; Robolectric tests use `@Config(sdk = [35])` and the test JVM gets `-Djavax.net.ssl.trustStoreType=Windows-ROOT` on Windows (corporate proxy).

## Review Focus

1. **Midnight while the app is open** — at 00:00 UTC the Today screen must move to the new trio on its own, and a puzzle opened before midnight keeps working (the server grants 10 minutes). (Task 6 test `rolls over at midnight utc`.)
2. **Network drop or 503 mid-puzzle** — typed text, placed glyph tiles and the Bridge chain stay on screen with a retry message; nothing is lost or double-counted. (Tasks 7–9 tests `keeps the draft when the call fails`.)
3. **Double tap on a submit button** — one request only; the button is disabled while a call is in flight. (Tasks 7–9 tests `ignores a second submit while busy`.)
4. **Signing in after playing signed out** — today's progress stays (anonymous user linked to the email); a returning player on a new phone signs in to their old account instead. (Task 5 test `falls back to plain sign-in when the email is taken`, Task 11 test `keeps today's attempts after linking`.)
5. **Rotation or process death mid-puzzle** — the unsent draft (rule item, glyph answer, Bridge words) comes back from `SavedStateHandle`. (Tasks 7–9 tests `restores the draft from saved state`.)

---

## File Structure

```
DailyTrio/
  settings.gradle.kts  build.gradle.kts  gradle.properties  gradlew  gradlew.bat
  gradle/libs.versions.toml  gradle/wrapper/*
  .github/workflows/android.yml          shared tests, app unit tests, assembleDebug, lintDebug
  shared/build.gradle.kts                kotlin("jvm") + serialization
  shared/src/main/kotlin/com/mcosta/dailytrio/core/
    model/Play.kt                        Kind, Status, publics, AttemptView, Hint, Explanation, verdicts
    model/Account.kt                     Profile, BoardRow, MyStats, BlockedPlayer
    play/PlayApi.kt  play/HttpPlayApi.kt play/GameError.kt
    account/AccountApi.kt  account/SupabaseAccount.kt  account/AccountError.kt
    game/WordIndex.kt  game/BridgeDraft.kt  game/GlyphGeometry.kt  game/Days.kt
    avatar/Avatars.kt  avatar/PhotoPolicy.kt
  shared/src/test/kotlin/...             JUnit; fixtures in shared/src/test/resources/fixtures/*.json
  androidApp/build.gradle.kts            copies data/bridge/words.txt + data/common-words.txt into generated assets
  androidApp/src/main/kotlin/com/mcosta/dailytrio/
    MainActivity.kt  AppContainer.kt  DailyTrioApp.kt (NavHost + bottom bar)
    ui/theme/*  ui/common/*  (AvatarImage, GlyphView, ErrorBanner, Countdown)
    today/  rule/  glyph/  bridge/  board/  profile/  photo/  about/
  androidApp/src/main/res/values/strings.xml
  androidApp/src/test/kotlin/...         ViewModel tests (JVM) + a few Robolectric Compose tests
```

## Shared interfaces (defined in Tasks 2–5, used by every screen)

```kotlin
// core/model/Play.kt — JSON names exactly as the backend sends them
@Serializable enum class Kind { @SerialName("secret_rule") SECRET_RULE, @SerialName("glyph") GLYPH, @SerialName("bridge") BRIDGE }
@Serializable enum class Status { @SerialName("playing") PLAYING, @SerialName("solved") SOLVED, @SerialName("failed") FAILED, @SerialName("gave_up") GAVE_UP }
data class SecretRulePublic(val domain: String /* "word"|"number" */, val examples: List<RuleTest>, val checkItems: List<String>)
data class RuleTest(val item: String, val fits: Boolean)
data class GlyphPublic(val examples: List<GlyphExample>, val target: List<Int>, val tiles: List<String>)
data class GlyphExample(val glyphs: List<Int>, val english: List<String>)
data class BridgePublic(val start: String, val target: String, val maxLinks: Int)
sealed interface Hint { data class Text(val text: String) : Hint; data class GlyphHint(val glyph: Int, val meaning: String) : Hint }
sealed interface Explanation {
  data class Rule(val rule: String, val answers: List<Boolean>) : Explanation
  data class Glyph(val answer: List<String>, val dictionary: Map<String, Int>, val order: String) : Explanation
  data class Bridge(val examplePath: List<String>) : Explanation
}
data class AttemptView(val status: Status, val practice: Boolean, val score: Int, val hintUsed: Boolean, val hint: Hint? = null,
                       val tests: List<RuleTest>? = null, val wrongTries: Int? = null, val explanation: Explanation? = null)
sealed interface PuzzleView { val difficulty: Int; val attempt: AttemptView
  data class SecretRule(override val difficulty: Int, val public: SecretRulePublic, override val attempt: AttemptView) : PuzzleView
  data class Glyph(override val difficulty: Int, val public: GlyphPublic, override val attempt: AttemptView) : PuzzleView
  data class Bridge(override val difficulty: Int, val public: BridgePublic, override val attempt: AttemptView) : PuzzleView }
data class DayView(val date: String, val puzzles: List<PuzzleView>)
sealed interface Verdict {
  data class RuleTested(val item: String, val fits: Boolean) : Verdict          // rule_test
  data class Correct(val correct: Boolean) : Verdict                          // rule_classify, glyph_submit
  data class Link(val result: String /* valid|invalid|unknown_word */) : Verdict // bridge_link {"link": ...}
  data class Chain(val ok: Boolean, val links: Int?, val reason: String?, val at: Int?) : Verdict // bridge_submit
}
data class ActionResult(val attempt: AttemptView, val verdict: Verdict?)

// core/play/PlayApi.kt
interface PlayApi {
  suspend fun today(): DayView
  suspend fun day(date: String): DayView
  suspend fun ruleTest(date: String, item: String): ActionResult
  suspend fun ruleClassify(date: String, answers: List<Boolean>): ActionResult
  suspend fun glyphSubmit(date: String, tokens: List<String>): ActionResult
  suspend fun bridgeLink(date: String, from: String, to: String): ActionResult
  suspend fun bridgeSubmit(date: String, chain: List<String>): ActionResult
  suspend fun hint(date: String, kind: Kind): ActionResult
  suspend fun giveUp(date: String, kind: Kind): ActionResult
}
// core/play/GameError.kt — thrown by PlayApi and AccountApi calls to functions
sealed class GameError : Exception() { object InvalidItem; object BadRequest; object NoPuzzle; object FutureDay; object Finished;
  object NotGenerated; object Unauthorized; object AuthUnavailable; object Conflict; object Network; data class Unknown(val status: Int, val code: String?) }

// core/model/Account.kt
data class Profile(val userId: String, val username: String, val avatarBuiltin: Int, val photoPath: String?, val photoHidden: Boolean, val usernameHidden: Boolean)
data class BoardRow(val rank: Int, val userId: String, val username: String, val avatarBuiltin: Int, val photoUrl: String?, val score: Int, val streak: Int, val isMe: Boolean)
data class MyStats(val todayScore: Int?, val total: Int, val currentStreak: Int, val bestStreak: Int, val todayRank: Int?, val allTimeRank: Int?)
data class BlockedPlayer(val userId: String, val username: String)
enum class ReportWhat(val wire: String) { PHOTO("photo"), USERNAME("username") }

// core/account/AccountApi.kt
data class SessionState(val userId: String?, val isAnonymous: Boolean, val email: String?)
enum class CodeMode { LINK, SIGN_IN }
interface AccountApi {
  val session: StateFlow<SessionState>
  suspend fun ensureSession()                     // anonymous sign-in when there is no session
  suspend fun accessToken(forceRefresh: Boolean = false): String
  suspend fun sendCode(email: String): CodeMode   // CodeMode.LINK (anonymous user gets the email) or CodeMode.SIGN_IN
  suspend fun verifyCode(email: String, code: String, mode: CodeMode)
  suspend fun signOut()                           // then a fresh anonymous session
  suspend fun myProfile(): Profile?               // null = signed in but no username yet
  suspend fun claimUsername(name: String): Profile
  suspend fun setAvatarBuiltin(id: Int): Profile  // also removes the Storage photo file
  suspend fun uploadPhoto(jpeg: ByteArray): Profile
  suspend fun boardToday(limit: Int = 50): List<BoardRow>
  suspend fun boardAllTime(limit: Int = 50): List<BoardRow>
  suspend fun myStats(): MyStats?                 // null for anonymous players
  suspend fun report(target: String, what: ReportWhat)
  suspend fun block(target: String); suspend fun unblock(target: String); suspend fun myBlocks(): List<BlockedPlayer>
  suspend fun deleteAccount(): Boolean            // returns photoRemoved
}
// core/account/AccountError.kt — server exception names mapped 1:1
enum class AccountError { NOT_SIGNED_IN, INVALID_USERNAME, USERNAME_BLOCKED, USERNAME_TAKEN, INVALID_AVATAR, NO_PHOTO, NO_PROFILE, BAD_REQUEST, EMAIL_TAKEN, BAD_CODE, NETWORK, UNKNOWN }
class AccountException(val error: AccountError) : Exception()
```

---

### Task 1: Gradle build, app skeleton, CI

**Files:**
- Create: `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties`, `gradle/libs.versions.toml`, `gradle/wrapper/*`, `gradlew`, `gradlew.bat` (copy the wrapper from MyBooks NG), `shared/build.gradle.kts`, `shared/src/main/kotlin/com/mcosta/dailytrio/core/Version.kt`, `shared/src/test/kotlin/com/mcosta/dailytrio/core/VersionTest.kt`, `androidApp/build.gradle.kts`, `androidApp/src/main/AndroidManifest.xml`, `androidApp/src/main/kotlin/com/mcosta/dailytrio/MainActivity.kt`, `androidApp/src/main/res/values/strings.xml`, `androidApp/src/test/kotlin/com/mcosta/dailytrio/AssetsTest.kt`, `.github/workflows/android.yml`
- Modify: `.gitignore` (add `build/`, `.gradle/`, `local.properties`, `*.hprof`, `hs_err_pid*.log`, `replay_pid*.log`), `README.md` (build section)

**Interfaces:**
- Produces: `BuildConfig.SUPABASE_URL`, `BuildConfig.SUPABASE_PUBLISHABLE_KEY` (from `local.properties`, placeholders `https://example.invalid` / `missing` when absent); assets `words.txt` and `common-words.txt` in the APK, generated at build time from `data/bridge/words.txt` and `data/common-words.txt` (never copied into the source tree).

- [ ] **Step 1: Write the failing tests.** `VersionTest`: `assertEquals("Daily Trio", APP_NAME)`. `AssetsTest` (Robolectric): opening `words.txt` and `common-words.txt` from `context.assets` gives more than 25,000 and more than 10,000 non-blank lines, and `words.txt` contains `"ocean"`.
- [ ] **Step 2:** Run `./gradlew :shared:test` — expect FAIL (no build yet / unresolved `APP_NAME`).
- [ ] **Step 3: Build files.** Plugins and versions as in Tech Stack. `:androidApp` namespace and applicationId `com.mcosta.dailytrio`, `buildFeatures { compose = true; buildConfig = true }`, Java/Kotlin target 17, `testOptions.unitTests.isIncludeAndroidResources = true`, Windows trust store line for tests as in MyBooks NG. A `copyWordAssets` `Sync` task writes both files into `build/generated/wordAssets/` and is registered with `androidComponents { onVariants { it.sources.assets?.addStaticSourceDirectory(...) } }` (or `addGeneratedSourceDirectory` with the task). `MainActivity` shows a Compose `Text(stringResource(R.string.app_name))`. `INTERNET` permission.
- [ ] **Step 4:** Run `./gradlew :shared:test`, then `./gradlew :androidApp:testDebugUnitTest`, then `./gradlew :androidApp:assembleDebug` — expect PASS / BUILD SUCCESSFUL.
- [ ] **Step 5: CI.** `android.yml` on push/PR with paths `shared/**`, `androidApp/**`, `gradle/**`, `*.gradle.kts`, `data/**`, the workflow itself: `actions/setup-java@v4` (temurin 25), `gradle/actions/setup-gradle@v4`, then the three runs above plus `./gradlew :androidApp:lintDebug`.
- [ ] **Step 6: Commit** `build: android app skeleton, shared module and CI`.

---

### Task 2: Play API models and JSON decoding

**Files:**
- Create: `shared/src/main/kotlin/com/mcosta/dailytrio/core/model/Play.kt`, `shared/src/test/kotlin/com/mcosta/dailytrio/core/model/PlayJsonTest.kt`, fixtures `shared/src/test/resources/fixtures/{today.json,rule_test.json,classify.json,glyph_wrong.json,bridge_link.json,bridge_chain_rejected.json,bridge_solved.json,hint_glyph.json,hint_text.json,gave_up_revealed.json}`

**Interfaces:**
- Produces: the `model/Play.kt` types listed under Shared interfaces, plus `object PlayJson { val json: Json; fun day(text: String): DayView; fun action(text: String, kind: Kind, action: String): ActionResult }`. `PuzzleView` is picked by the `kind` field; `Hint` is a JSON string or `{glyph, meaning}`; `Explanation` is picked by its `kind`; `Verdict` is picked by the request `action` (the reply carries no tag). `ignoreUnknownKeys = true` (the backend may add fields, e.g. `at` on Bridge replies).

- [ ] **Step 1: Fixtures.** `today.json` is a real live reply (copy from `C:\Users\mcosta\AppData\Local\Temp\claude\s\896629343249\scratchpad\today.json` if present, else capture one with the smoke script in the backend runbook step 9). Write the others by hand from `supabase/functions/play/handler.ts` (`reply`, `ruleTest`, `ruleClassify`, `glyphSubmit`, `bridgeLink`, `bridgeSubmit`, `hintFor`, `view`).
- [ ] **Step 2: Write the failing tests:**

```kotlin
@Test fun `decodes today into three typed puzzles`() { val d = PlayJson.day(fixture("today.json")); assertEquals(3, d.puzzles.size)
  assertTrue(d.puzzles[0] is PuzzleView.SecretRule); assertTrue(d.puzzles[1] is PuzzleView.Glyph); assertTrue(d.puzzles[2] is PuzzleView.Bridge) }
@Test fun `glyph hint is an object, rule hint is text`() { /* hint_glyph.json → Hint.GlyphHint(glyph=…, meaning=…); hint_text.json → Hint.Text */ }
@Test fun `bridge chain rejection keeps reason and at`() { /* Verdict.Chain(ok=false, links=null, reason="broken_link", at=2) */ }
@Test fun `revealed give up carries the explanation`() { /* status GAVE_UP, explanation is Explanation.Rule with 5 answers */ }
@Test fun `unknown fields are ignored`() { /* today.json with an extra "future" key still decodes */ }
```

- [ ] **Step 3:** Run `./gradlew :shared:test --tests '*PlayJsonTest*'` — expect FAIL.
- [ ] **Step 4:** Implement `Play.kt`. Custom `KSerializer`s only for `Hint` (string or object) and `PuzzleView` (by `kind`); `Explanation` uses `@JsonClassDiscriminator("kind")`.
- [ ] **Step 5:** Run the tests — expect PASS.
- [ ] **Step 6: Commit** `feat(shared): play API models`.

---

### Task 3: `HttpPlayApi` and error mapping

**Files:**
- Create: `shared/src/main/kotlin/com/mcosta/dailytrio/core/play/{PlayApi.kt,HttpPlayApi.kt,GameError.kt}`, `shared/src/test/kotlin/com/mcosta/dailytrio/core/play/HttpPlayApiTest.kt`

**Interfaces:**
- Consumes: `PlayJson` (Task 2).
- Produces: `class HttpPlayApi(baseUrl: String, publishableKey: String, token: suspend (forceRefresh: Boolean) -> String, client: HttpClient) : PlayApi`. Every call is `POST {baseUrl}/functions/v1/play` with headers `apikey: <publishableKey>`, `Authorization: Bearer <token>`, JSON body `{"action": …, …}` with the exact field names of the backend `Req` type. Errors map: 400 `{error}` → `invalid_item`/`bad_request`/`no_puzzle`/`future_day`/`finished`; 401 → `Unauthorized` (after one retry with `token(true)`); 409 → `Conflict`; 503 `not_generated` → `NotGenerated`; 503 `auth_unavailable` → `AuthUnavailable`; IOException/timeout → `Network`; anything else → `Unknown(status, code)`.

- [ ] **Step 1: Write the failing tests** with Ktor `MockEngine`:

```kotlin
@Test fun `sends action body and both headers`() { /* ruleTest("2026-12-14","apple") → body {"action":"rule_test","date":"2026-12-14","item":"apple"}, apikey + Bearer */ }
@Test fun `retries once with a refreshed token on 401`() { /* first 401, second 200; token(false) then token(true) called; result decoded */ }
@Test fun `second 401 becomes Unauthorized`() {}
@Test fun `maps each error code`() { /* table: 400 invalid_item → InvalidItem … 503 auth_unavailable → AuthUnavailable, 409 → Conflict */ }
@Test fun `io failure becomes Network`() {}
```

- [ ] **Step 2:** Run `./gradlew :shared:test --tests '*HttpPlayApiTest*'` — expect FAIL.
- [ ] **Step 3:** Implement. Request timeout 15 s (`HttpTimeout`).
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(shared): play client with error mapping`.

---

### Task 4: Game helpers — autocomplete, Bridge draft, glyph geometry, day maths

**Files:**
- Create: `shared/src/main/kotlin/com/mcosta/dailytrio/core/game/{WordIndex.kt,BridgeDraft.kt,GlyphGeometry.kt,Days.kt}` and a test file beside each under `shared/src/test/...`

**Interfaces:**
- Produces:
  - `class WordIndex(all: List<String>, common: Set<String>) { fun suggest(prefix: String, limit: Int = 8): List<String>; operator fun contains(word: String): Boolean }` — input trimmed and lowercased; prefix matches, common words first, then alphabetical; empty prefix → empty list.
  - `data class BridgeDraft(val start: String, val target: String, val words: List<String> = listOf(start)) { val links: Int; val isComplete: Boolean /* last == target */; val canAdd: Boolean /* !isComplete && links < 4 */; fun add(word: String): BridgeDraft; fun undo(): BridgeDraft /* never removes start */; val last: String }` — `add` throws `IllegalStateException` when `!canAdd`, `IllegalArgumentException` for a word already in the chain.
  - `object GlyphGeometry { val EDGES: List<Pair<Int, Int>>; fun dot(i: Int): Pair<Int, Int> /* (col,row) on the 3×3 grid, row-major */; fun segments(glyph: Int): List<Pair<Int, Int>> }` — EDGES identical, in order, to `supabase/functions/_shared/engine/glyph/glyphs.ts`.
  - `object Days { val FIRST_DAY = "2026-12-12"; fun todayUtc(now: Instant): String; fun nextTrioAt(now: Instant): Instant /* next 00:00 UTC */; fun pastDays(today: String): List<String> /* yesterday back to FIRST_DAY */; fun revealAt(date: String): Instant /* date+1 00:10 UTC, when a give-up answer appears */; fun weekdayLabel(date: String): String /* "Monday" … */ }` (java.time).

- [ ] **Step 1: Write the failing tests:**

```kotlin
@Test fun `suggest ranks common words first`() { val idx = WordIndex(listOf("oboe","ocean","oceanic","ocelot"), setOf("ocean")); assertEquals(listOf("ocean","oceanic","ocelot"), idx.suggest(" OCE")) }
@Test fun `bridge draft stops at four links`() { /* start→a→b→c→d: canAdd false after 4 links; add throws */ }
@Test fun `bridge draft is complete at target and undo keeps start`() {}
@Test fun `edges match the backend file`() { /* read ../supabase/functions/_shared/engine/glyph/glyphs.ts, regex all "[a, b]" pairs inside EDGES, compare to GlyphGeometry.EDGES */ }
@Test fun `segments of a glyph`() { assertEquals(listOf(0 to 1, 0 to 4), GlyphGeometry.segments((1 shl 0) or (1 shl 12))) }
@Test fun `today is utc`() { assertEquals("2026-12-15", Days.todayUtc(Instant.parse("2026-12-15T01:30:00Z"))) /* 23:30 at UTC-2 */ }
@Test fun `next trio at midnight utc`() { assertEquals(Instant.parse("2026-12-16T00:00:00Z"), Days.nextTrioAt(Instant.parse("2026-12-15T23:59:59Z"))) }
@Test fun `past days stop at the first day`() { assertEquals(listOf("2026-12-13","2026-12-12"), Days.pastDays("2026-12-14")) }
@Test fun `give-up answer appears at ten past midnight utc`() { assertEquals(Instant.parse("2026-12-15T00:10:00Z"), Days.revealAt("2026-12-14")) }
```

- [ ] **Step 2:** Run `./gradlew :shared:test` — expect FAIL. **Step 3:** Implement (`WordIndex`: sorted array + binary search for the prefix range). **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(shared): autocomplete, bridge draft, glyph geometry, days`.

---

### Task 5: Account client on supabase-kt

**Files:**
- Create: `shared/src/main/kotlin/com/mcosta/dailytrio/core/model/Account.kt`, `core/account/{AccountApi.kt,SupabaseAccount.kt,AccountError.kt}`, `shared/src/test/kotlin/com/mcosta/dailytrio/core/account/SupabaseAccountTest.kt`

**Interfaces:**
- Consumes: `GameError` (Task 3) for the `delete-account` call.
- Produces: `AccountApi`, `AccountError`, `AccountException` as listed under Shared interfaces; `class SupabaseAccount(client: SupabaseClient, baseUrl: String, publishableKey: String, http: HttpClient) : AccountApi`; `fun createSupabase(url: String, key: String, engine: HttpClientEngine? = null): SupabaseClient` (Auth with `alwaysAutoRefresh`, Postgrest, Storage).
- Rules fixed here:
  - `sendCode`: anonymous session → `auth.updateUser { email = … }` and `CodeMode.LINK`; if the server answers that the email is already registered (`email_exists` / 422), fall back to `auth.signInWith(OTP) { email = …; createUser = true }` and `CodeMode.SIGN_IN`. No session or a real session → `SIGN_IN`.
  - `verifyCode`: `LINK` → `verifyEmailOtp(OtpType.Email.EMAIL_CHANGE, …)`; `SIGN_IN` → `OtpType.Email.EMAIL`. A wrong or expired code → `BAD_CODE`.
  - RPCs: `my_profile`, `claim_username(p_username)`, `set_avatar_builtin(p_id)`, `set_avatar_photo()`, `board_today(p_limit)`, `board_all_time(p_limit)`, `my_stats()`, `report_player(p_target, p_what)`, `block_player(p_target)`, `unblock_player(p_target)`, `my_blocks()`. A Postgres exception whose message is one of the backend names (`not_signed_in`, `invalid_username`, `username_blocked`, `username_taken`, `invalid_avatar`, `no_photo`, `no_profile`, `bad_request`) maps to the same `AccountError`. `my_profile` raising `no_profile` → `null`. `my_stats` for an anonymous session → `null` without a call.
  - `uploadPhoto`: `storage.from("avatars").upload("<uid>/avatar.jpg", bytes) { upsert = true; contentType = Image.JPEG }`, then `set_avatar_photo`. `setAvatarBuiltin`: RPC first, then `remove(listOf("<uid>/avatar.jpg"))`, ignoring "not found".
  - `deleteAccount`: `POST {baseUrl}/functions/v1/delete-account` with the bearer token; reply `{deleted, photoRemoved}`; then `signOut()`.
  - `BoardRow.photoUrl` stays relative here; the UI prefixes the URL (Task 10).

- [ ] **Step 1: Write the failing tests** with a `MockEngine` passed to `createSupabase`:

```kotlin
@Test fun `maps username_taken from the rpc error`() { /* PostgREST 400 {"code":"P0001","message":"username_taken"} → AccountException(USERNAME_TAKEN) */ }
@Test fun `no_profile means no profile yet`() { /* my_profile → null */ }
@Test fun `falls back to plain sign-in when the email is taken`() { /* anonymous session; PUT /auth/v1/user → 422 email_exists; then POST /auth/v1/otp; returns CodeMode.SIGN_IN */ }
@Test fun `link mode verifies as email change`() { /* verifyCode(LINK) posts /auth/v1/verify with type=email_change */ }
@Test fun `switching to a built-in avatar removes the photo file`() { /* rpc set_avatar_builtin then DELETE storage object avatars/<uid>/avatar.jpg */ }
@Test fun `board rows decode`() { /* board_today JSON array → BoardRow list, photo_url kept relative */ }
```

- [ ] **Step 2:** Run `./gradlew :shared:test --tests '*SupabaseAccountTest*'` — expect FAIL. **Step 3:** Implement. **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(shared): account client — sign-in, profile, boards, moderation, delete`.

---

### Task 6: App shell, theme, Today screen, practice days

**Files:**
- Create: `androidApp/src/main/kotlin/com/mcosta/dailytrio/{AppContainer.kt,DailyTrioApp.kt}`, `ui/theme/{Color.kt,Theme.kt,Type.kt}`, `ui/common/{ErrorBanner.kt,Countdown.kt,KindStyle.kt}`, `today/{TodayViewModel.kt,TodayScreen.kt,PracticeScreen.kt}`, tests `androidApp/src/test/kotlin/com/mcosta/dailytrio/today/TodayViewModelTest.kt`, `today/TodayScreenTest.kt` (Robolectric)
- Modify: `MainActivity.kt`, `strings.xml`

**Interfaces:**
- Consumes: `PlayApi`, `AccountApi`, `Days`.
- Produces: `class AppContainer(context: Context) { val play: PlayApi; val account: AccountApi; val words: WordIndex /* lazy, from assets */; val clock: () -> Instant }`. Routes: `today`, `board`, `profile` (bottom bar), `puzzle/{date}/{kind}`, `practice`, `about`. `TodayUiState(date: String?, puzzles: List<PuzzleView>, dayScore: Int, streak: Int?, nextTrioAt: Instant?, loading: Boolean, error: GameError?)`. `TodayViewModel(play, account, clock)` with `refresh()`; it calls `account.ensureSession()` before the first load. Puzzle screens get `date` and `kind` from the route; each puzzle ViewModel loads its `PuzzleView` with `play.day(date)` (the backend's `day` action also serves today) and picks the one with its kind.
- Look (builder's call, recorded here): warm paper background, ink text, one accent per kind — Secret Rule teal `#1F7A74`, Glyph plum `#6B3E75`, Bridge amber `#B86E12` — with a dark theme; cards show kind, weekday difficulty ("Saturday · 6/7"), status and score.

- [ ] **Step 1: Write the failing tests:**

```kotlin
@Test fun `loads today after ensuring a session`() { /* fake account records ensureSession before play.today */ }
@Test fun `day score sums the three attempts`() {}
@Test fun `rolls over at midnight utc`() { /* clock 23:59:59 → load "2026-12-14"; advance to 00:00:01 and tick → play.today called again, date "2026-12-15" */ }
@Test fun `not generated shows a retry message`() { /* play.today throws NotGenerated → error set, puzzles empty */ }
```
Robolectric `TodayScreenTest`: three cards with their kind names; tapping the Glyph card navigates to `puzzle/<date>/glyph`.

- [ ] **Step 2:** Run `./gradlew :androidApp:testDebugUnitTest --tests '*today*'` — expect FAIL. **Step 3:** Implement (rollover: a coroutine delays until `nextTrioAt` + 2 s, then refreshes; also refresh on `ON_RESUME`). Practice screen lists `Days.pastDays(today)`; a past day opens the same puzzle routes with a "Practice — scores nothing" banner. **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(app): shell, theme, today and practice`.

---

### Task 7: Secret Rule screen

**Files:**
- Create: `androidApp/src/main/kotlin/com/mcosta/dailytrio/rule/{RuleViewModel.kt,RuleScreen.kt}`, `ui/common/PuzzleChrome.kt` (hint button, give-up dialog, result and explanation panel shared by Tasks 7–9), test `androidApp/src/test/kotlin/com/mcosta/dailytrio/rule/RuleViewModelTest.kt`

**Interfaces:**
- Consumes: `PlayApi.ruleTest/ruleClassify/hint/giveUp`, `PuzzleView.SecretRule`.
- Produces: `RuleViewModel(play, date, savedState: SavedStateHandle)`; state `RuleUiState(view, itemDraft, classifying: Boolean, answers: List<Boolean?>, busy, error)`; `PuzzleChrome(attempt: AttemptView, kind: Kind, revealAt: Instant /* Days.revealAt(date) */, onHint, onGiveUp, content)` — after a give-up without an explanation it says the answer appears at 00:10 UTC (shown in local time).
- Flow: examples (✓/✗), a text field "Test an item" (keyboard number pad when `domain == "number"`), the list of tests; "I know it" switches to five check items each with Fits / Doesn't fit; submit sends all five. `invalid_item` shows "Not a valid item — it didn't count" and keeps the text. Tests counter "n tests".

- [ ] **Step 1: Write the failing tests:**

```kotlin
@Test fun `a tested item is added and the field clears`() {}
@Test fun `invalid item keeps the text and costs nothing`() { /* InvalidItem → itemDraft unchanged, tests unchanged, message set */ }
@Test fun `keeps the draft when the call fails`() { /* Network → itemDraft kept, error Network */ }
@Test fun `ignores a second submit while busy`() { /* two classify() calls before the first returns → play.ruleClassify called once */ }
@Test fun `classify needs all five answers`() { /* submit disabled while any answer is null */ }
@Test fun `restores the draft from saved state`() { /* SavedStateHandle("itemDraft" to "moss", "answers" to …) */ }
```

- [ ] **Step 2:** Run `./gradlew :androidApp:testDebugUnitTest --tests '*rule*'` — expect FAIL. **Step 3:** Implement. **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(app): secret rule puzzle`.

---

### Task 8: Glyph screen

**Files:**
- Create: `androidApp/src/main/kotlin/com/mcosta/dailytrio/glyph/{GlyphViewModel.kt,GlyphScreen.kt}`, `ui/common/GlyphView.kt`, test `androidApp/src/test/kotlin/com/mcosta/dailytrio/glyph/GlyphViewModelTest.kt`

**Interfaces:**
- Consumes: `GlyphGeometry.segments`, `PlayApi.glyphSubmit/hint/giveUp`, `PuzzleChrome` (Task 7).
- Produces: `@Composable fun GlyphView(glyph: Int, size: Dp, color: Color)` (Canvas: faint 3×3 dots, drawn edges as round-capped strokes); `GlyphViewModel(play, date, savedState)`; state `GlyphUiState(view, answer: List<String>, busy, error, lastWrong: Boolean)`.
- Flow: four example rows (glyphs above their English words), the target row, an answer row, the tile bank. Tapping a tile appends it (tiles can be used more than once); tapping an answer word removes it. "Check" sends the tokens; wrong → shake + "Not quite — n of 5 tries left" (from `wrongTries`), the answer stays for editing. The glyph hint draws the glyph with its meaning. The explanation shows the dictionary as glyph–word pairs and the word order.

- [ ] **Step 1: Write the failing tests:** `tiles append and answer words remove`, `wrong answer keeps the answer and shows tries left`, `keeps the draft when the call fails`, `ignores a second submit while busy`, `restores the draft from saved state`, `check is disabled for an empty answer`.
- [ ] **Step 2:** Run `./gradlew :androidApp:testDebugUnitTest --tests '*glyph*'` — expect FAIL. **Step 3:** Implement. **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(app): glyph puzzle`.

---

### Task 9: Bridge screen

**Files:**
- Create: `androidApp/src/main/kotlin/com/mcosta/dailytrio/bridge/{BridgeViewModel.kt,BridgeScreen.kt}`, test `androidApp/src/test/kotlin/com/mcosta/dailytrio/bridge/BridgeViewModelTest.kt`

**Interfaces:**
- Consumes: `WordIndex`, `BridgeDraft`, `PlayApi.bridgeLink/bridgeSubmit/hint/giveUp`, `PuzzleChrome`.
- Produces: `BridgeViewModel(play, words: WordIndex, date, savedState)`; state `BridgeUiState(view, draft: BridgeDraft, input: String, suggestions: List<String>, busy, message: String?, error)`.
- Flow: START at the top, TARGET at the bottom, the chain between. The field suggests up to 8 words while typing (only from `WordIndex`). "Add" calls `bridgeLink(last, word)`: `valid` → append; `invalid` → "No link between X and Y — try another word" (free); `unknown_word` → "Not in the word list". Adding the target word completes the chain and sends `bridgeSubmit(draft.words)` at once; a rejected chain shows its reason and keeps the draft. Undo removes the last word. Links counter "n / 4". When `canAdd` is false and the chain is incomplete, a hint says to undo. The explanation shows `examplePath`.

- [ ] **Step 1: Write the failing tests:** `valid link appends the word`, `rejected link costs nothing and keeps the input`, `adding the target submits the chain`, `rejected chain keeps the draft and shows the reason`, `suggestions come from the word index`, `keeps the draft when the call fails`, `ignores a second submit while busy`, `restores the draft from saved state`.
- [ ] **Step 2:** Run `./gradlew :androidApp:testDebugUnitTest --tests '*bridge*'` — expect FAIL. **Step 3:** Implement. **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(app): bridge puzzle`.

---

### Task 10: Built-in avatars and the leaderboard

**Files:**
- Create: `shared/src/main/kotlin/com/mcosta/dailytrio/core/avatar/Avatars.kt`, its test; `androidApp/src/main/kotlin/com/mcosta/dailytrio/ui/common/AvatarImage.kt`, `board/{BoardViewModel.kt,BoardScreen.kt}`, test `androidApp/src/test/kotlin/com/mcosta/dailytrio/board/BoardViewModelTest.kt`

**Interfaces:**
- Consumes: `AccountApi.boardToday/boardAllTime/report/block/myStats`, `BuildConfig.SUPABASE_URL`.
- Produces: `data class AvatarSpec(val id: Int, val background: Long, val face: Long, val shape: FaceShape, val eyes: Eyes, val mouth: Mouth, val extra: Extra)` with small enums, `val BUILTIN_AVATARS: List<AvatarSpec>` (24, ids 1..24, all distinct — a fixed table the website will port later); `fun photoUrl(base: String, relative: String): String` (joins without a double slash); `@Composable fun AvatarImage(builtin: Int, photoUrl: String?, size: Dp)` (Coil for a photo, falls back to the built-in drawing on error; built-ins drawn on Canvas from the spec, no image files).
- Board: tabs Today / All time; rows rank, avatar, username, score, streak (all-time shows total); the own row highlighted (`isMe`). Signed-out players see the board plus "Sign in to appear here". A row's menu (not on the own row, only for signed-in players): Report photo, Report username, Block. Blocking reloads the board. Report confirms with "Thanks — we'll look at it".

- [ ] **Step 1: Write the failing tests:** shared `24 distinct built-in avatars with ids 1 to 24`, `photo url joins without a double slash`; app `today tab loads board_today`, `block reloads the board`, `anonymous players cannot report or block`, `own row has no menu`.
- [ ] **Step 2:** Run `./gradlew :shared:test`, then `./gradlew :androidApp:testDebugUnitTest --tests '*board*'` — expect FAIL. **Step 3:** Implement. **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(app): built-in avatars and leaderboard`.

---

### Task 11: Profile — sign-in, username, avatar choice, blocks, delete account, about

**Files:**
- Create: `androidApp/src/main/kotlin/com/mcosta/dailytrio/profile/{ProfileViewModel.kt,ProfileScreen.kt,SignInScreen.kt,UsernameScreen.kt,AvatarPickerScreen.kt,BlockedScreen.kt}`, `about/AboutScreen.kt`, test `androidApp/src/test/kotlin/com/mcosta/dailytrio/profile/ProfileViewModelTest.kt`

**Interfaces:**
- Consumes: `AccountApi` (all of it), `BUILTIN_AVATARS`, `AvatarImage`.
- Produces: `ProfileViewModel(account, savedState)`; state `ProfileUiState(session, profile, stats, email, code, codeMode: CodeMode?, termsAccepted, busy, error: AccountError?)`.
- Flow: signed out → "Sign in to join the leaderboard": email field, a required checkbox "I accept the Terms" (links to `https://marioruidacosta.github.io/DailyTrio/terms.html`), "Send code", then a 6-digit code field. After sign-in with no profile → username screen (regex check on the phone, server errors shown: taken / not allowed / invalid). Signed in → avatar, username (edit), stats (today, total, current and best streak, ranks), "Change avatar" (24 built-ins grid + "Use a photo", Task 12), "Blocked players" (list with Unblock), "Sign out", "Delete account" (confirm dialog that says it cannot be undone; then signed out). About: version, how each puzzle works, attributions (Global Constraints), links to privacy, terms and delete-account pages.

- [ ] **Step 1: Write the failing tests:** `send code needs a valid email and accepted terms`, `keeps today's attempts after linking` (fake account in LINK mode: after `verifyCode` the same user id stays, `play.today` not reset), `wrong code shows bad code and keeps the email`, `no profile after sign-in opens the username step`, `username taken keeps the name for editing`, `delete account signs out and returns to anonymous`.
- [ ] **Step 2:** Run `./gradlew :androidApp:testDebugUnitTest --tests '*profile*'` — expect FAIL. **Step 3:** Implement. **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(app): profile, sign-in, avatars, blocks, delete account, about`.

---

### Task 12: Photo avatar with on-device nudity check

**Files:**
- Create: `shared/src/main/kotlin/com/mcosta/dailytrio/core/avatar/PhotoPolicy.kt` + test, `androidApp/src/main/kotlin/com/mcosta/dailytrio/photo/{PhotoPrep.kt,NudityCheck.kt,PhotoViewModel.kt,PhotoScreen.kt}`, `androidApp/src/main/assets/nsfw.tflite`, `tools/nsfw/README.md` (where the model came from and how to rebuild it), test `androidApp/src/test/kotlin/com/mcosta/dailytrio/photo/PhotoViewModelTest.kt`
- Modify: `data/ATTRIBUTION.md`, `AboutScreen.kt`, `gradle/libs.versions.toml`

**Interfaces:**
- Consumes: `AccountApi.uploadPhoto`.
- Produces: `object PhotoPolicy { const val SIZE = 256; const val MAX_BYTES = 204_800; fun refused(scores: Map<String, Float>): Boolean }` — refused when `porn + hentai >= 0.5` or `sexy >= 0.7` (builder's call, recorded here); `interface NudityCheck { suspend fun scores(bitmap: Bitmap): Map<String, Float> }` with `LiteRtNudityCheck(context)`; `fun prepare(bitmap: Bitmap): ByteArray` in `PhotoPrep` (centre square crop, scale to 256, JPEG quality from 90 down in steps of 10 until ≤ `MAX_BYTES`, EXIF rotation applied).
- Model: GantMan `nsfw_model` MobileNetV2 224 (MIT; classes drawings, hentai, neutral, porn, sexy; input 224×224 RGB scaled to [0,1]). Use a published `.tflite` only if its source and MIT licence are clear; otherwise convert the release's SavedModel in a throwaway Python venv and document the commands in `tools/nsfw/README.md`. Record the source URL, licence and SHA-256 in `data/ATTRIBUTION.md`. Keep the file under 10 MB. **If neither works, stop and report** — the owner decides.
- Flow: Photo Picker (`PickVisualMedia`, no permission), a circular preview, "Use this photo" → prepare → check → refused: "This photo can't be used" (nothing uploaded); accepted → upload → back to the profile.

- [ ] **Step 1: Write the failing tests:** shared `refuses at the thresholds` (porn 0.3 + hentai 0.2 → true; sexy 0.69 → false; sexy 0.7 → true); app `refused photo is never uploaded`, `accepted photo uploads once`, `upload failure keeps the chosen photo`. A Robolectric test: `prepare` of a 2000×1500 bitmap gives a 256×256 JPEG of at most 204,800 bytes.
- [ ] **Step 2:** Run `./gradlew :shared:test`, then `./gradlew :androidApp:testDebugUnitTest --tests '*photo*'` — expect FAIL. **Step 3:** Implement (fake `NudityCheck` in tests). **Step 4:** Run — expect PASS. Run `./gradlew :androidApp:assembleDebug` and check the APK size stays under 30 MB.
- [ ] **Step 5: Commit** `feat(app): photo avatar with on-device nudity check`.

---

### Task 13: On the owner's phone (owner + agent)

**Files:**
- Modify: `README.md` (how to build, install and configure `local.properties`), `docs/supabase-setup.md` only if a backend step was missing.

- [ ] **Step 1:** Check `local.properties` has `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (by name only; the publishable key may be fetched with `npx supabase projects api-keys`, never the secret key). Build `./gradlew :androidApp:assembleDebug`.
- [ ] **Step 2: Ask the owner** to connect the phone; install with `adb install -r androidApp/build/outputs/apk/debug/androidApp-debug.apk`.
- [ ] **Step 3: Owner plays** today's trio signed out, then signs in with their email code, picks a username and a photo, and checks the Today board shows them. Agent watches `adb logcat` for crashes and fixes what breaks (each fix with a test).
- [ ] **Step 4:** Delete every test account created during the check (Supabase Auth users other than the owner's), with the owner's OK.
- [ ] **Step 5: Commit** `docs: build and install the android app`.

---

## Addendum (2026-12-13): a more appealing UI

The owner played the app on the phone (Task 13) and asked for a richer look. Approved: all six ideas below, before the PR. They keep every Global Constraint: strings in `strings.xml`, no score computed on the phone, lean build. Shared visual rules for Tasks 14–18:

- Puzzle colours stay: Secret Rule teal `#1F7A74`, Glyph plum `#6B3E75`, Bridge amber `#B86E12` (from `KindStyle`). Each has a light container tint for cards and a dark-mode variant.
- Display font **Space Grotesk** (titles, numbers, puzzle names) through Compose downloadable Google Fonts (`androidx.compose.ui:ui-text-google-fonts`, provider `com.google.android.gms.fonts`, certs in `res/values/font_certs.xml`); body text stays the system font. If the provider is missing, the app falls back to the system font with no crash.
- Motion respects the system "remove animations" setting (`Settings.Global.ANIMATOR_DURATION_SCALE == 0` → no animation). Haptics use `LocalHapticFeedback` (no `VIBRATE` permission).

### Task 14: Today screen and typography

**Files:**
- Modify: `ui/theme/{Color.kt,Theme.kt,Type.kt}`, `ui/common/KindStyle.kt`, `today/TodayScreen.kt`, `res/values/strings.xml`, `androidApp/build.gradle.kts`, `gradle/libs.versions.toml`
- Create: `res/values/font_certs.xml`, `today/TodayCards.kt` (or similar), test `androidApp/src/test/kotlin/com/mcosta/dailytrio/today/TodaySummaryTest.kt`

**Interfaces:**
- Produces: `fun todaySummary(day: DayView): TodaySummary` (pure; `done` = puzzles whose status is not PLAYING, `total` = 3, `score` = sum of the server's `attempt.score`, per-kind status) used by Today and by Task 17; `AppTypography` using Space Grotesk for display/headline/title styles.
- Layout: header (app name + weekday/date), a progress ring "n / 3" beside the countdown to the next trio (the countdown is the hero number), then three large cards, one per puzzle, in its colour: icon, name, one-line description, status chip — "Play" (PLAYING, no move yet), "Continue" (PLAYING with progress), "Solved ✓", "Failed", "Gave up". Footer: "Today n pts" and, when signed in, "🔥 n-day streak" (from `myStats`; hidden for anonymous). Practice entry stays.

- [ ] **Step 1: Failing tests:** `summary counts finished puzzles`, `summary score is the server's sum`, `status chip per puzzle state` (pure mapping function).
- [ ] **Step 2–4:** RED, implement, GREEN; keep `TodayScreenTest` green (update its selectors if text changed).
- [ ] **Step 5: Commit** `feat(app): richer today screen and display font`.

### Task 15: Motion and haptics in the puzzles

**Files:** Modify `rule/RuleScreen.kt`, `glyph/GlyphScreen.kt`, `bridge/BridgeScreen.kt`, `ui/common/PuzzleChrome.kt`; create `ui/common/Motion.kt` (shared helpers: `rememberReduceMotion()`, `Modifier.shake(trigger: Int)`, a small `SolveBurst` composable drawn on Canvas — no Lottie, no new dependency).

- Solve: a short burst of particles in the puzzle colour around the result panel + `HapticFeedbackType.LongPress`. Wrong (rule fail, wrong glyph try, rejected link/chain): shake keyed on a counter (fixes the Task 8 minor "shake doesn't replay on a repeated wrong guess") + `HapticFeedbackType.TextHandleMove`. Glyph tiles flip in when placed; Bridge chain links slide/fade in when added.
- Tests: `reduce motion disables animation` (pure helper given a scale), a Robolectric test that the wrong-answer counter increments on a repeated identical wrong Glyph guess (VM exposes `wrongPulse: Int`).
- Commit `feat(app): solve burst, shake and haptics`.

### Task 16: Leaderboard polish

**Files:** Modify `board/BoardScreen.kt`, `board/BoardViewModel.kt`, test `BoardViewModelTest.kt`.

- Top 3 shown as a podium (2-1-3, bigger avatar for 1st, gold/silver/bronze rings); rows 4+ as a list. Avatars get a ring in the player's position colour; streak shown as "🔥 n". When the own row (`isMe`) is not on screen (scrolled out or not in the list returned), a pinned bar at the bottom shows it (if the server returned it).
- Tests: `podium takes the first three rows`, `pinned own row when outside the visible range` (pure split/visibility helpers).
- Commit `feat(app): podium and pinned own row`.

### Task 17: Shareable result

**Files:** Create `today/ShareText.kt` + test `ShareTextTest.kt`; modify `today/TodayScreen.kt` (Share button once all three puzzles are finished, i.e. no PLAYING), strings.

- `fun shareText(day: DayView, streak: Int?): String` → e.g. `Daily Trio #2 ✓✗✓ 24 pts 🔥5` then a newline and the store/web link `https://marioruidacosta.github.io/DailyTrio/`. Number = days since `Days.FIRST_DAY` + 1. Marks in fixed order Secret Rule, Glyph, Bridge: SOLVED ✓, FAILED ✗, GAVE_UP ➖. No answers, no hints in the text. Streak part only when signed in. Practice days cannot be shared. Sent with `Intent.ACTION_SEND` (`text/plain`) through `Intent.createChooser`.
- Tests: `first day is number 1`, `marks follow the fixed order`, `no streak when anonymous`, `practice days are not shareable`.
- Commit `feat(app): share today's result`.

### Task 18: App icon and splash

**Files:** Create `res/drawable/ic_launcher_foreground.xml` (vector: three overlapping rounded shapes in teal, plum and amber forming a trio), `res/drawable/ic_launcher_background.xml` (solid or soft gradient), `res/mipmap-anydpi-v26/{ic_launcher.xml,ic_launcher_round.xml}` (adaptive, with `<monochrome>` for themed icons), legacy PNG fallbacks not needed (minSdk 26); modify `AndroidManifest.xml` (`android:icon`, `android:roundIcon`), themes for `androidx.core:core-splashscreen` (`Theme.DailyTrio.Starting`, icon = foreground, background = app background, `postSplashScreenTheme`), `MainActivity.installSplashScreen()`.
- Check: `lintDebug` clean (no icon warnings), `assembleDebug`, screenshot of the launcher icon and splash on the owner's phone in Task 13's re-check.
- Commit `feat(app): app icon and splash screen`.
