# Brainshelf

Backend for Brainshelf, a daily puzzle game with five puzzles a day (Secret Rule, Glyph, Bridge, First Line, Shelf Order). Internal names keep `dailytrio`. It runs on Supabase (Postgres, Auth, Storage, Edge Functions). Puzzle engines are pure TypeScript run by Deno, both for server-side judging and for the daily generator.

Design: `docs/superpowers/specs/2026-12-12-daily-trio-design.md`.

## Tests

Install Deno 2.x, then run:

```
deno task test
```

## Website

The game also runs as a website (React + Vite, in `web/`) at `https://marioruidacosta.github.io/DailyTrio/app/`, installable on an iPhone from Safari. It uses the same Supabase backend as the Android app.

Local dev. Put the Supabase URL and the publishable key (never the secret key) in `web/.env.local`, which is git-ignored:

```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

```
cd web
npm ci
npm run dev
```

Tests, lint and build (a production build fails without the two `VITE_` values):

```
npm test -- --run
npm run lint
npm run build
```

Deploy: the `Pages` workflow (`.github/workflows/pages.yml`) runs on every push to `main` that touches `web/`, `docs/` or the word lists, and on manual dispatch. It publishes `docs/` at the site root and the web build under `/app/`. It needs two repository variables (Settings > Secrets and variables > Actions > Variables, not secrets): `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Without them the workflow stops before deploying. Pages must be set to deploy from GitHub Actions. The owner-only admin page is at `#/admin`; see `docs/supabase-setup.md` for the `admin` function and its `ADMIN_USER_IDS` secret.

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

- The book catalogues are committed JSON: `data/books/first-lines.json` (First Line) and `data/books/shelf.json` (Shelf Order). Nothing reads the network at play or generate time. See `data/ATTRIBUTION.md` for the sources.
- To recheck the opening lines against Project Gutenberg texts (from a mirror, 1 request per 2 s, cached under `build/gutenberg/`): `deno run --allow-read --allow-write=build --allow-net tools/books/check-first-lines.ts`.
- To rebuild the Shelf Order catalogue from Wikidata (CC0): `deno run --allow-net=query.wikidata.org --allow-read=data --allow-write=data/books tools/books/build-shelf.ts`. Besides Wikidata it reads `data/books/first-lines.json` (a First Line book keeps its reviewed year), `data/books/year-overrides.json` (years Wikidata gets wrong) and `data/books/shelf-edits.json` (dropped works and fixed titles, authors and tiers), so those manual fixes survive a rerun. Review the diff of `data/books/shelf.json` before committing.
- Both tools need the network. Behind a TLS-inspecting proxy, set `DENO_TLS_CA_STORE=system`.
- The Supabase project decides the sign-in code length (6 to 10 digits); the app accepts any of them.
- The photo nudity check runs on the phone (`androidApp/src/main/assets/nsfw.tflite`); see `tools/nsfw/README.md` for where the model comes from.
- The display font (Space Grotesk) is downloaded through Google Play services; phones without it use the system font.
