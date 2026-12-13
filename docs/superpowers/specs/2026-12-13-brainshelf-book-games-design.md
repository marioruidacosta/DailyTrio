# Brainshelf: five daily puzzles with two book games — design

Amends `docs/superpowers/specs/2026-12-12-daily-trio-design.md` (the base spec). Everything
the base spec says still holds unless this document changes it. Status: approved by the owner
on 2026-12-13, before Plan 3 (Play closed test).

## Intent

The owner loves books (they also build the Libravio library app) and wants the game to have
that character instead of being one more generic puzzle app. Two book and literature puzzles
join the three existing ones, so every day has **five** puzzles. "Daily Trio" no longer fits,
so the game is renamed **Brainshelf** before anything is public. Nothing has launched yet, so
changing the daily maximum, the streak rule and the name costs little now.

## Goals

- Every day, the same five puzzles for every player: Secret Rule, Glyph, Bridge, First Line,
  Shelf Order.
- Players see the name Brainshelf everywhere: launcher, splash, About, share text, website.
- A brain app icon (launcher, round, monochrome themed icon, splash).
- The leaderboard podium reads 1, 2, 3 from left to right.

## Non-goals

- No change to accounts, avatars, moderation, fair play or the board's ranking (both boards
  already rank by score, highest first: today's score and all-time total points).
- No rename of internal names: app id `com.mcosta.dailytrio`, Kotlin packages
  `com.mcosta.dailytrio*`, Gradle module names, theme resource names, the GitHub repo, the
  Pages address `/DailyTrio/`, the Supabase project, table and function names. Same policy
  the owner used for Libravio: public name changes, internals stay.
- No translations: puzzles and app stay in English.
- No book cover images.

## Anti-goals

- No copyrighted text. A book's text (opening lines) is shown only when the book is in the
  public domain in both the EU and the US (rule below). Facts (title, author, year, country)
  are free to use for any book.
- No typo penalties: a book guess is always picked from a list, never typed free.
- No ambiguous puzzles: Shelf Order never shows two books with the same year.

## The day (changes to the base spec)

- **Five puzzles a day.** Each scores up to 100; the day's score is the sum (**max 500**).
- **Streak:** a day counts when every puzzle stored for that date is finished (solved, failed
  or given up). This is "all five" from now on, and "all three" for older days that only have
  three, so history keeps its meaning.
- **Today screen:** five cards, in this order: Secret Rule, Glyph, Bridge, First Line, Shelf
  Order. The progress ring shows "n/5".
- **Share text:** title `Brainshelf #N`, five marks in the same fixed order.
- **Practice (past days):** a past day shows the puzzles stored for that date. Days from
  before this change show three.
- **Hints:** one per puzzle, as before; using it multiplies that puzzle's score by 0.7, as
  the other three do.
- Fair play unchanged: the server judges and scores; only the first attempt per account
  scores; answers are revealed after 00:10 UTC the next day, as for the other puzzles.
- Difficulty still rises Monday (1) to Sunday (7) for every type.

## First Line

**Play.** The player sees the opening of a public-domain book (its first sentence, cut at a
word boundary to at most 300 characters, with "…" when cut). They pick a title from a
searchable list of every book in the First Line catalogue (search by title or author). Up to
**6 guesses**.

