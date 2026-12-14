# Brainshelf and Book Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the game to Brainshelf with a brain icon and a 1-2-3 podium, and grow the day from three puzzles to five by adding First Line and Shelf Order, from book catalogues through generator, server judging, database and Android app.

**Architecture:** Each new puzzle follows the existing pattern: an engine folder under `supabase/functions/_shared/engine/<kind>/` (`catalogue.ts` loader, `generate.ts`, `judge.ts`), scoring in `engine/score.ts`, actions in the `play` handler, a generator entry in `generator/main.ts`, then the Kotlin model in `:shared` and one screen plus view model per puzzle in `:androidApp`. Book catalogues are committed JSON under `data/books/`, built and checked by tool scripts under `tools/books/`; nothing reads the network at play or generate time. One new migration widens the kind check and makes the streak count "every puzzle stored for that date".

**Tech Stack:** Deno 2 (engine, generator, tools, `deno test`), Supabase Postgres + pgTAP (CI only, no Docker on the PC), Kotlin 2.4.21 / Compose BOM 2026.09.00 / Robolectric 4.17 (unchanged from Plan 2).

**Spec:** `docs/superpowers/specs/2026-12-13-brainshelf-book-games-design.md` (amends `docs/superpowers/specs/2026-12-12-daily-trio-design.md`). Code contract: `supabase/functions/play/handler.ts`, `supabase/functions/play/store.ts`, `shared/src/main/kotlin/com/mcosta/dailytrio/core/model/Play.kt`.

**Branch:** `brainshelf` (already created from `main` 2ee5317; the design doc is commit a257abc).

## Global Constraints

- Public name **Brainshelf** in every user-visible text; internals keep `dailytrio`/`DailyTrio` (app id `com.mcosta.dailytrio`, packages, module names, theme resource names such as `Theme.DailyTrio`, repo, Pages path `/DailyTrio/`, Supabase project, tables and functions).
- Five kinds, wire names and fixed display order: `secret_rule`, `glyph`, `bridge`, `first_line`, `shelf_order`.
- Every puzzle scores 0–100; day max **500**. Hint multiplies the score by **0.7** and `Math.round`s, as the existing three do.
- First Line: **6** guesses; clues in order initials, decade (`"1810s"`), country; solved = `100 − 15 × wrong` (floor **25**); 6 wrong = failed 0; gave up 0.
- Shelf Order: **5** books, **4** tries; solved on try 1/2/3/4 = **100/80/60/40**; 4 wrong = failed 0; gave up 0; the five years always distinct; the start order never already correct.
- Public-domain rule for First Line: first published **≤ 1930** and author died **≤ 1955**; a translation also needs translation year ≤ 1930 and translator died ≤ 1955.
- No reuse: First Line book not within **180** days, Shelf Order book not within **60** days; no book (by Wikidata id) in both games on the same date.
- Fame tier by weekday: Mon–Tue **1**, Wed–Fri **2**, Sat–Sun **3** (difficulty 1–2 → 1, 3–5 → 2, 6–7 → 3).
- A repeated wrong answer (same book, same order) costs nothing; a malformed answer (unknown id, moved locked book) costs nothing and returns `invalid_item`.
- Answers stay server-side: clues, years and the answer reach the app only through the attempt view, under the existing reveal rule (solved, or finished and `answerRevealed`/practice).
- English only; every app string in `strings.xml`.
- New migration file only (`supabase/migrations/2026121307_book_games.sql`); never edit old migrations.
- Never print or commit `SUPABASE_SERVICE_ROLE_KEY` or `PUZZLE_SEED_KEY`; check them by prefix and length only.
- No pushes to the remote until the finishing step; live steps (migration, function deploy, generator run, phone install) only with the owner's OK.
- LF line endings; commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; tests first.
- Build lean (from Plan 2): run Gradle test, lint and assemble as separate runs; `./gradlew --stop` first if memory is low. Robolectric tests use `@Config(sdk = [35])`.
- Network tools (Wikidata, Gutenberg) send a generic User-Agent (`brainshelf-tools/1.0`), never personal details. Gutenberg text comes from a mirror, never `www.gutenberg.org` (its terms forbid robots); throttle to 1 request per 2 s and cache downloads under the git-ignored `build/gutenberg/`.

## Review Focus

1. **Turn-on day:** dates that already hold three puzzles (today and the next 21 days) get exactly the two new ones on the next generator run, and Today works right after. (Task 9 test `adds only the two new kinds to days that have three`.)
2. **Old three-puzzle days:** practice on a pre-change date shows its three puzzles instead of an error, and such a day still counts for the streak. (Task 10 test `practice day with three puzzles shows three`; Task 11 pgTAP `three-puzzle day before the change counts`.)
3. **Double tap or network retry:** the same First Line guess or the same Shelf order sent twice costs one guess or try. (Task 10 tests `repeated wrong book costs nothing`, `repeated wrong order costs nothing`.)
4. **Catalogue runs dry:** when no unused book is left in the day's tier, the generator widens the tier and then the window instead of throwing. (Task 7 test `falls back when the tier is used up`; Task 8 test `falls back when the window empties the pool`.)
5. **Search that should match:** "austen", "Austen" and "Pride" all find Pride and Prejudice; accents ignored ("Bronte" finds "Brontë"). (Task 12 test `search ignores case and accents`.)

---

## File Structure

