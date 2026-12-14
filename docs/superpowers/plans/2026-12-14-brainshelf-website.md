# Brainshelf Website and Admin Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the whole Brainshelf game as an installable website for iPhone. It runs at `https://marioruidacosta.github.io/DailyTrio/app/`, uses the same Supabase backend and board as the Android app, and adds an owner-only admin page for reviewing reported photos and usernames.

**Architecture:**
- A React + Vite + TypeScript single-page app in `web/` with hash routing.
- It calls the existing `play` edge function and the account database functions exactly as the Kotlin `:shared` module does.
- The on-device rules from `:shared` are ported to `web/src/core/` with the Kotlin test cases.
- A new `admin` edge function, gated by the Supabase secret `ADMIN_USER_IDS`, does restore and remove.
- GitHub Pages moves to an Actions workflow that publishes `docs/` at the root and the built site under `/app/`.

**Tech Stack:**
- Node 20, React 18.3, react-router-dom 6 (`HashRouter`), Vite 5.4, TypeScript 5.9, `@supabase/supabase-js` 2.
- Tests: Vitest with jsdom and Testing Library.
- Install and photos: `vite-plugin-pwa` (app shell only), `nsfwjs` 4 on `@tensorflow/tfjs`.
- Server: Deno 2 for the `admin` function. Pin exact versions in `package.json`.

**Spec:** `docs/superpowers/specs/2026-12-14-brainshelf-website-design.md` (approved 2026-12-14). Code contracts: `supabase/functions/play/handler.ts`, `shared/src/main/kotlin/com/mcosta/dailytrio/core/model/Play.kt`, `core/play/HttpPlayApi.kt`, `core/account/SupabaseAccount.kt`, `core/model/Account.kt`.

**Branch:** `website` (created from `main` 8eefe33; the design doc is commit 032b408).

## Global Constraints

- **Name.** Public name **Brainshelf** in every visible text. Internals keep `dailytrio`/`DailyTrio`: repo, Pages path `/DailyTrio/`, Supabase project `kacoewhjfblpasdezzbk`, app id.
- **Addresses.**
  - The game lives at `/DailyTrio/app/` (Vite `base: '/DailyTrio/app/'`) and uses hash routes only, such as `#/today` and `#/admin`.
  - `docs/index.html`, `privacy.html`, `terms.html` and `delete-account.html` keep their URLs and bytes, except the edits listed in Task 13.
- **Five kinds** with wire names and a fixed display order: `secret_rule`, `glyph`, `bridge`, `first_line`, `shelf_order`. The day scores out of 500, each puzzle 0–100.
- **Server truth.**
  - Every game action goes through `play` with exactly the payloads of `HttpPlayApi.kt`.
  - Every account call uses exactly the database functions and arguments of `SupabaseAccount.kt`: `my_profile`, `claim_username {p_username}`, `set_avatar_builtin {p_id}`, `set_avatar_photo`, `board_today {p_limit}`, `board_all_time {p_limit}`, `my_stats`, `report_player {p_target, p_what}`, `block_player {p_target}`, `unblock_player {p_target}`, `my_blocks`, and the `delete-account` function.
  - The photo object path is `<uid>/avatar.jpg` in the public bucket `avatars`.
- **Ported rules behave like the Kotlin.** Every function ported from `:shared` gets the Kotlin test cases translated one for one, with the same inputs and the same expected outputs.
- **Colours.** Accent per kind, light / dark / container / container-dark:
  - Secret Rule = Teal `#1F7A74` / `#5FC2BA` / `#DDEEEC` / `#1B3331`
  - Glyph = Plum `#6B3E75` / `#C79BD1` / `#ECE0EF` / `#2E2234`
  - Bridge = Amber `#B86E12` / `#E5A653` / `#F6E7D0` / `#3A2B15`
  - First Line = Indigo `#3A5BA8` / `#9DB6EE` / `#DFE6F5` / `#1C2842`
  - Shelf Order = Moss `#55751C` / `#B2D173` / `#E7EED4` / `#262F16`
  - Page and text: paper `#F7F1E3`, card `#FFFBF2`, ink `#26221C`; night `#16130F`, night card `#221E18`, paper text `#EDE6D6`.
  - Light or dark follows `prefers-color-scheme`.
- **Secrets.**
  - The browser gets only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. They are GitHub Actions variables at build time and a git-ignored `web/.env.local` for local runs, never committed.
  - A production build without them fails.
  - Never print or commit `SUPABASE_SERVICE_ROLE_KEY` or `PUZZLE_SEED_KEY`.
- **Photo rules** (from `PhotoPolicy.kt`):
  - 256 × 256 px JPEG, at most 204,800 bytes.
  - Refused when `porn + hentai >= 0.5` or `sexy >= 0.7` (model classes drawings, hentai, neutral, porn, sexy).
  - The model files are served from `/DailyTrio/app/` itself and loaded only on the photo screen.
