# Brainshelf website for iPhone and admin page: design

Date: 2026-12-14. Amends `docs/superpowers/specs/2026-12-12-daily-trio-design.md` (launch order step 2) and builds on
`docs/superpowers/specs/2026-12-13-brainshelf-book-games-design.md` (five puzzles, public name Brainshelf).

## Intent

Friends with iPhones should be able to play Brainshelf every day and compete on the same board as the Android
players. The owner should stop moderating reported photos and usernames by hand in the Supabase SQL editor.

The owner decided (2026-12-14) to skip the Google Play closed test for now and build this next. The Android app
stays installed by hand until a Play test happens.

## Goals

- **A website that is the whole game** on iPhone Safari, installable with Share > Add to Home Screen. It has the
  same screens and rules as the Android app: Today with five cards, the five puzzles (Secret Rule, Glyph, Bridge,
  First Line, Shelf Order), Practice, Board, Profile (sign in, username, avatar, own photo, blocked players), About,
  report and block, delete account, and share.
- **One board.** Website and Android players use the same accounts, the same `play` edge function and the same
  database functions, so scores, streaks and the board are shared. A player can sign in with the same email on
  both and continue.
- **Admin page with one job: reports.** The owner sees every hidden photo and username, with the reports behind
  it. For each one the owner can choose:
  - Restore: unhide it and clear its reports.
  - Remove: delete the photo files and the account.

## Non-goals

- No puzzle preview and no "replace a dud" (owner decision 2026-12-14). Previewing would spoil the owner's own play
  and give the owner an edge on the board. The game already runs without the owner's attention.
- No push notifications, no offline play, no App Store app, no Play Store work, no languages other than English.
- No new game rules. Scoring, judging and reveal stay on the server and are unchanged.

## Anti-goals (a failure even if it works)

- A secret key in the browser. The service role key never leaves the server; the website uses only the public
  (publishable) key plus the player's own session.
- Answers or puzzle secrets reaching the browser before the existing reveal rule allows. The website gets puzzles
  only through `play`, exactly like the Android app.
- The website and the app disagreeing on a rule. Anything the Android app decides on the device (search, draft
  moves, glyph layout, photo limits) is ported with the same behaviour and the same test cases.
- The existing public pages changing address. `index.html`, `privacy.html`, `terms.html` and `delete-account.html`
  are linked from the app and must keep their URLs.

## Constraints

- Free services only. Same Supabase project (ref `kacoewhjfblpasdezzbk`). Hosting on GitHub Pages of the public repo
  `marioruidacosta/DailyTrio`.
- Public name **Brainshelf** in every visible text; internal names keep `dailytrio`/`DailyTrio` (repo, Pages path
  `/DailyTrio/`, Supabase project).
- English only. iPhone Safari (current iOS) is the target. It must also work in desktop Chrome, Firefox and Safari
  and Android Chrome, because the same link is shared to everyone.
- Never print or commit `SUPABASE_SERVICE_ROLE_KEY` or `PUZZLE_SEED_KEY`. The publishable key and project URL go in
  as GitHub Actions variables at build time, not committed.