```
data/books/first-lines.json        First Line catalogue (Task 5)
data/books/shelf.json              Shelf Order catalogue (Task 6)
data/ATTRIBUTION.md                + Wikidata CC0, Project Gutenberg texts (Tasks 5, 6)
tools/books/check-first-lines.ts   verifies openings against Gutenberg text (Task 5, manual run)
tools/books/build-shelf.ts         Wikidata query -> shelf.json (Task 6, manual run)
supabase/functions/_shared/engine/
  types.ts                         Kind + FameTier + tierFor (Task 4)
  score.ts                         scoreFirstLine, scoreShelfOrder (Task 4)
  books.ts                         shared Book helpers: normalizeSearch, decade (Task 4)
  first_line/catalogue.ts          FirstLineBook, isPublicDomain, loadFirstLines (Task 5)
  first_line/generate.ts           generateFirstLine (Task 7)
  first_line/judge.ts              FirstLinePublic/Secret, cluesShown, firstLineHint (Task 7)
  shelf_order/catalogue.ts         ShelfBook, loadShelf (Task 6)
  shelf_order/generate.ts          generateShelfOrder (Task 8)
  shelf_order/judge.ts             ShelfPublic/Secret, positionsRight, shelfHint (Task 8)
generator/main.ts                  five kinds, history, same-day exclusion (Task 9)
supabase/functions/play/handler.ts new actions, views, hints, explanations, day view (Task 10)
supabase/functions/play/store.ts   AttemptState + Hint widened (Task 10)
supabase/migrations/2026121307_book_games.sql  kind check, streaks_for (Task 11)
supabase/tests/book_games_test.sql pgTAP (Task 11)
shared/.../core/model/Play.kt      kinds, publics, views, verdicts (Task 12)
shared/.../core/play/PlayApi.kt, HttpPlayApi.kt   firstLineGuess, shelfSubmit (Task 12)
shared/.../core/game/BookSearch.kt, ShelfDraft.kt (Task 12)
androidApp/.../firstline/FirstLineScreen.kt, FirstLineViewModel.kt (Task 14)
androidApp/.../shelf/ShelfScreen.kt, ShelfViewModel.kt (Task 15)
```

---

### Task 1: Rename to Brainshelf

**Files:**
- Modify: `androidApp/src/main/res/values/strings.xml` (`app_name`, `share_title`, `profile_about`, any other string containing "Daily Trio" or "trio" as player-facing copy)
- Modify: `shared/src/main/kotlin/com/mcosta/dailytrio/core/Version.kt` (`APP_NAME`)
- Modify: `docs/index.html`, `docs/privacy.html`, `docs/terms.html`, `docs/delete-account.html` (visible text and `<title>` only; links keep `/DailyTrio/`)
- Modify: `README.md` (title and intro say Brainshelf; one line: "Internal names keep `dailytrio`.")
- Modify: `docs/superpowers/specs/2026-12-12-daily-trio-design.md` (one line under the title: "Amended by `2026-12-13-brainshelf-book-games-design.md`: renamed Brainshelf, five puzzles a day.")
- Modify: `docs/supabase-setup.md` (sender name `Brainshelf`)
- Test: `androidApp/src/test/kotlin/com/mcosta/dailytrio/today/ShareTextTest.kt`, `shared/src/test/kotlin/com/mcosta/dailytrio/core/VersionTest.kt`

**Interfaces:**
- Produces: `APP_NAME = "Brainshelf"`; share title format `Brainshelf #%1$d`.

- [ ] **Step 1: Write the failing tests**: `VersionTest` `app name is Brainshelf` asserts `APP_NAME == "Brainshelf"`; `ShareTextTest` updates the expected first line to `Brainshelf #<n>` in the existing cases.
- [ ] **Step 2: Run** `./gradlew :shared:test` then `./gradlew :androidApp:testDebugUnitTest --tests "*ShareTextTest*"`. Expected: FAIL on the name.
- [ ] **Step 3: Change the texts** listed above. Then `grep -rniI "daily trio" androidApp/src/main shared/src/main docs/*.html README.md` must print only internal names (none player-facing).
- [ ] **Step 4: Run** both test commands again. Expected: PASS.
- [ ] **Step 5: Commit** `feat: rename the game to Brainshelf`.

### Task 2: Brain app icon

**Files:**
- Modify: `androidApp/src/main/res/drawable/ic_launcher_foreground.xml`, `ic_launcher_background.xml`, `ic_launcher_monochrome.xml` (the splash already uses `ic_launcher_foreground`)
- Test: `androidApp/src/test/kotlin/com/mcosta/dailytrio/ui/common/LauncherIconTest.kt`

**Interfaces:** none.

- [ ] **Step 1: Write the failing test** `LauncherIconTest` (Robolectric): `foreground is the brain` inflates `R.drawable.ic_launcher_foreground` and asserts its `contentDescription`-free vector has the path name `brain` (give the main `<path>` `android:name="brain"`; read it via the XML resource parser).
- [ ] **Step 2: Run** `./gradlew :androidApp:testDebugUnitTest --tests "*LauncherIconTest*"`. Expected: FAIL (no path named brain).
- [ ] **Step 3: Draw the brain**: a bold two-lobe side-view brain silhouette with 3–4 fold strokes, centred in the 66 dp safe zone of the 108 dp viewport; foreground in the theme's light accent on the existing background colour; monochrome = the same paths in one colour. No text, no thin lines under 3 dp.
- [ ] **Step 4: Run** the test, then `./gradlew :androidApp:assembleDebug`. Expected: PASS, BUILD SUCCESSFUL.
- [ ] **Step 5: Commit** `feat(app): brain launcher icon and splash`.

### Task 3: Podium reads 1, 2, 3

**Files:**
- Modify: `androidApp/src/main/kotlin/com/mcosta/dailytrio/board/BoardLayout.kt` (`podiumVisualOrder`), `board/BoardScreen.kt` (block heights)
- Test: `androidApp/src/test/kotlin/com/mcosta/dailytrio/board/BoardLayoutTest.kt` (create if absent; else extend the existing podium tests)