- **Caching and offline.** The service worker caches the app shell only and never Supabase requests. There is no offline play.
- **Language and access.** English only. Touch and mouse both work. Every control is reachable and labelled for screen readers (VoiceOver).
- **Admin.**
  - `ADMIN_USER_IDS` is a comma-separated list of auth user ids, kept as a Supabase function secret.
  - The `admin` function returns 401 without a session and 403 for a non-admin on every action except `whoami`.
  - It uses the service role only on the server.
- **Process.**
  - LF line endings.
  - Commit trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - Tests first.
  - No pushes until finishing.
  - Live steps (secrets, function deploy, Pages settings, Android install) only with the owner's OK.
- **Tests.**
  - Deno: `C:/Users/mcosta/devtools/deno/deno.exe test --allow-read supabase/functions generator tools` must stay green.
  - Web: `npm test -- --run`, `npm run lint` and `npm run build` in `web/`. Node and npm need `NODE_USE_SYSTEM_CA=1` behind the corporate proxy.
  - Gradle: only Task 13 touches the Android app. Run test, lint and assemble separately.

## Review Focus

1. **The installed iPhone app reopens the next day.** A home-screen app resumes from the background after 00:00 UTC with yesterday's Today still on screen. Today must notice the new date and reload when the page becomes visible. (Task 5 test `reloads when the page becomes visible on a new UTC day`.)
2. **Safari with storage blocked or private.** If `localStorage` throws, the game still loads and plays as an anonymous session for that visit, instead of a blank page. (Task 4 test `falls back to memory storage when localStorage throws`.)
3. **Double tap or a dropped connection.**
   - A second tap while an action is in flight sends nothing.
   - A failed call keeps the player's input and offers Retry.
   - (Task 5 test `ignores a second action while busy`, Task 8 tests `keeps the query when the call fails` and `keeps the draft when the call fails`.)
4. **An old three-puzzle practice day** shows three cards and "n of 3", not an error. (Task 5 test `practice day with three puzzles shows three`.)
5. **Admin edge cases.**
   - A non-admin who opens `#/admin` sees a plain "not allowed" page.
   - Remove still deletes the account when the user never had a photo.
   - (Task 11 tests `remove works when there is no photo` and `refuses a non-admin`; Task 12 test `shows not allowed for a non-admin`.)

---

## File Structure

```
web/                                 Vite app (Tasks 1–12)
  index.html, vite.config.ts, package.json, tsconfig*.json, eslint.config.js
  public/manifest.webmanifest, public/icons/*      install (Task 10)
  scripts/copy-assets.mjs            copies data/bridge/words.txt, data/common-words.txt, nsfwjs model into public/ at build (Tasks 6, 9)
  src/build-env.ts                   requireBuildEnv (Task 1)
  src/theme.css                      colour tokens (Task 1)
  src/core/                          ported rules (Tasks 2, 3): days, bookSearch, shelfDraft, bridgeDraft, wordIndex,
                                     glyphGeometry, avatars, photoPolicy, shareText, kinds
  src/api/                           types.ts, play.ts, account.ts, admin.ts (Tasks 4, 12)
  src/app/                           App.tsx, routes, nav, PuzzleChrome (Task 5)
  src/screens/                       today/, rule/, glyph/, bridge/, firstline/, shelf/, board/, profile/, photo/, about/, admin/
  src/pwa/                           service worker registration, install hint (Task 10)
supabase/functions/admin/            index.ts, handler.ts, handler_test.ts (Task 11)
.github/workflows/web.yml            web tests + lint + build (Task 1)
.github/workflows/pages.yml          docs/ + web build -> GitHub Pages (Task 13)
```

---

### Task 1: Web project skeleton, theme, CI

**Files:**
- Create: `web/package.json`, `web/package-lock.json`, `web/index.html`, `web/vite.config.ts`, `web/tsconfig.json`, `web/tsconfig.app.json`, `web/tsconfig.node.json`, `web/eslint.config.js`, `web/.gitignore` (`node_modules`, `dist`, `.env.local`, `public/words`, `public/nsfw`), `web/src/main.tsx`, `web/src/build-env.ts`, `web/src/theme.css`, `.github/workflows/web.yml`
- Test: `web/src/build-env.test.ts`, `web/src/main.test.tsx`

**Interfaces:**
- Produces:
  - `requireBuildEnv(mode: string, env: Record<string, string | undefined>): void`. It throws `Error("VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set")` when either is missing or blank.
  - `src/theme.css` defines CSS custom properties: `--paper`, `--card`, `--ink`, `--ink-soft`, `--error`, and per kind `--<kind>-accent` and `--<kind>-container` (kind = `rule`, `glyph`, `bridge`, `first-line`, `shelf`), using the values in Global Constraints, with a dark block under `@media (prefers-color-scheme: dark)`.
  - Scripts: `dev`, `build` (`tsc -b && vite build`), `test` (`vitest`), `lint`.

