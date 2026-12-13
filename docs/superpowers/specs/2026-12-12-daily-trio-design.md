# Daily Trio — design

Amended by `2026-12-13-brainshelf-book-games-design.md`: renamed Brainshelf, five puzzles a day.

Date: 2026-12-12. Status: draft for approval.
"Daily Trio" is a working name (designer's call); the final name is open.

## Intent

A short daily brain-teaser game for the phone that exercises creative
thinking — forming hypotheses, decoding patterns, making unusual
connections — rather than recall or arithmetic. The owner plays alone,
but scores go on a public leaderboard so anyone who installs it competes.

Success: a 5-minute daily habit that feels fresh every day, with an "aha"
moment in each puzzle, and a board worth checking.

## Goals

- Every day, the same three puzzles for every player: one Secret Rule, one
  Glyph, one Bridge.
- Accounts, usernames, avatars (built-in or own photo), public leaderboard.
- Puzzles generated automatically so the game never runs out.
- Free to run (the owner's rule: only free services; the Google Play
  developer fee is already paid).

## Non-goals (for now)

- Languages other than English (screens should be ready for a Portuguese
  translation later; no Portuguese content).
- AI judging of Bridge links (may come later).
- Ads, purchases, multiplayer, chat, friends lists, private groups.
- iPhone App Store release (paid; iPhone players use the website).

## Anti-goals

- Puzzles that feel arbitrary or unfair — an answer must be explainable
  after the fact.
- A leaderboard that can be won by cheating (answers or future puzzles on
  the phone).
- Offensive photos or usernames visible to strangers for long.
- Running costs of any kind.

## The game

### Daily trio

- A new trio unlocks at **00:00 UTC** for everyone (designer's call: one
  public board needs one shared day). Past days stay playable for practice
  but score nothing.
- Difficulty rises through the week: Monday easiest, Sunday hardest.
- Each puzzle has **one hint**; using it lowers that puzzle's score.
- After solving (or giving up), the player sees the explanation.
- Playable signed out; only signed-in players' scores reach the board.

### Puzzle types

**Secret Rule.** The game hides a rule (e.g. "words with a double letter",
"numbers whose digits sum to an even number"). The player types test
items; each is marked ✓ (fits) or ✗. When ready, the player presses
"I know it" and must classify **5 new items** correctly. Score: fewer
tests is better. A wrong classification ends the attempt with a reduced
score and the rule revealed (designer's call; builder may refine).

**Glyph.** Four short sentences in an invented symbol language, each with
its English translation. The player translates a fifth sentence, written
in symbols, into English by tapping English word tiles from a bank into
order (designer's call: symbols to English). Wrong submissions may be
retried; fewer tries score more. Each day's language has its own symbols
and word order.

**Bridge.** Two unrelated words (e.g. OCEAN and PIANO). The player builds
a chain of at most 4 steps, each step an association, from one to the
other. Any chain is valid if every link is in the built-in association
list (derived from **ConceptNet**, free, CC BY-SA 4.0 — attribution shown
in the app). Each puzzle's pair is chosen so a chain of ≤ 4 steps exists.
Shorter chains score more.

Input (decided by the owner): the player **types each word freely**, with
autocomplete suggestions drawn only from the list's vocabulary. A link the
list rejects costs nothing — the player simply tries another word.

### Scoring

Each puzzle scores up to 100 points; the day's score is the sum (max 300).
Exact formulas are the builder's call, within these principles: solving
always beats not solving; fewer tests / shorter chains / no hint score
higher; time taken does not count (it's a thinking game, not a race).

### Streak

A day counts toward the streak when all three puzzles are finished
(solved or given up). Missing a day resets the current streak; the best
streak is kept.

## Accounts and profile

- Sign-in with an **email code** through Supabase Auth, emails sent via
  **Brevo SMTP** (as in Libravio), from a **separate free Brevo account**
  (designer's call: the free 300 emails/day must not be shared, or a busy
  game day could block Libravio sign-ins). The owner creates the account
  during setup.
- **Username**: unique, 3–20 characters, checked against a blocklist of
  offensive words; reportable like photos.
- **Avatar**: a set of about 24 built-in illustrated avatars in the game's
  style (a random one assigned at sign-up), or an uploaded photo cropped to
  a circle and resized to about 256 px on the phone before upload.
- Delete account: in the app and on a public web page (Play requirement).

## Leaderboard

- **Today**: everyone's score on today's trio, highest first.
- **All-time**: total points and current streak.
- Shows rank, avatar, username, score, streak; the player's own row is
  always visible.

## Fair play

- Answers and solutions never reach the phone before the puzzle is
  finished. The phone sends guesses; the server judges them (Secret Rule
  tests, final classification, Glyph translation, each Bridge link).
- Future days' puzzles are not readable by clients.
- Score is computed on the server from the recorded attempts, never sent by
  the phone.
- Only the **first attempt per account** at today's trio scores; replays
  never change it (designer's call).
- A player who **gives up** sees the answer only after the day ends
  (00:00 UTC), signed in or not; a player who solves sees the explanation
  at once, since they already found it (designer's call). This stops
  "give up signed out, then sign in and score".
- Accepted risk, as in other daily games: answers posted publicly, or a
  second account used to scout. Not worth heavier measures at launch.

## Moderation (decided: option 3)

- Before a photo uploads, a **free on-device nudity detector** checks it;
  flagged photos are refused.
- Any player can **report** a photo or username and **block** a player
  (block hides them from the blocker's board).
- After **3 reports** a photo is hidden and replaced by a built-in avatar
  (a username is replaced by a neutral placeholder) until the owner reviews
  it on an admin page: restore, or confirm removal.
- Terms forbidding offensive content are shown at sign-up and on a public
  page (Play requirement for user-generated content).

## Puzzle generation

- Generators for all three types run on a free schedule (GitHub Actions)
  and store puzzles in Supabase a few weeks ahead.
- Secret Rule: a library of rule families (letter patterns, digit
  properties, categories, …) combined with test items, tagged by
  difficulty.
- Glyph: a generator inventing a small language per puzzle (symbols,
  vocabulary, word order) and the example sentences, guaranteeing the
  fifth sentence is decodable from the four.
- Bridge: word pairs picked from the ConceptNet-derived list with a known
  chain of ≤ 4 steps.
- Admin page: preview upcoming puzzles, replace a dud. Optional — the game
  runs without the owner's attention.

## How it gets made (decided)

**Approaches considered:**

- A. Installable website (React + Supabase), wrapped for Google Play as a
  Trusted Web Activity. One codebase, cheapest. Not chosen.
- **B. Native Kotlin Android app + React website for iPhone, on Supabase,
  like MyBooks NG. Chosen by the owner.** More work (two interfaces) but a
  native Android app.
- C. React Native / Expo. New stack; App Store fee breaks the free rule.
  Not chosen.

**So:**

- New repository, structured like MyBooks NG (`C:\Users\mcosta\GIT\MyBooksNewGeneration`):
  Kotlin Android app with Jetpack Compose; a shared Kotlin module for
  models and Supabase access; a React + Vite website (`web/`) installable
  on iPhone with Add to Home Screen, deployed to GitHub Pages.
- **Its own Supabase project** (free tier: database, auth, storage for
  avatars, edge functions for judging guesses and computing scores).
- Google Play release from the owner's existing personal developer
  account (closed test first, ~12 testers for 14 days).
- On-device nudity check: a free model on both sides (TensorFlow Lite on
  Android, TensorFlow.js / nsfwjs on the web).

## Launch order (decided by the owner)

1. **Android first**, as a Google Play closed test, with the full game:
   all three puzzle types, accounts, avatars, leaderboard, report and
   block, on-device photo check, generators running daily.
2. Then the **iPhone website** and the **admin page** (puzzle preview,
   report review). Until the admin page exists, the owner reviews hidden
   photos and usernames directly in the Supabase dashboard.

## Constraints

- Free services only (Play fee already paid).
- The owner's PC has 16 GB RAM and Gradle often runs out of memory; keep
  the Android build lean.
- Supabase free projects pause after a week with no activity; the daily
  generation job keeps it awake. Free tier allows two active projects —
  Libravio is one.
- Corporate TLS proxy on the owner's network (see local notes) affects
  tooling, not the design.
- Play: privacy policy and delete-account pages must be public and stable.

## Left to the builder

- Exact scoring formulas, hint content, the 5-item check details.
- Rule families, Glyph grammar features, Bridge link list size and
  filtering of weak/odd ConceptNet links.
- Avatar art style and the visual design of the game.
- Database schema, API shape, offline behaviour of today's trio.
- Daily reminder notification (nice to have).
- Final name.