**Interfaces:**
- Produces: `podiumVisualOrder(podium: List<BoardRow>): List<BoardRow>` returns `podium` unchanged (server order).

- [ ] **Step 1: Write the failing test** `podium keeps server order left to right`: for rows ranked 1, 2, 3 the result's ranks are `[1, 2, 3]`; for two rows `[1, 2]`; for a tie (ranks 1, 1, 3) the server order is kept.
- [ ] **Step 2: Run** `./gradlew :androidApp:testDebugUnitTest --tests "*BoardLayoutTest*"`. Expected: FAIL (`[2, 1, 3]`).
- [ ] **Step 3: Implement**: return the list as is; in `Podium` the block height steps down by visual index (first tallest). Accessibility text per place is unchanged.
- [ ] **Step 4: Run** the test and the existing `BoardViewModelTest`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): podium in 1-2-3 order`.

### Task 4: Kinds, tiers and scores for the book games

**Files:**
- Modify: `supabase/functions/_shared/engine/types.ts`, `score.ts`
- Create: `supabase/functions/_shared/engine/books.ts`
- Test: `supabase/functions/_shared/engine/score_test.ts`, `supabase/functions/_shared/engine/books_test.ts`

**Interfaces:**
- Produces:
  - `type Kind = "secret_rule" | "glyph" | "bridge" | "first_line" | "shelf_order"`; `const KINDS: readonly Kind[]` in that order (exported from `types.ts`; `handler.ts` imports it in Task 10).
  - `type FameTier = 1 | 2 | 3`; `tierFor(d: Difficulty): FameTier` (1–2 → 1, 3–5 → 2, 6–7 → 3).
  - `scoreFirstLine(r: { status: Status; wrongGuesses: number; hintUsed: boolean }): number`
  - `scoreShelfOrder(r: { status: Status; tries: number; hintUsed: boolean }): number` (`tries` counts the solving try).
  - `normalizeSearch(s: string): string` (lower case, NFD with combining marks removed, runs of non-letters/digits to one space, trimmed); `decadeLabel(year: number): string` (`1813 → "1810s"`).

- [ ] **Step 1: Write the failing tests**:
  - `scoreFirstLine`: solved 0 wrong → 100; 1 → 85; 5 → 25; hint with 0 wrong → 70; hint with 5 wrong → 18; failed → 0; gave_up → 0; playing → 0.
  - `scoreShelfOrder`: solved tries 1/2/3/4 → 100/80/60/40; hint on try 1 → 70; failed → 0; gave_up → 0; tries 0 or 5 with solved → 0 (bug upstream, never a free score).
  - `tierFor`: 1,2 → 1; 3,4,5 → 2; 6,7 → 3.
  - `normalizeSearch("  Brontë, Charlotte ")` → `"bronte charlotte"`; `decadeLabel(1813)` → `"1810s"`, `decadeLabel(1900)` → `"1900s"`.
- [ ] **Step 2: Run** `deno test --allow-read supabase/functions/_shared/engine`. Expected: FAIL (missing exports).
- [ ] **Step 3: Implement** the signatures above.
- [ ] **Step 4: Run** the same command. Expected: PASS (and the existing engine tests still pass).
- [ ] **Step 5: Commit** `feat(engine): kinds, fame tiers and scores for the book games`.

### Task 5: First Line catalogue

**Files:**
- Create: `data/books/first-lines.json`, `supabase/functions/_shared/engine/first_line/catalogue.ts`, `tools/books/check-first-lines.ts`
- Modify: `data/ATTRIBUTION.md`, `.gitignore` (`build/` is already ignored; confirm)
- Test: `supabase/functions/_shared/engine/first_line/catalogue_test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface FirstLineBook {
    id: string;            // slug, e.g. "pride-and-prejudice", unique, ≤ 40 chars
    wikidata: string;      // "Q170583"
    title: string; author: string; initials: string;   // "J. A."
    year: number;          // first publication of the original work
    country: string;       // author's country as players know it, e.g. "England", "Russia"
    authorDied: number;
    translator?: string; translatorDied?: number; translationYear?: number;
    text: string;          // the opening sentence, exactly as in the Gutenberg text (whitespace normalised)
    gutenberg: number;     // ebook number the text was checked against
    fame: FameTier;
  }
  isPublicDomain(b: FirstLineBook): boolean
  loadFirstLines(dataDir: string): Promise<FirstLineBook[]>   // reads data/books/first-lines.json, throws on any invalid entry
  ```

- [ ] **Step 1: Write the failing tests** in `catalogue_test.ts`:
  - `every entry is public domain`: `isPublicDomain` true for all loaded books.
  - `isPublicDomain` unit cases: year 1930 / died 1955 → true; year 1931 → false; died 1956 → false; translation 1931 → false; translator died 1960 → false; translator present but `translatorDied` missing → false.
  - `catalogue is big enough`: tier 1 ≥ 80, tier 2 ≥ 110, tier 3 ≥ 80 books.
  - `ids and wikidata ids are unique`, `text is 20 to 600 characters`, `initials match author` (each initial letter is the first letter of a word of `author`), `id is at most 40 characters`.
- [ ] **Step 2: Run** `deno test --allow-read supabase/functions/_shared/engine/first_line`. Expected: FAIL.
- [ ] **Step 3: Implement** `catalogue.ts`; write `first-lines.json` with about 300 widely known books (classic English-language novels plus well-known translations that pass the rule; tier 1 = books most readers recognise by their opening). Sort entries by id.
- [ ] **Step 4: Write and run the check tool**: `deno run --allow-read --allow-write=build --allow-net tools/books/check-first-lines.ts` downloads each `gutenberg` ebook's plain text from a mirror (confirm the URL pattern with ebook 1342 first), caches it in `build/gutenberg/`, strips the Gutenberg header, normalises whitespace and curly quotes on both sides, and reports every entry whose `text` is not found. Fix or drop each reported entry until it reports `0 mismatches`. Not run in CI (`tools` tests must not need the network: the tool's pure normaliser gets a test `normalises quotes and spaces`).
- [ ] **Step 5: Run** the Step 2 command and `deno test --allow-read tools`. Expected: PASS.
- [ ] **Step 6: Add attribution** to `data/ATTRIBUTION.md`: "Opening lines: public-domain texts, checked against Project Gutenberg editions."
- [ ] **Step 7: Commit** `feat(data): First Line catalogue of public-domain openings`.

### Task 6: Shelf Order catalogue

**Files:**
- Create: `data/books/shelf.json`, `supabase/functions/_shared/engine/shelf_order/catalogue.ts`, `tools/books/build-shelf.ts`
- Modify: `data/ATTRIBUTION.md`
- Test: `supabase/functions/_shared/engine/shelf_order/catalogue_test.ts`, `tools/books/build_shelf_test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface ShelfBook { id: string; wikidata: string; title: string; author: string; year: number; fame: FameTier }
  loadShelf(dataDir: string): Promise<ShelfBook[]>   // reads data/books/shelf.json, throws on any invalid entry
  ```
  `id` is a slug ≤ 40 chars, unique. `year` is the year of first publication.

- [ ] **Step 1: Write the failing tests**: `about 600 books` (500–700), `ids and wikidata ids unique`, `years between -800 and the current year`, `every tier has at least 120 books`, `no two entries share title and author`. In `build_shelf_test.ts`: `turns sparql rows into books` (a fixed sample SPARQL JSON reply in the test → expected `ShelfBook[]`, earliest publication date taken when several, tier from sitelinks thresholds, entries without a year dropped).
- [ ] **Step 2: Run** `deno test --allow-read supabase/functions/_shared/engine/shelf_order tools`. Expected: FAIL.
- [ ] **Step 3: Implement** `catalogue.ts` and `build-shelf.ts`: one SPARQL query to `https://query.wikidata.org/sparql` for literary works (instance of literary work/novel/play/poem collection, `P577` publication date, `P50` author) ordered by sitelinks, top ~700, then tiers by sitelinks rank (top third 1, middle 2, last 3). The tool writes `data/books/shelf.json` sorted by id.
- [ ] **Step 4: Run the tool once** (`deno run --allow-net --allow-write=data/books tools/books/build-shelf.ts`), read the result by eye, drop wrong years, duplicates, non-books and anything offensive; keep 500–700.
- [ ] **Step 5: Run** the Step 2 command. Expected: PASS.
- [ ] **Step 6: Add attribution**: "Book titles, authors and years: Wikidata (CC0)."
- [ ] **Step 7: Commit** `feat(data): Shelf Order catalogue from Wikidata`.