- [ ] **Step 1: Write the failing tests**:
  - `requireBuildEnv` throws for a missing URL, a missing key and blank values, and passes when both are set.
  - `main.test.tsx` `renders the Brainshelf title`: rendering `<App />` shows the text "Brainshelf". At this point `App` is a placeholder.
- [ ] **Step 2: Run** `cd web && npm test -- --run`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The Vite config has `base: '/DailyTrio/app/'` and calls `requireBuildEnv` on `build` (copy the MyBooks NG pattern in `C:/Users/mcosta/GIT/MyBooksNewGeneration/web/vite.config.ts`).
  - `index.html` sets the title Brainshelf, `lang="en"` and the viewport `width=device-width, initial-scale=1, viewport-fit=cover`.
  - The workflow `web.yml` runs on pushes and PRs touching `web/**`, `data/bridge/words.txt`, `data/common-words.txt` or the workflow itself. It runs `npm ci`, `npm run lint`, `npm test -- --run`, and `npm run build` with dummy `VITE_` values.
- [ ] **Step 4: Run** `npm test -- --run`, `npm run lint`, and `VITE_SUPABASE_URL=x VITE_SUPABASE_PUBLISHABLE_KEY=y npm run build`. Expected: all pass. `npm run build` with no env fails with the message above.
- [ ] **Step 5: Commit** `feat(web): Vite skeleton, theme tokens and CI`.

### Task 2: Ported game rules

**Files:**
- Create: `web/src/core/kinds.ts`, `days.ts`, `bookSearch.ts`, `shelfDraft.ts`, `bridgeDraft.ts`, `wordIndex.ts`, `glyphGeometry.ts`
- Test: one `*.test.ts` per file, translated from `shared/src/test/kotlin/com/mcosta/dailytrio/core/game/*Test.kt`

**Interfaces:**
- Produces. Names mirror the Kotlin, and behaviour is identical.
  - `type Kind = 'secret_rule' | 'glyph' | 'bridge' | 'first_line' | 'shelf_order'` and `KINDS: Kind[]` in display order.
  - `todayUtc(now: Date): string` (`YYYY-MM-DD`), `nextSetAt(now: Date): Date`, `pastDays(today: string): string[]` (`FIRST_DAY = '2026-12-12'`), `revealAt(date: string): Date` (00:10 UTC the next day), `weekdayLabel(date: string): string`.
  - `filterBooks(choices: BookChoice[], query: string, limit = 20): BookChoice[]`, with `BookChoice = { id: string; title: string; author: string }`. It ignores case, accents and apostrophes, and every query word must prefix-match a word of the title or author.
  - `ShelfDraft = { order: string[]; locked: Record<number, string> }` with these functions:
    - `move(d, from, to): ShelfDraft`
    - `moveUpTarget(d, i): number | null` and `moveDownTarget(d, i): number | null`
    - `dropTarget(d, from, offsetPx, heightsPx: number[], gapPx): number`
  - `BridgeDraft` and `add`/`undo`/`links`, mirroring `BridgeDraft.kt`.
  - `class WordIndex { constructor(all: string[], common: Set<string>); suggest(prefix: string, limit = 8): string[] }`.
  - `dot(i): [number, number]`, `segments(glyph: number): [number, number][]`, plus the `EDGES` table from `GlyphGeometry.kt`.

- [ ] **Step 1: Write the failing tests.** Translate every Kotlin test in `BookSearchTest`, `ShelfDraftTest`, `BridgeDraftTest`, `WordIndexTest`, `GlyphGeometryTest` and `DaysTest` (and the shelf drop-target and move-target tests from `androidApp/.../shelf/ShelfViewModelTest.kt`). Keep each test's name and values. Add `nextSetAt is 00:00 UTC tomorrow even at 23:59:59.999 UTC`.
- [ ] **Step 2: Run** `npm test -- --run src/core`. Expected: FAIL.
- [ ] **Step 3: Implement.** Accents: `normalize('NFD')` and strip `\p{M}`. Words split on `[^\p{L}\p{N}]+` after removing `'` and `’`.
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): port the game rules from :shared`.

### Task 3: Avatars, photo policy, share text

**Files:**
- Create: `web/src/core/avatars.ts`, `web/src/core/photoPolicy.ts`, `web/src/core/shareText.ts`, `web/src/ui/Avatar.tsx`
- Test: `avatars.test.ts`, `photoPolicy.test.ts`, `shareText.test.ts` (translated from `AvatarsTest`, `PhotoPolicyTest`, `ShareTextTest`), `Avatar.test.tsx`

**Interfaces:**
- Produces:
  - `BUILTIN_AVATARS: AvatarSpec[]`: ids 1..24, the same table as `Avatars.kt`, with colours as `#RRGGBB`.
  - `<Avatar spec? photoUrl? size label />`: an SVG drawn from the spec (face shape, eyes, mouth, extra), or the photo. It has `role="img"` and `aria-label`.
  - `PHOTO_SIZE = 256`, `PHOTO_MAX_BYTES = 204800`, `isRefused(scores: Record<string, number>): boolean`.
  - `shareText(day: DayView, streak: number | null, labels: ShareLabels): string | null`. It has the same marks, order and `null` rules as `ShareText.kt`.
  - The link constant `GAME_URL = 'https://marioruidacosta.github.io/DailyTrio/app/'`.

