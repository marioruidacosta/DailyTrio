# Brainshelf

Backend for Brainshelf, a daily puzzle game with three puzzles a day (Secret Rule, Glyph, Bridge). Internal names keep `dailytrio`. It runs on Supabase (Postgres, Auth, Storage, Edge Functions). Puzzle engines are pure TypeScript run by Deno, both for server-side judging and for the daily generator.

Design: `docs/superpowers/specs/2026-12-12-daily-trio-design.md`.

## Tests

Install Deno 2.x, then run:

```
deno task test
```

## Android app

Two Gradle modules: `:shared` (plain Kotlin/JVM rules and clients) and `:androidApp` (Jetpack Compose). Needs Java 25 and the Android SDK (`sdk.dir` in `local.properties`, git-ignored).

Add the Supabase settings to `local.properties` (the publishable key only, never the secret key). Without them the build uses placeholders and the app cannot reach the backend:

```
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

The publishable key is listed by `npx supabase projects api-keys --project-ref <project>`. That command also prints the secret keys, so copy only the `sb_publishable_` one.

Run each in its own Gradle invocation (the build is tuned for a 16 GB PC):

```
./gradlew :shared:test
./gradlew :androidApp:testDebugUnitTest
./gradlew :androidApp:assembleDebug
./gradlew :androidApp:lintDebug
```

### Install on a phone

1. On the phone, turn on Developer options (Settings → About phone → tap "Build number" 7 times), then turn on "USB debugging".
2. Connect it by USB and accept the "Allow USB debugging?" prompt.
3. Check that it is listed, then install the debug build:

```
adb devices
adb install -r androidApp/build/outputs/apk/debug/androidApp-debug.apk
```

`adb` is in `<sdk.dir>/platform-tools`. To watch for crashes while testing, run `adb logcat AndroidRuntime:E *:F`.

Notes:

- The Supabase project decides the sign-in code length (6 to 10 digits); the app accepts any of them.
- The photo nudity check runs on the phone (`androidApp/src/main/assets/nsfw.tflite`); see `tools/nsfw/README.md` for where the model comes from.
- The display font (Space Grotesk) is downloaded through Google Play services; phones without it use the system font.