### Task 7: First Line engine

**Files:**
- Create: `supabase/functions/_shared/engine/first_line/generate.ts`, `first_line/judge.ts`
- Test: `supabase/functions/_shared/engine/first_line/first_line_test.ts`

**Interfaces:**
- Consumes: `FirstLineBook`, `tierFor`, `decadeLabel`, `normalizeSearch` (Tasks 4–5); `mulberry32`, `seedFor`, `pick`, `shuffle` from `rng.ts`; `difficultyFor` from `day.ts`.
- Produces:
  ```ts
  const MAX_FIRST_LINE_GUESSES = 6;
  const FIRST_LINE_MAX_CHARS = 300;
  interface FirstLineChoice { id: string; title: string; author: string }
  interface FirstLinePublic { text: string; choices: FirstLineChoice[] }   // choices = every catalogue book, sorted by title
  interface FirstLineSecret { bookId: string; wikidata: string; title: string; author: string; year: number;
                              text: string; clues: [string, string, string] }   // [initials, decade, country]
  generateFirstLine(date: string, books: FirstLineBook[], key: string, avoid: Set<string>): GeneratedPuzzle<FirstLinePublic, FirstLineSecret>
      // avoid = book ids used in the last 180 days (Task 9 fills it)
  cutOpening(text: string): string           // ≤ 300 chars at a word boundary, "…" appended when cut
  cluesShown(wrong: number, hintAt: number | undefined): number   // min(3, wrong + (hintAt !== undefined && hintAt < 3 ? 1 : 0))
  firstLineHint(s: FirstLineSecret, wrong: number): string          // wrong < 3 ? s.clues[wrong] : s.author
  ```
  `hintAt` = number of wrong guesses when the hint was asked.

- [ ] **Step 1: Write the failing tests**:
  - `same date and key give the same book`; `picks from the day's tier` (Monday book has fame 1, Wednesday 2, Sunday 3).
  - `avoids recent books`: with every tier-1 id but one in `avoid`, Monday picks the remaining one.
  - `falls back when the tier is used up`: all tier-1 ids in `avoid` → picks an unused book from tier 2 (then 3); all ids in `avoid` → still returns a book (window ignored), never throws.
  - `public has no answer`: `public` holds `text` and `choices` only; `choices.length` equals the catalogue size and contains the answer.
  - `cutOpening`: a 299-char text unchanged; a 400-char text ends with `…`, is ≤ 301 chars and cuts at a space.
  - `cluesShown`: (0, undefined) → 0; (2, undefined) → 2; (5, undefined) → 3; (0, 0) → 1; (1, 0) → 2; (3, 3) → 3.
  - `firstLineHint`: wrong 0 → initials; 2 → country; 3 → author.
  - `secret clues are initials, decade, country`: e.g. Pride and Prejudice → `["J. A.", "1810s", "England"]`.