- [ ] **Step 1: Write the failing tests**:
  - the translated Kotlin cases;
  - `24 distinct avatars`;
  - `refuses porn + hentai at 0.5` and `refuses sexy at 0.7`;
  - `allows 0.49 explicit and 0.69 sexy`;
  - `share has five marks in order`;
  - `share needs all five`;
  - `Avatar draws the glasses extra for avatar 5`, which finds the glasses element by its test id.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `DayView` comes from Task 4's types. If Task 4 is not done yet, define the minimal type in `shareText.ts` and move it to `api/types.ts` in Task 4.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): built-in avatars, photo rules and share text`.

### Task 4: Wire types, play client, account client

**Files:**
- Create: `web/src/api/types.ts`, `web/src/api/play.ts`, `web/src/api/account.ts`, `web/src/api/supabase.ts`
- Test: `play.test.ts`, `account.test.ts`, `types.test.ts`; fixtures `web/src/api/fixtures/day-five.json`, `day-three.json` (copy them from `shared/src/test/resources/fixtures/`)

**Interfaces:**
- Consumes: Kind from Task 2.
- Produces:
  - **Types.** TypeScript types for every shape in `Play.kt` and `Account.kt`: `DayView`, `PuzzleView` (discriminated by `kind`), each public, `AttemptView`, `Hint`, `Verdict`, `Explanation`, `ActionResult`, `Profile`, `BoardRow`, `MyStats`, `BlockedPlayer`, `CodeMode`.
  - **Parsing.** A `parseHint(json): Hint` that tells the three shapes apart: plain string, `{glyph, meaning}`, `{book, position}`. It throws `Error('unknown hint shape')` on anything else.
  - **`createPlay(baseUrl, token: () => Promise<string>): PlayApi`**. Its methods:
    - `today()`
    - `day(date)`
    - `ruleTest(date, item)`
    - `ruleClassify(date, answers)`
    - `glyphSubmit(date, tokens)`
    - `bridgeLink(date, from, to)`
    - `bridgeSubmit(date, chain)`
    - `firstLineGuess(date, book)`
    - `shelfSubmit(date, order)`
    - `hint(date, kind)`
    - `giveUp(date, kind)`

    Each method POSTs `{action, …}` to `/functions/v1/play` with `Authorization: Bearer <token>` and the `apikey` header. Server error codes map to a `GameError` with the same codes as `GameError.kt`.
  - **`createAccount(client: SupabaseClient): AccountApi`**, with the same method set as `AccountApi.kt`:
    - session: `ensureSession`, `accessToken`, `session$` (subscribe), `sendCode`, `verifyCode`, `signOut`;
    - profile and avatar: `myProfile`, `claimUsername`, `setAvatarBuiltin`, `uploadPhoto(jpeg: Blob)`;
    - board and stats: `boardToday`, `boardAllTime`, `myStats`;
    - moderation: `report`, `block`, `unblock`, `myBlocks`;
    - `deleteAccount`.

    The anonymous-to-email link uses the same mode logic as `SupabaseAccount.kt`.
  - **`supabaseClient()`**. It reads the `VITE_` env and passes a storage adapter that falls back to an in-memory map when `localStorage` throws.

- [ ] **Step 1: Write the failing tests:**
  - `decodes a five-puzzle day` and `decodes a three-puzzle day` (fixtures);
  - `decodes lock hint`, `decodes glyph hint`, `rejects unknown hint shape`;
  - `play sends first_line_guess` and `play sends shelf_submit`: exact JSON body and headers, with `fetch` mocked;
  - one body test per other action;
  - `maps the server error code` (for example `already_finished` → `GameError` code `ALREADY_FINISHED`, matching `GameError.kt`);
  - account: `calls claim_username with p_username` (fake client records `rpc` calls), `uploads to <uid>/avatar.jpg then calls set_avatar_photo`, `ensureSession signs in anonymously once for concurrent callers`;
  - `falls back to memory storage when localStorage throws`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): play and account clients`.

### Task 5: App shell, Today, Practice, puzzle chrome

**Files:**
- Create: `web/src/app/App.tsx` (replaces the placeholder), `web/src/app/Nav.tsx`, `web/src/app/services.tsx` (context giving `play`, `account`, `now`), `web/src/app/PuzzleChrome.tsx`, `web/src/screens/today/TodayScreen.tsx`, `useToday.ts`, `PracticeScreen.tsx`
- Test: `TodayScreen.test.tsx`, `PuzzleChrome.test.tsx`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - **Routes:**
    - `#/today`, `#/practice`, `#/practice/:date`
    - `#/play/:date/:kind` (kind as in `Kind`)
    - `#/board`, `#/profile`, `#/about`, `#/admin`
    - An unknown route redirects to `#/today`.
  - **Navigation:** a bottom bar with Today, Board, Profile, About.
  - **`<PuzzleChrome kind puzzle busy error onHint onGiveUp onRetry>`.** It is the shared frame around a puzzle:
    - the kind title in its accent;
    - Hint (once) and the hint text;
    - Give up, with a confirm;
    - the finished banner with the score;
    - the explanation per kind (rule; glyph meanings; bridge path; First Line title, author, year and full opening; Shelf order with years);
    - an error banner with Retry.
  - **`useAction()`**, a busy guard. While one action is in flight, further calls are ignored. On failure the caller's input is kept.