- LF line endings. Tests first. Live steps (migrations, deploys, secrets, Pages settings) only with the owner's OK.
- pgTAP runs only in CI (no Docker on the owner's PC).

## Approaches considered

- **A. React + Vite single-page website in `web/`, calling the same Supabase backend. Chosen.** It was already
  decided in the original design (approach B: native Android + React website for iPhone). It matches MyBooks NG,
  whose Pages setup can be copied. It keeps the Android app untouched. Cost: the on-device logic in `:shared`
  (search, drafts, glyph layout, avatars, photo rules) is written a second time in TypeScript, with ported tests.
- B. Kotlin Multiplatform for the web (Compose for Web / Wasm), reusing `:shared` and even the screens. Most code
  reuse, but Compose on iPhone Safari is still heavy and immature: big download, slow start, weak text input and
  accessibility. It works against "easy for iPhone friends". Not chosen.
- C. Rebuild everything as one cross-platform app (React Native / Expo) and retire the Kotlin app. Throws away a
  finished, owner-tested Android app, and an App Store build costs money. Not chosen.

## How it works (decided)

### Hosting and addresses

- GitHub Pages moves from "deploy from branch `main:/docs`" to a GitHub Actions workflow, as in MyBooks NG
  (`.github/workflows/web-pages.yml` there). One job copies `docs/` as it is to the site root (keeping
  `.nojekyll`), builds `web/` with Vite and puts it under `/DailyTrio/app/`, then deploys.
- The game lives at `https://marioruidacosta.github.io/DailyTrio/app/`. The home page `index.html` gets a clear
  "Play in your browser" link to it.
- Routing uses hash URLs (`/app/#/today`, `/app/#/admin`), so GitHub Pages never needs a server-side fallback.
- The share text link changes to the game address, on Android too (one-line change in the app's share text).
- Switching Pages to Actions is an owner step in the GitHub settings. It is done once, at go-live, with the owner's
  OK.

### Install on iPhone

- A web app manifest (name Brainshelf, short name Brainshelf, standalone display, theme colours from the app) and
  Apple touch icons made from the existing brain icon. The page title is Brainshelf.
- A small "Add Brainshelf to your Home Screen" hint (Share > Add to Home Screen). It is shown in iPhone Safari when
  the site is not already running installed, and it can be dismissed for good.
- A service worker only for the app shell (so the installed icon opens fast). Puzzle data is never cached: there is
  no offline play.
- Known iPhone behaviour, stated in the About screen: the installed icon keeps its own storage, separate from
  Safari, so the player signs in once inside the installed app.

### Accounts and sessions

- Same flow as the Android app, through supabase-js:
  - an anonymous session on first visit, so a visitor can play at once;
  - sign in with an email code (the hosted project sends 8-digit codes; accept 6 to 10 digits);
  - when an anonymous player signs in, the email is linked to the same user id, so attempts are kept;
  - signing in on a second device with the same email gives the same account.
- The session lives in the browser's storage (supabase-js default). Sign out clears it.

### Game screens

- Every screen calls `play` with the same actions and payloads as `HttpPlayApi.kt`, and the account functions
  (`claim_username`, `set_avatar_builtin`, `set_avatar_photo`, `my_profile`, `board_today`, `board_all_time`,
  `my_stats`, `report_player`, `block_player`, `unblock_player`, `my_blocks`, the `delete-account` function) with
  the same arguments as `SupabaseAccount.kt`.
- Visual style follows the Android app: the same accent colour per puzzle kind (light and dark), the same card
  layout on Today, the podium 1-2-3 on the Board, and light/dark following the device setting.
- Ported on-device logic, each with the Kotlin tests ported as cases:
  - `BookSearch` (case- and accent-blind, apostrophe-blind, prefix per word);
  - `ShelfDraft` (moves, locks, drop target, move up/down targets);
  - `BridgeDraft` and `WordIndex` (typed Bridge with suggestions);
  - `GlyphGeometry` (drawing the glyphs);
  - `Days` (UTC dates, countdown to the next set);
  - `Avatars` (the 24 built-in avatars, drawn as SVG from the same table);
  - `PhotoPolicy` (256 px square, at most 204,800 bytes, JPEG).
- Shelf Order on the web:
  - drag with pointer events, which covers both touch and mouse;
  - each card also has "Move up" and "Move down" buttons that skip a locked book, as on Android;
  - long-press is not needed on the web.
- Share uses the system share sheet when there is one, and copy-to-clipboard otherwise. The text is the same as on
  Android.

### Photo upload and the nudity check

- Same rule as Android: the photo is checked on the device before upload, and a flagged photo is refused.
- On the web the check is nsfwjs on TensorFlow.js, loaded only when the player chooses to upload a photo, so
  everyone else never downloads it. The model files are served from the site itself, not a third-party CDN.
- The thresholds and the message match the Android check (`NudityCheck.kt`).
- Cropping is a simple square crop with a zoom slider, then resize to 256 px JPEG.

### Admin page

- Address: `/app/#/admin`. There is no link to it for other players. Anyone can open the address, but the server
  refuses everyone except the owner.
- Who is the owner: a new Supabase secret `ADMIN_USER_IDS`, holding the owner's user id(s). Nothing in the database
  marks an admin, so no table, RLS or function changes are needed for this.
- New edge function `admin`. It checks the caller's session (the same way `play` does), then checks the caller's
  user id is in `ADMIN_USER_IDS`; otherwise it returns 403. It uses the service role only inside the function.
  Actions:
  - `flagged`: every profile with `photo_hidden` or `username_hidden`, with username, photo URL, report counts by
    kind, the newest report time and account age.
  - `restore {user, what}`: unhide it and delete those reports. This is the same as step 2 of the current SQL
    instructions in `2026121303_moderation.sql`.
  - `remove {user}`: delete the user's folder in the `avatars` storage bucket, then delete the auth user (profile,
    attempts, reports and blocks cascade). This is the same as step 3 of the current instructions.
- The page has one list. Each row shows the photo (hidden photos are visible to the owner here) or the username,
  why it is flagged, and Restore / Remove buttons. Remove asks for confirmation first, because it cannot be undone.
- The Profile screen shows an "Admin" link only when the `admin` function says the signed-in player is the owner.

### Testing

- Vitest with Testing Library for logic and screens. The ported on-device logic reuses the Kotlin test cases one for
  one.
- Deno tests for the `admin` function in the same style as `play`: refuses no session, refuses a non-admin, lists
  flagged players, restore, and remove. Supabase is faked as in the existing handler tests.
- A GitHub Actions workflow runs the web tests and the build on every push touching `web/`.

## What is left to the builder

- Folder layout inside `web/`, state management (plain React state and hooks are enough), the CSS approach, and
  how components are split.
- The exact SVG drawing of glyphs and avatars, as long as it matches the Kotlin geometry and the avatar table.
- How the deploy workflow checks that the Supabase URL and publishable key variables are set (MyBooks NG has a
  pattern).