- [ ] **Step 2: Run** `deno test --allow-read supabase/functions/_shared/engine/first_line`. Expected: FAIL.
- [ ] **Step 3: Implement** with `seedFor(key, date, "first_line")`; tier order for fallback: the day's tier, then the nearest other tiers (for tier 2: 1 then 3).
- [ ] **Step 4: Run** the command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): First Line generator and judging helpers`.

### Task 8: Shelf Order engine

**Files:**
- Create: `supabase/functions/_shared/engine/shelf_order/generate.ts`, `shelf_order/judge.ts`
- Test: `supabase/functions/_shared/engine/shelf_order/shelf_order_test.ts`

**Interfaces:**
- Consumes: `ShelfBook`, `tierFor` (Tasks 4, 6); rng and day helpers.
- Produces:
  ```ts
  const SHELF_SIZE = 5; const MAX_SHELF_TRIES = 4;
  const MIN_GAP: Record<Difficulty, number> = { 1: 25, 2: 18, 3: 12, 4: 8, 5: 5, 6: 3, 7: 1 };
  interface ShelfCard { id: string; title: string; author: string }
  interface ShelfPublic { books: ShelfCard[] }                  // start order, never the correct one
  interface ShelfSecret { order: string[]; years: Record<string, number>; wikidata: string[] }
  generateShelfOrder(date: string, books: ShelfBook[], key: string, avoid: Set<string>): GeneratedPuzzle<ShelfPublic, ShelfSecret>
      // avoid = ids used in the last 60 days plus wikidata ids of the same day's First Line book
  positionsRight(s: ShelfSecret, order: string[]): boolean[]
  shelfHint(s: ShelfSecret, lastTry: string[]): { book: string; position: number }
      // the first position (top down) whose book in lastTry is wrong; lastTry = the public start order when no tries yet
  ```
  Pool: books with `fame <= tierFor(difficulty)` and not in `avoid` (an id or a wikidata id match counts). Neighbouring years in the sorted five differ by at least `MIN_GAP[difficulty]`; on difficulty 7 at least two neighbouring pairs are within 5 years.

- [ ] **Step 1: Write the failing tests**:
  - `deterministic per date and key`.
  - `five distinct years and the gap rule hold for every day of a year`: loop 365 dates from 2027-01-01 with the real `data/books/shelf.json`; check distinct years, `MIN_GAP`, the Sunday rule, and fame ≤ tier.
  - `start order is never correct` over the same 365 dates.
  - `avoids recent and same-day books` (by id and by wikidata id).
  - `falls back when the window empties the pool`: with all ids in `avoid` → still returns a valid puzzle, never throws.
  - `positionsRight`: correct order → five `true`; two swapped → `[true, false, false, true, true]`-style result matching the swap.
  - `shelfHint`: no tries → the first wrong position of the start order; after a try with positions 0–1 right → position 2 with the book that belongs there.
- [ ] **Step 2: Run** `deno test --allow-read supabase/functions/_shared/engine/shelf_order`. Expected: FAIL.
- [ ] **Step 3: Implement** with `seedFor(key, date, "shelf_order")`; bounded retries (like `MAX_GENERATION_TRIES` in glyph); fallback order: drop the window, then relax the tier to all tiers; throw only if the catalogue cannot meet the gap rule at all.
- [ ] **Step 4: Run** the command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): Shelf Order generator and judging helpers`.

### Task 9: Generator makes five puzzles a day

**Files:**
- Modify: `generator/main.ts`
- Test: `generator/main_test.ts`

**Interfaces:**
- Consumes: `generateFirstLine`, `generateShelfOrder`, `loadFirstLines`, `loadShelf`, `KINDS`.
- Produces:
  ```ts
  interface PuzzleSink {
    existing(from: string, to: string): Promise<Set<string>>;
    insert(rows: GeneratedPuzzle<unknown, unknown>[]): Promise<void>;
    /** Secrets of `kind` stored between the two dates, inclusive, with their dates. */
    secrets(kind: Kind, from: string, to: string): Promise<{ date: string; secret: unknown }[]>;
  }
  generateRange(today: string, days: number, sink: PuzzleSink, data: GeneratorData, key: string): Promise<number>
  interface GeneratorData { graph: MemoryGraph; firstLines: FirstLineBook[]; shelf: ShelfBook[] }
  ```
  For each date, in date order: First Line avoid = book ids from stored and just-generated First Line puzzles in the previous 180 days; Shelf avoid = ids from Shelf puzzles in the previous 60 days plus the same date's First Line `wikidata` (stored or just generated). A First Line or Shelf puzzle that already exists is read, not regenerated.

- [ ] **Step 1: Write the failing tests** (memory sink, small fixture catalogues, `TEST_SEED_KEY`):
  - `adds only the two new kinds to days that have three`: sink pre-filled with the three old kinds for 22 dates → inserts exactly 44 rows, all `first_line` or `shelf_order`.
  - `fills all five on an empty range`: 22 dates → 110 rows.
  - `never repeats a First Line book within 180 days`, counting books already stored before `today`.
  - `same-day books differ`: no date has a Shelf `wikidata` equal to its First Line `wikidata`.
  - Existing tests updated to the new `generateRange` signature still pass.