- [ ] **Step 1: Write the failing tests** (fake `PlayApi`):
  - `shows five cards in order`
  - `ring counts out of five` (two finished gives the label "2 of 5 puzzles finished")
  - `practice day with three puzzles shows three` ("1 of 3")
  - `share needs all five`
  - `reloads when the page becomes visible on a new UTC day` (advance the fake clock past midnight, dispatch `visibilitychange`, expect a second `today()` call)
  - `ignores a second action while busy`
  - `shows the countdown to the next set`
  - `shows Retry after a failed load`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Card order follows `KINDS`, whatever the order of the server's list. Puzzle routes render a placeholder until Tasks 6–8.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): app shell, Today and Practice`.

### Task 6: Secret Rule, Glyph and Bridge screens

**Files:**
- Create: `web/src/screens/rule/RuleScreen.tsx`, `web/src/screens/glyph/GlyphScreen.tsx`, `web/src/screens/glyph/Glyph.tsx` (SVG from `glyphGeometry`), `web/src/screens/bridge/BridgeScreen.tsx`, `web/src/screens/bridge/useWords.ts`, `web/scripts/copy-assets.mjs`
- Modify: `web/package.json` (`prebuild` and `predev` run `copy-assets.mjs`), `web/src/app/App.tsx` (routes)
- Test: `RuleScreen.test.tsx`, `GlyphScreen.test.tsx`, `BridgeScreen.test.tsx`, `copy-assets.test.ts`

**Interfaces:**
- Consumes: Tasks 2, 4, 5.
- Produces:
  - `copy-assets.mjs` copies `data/bridge/words.txt` and `data/common-words.txt` into `web/public/words/`.
  - `useWords(): WordIndex | null` fetches both files once from `import.meta.env.BASE_URL + 'words/…'`.

Behaviour mirrors the Android screens:
- **Secret Rule:** test items, then classify.
- **Glyph:** tap glyph tokens to build the answer, then submit.
- **Bridge:** type with suggestions from `WordIndex`, add a link, undo, then submit.

- [ ] **Step 1: Write the failing tests** (fake play):
  - `rule: testing an item shows its verdict`
  - `rule: classify sends the answers`
  - `glyph: submit sends the tokens in order`
  - `glyph: draws each glyph's segments`
  - `bridge: suggestions come from the word list`
  - `bridge: undo removes the last word`
  - `bridge: a rejected link keeps the typed word`
  - `copy-assets copies both word files`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): Secret Rule, Glyph and Bridge`.

### Task 7: First Line screen

**Files:**
- Create: `web/src/screens/firstline/FirstLineScreen.tsx`, `useFirstLine.ts`
- Test: `FirstLineScreen.test.tsx`

Same behaviour as `androidApp/.../firstline/`:
- the opening in a large quote card (hidden once the explanation shows);
- clue chips;
- a search field with up to 20 results, each a button;
- tapping a result asks "Guess Title?" once, then sends the guess;
- wrong guesses struck through and not offered again;
- "N of 6 left";
- the query is kept on failure and cleared after a wrong guess or a finish;
- an unknown id shows "Unknown book".

- [ ] **Step 1: Write the failing tests**:
  - `loads the puzzle`
  - `search filters the choices`
  - `a wrong guess shows the new clue`
  - `ignores a second guess while busy`
  - `keeps the query when the call fails`
  - `already guessed books are not offered again`
  - `the explanation shows the full opening and hides the quote card`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): First Line`.

### Task 8: Shelf Order screen

**Files:**
- Create: `web/src/screens/shelf/ShelfScreen.tsx`, `useShelf.ts`
- Test: `ShelfScreen.test.tsx`