**Clues.** Each wrong guess reveals the next clue, in this order:
1. the author's initials (e.g. "J. A." for Jane Austen),
2. the decade of first publication (e.g. "1810s"),
3. the author's country (e.g. "England" / "United Kingdom", as stored in the catalogue).
After three clues, further wrong guesses reveal nothing new. The hint reveals the next unseen
clue immediately (if all three are already shown, the hint shows the author's full name).

**Score.** Solved: 100 minus 15 per wrong guess (floor 25), ×0.7 with the hint. Six wrong
guesses: failed, 0. Gave up: 0. A repeated guess of a title already tried costs nothing.

**Reveal.** When finished (and under the base spec's reveal rule), the explanation shows the
title, author, year and the opening line in full.

**Catalogue** (`data/books/first-lines.json`, in the repo):
- About 300 books, chosen for being widely known.
- Each entry: id, title, author, initials, year of first publication, country, the opening
  text, the Project Gutenberg ebook number it was checked against, and a fame tier 1–3
  (1 = most famous).
- **Public-domain rule:** first published in **1930 or earlier** (US) **and** author died in
  **1955 or earlier** (EU life + 70, as of 2026). A test enforces both on every entry.
- A tool script (in `tools/`) checks each entry's opening text against the Gutenberg plain
  text of the named ebook, so no line is misquoted. It runs by hand when the catalogue
  changes, not in CI (it needs the network).
- Originally non-English books appear in their public-domain English translation (the
  translation must also pass the public-domain rule).

**Difficulty.** Monday and Tuesday use fame tier 1, Wednesday to Friday tier 2, Saturday and
Sunday tier 3 (builder may tune the mapping). A book is not reused within 180 days.

## Shelf Order

**Play.** Five well-known books (title and author shown) in random order. The player drags
them into order of first publication, oldest at the top, and submits. Up to **4 tries**.
After each wrong try, every book in its correct position is marked; the others are not.

**Hint.** Fixes one not-yet-correct book in its correct position, locked.

**Score.** Solved on try 1: 100; try 2: 80; try 3: 60; try 4: 40; ×0.7 with the hint.
Four wrong tries: failed, 0. Gave up: 0. Submitting an order already tried costs nothing.

**Reveal.** When finished, the explanation shows the correct order with each book's year.

**Catalogue** (`data/books/shelf.json`, in the repo):
- About 600 books with title, author and year of first publication, taken from Wikidata
  (CC0) and filtered to widely known ones (for example by number of Wikipedia language
  editions). Facts only, so modern books are allowed.
- A tool script in `tools/` builds it from a Wikidata query; the result is committed and
  reviewed by eye once (drop wrong years, duplicates and non-books). The generator reads the
  committed file, never Wikidata.

**Difficulty.** The five years are always distinct. Monday: every pair of neighbouring years
at least 25 years apart; Sunday: neighbours may be as close as 1 year, and at least two pairs
are within 5 years. Days in between scale evenly (builder sets the exact steps). Famous books
early in the week, less famous late, as for First Line. A book is not reused within 60 days.

## Name and icon

- Visible name **Brainshelf**: `app_name`, `APP_NAME`, the share title, "About Brainshelf",
  the splash, the Pages site (`docs/index.html`, privacy, terms, delete-account pages), the
  README title and intro, and copy in the app that says "Daily Trio" or "trio".
- Owner steps (dashboards, not code): the Supabase email templates and sender name, and later
  the Play listing. The plan lists them for the owner to do.
- **Icon:** a brain, as an adaptive vector icon (foreground, background, monochrome) in the
  app's existing accent colours, replacing the current one; the splash uses the same brain.
  Readable at launcher size, so a simple bold shape, not a detailed drawing. The builder
  draws it; the owner sees it on the phone before the plan finishes.

## Podium

The top three appear left to right as 1, 2, 3 (today: 2, 1, 3). Ties keep the server's order.
Block heights step down from first to third. Nothing else on the board changes.

## Constraints

- Builds on what exists: the Deno engine under `supabase/functions/_shared/engine/` (one
  folder per puzzle type: generate, judge), scoring in `engine/score.ts`, the `play` edge
  function, the generator (`generator/main.ts`, GitHub Actions, 21 days ahead, fills only
  missing date and kind pairs), and the Kotlin app (`:shared` model and play API,
  `:androidApp` one screen and view model per puzzle type).
- The database `kind` check, the attempts table and `streaks_for` change by a **new
  migration**; old migrations are never edited.
- The generator must fill First Line and Shelf Order for dates that already have the other
  three (including today), so turning this on needs no clean-up.
- The installed app and the server change together: an old app cannot read the new kinds.
  Only the owner's phone has the app, so the owner reinstalls it; no compatibility layer.
- Data attribution in `data/ATTRIBUTION.md` and the app's About screen: Wikidata (CC0) and
  Project Gutenberg as the source of public-domain texts.
- All existing rules from the base spec and Plan 2 still apply (secrets never committed, LF
  line endings, the commit attribution trailer, tests first).

## Approaches considered

1. **One design, one plan, one pull request** (chosen): rename, icon and podium as early small
   tasks, then the five-puzzle day, then the two games. Plan 3 needs all of it, and one final
   review covers everything.
2. Two plans (rename and icon first, then the games): ships the look sooner but costs two
   review cycles before Plan 3.
3. Rotating types within three a day, a fourth puzzle, or a separate "Book Trio" mode: the
   owner chose five puzzles a day.

## Calls made while writing this up (designer's calls, owner may override)

- **Translations:** year and country are the original work's. First Line entries carry the
  author's death year and, for translations, the translator, the translator's death year and
  the translation year, so the public-domain test can check them.
- **No reuse windows:** the generator reads the last 180 days of stored puzzles (service
  role, through the existing `PuzzleSink`) before picking a book; it keeps no other history.
- **The First Line pick list** travels in each puzzle's public payload (every title, so it
  gives nothing away) instead of being built into the app, so the catalogue can change
  without an app update.
- **Shelf Order's starting order** is never already correct.
- **No book appears in both** First Line and Shelf Order on the same day.
- **Accepted risk:** a player can paste a First Line opening into a search engine, or look up
  Shelf Order years, more easily than they can cheat the other three puzzles. This falls
  under the base spec's accepted risks; no countermeasure.

## Left to the builder

- The book catalogues' exact contents within the rules above, and the fame thresholds.
- Exact difficulty steps between Monday and Sunday.
- Screen layout of the two new puzzles, following the existing puzzle screens (Space Grotesk,
  cards, motion and haptics from Plan 2).
- The brain icon's drawing.
- Text of new strings.