- [ ] **Step 2: Run** `deno test --allow-read generator`. Expected: FAIL.
- [ ] **Step 3: Implement**; `supabaseSink.secrets` selects `date, secret` from `puzzles` by kind and date range; `main()` loads both catalogues from `data`.
- [ ] **Step 4: Run** `deno test --allow-read supabase/functions generator tools`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(generator): five puzzles a day with book reuse windows`.

### Task 10: Play handler judges the book games

**Files:**
- Modify: `supabase/functions/play/handler.ts`, `supabase/functions/play/store.ts`
- Test: `supabase/functions/play/handler_test.ts`

**Interfaces:**
- Consumes: Tasks 4, 7, 8.
- Produces (wire contract for Task 12):
  - Requests: `{ action: "first_line_guess", date, book: string }`, `{ action: "shelf_submit", date, order: string[] }`; `hint`/`give_up` accept the new kinds.
  - `Hint = string | { glyph: Glyph; meaning: string } | { book: string; position: number }`.
  - `AttemptState` adds `guesses?: string[]` (First Line wrong ids), `hintAt?: number`, `tries?: string[][]` (Shelf wrong orders).
  - `AttemptView` adds `guesses?: string[]` and `clues?: string[]` (First Line, always present for that kind), `tries?: { order: string[]; positions: boolean[] }[]` (Shelf, always present).
  - Verdicts: `first_line_guess` → `{ correct: boolean }`; `shelf_submit` → `{ correct: boolean; positions: boolean[] }`.
  - Explanations: `{ kind: "first_line"; title; author; year; text }`, `{ kind: "shelf_order"; books: { id; title; author; year }[] }` (correct order).
  - Day view: today requires all five kinds (else 503 `not_generated`); a past date returns the kinds stored for it in `KINDS` order (400 `no_puzzle` only when none).

- [ ] **Step 1: Write the failing tests** (existing memory-store style):
  - First Line: `right book solves with 100`; `wrong book reveals the next clue` (view `clues.length` 1 after one wrong); `repeated wrong book costs nothing`; `unknown book is invalid_item and costs nothing`; `six wrong guesses fail with 0`; `hint reveals the next clue and scores x0.7` (hint at 0 wrong → `clues.length` 1, solve → 70); `hint after three clues gives the author`; `explanation only when solved or revealed`.
  - Shelf Order: `correct order solves with 100`; `wrong order marks positions` (verdict `positions` matches `positionsRight`); `repeated wrong order costs nothing`; `order that is not the five ids is invalid_item`; `four wrong tries fail with 0`; `hint locks a book and a submission that moves it is invalid_item`; `solve on try 2 after hint scores 56`.
  - Day: `today needs all five`; `practice day with three puzzles shows three`.
- [ ] **Step 2: Run** `deno test --allow-read supabase/functions/play`. Expected: FAIL.
- [ ] **Step 3: Implement**: `KINDS` from `types.ts`; `parseReq` new cases (`book` via `isText`; `order` via `isTextList`, length must equal 5); `hintFor(kind, p, row)` gains the row (First Line stores `hintAt = guesses.length` and the hint text; Shelf uses the last wrong try or the public order); `view` fills `guesses`/`clues` from `cluesShown` and `tries` from `positionsRight`; `explain` covers both kinds.
- [ ] **Step 4: Run** `deno test --allow-read supabase/functions generator tools`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(play): judge and score First Line and Shelf Order`.

### Task 11: Migration for five kinds and the streak

**Files:**
- Create: `supabase/migrations/2026121307_book_games.sql`, `supabase/tests/book_games_test.sql`
- Modify: `docs/supabase-setup.md` (file 7 in the migration list and the history insert)

**Interfaces:**
- Produces: `puzzles.kind` accepts the five wire names; `streaks_for` counts a date when the finished non-practice attempts cover every puzzle stored for that date (`count(distinct a.kind) = (select count(*) from puzzles p where p.date = a.date)`), same signature, `security definer`, `search_path = public, pg_temp`, no new grants.

