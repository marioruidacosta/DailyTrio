# Daily Trio

Backend for Daily Trio, a daily puzzle game with three puzzles a day (Secret Rule, Glyph, Bridge). It runs on Supabase (Postgres, Auth, Storage, Edge Functions). Puzzle engines are pure TypeScript run by Deno, both for server-side judging and for the daily generator.

Design: `docs/superpowers/specs/2026-12-12-daily-trio-design.md`.

## Tests

Install Deno 2.x, then run:

```
deno task test
```

## Android app

Two Gradle modules: `:shared` (plain Kotlin/JVM rules and clients) and `:androidApp` (Jetpack Compose). Needs Java 25 and the Android SDK (`sdk.dir` in `local.properties`, git-ignored).

Optionally add the Supabase settings to `local.properties` (the publishable key only, never the secret key). Without them the build uses placeholders:

```
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Run each in its own Gradle invocation (the build is tuned for a 16 GB PC):

```
./gradlew :shared:test
./gradlew :androidApp:testDebugUnitTest
./gradlew :androidApp:assembleDebug
./gradlew :androidApp:lintDebug
```