Same rules as `androidApp/.../shelf/`:
- The starting draft is the last try's order, or the server's start order if there is no try yet. Then the lock is applied by swapping the locked book into its slot.
- Check marks are cleared when the draft changes.
- Submit is off when the draft equals the last try.
- A finished puzzle shows no lock.
- "N of 4 left".
- Oldest is at the top, newest at the bottom.

Drag:
- uses pointer events with `setPointerCapture`, and drops with `dropTarget` from Task 2 using each card's measured height;
- uses `touch-action: none` on the drag handle only, so the page can still scroll.

Each card also has "Move up" and "Move down" buttons:
- they use `moveUpTarget`/`moveDownTarget`;
- they are hidden when null, locked or finished.

- [ ] **Step 1: Write the failing tests**:
  - `starts in the server's order`
  - `move up skips a locked book`
  - `a wrong try marks positions`
  - `marks clear after a move`
  - `submit is off while the draft is the last tried order`
  - `ignores a second submit while busy`
  - `keeps the draft when the call fails`
  - `hint locks the book from the reply`
  - `a finished puzzle shows no lock`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): Shelf Order`.

### Task 9: Board, Profile, sign-in, photo upload

**Files:**
- Create:
  - `web/src/screens/board/BoardScreen.tsx` (Today and All-time tabs; podium 1-2-3 left to right with avatar sizes 88/76/64 px; own row highlighted; report and block from a row menu)
  - `web/src/screens/profile/ProfileScreen.tsx`, `SignIn.tsx`, `UsernameForm.tsx`, `AvatarPicker.tsx`, `BlockedList.tsx`, `DeleteAccount.tsx`
  - `web/src/screens/photo/PhotoScreen.tsx`, `prepPhoto.ts`, `nudity.ts`
- Modify: `web/scripts/copy-assets.mjs` (also copy the nsfwjs MobileNetV2 224 model files from `node_modules` into `web/public/nsfw/`)
- Test: `BoardScreen.test.tsx`, `ProfileScreen.test.tsx`, `prepPhoto.test.ts`, `PhotoScreen.test.tsx`

**Interfaces:**
- Consumes: Tasks 3, 4, 5.
- Produces:
  - `prepPhoto(file: Blob, crop: {x, y, size}): Promise<Blob>`. It returns a 256 × 256 JPEG of at most 204,800 bytes, lowering quality from 0.9 in steps of 0.1 until it fits, and throws `Error('photo too large')` below 0.5.
  - `checkNudity(img: HTMLImageElement): Promise<Record<string, number>>`. It loads the model lazily from `BASE_URL + 'nsfw/'`.

- [ ] **Step 1: Write the failing tests**:
  - `podium shows 1 2 3 left to right`
  - `report sends p_what photo`
  - `block hides nothing locally but calls block_player`
  - `sign-in sends the code and accepts 6 to 10 digits`
  - `username errors show the server reason`
  - `picking avatar 7 calls set_avatar_builtin with 7`
  - `delete account asks to confirm`
  - `prepPhoto output is 256 px and under the limit` (fake canvas in jsdom)
  - `a refused photo is not uploaded` (fake `checkNudity` returns `{porn: 0.4, hentai: 0.1}`)
  - `the model is not loaded until the photo screen opens`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Board, Profile and Photo follow the Android screens and their strings (`androidApp/src/main/res/values/strings.xml`).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): board, profile, sign-in and photo`.

### Task 10: Install on iPhone (manifest, icons, shell worker, hint), About