- [ ] **Step 1: Write the pgTAP test** `book_games_test.sql`: inserting a `first_line` and a `shelf_order` puzzle succeeds and a `bogus` kind fails (`throws_ok`); `three-puzzle day before the change counts` (a past date with three puzzles and three finished attempts → streak 1); `five-puzzle day needs all five` (four finished → not counted; five → counted); `streaks_for is still not callable` by `authenticated`.
- [ ] **Step 2: Write the migration**: drop and re-add the kind check (look up the constraint name with `\d puzzles` in the core migration's naming, normally `puzzles_kind_check`); `create or replace function streaks_for` with the body from `2026121304_boards.sql` and only the `having` line changed; re-apply `alter function … set search_path = public, pg_temp`.
- [ ] **Step 3: Verify**: no Docker on the PC, so pgTAP runs in CI (`supabase.yml`) when the branch is pushed at finishing. Locally, check that `deno test` still passes and read the SQL against `2026121304_boards.sql` line by line. Ledger note: "pgTAP for Task 11 verified in CI at finishing".
- [ ] **Step 4: Commit** `feat(db): five puzzle kinds and streak over every stored puzzle`.

### Task 12: Kotlin model and API for the book games

**Files:**
- Modify: `shared/src/main/kotlin/com/mcosta/dailytrio/core/model/Play.kt`, `core/play/PlayApi.kt`, `core/play/HttpPlayApi.kt`
- Create: `shared/src/main/kotlin/com/mcosta/dailytrio/core/game/BookSearch.kt`, `core/game/ShelfDraft.kt`
- Test: `shared/src/test/kotlin/com/mcosta/dailytrio/core/model/PlayJsonTest.kt` (extend), `core/game/BookSearchTest.kt`, `core/game/ShelfDraftTest.kt`; fixtures `shared/src/test/resources/fixtures/day-five.json`, `day-three.json`

**Interfaces:**
- Consumes: the Task 10 wire contract.
- Produces:
  - `Kind.FIRST_LINE` (`"first_line"`), `Kind.SHELF_ORDER` (`"shelf_order"`), declared in that order after `BRIDGE`.
  - `data class BookChoice(val id: String, val title: String, val author: String)`; `FirstLinePublic(val text: String, val choices: List<BookChoice>)`; `ShelfCard(id, title, author)`; `ShelfPublic(val books: List<ShelfCard>)`.
  - `PuzzleView.FirstLine`, `PuzzleView.ShelfOrder` (same shape as the others).
  - `Hint.Lock(val book: String, val position: Int)`.
  - `AttemptView` adds `guesses: List<String>? = null`, `clues: List<String>? = null`, `tries: List<ShelfTry>? = null`; `data class ShelfTry(val order: List<String>, val positions: List<Boolean>)`.
  - `Explanation.FirstLine(title, author, year: Int, text)` (`"first_line"`), `Explanation.Shelf(books: List<ShelfYear>)` (`"shelf_order"`), `ShelfYear(id, title, author, year: Int)`.
  - `Verdict.Shelf(val correct: Boolean, val positions: List<Boolean>)`; `first_line_guess` maps to `Verdict.Correct`.
  - `PlayApi.firstLineGuess(date: String, book: String): ActionResult`; `PlayApi.shelfSubmit(date: String, order: List<String>): ActionResult`.
  - `object BookSearch { fun filter(choices: List<BookChoice>, query: String, limit: Int = 20): List<BookChoice> }`: every query word must prefix-match a word of title or author after `normalize` (lower case, accents removed); blank query → empty list.
  - `data class ShelfDraft(val order: List<String>, val locked: Map<Int, String> = emptyMap())` with `fun move(from: Int, to: Int): ShelfDraft` (a locked position never moves and nothing moves onto it; invalid moves return `this`).

- [ ] **Step 1: Write the failing tests**: `decodes a five-puzzle day` and `decodes a three-puzzle day` (fixtures); `decodes lock hint`; `decodes shelf verdict`; `decodes first line explanation`; `search ignores case and accents` ("austen", "Austen", "Pride" find Pride and Prejudice; "Bronte" finds "Brontë"); `blank query finds nothing`; `ShelfDraft` `moves a book`, `never moves a locked book`, `skips over a locked slot`, `ignores out of range moves`; `HttpPlayApi` sends `{"action":"first_line_guess","date":…,"book":…}` and `{"action":"shelf_submit",…,"order":[…]}` (MockEngine, existing style).
- [ ] **Step 2: Run** `./gradlew :shared:test`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above; `HintSerializer` tells the lock (`book` key) from the glyph hint (`glyph` key).
- [ ] **Step 4: Run** `./gradlew :shared:test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shared): model and API for First Line and Shelf Order`.

### Task 13: Five cards on Today, five marks in the share

**Files:**
- Modify: `androidApp/src/main/kotlin/com/mcosta/dailytrio/ui/common/KindStyle.kt` (kind, wire, title, icon, accent for the new kinds), `today/TodayCards.kt` (`PUZZLES_PER_DAY` removed; the ring uses the day's puzzle count), `today/ShareText.kt`, `DailyTrioApp.kt` (routes for the new kinds point at the Task 14/15 screens; until then `PuzzlePlaceholder`), `res/values/strings.xml`
- Test: `androidApp/src/test/kotlin/com/mcosta/dailytrio/today/TodayScreenTest.kt`, `ShareTextTest.kt`, `TodaySummaryTest.kt`

**Interfaces:**
- Consumes: Task 12 model.
- Produces: `Kind.wire`, `Kind.titleRes` (`kind_first_line` "First Line", `kind_shelf_order` "Shelf Order"), `Kind.icon` (First Line: a small hand-built `ImageVector` `QuoteIcon` (two bold quote marks) in `KindStyle.kt`, because only `material-icons-core` is a dependency and it has no quote icon; Shelf Order: `Icons.AutoMirrored.Filled.List`); no new dependency; a new accent per kind from the theme (two new colour pairs in `ui/theme`, contrast-checked like the existing `ChipContrastTest`).

- [ ] **Step 1: Write the failing tests**: `shows five cards in order` (fake day with five puzzles → card titles in `KINDS` order); `ring counts out of five` (two finished → content description "2 of 5"); `share has five marks in order`; `share needs all five` (a today with four puzzles → `null`); practice day with three puzzles shows three cards and "n of 3".
- [ ] **Step 2: Run** `./gradlew :androidApp:testDebugUnitTest --tests "*Today*" --tests "*ShareText*"`. Expected: FAIL.
- [ ] **Step 3: Implement**; the card list scrolls when five cards do not fit.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): five puzzles on Today and in the share`.

### Task 14: First Line screen

**Files:**
- Create: `androidApp/src/main/kotlin/com/mcosta/dailytrio/firstline/FirstLineViewModel.kt`, `firstline/FirstLineScreen.kt`
- Modify: `DailyTrioApp.kt` (route), `strings.xml`
- Test: `androidApp/src/test/kotlin/com/mcosta/dailytrio/firstline/FirstLineViewModelTest.kt`

**Interfaces:**
- Consumes: `PlayApi.firstLineGuess`, `hint`, `giveUp`, `BookSearch.filter`, the shared puzzle chrome from Plan 2 (`PuzzleChrome`, feedback, haptics).
- Produces: `class FirstLineViewModel(play: PlayApi, date: String, saved: SavedStateHandle)` with `state: StateFlow<FirstLineUiState>`, `fun query(text: String)`, `fun guess(book: BookChoice)`, `fun hint()`, `fun giveUp()`, `fun retry()`; `FirstLineUiState(puzzle, query, results: List<BookChoice>, busy, error)`.

Screen: the opening in a large quote card; revealed clues as chips under it; a search field with results; tapping a result asks once ("Guess *Title*?") and sends it; wrong guesses listed struck through; guesses left shown ("4 of 6 left"); the explanation card shows title, author, year and the full opening.

- [ ] **Step 1: Write the failing tests** (fake `PlayApi`, Plan 2 style): `loads the puzzle`; `search filters the choices`; `a wrong guess shows the new clue`; `ignores a second guess while busy`; `keeps the query when the call fails`; `restores the query from saved state`; `already guessed books are not offered again`.
- [ ] **Step 2: Run** `./gradlew :androidApp:testDebugUnitTest --tests "*FirstLine*"`. Expected: FAIL.
- [ ] **Step 3: Implement** the view model and screen.
- [ ] **Step 4: Run** the tests, then `./gradlew :androidApp:lintDebug`. Expected: PASS, no new lint errors.
- [ ] **Step 5: Commit** `feat(app): First Line screen`.

### Task 15: Shelf Order screen

**Files:**
- Create: `androidApp/src/main/kotlin/com/mcosta/dailytrio/shelf/ShelfViewModel.kt`, `shelf/ShelfScreen.kt`
- Modify: `DailyTrioApp.kt` (route), `strings.xml`
- Test: `androidApp/src/test/kotlin/com/mcosta/dailytrio/shelf/ShelfViewModelTest.kt`

**Interfaces:**
- Consumes: `PlayApi.shelfSubmit`, `hint`, `giveUp`, `ShelfDraft`, puzzle chrome.
- Produces: `class ShelfViewModel(play: PlayApi, date: String, saved: SavedStateHandle)` with `state: StateFlow<ShelfUiState>`, `fun move(from: Int, to: Int)`, `fun submit()`, `fun hint()`, `fun giveUp()`, `fun retry()`; `ShelfUiState(puzzle, draft: ShelfDraft, lastPositions: List<Boolean>?, busy, error)`.

Screen: five book cards in a column labelled "Oldest" at the top and "Newest" at the bottom; long-press and drag to reorder; each card also has accessibility actions "Move up" and "Move down"; after a wrong try, cards in a right position get a check mark; a locked card shows a lock and cannot move; tries left shown ("3 of 4 left"); the explanation lists the correct order with years.

- [ ] **Step 1: Write the failing tests**: `starts in the server's order`; `move reorders the draft`; `a locked book stays put`; `a wrong try marks positions`; `ignores a second submit while busy`; `keeps the draft when the call fails`; `restores the draft from saved state`; `hint locks the book from the reply`.
- [ ] **Step 2: Run** `./gradlew :androidApp:testDebugUnitTest --tests "*Shelf*"`. Expected: FAIL.
- [ ] **Step 3: Implement** the view model and screen (drag with `detectDragGesturesAfterLongPress` on each card; no new dependency).
- [ ] **Step 4: Run** the tests, then `./gradlew :androidApp:lintDebug`. Expected: PASS, no new lint errors.
- [ ] **Step 5: Commit** `feat(app): Shelf Order screen`.

### Task 16: About screen attribution and README

**Files:**
- Modify: `androidApp/src/main/kotlin/com/mcosta/dailytrio/about/AboutScreen.kt`, `strings.xml`, `README.md` (five puzzles, the two catalogue tools and how to rerun them)
- Test: `androidApp/src/test/kotlin/com/mcosta/dailytrio/about/AboutScreenTest.kt` (create)

- [ ] **Step 1: Write the failing test** `credits the book sources`: the About screen shows "Wikidata (CC0)" and "Project Gutenberg".
- [ ] **Step 2: Run** `./gradlew :androidApp:testDebugUnitTest --tests "*AboutScreenTest*"`. Expected: FAIL.
- [ ] **Step 3: Add** the two credits next to the existing ones; update the README.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `docs: credit the book sources and describe the five puzzles`.

### Task 17: Go live (owner's OK for each step)

Not a code task; the controller runs it after the final review. Step 1 comes before the pull request is merged, the rest after, in this order.

- [ ] **Step 1:** Before merge, ask the owner, then apply `2026121307_book_games.sql` to the hosted project (Supabase MCP `apply_migration` or the owner in the SQL editor) and add its history row (`docs/supabase-setup.md` step 4).
- [ ] **Step 2:** Merge, then ask the owner and run the generator once by `workflow_dispatch` (GitHub Actions `generate.yml`). Check: today and the next 21 dates each have 5 rows in `puzzles`.
- [ ] **Step 3:** Ask the owner, then deploy `play`: `npx supabase functions deploy play --use-api --project-ref kacoewhjfblpasdezzbk --yes`.
- [ ] **Step 4:** Ask the owner, then install the debug build on the phone (`adb install -r`). The owner checks the brain icon (also the monochrome themed icon) and the splash contrast, the name, five cards, both new puzzles and the podium; the First Line quote size with the keyboard open; Shelf drag inside the scrolling column; and the TalkBack Move up and Move down actions.
- [ ] **Step 5:** Tell the owner the dashboard steps that are theirs: Supabase Auth email sender name and templates say Brainshelf; the Play listing later uses Brainshelf.

Deploying `play` before the generator run makes Today return 503 until it runs; applying the migration after merge makes the scheduled generator's upsert fail the kind check.