**Files:**
- Create:
  - `web/public/manifest.webmanifest`
  - `web/public/icons/` (`apple-touch-icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `favicon.svg`), drawn from the brain vector in `androidApp/src/main/res/drawable/ic_launcher_foreground.xml` (teal `#1F7A74` on `#F7F1E3`)
  - `web/scripts/build-icons.mjs` (renders the PNGs; commit its output)
  - `web/src/pwa/register.ts`
  - `web/src/pwa/InstallHint.tsx`
  - `web/src/screens/about/AboutScreen.tsx`
- Modify: `web/vite.config.ts` (`VitePWA` with `manifest: false`, `injectRegister: false`, workbox `navigateFallback` to `index.html`, `runtimeCaching: []`, `globIgnores` for `words/**` and `nsfw/**`), `web/index.html` (manifest link, apple-touch-icon, `apple-mobile-web-app-title` Brainshelf, theme-color for light and dark)
- Test: `InstallHint.test.tsx`, `manifest.test.ts`, `AboutScreen.test.tsx`

**Interfaces:**
- Produces:
  - The manifest:
    - `name` "Brainshelf", `short_name` "Brainshelf";
    - `start_url` and `scope` `/DailyTrio/app/`, `display` `standalone`;
    - `background_color` `#F7F1E3`, `theme_color` `#1F7A74`.
  - `<InstallHint>`:
    - It is shown only when iOS Safari is not standalone (`navigator.standalone !== true` and not `display-mode: standalone`).
    - It reads "Add Brainshelf to your Home Screen: tap Share, then Add to Home Screen".
    - Dismiss stores `installHintDismissed` in localStorage. If storage throws, the hint is simply hidden for the visit.
  - About:
    - the same content as the Android About (how to play for all five, credits including Wikidata (CC0) and Project Gutenberg, links to terms, privacy and delete account);
    - the line "On iPhone, the Home Screen app keeps its own sign-in: sign in once inside it."

- [ ] **Step 1: Write the failing tests**:
  - `manifest has the Brainshelf name and the app scope`
  - `hint shows in iPhone Safari` (fake userAgent and `navigator.standalone = false`)
  - `hint hides when installed`
  - `hint stays hidden after dismiss`
  - `about credits the book sources`
  - `the service worker config caches no Supabase requests` (import the workbox options and assert `runtimeCaching` is empty)
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests, lint, and a build with dummy env, and check that `dist/manifest.webmanifest` and `dist/sw.js` exist. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): install on iPhone and About`.

### Task 11: `admin` edge function

**Files:**
- Create: `supabase/functions/admin/handler.ts`, `supabase/functions/admin/index.ts`, `supabase/functions/admin/handler_test.ts`
- Modify: `supabase/config.toml` (only if `delete-account` has an entry there: add the same for `admin`), `docs/supabase-setup.md` (deploy and secret lines)

**Interfaces:**
- Consumes: `userIdOf` from `supabase/functions/_shared/auth.ts`, and the CORS and JSON pattern of `supabase/functions/delete-account/handler.ts`.
- Produces:
  - **Wiring.** `serveHttp(req: Request, deps: AdminDeps): Promise<Response>`, with:
    ```ts
    interface AdminDeps {
      userId(token: string): Promise<string | null>;
      adminIds: Set<string>;
      db: {
        flagged(): Promise<FlaggedPlayer[]>;
        restore(user: string, what: "photo" | "username"): Promise<void>;
        removeAvatar(user: string): Promise<void>; // removes avatars/<user>/avatar.jpg; a missing file is not an error
        deleteUser(user: string): Promise<boolean>; // false when no such user
      };
    }
    interface FlaggedPlayer {
      user: string; username: string | null; photoUrl: string | null;
      photoHidden: boolean; usernameHidden: boolean;
      reports: { photo: number; username: number }; lastReportAt: string | null; createdAt: string;
    }
    ```
  - **Actions** (POST JSON):
    - `{action:"whoami"}` → `200 {admin: boolean}`. It needs a session (401 without one).
    - `{action:"flagged"}` → `200 {players: FlaggedPlayer[]}`, newest report first.
    - `{action:"restore", user, what}` → `200 {ok:true}`. It unhides the profile and deletes `reports` where `target = user and what = what`.
    - `{action:"remove", user}` → `200 {ok:true}`. It calls `removeAvatar`, then `deleteUser`. An unknown user gives `404 {error:"unknown_user"}`.
  - **Errors:**
    - 401 `{error:"not_signed_in"}`;
    - 403 `{error:"not_admin"}` for every action except `whoami`;
    - 400 `{error:"bad_request"}` for an unknown action or bad fields (`user` must be a UUID, `what` one of the two).
  - **Setup.** `index.ts` reads `ADMIN_USER_IDS` (comma-separated, trimmed, empty means no admins), builds `db` with a service-role client, and `flagged` queries `profiles` and `reports`.

- [ ] **Step 1: Write the failing tests** (fake deps):
  - `refuses no session`
  - `whoami says false for a player and true for an admin`
  - `refuses a non-admin` (flagged, restore and remove each give 403)
  - `lists flagged players newest report first`
  - `restore photo calls db.restore with photo`
  - `remove deletes the photo then the user` (order recorded)
  - `remove works when there is no photo`
  - `remove of an unknown user is 404`
  - `bad user id is 400`
  - `empty ADMIN_USER_IDS means nobody is admin` (test the parser `parseAdminIds(raw: string | undefined): Set<string>` exported from `handler.ts`)
  - `answers OPTIONS with CORS`
- [ ] **Step 2: Run** `deno test --allow-read supabase/functions/admin`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full Deno suite. Expected: PASS. `deno check supabase/functions/admin/index.ts` is clean.
- [ ] **Step 5: Commit** `feat(admin): owner-only edge function for reported players`.

### Task 12: Admin page

**Files:**
- Create: `web/src/api/admin.ts`, `web/src/screens/admin/AdminScreen.tsx`
- Modify: `web/src/screens/profile/ProfileScreen.tsx` (an "Admin" link when `whoami` says true)
- Test: `admin.test.ts`, `AdminScreen.test.tsx`

**Interfaces:**
- Consumes: Task 11 actions, Task 4 session token.
- Produces: `createAdmin(baseUrl, token): { whoami(): Promise<boolean>; flagged(): Promise<FlaggedPlayer[]>; restore(user, what): Promise<void>; remove(user): Promise<void> }`.

The page:
- It is a list, one row per flagged player: the photo (shown to the owner even though hidden) or the username, "photo: n reports / username: m reports", the last report time and the account age.
- Restore buttons, one per flagged thing.
- A Remove button opens a confirm: "Remove this account? This deletes the photo and the account and cannot be undone."
- The row disappears after success.
- When the list is empty: "Nothing to review."

- [ ] **Step 1: Write the failing tests**:
  - `admin client sends the action and token`
  - `shows not allowed for a non-admin` (`whoami` false)
  - `lists flagged players`
  - `restore removes the row`
  - `remove asks to confirm and then removes the row`
  - `cancel on the confirm sends nothing`
  - `shows Nothing to review when the list is empty`
  - `profile shows the Admin link only for an admin`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): admin page for reported players`.

### Task 13: Pages workflow, home page link, Android share link, README

**Files:**
- Create: `.github/workflows/pages.yml`
- Modify:
  - `docs/index.html`: a "Play in your browser" link to `app/`, near the top.
  - `androidApp/src/main/res/values/strings.xml`: `share_link` → `https://marioruidacosta.github.io/DailyTrio/app/`.
  - The Android share test that pins the link.
  - `README.md`: a website section covering local dev, env and deploy.
  - `docs/supabase-setup.md`: the `ADMIN_USER_IDS` secret and the `admin` deploy line, if not done in Task 11.
- Test: `web/src/pages-workflow.test.ts` (reads the workflow YAML as text)

**Interfaces:**
- `pages.yml` is modelled on `C:/Users/mcosta/GIT/MyBooksNewGeneration/.github/workflows/web-pages.yml`, without the news and schedule parts:
  - Triggers: `push` to `main` touching `web/**`, `docs/**`, `data/bridge/words.txt`, `data/common-words.txt` or the workflow; also `workflow_dispatch`.
  - Concurrency group `pages`.
  - Build steps:
    1. `mkdir _site && cp -a docs/. _site/`, then `test -f _site/.nojekyll`. `docs/.nojekyll` already exists, so the site keeps serving `docs/` byte for byte, exactly as it does today (the `superpowers/` notes included).
    2. Fail if `vars.VITE_SUPABASE_URL` or `vars.VITE_SUPABASE_PUBLISHABLE_KEY` is empty.
    3. Run `npm ci`, `npm test -- --run` and `npm run build` in `web/`, then copy `web/dist/.` to `_site/app/`.
    4. `actions/upload-pages-artifact`, then `actions/deploy-pages`.

- [ ] **Step 1: Write the failing test** `pages-workflow.test.ts`:
  - The workflow copies `docs/` to the site root.
  - It puts the web build at `_site/app`.
  - It fails without the two `VITE_` variables.
  - It never references `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Make the Android `share_link` change with its test, the `docs/index.html` link, and the README.
- [ ] **Step 4: Run:**
  - web tests;
  - `./gradlew :androidApp:testDebugUnitTest`, then `./gradlew :androidApp:lintDebug` separately;
  - the Deno suite.

  Expected: PASS.
- [ ] **Step 5: Commit** `feat: publish the website with GitHub Pages and link to it`.

### Task 14: Go live (owner's OK for each step)

This is not a code task. The controller runs it after the final review and before the pull request is merged.

- [ ] **Step 1:** Ask the owner, then set the GitHub Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (repo Settings > Secrets and variables > Actions > Variables). The values come from `.env.local`; check them by prefix only.
- [ ] **Step 2:** Ask the owner, then:
  1. Find the owner's user id in `auth.users` by the owner's email, or ask the owner.
  2. Set the Supabase secret: `npx supabase secrets set ADMIN_USER_IDS=<id> --project-ref kacoewhjfblpasdezzbk`.
  3. Deploy: `npx supabase functions deploy admin --use-api --project-ref kacoewhjfblpasdezzbk --yes`.
  4. Check that a POST without a token returns 401.
- [ ] **Step 3:** Ask the owner to switch GitHub Pages "Build and deployment" to **GitHub Actions** (repo Settings > Pages). Then merge the PR. The `pages` workflow runs on the merge.
- [ ] **Step 4:** Check that `https://marioruidacosta.github.io/DailyTrio/`, `privacy.html`, `terms.html` and `delete-account.html` still load, and that `/DailyTrio/app/` loads the game.
- [ ] **Step 5:** The owner checks on an iPhone:
  - Safari opens the game, and the install hint shows;
  - Add to Home Screen gives the brain icon and the name Brainshelf;
  - sign in with the same email as on Android, and the same profile, streak and board appear;
  - all five puzzles work, including the Shelf drag and First Line with the keyboard open;
  - photo upload works;
  - `#/admin` works for the owner and shows "not allowed" for another account.
- [ ] **Step 6:** Ask the owner, then install the Android debug build with the new share link (`adb install -r`).
