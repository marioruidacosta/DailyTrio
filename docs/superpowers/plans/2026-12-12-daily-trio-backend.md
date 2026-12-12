# Daily Trio Backend Implementation Plan (Plan 1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everything the Android app needs from the server: three puzzle engines, a daily generator, server-side judging and scoring, profiles with avatars, leaderboards, reports/blocks with auto-hide, account deletion and the public policy pages.

**Architecture:** Pure TypeScript puzzle engines in `supabase/functions/_shared/engine/`, run by Deno both in the `play` Edge Function (judging) and in a GitHub Actions generator (creating puzzles 21 days ahead). Postgres on Supabase holds puzzles (never readable by clients), attempts, profiles, reports and blocks; leaderboards are SQL functions. Signed-out players use Supabase anonymous sign-in, so every guess is judged on the server and no answer ever reaches a phone.

**Tech Stack:** Deno 2.x (local: `C:\Users\mcosta\devtools\deno\deno.exe`), TypeScript, Supabase (Postgres 17, Auth with email OTP + anonymous sign-in, Storage, Edge Functions), pgTAP, GitHub Actions, Supabase CLI 3.0.0 (CI only — no Docker on the owner's PC).

**Spec:** `docs/superpowers/specs/2026-12-12-daily-trio-design.md`

**Later plans:** Plan 2 — Android app (consumes the interfaces below). Plan 3 — Google Play closed test. After launch: iPhone website, admin page.

## Global Constraints

- Free services only. No paid API, no paid tier.
- English only. User-facing strings in English.
- The day changes at **00:00 UTC** for everyone.
- Each puzzle scores **0–100**; the day's maximum is **300**. Time taken never counts.
- Only the **first attempt per account** at a given day's puzzle scores; replays never change it.
- A player who gives up sees the answer only after the day ends; a solver sees the explanation at once.
- Answers, solutions and future puzzles are **never** sent to a client before the puzzle is finished.
- Score is computed on the server only.
- Anonymous (signed-out) players can play; their scores never appear on a board.
- Bridge: at most **4 links** per chain; a rejected link costs nothing.
- Username: `^[A-Za-z0-9_]{3,20}$`, unique ignoring case, no blocked word inside.
- Avatars: **24** built-in avatars, ids `1..24`; photo upload ≤ **200 KB**, `image/jpeg`, about 256 px.
- Auto-hide after **3** reports from distinct players.
- Line endings LF; `git config core.autocrlf false`. Python edits on Windows use `newline=''`.
- Downloads on the owner's network need `curl --ssl-no-revoke`.

## Review Focus

1. **Midnight boundary** — a player who starts at 23:58 UTC and finishes at 00:03 expects the score to count for the day they started. (Task 8 test `finishes within grace after midnight still score`.)
2. **Messy input** — `" Apple"`, `"APPLE"`, `"café"`, `""`, `"007"`, `"waves"` vs `"wave"`: expect normalisation (trim, lowercase) and a clear "not a valid item / unknown word" reply that costs nothing, never a crash or a wasted test. (Tasks 2, 5, 8 tests.)
3. **Double submission** — a double tap or a network retry must not score twice or flip a finished attempt. (Task 8 test `second classify on a finished attempt returns the stored result`.)
4. **Anonymous player signs up** — their earlier attempts stay theirs, and from then on they appear on the board. (Task 11 pgTAP `anonymous_then_linked`.)
5. **Odd Bridge chains** — repeated words, start/target used mid-chain, > 4 links, chain not ending at the target: rejected with a reason, attempt stays open. (Task 5 tests.)

---

## File Structure

```
DailyTrio/
  .gitattributes                       * text=auto eol=lf
  deno.json                            imports + tasks (test, generate)
  data/
    bridge/links.tsv.gz                undirected ConceptNet links "a\tb", a<b (built by Task 4)
    bridge/words.txt                   Bridge vocabulary, one word per line (also used by Plan 2 autocomplete)
    blocked-words.txt                  LDNOOBW English list (CC BY 4.0)
    ATTRIBUTION.md                     ConceptNet CC BY-SA 4.0, LDNOOBW CC BY 4.0
  tools/
    conceptnet/build.ts                one-off: assertions CSV -> data/bridge/*
    load-bridge.ts                     one-off: data/bridge -> bridge_links / bridge_words tables
  generator/
    main.ts                            CLI: generate missing puzzles today..today+21
    main_test.ts
  supabase/
    config.toml
    migrations/2026121301_core.sql     puzzles, attempts, bridge tables
    migrations/2026121302_profiles.sql profiles, blocked_words, avatars bucket
    migrations/2026121303_moderation.sql reports, blocks, auto-hide
    migrations/2026121304_boards.sql   leaderboard + stats functions
    tests/*.sql                        pgTAP
    functions/
      _shared/engine/
        types.ts  rng.ts  day.ts  score.ts
        secret_rule/{rules.ts,generate.ts,judge.ts}
        glyph/{glyphs.ts,words.ts,generate.ts,solve.ts,judge.ts}
        bridge/{graph.ts,generate.ts,judge.ts}
        *_test.ts beside each module
      play/{index.ts,handler.ts,store.ts,handler_test.ts}
      delete-account/{index.ts,handler.ts,handler_test.ts}
  docs/
    privacy.html  terms.html  delete-account.html  .nojekyll
    supabase-setup.md                  owner runbook
  .github/workflows/
    engine.yml       deno test on push/PR
    supabase.yml     pgTAP in a throwaway local Supabase (copy of MyBooks NG's)
    generate.yml     daily 03:00 UTC generator + monthly keepalive commit
```

## Shared types (defined in Task 1, used everywhere)

```ts
// supabase/functions/_shared/engine/types.ts
export type Kind = "secret_rule" | "glyph" | "bridge";
export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6 | 7;          // Monday 1 … Sunday 7
export interface GeneratedPuzzle<P, S> { kind: Kind; date: string; difficulty: Difficulty; public: P; secret: S }
export type Status = "playing" | "solved" | "failed" | "gave_up";
```

---

### Task 1: Repository, engine basics, CI for engine tests

**Files:**
- Create: `.gitattributes`, `.gitignore`, `deno.json`, `README.md`, `supabase/functions/_shared/engine/{types.ts,rng.ts,day.ts,rng_test.ts,day_test.ts}`, `.github/workflows/engine.yml`
- Move in: the spec already at `docs/superpowers/specs/2026-12-12-daily-trio-design.md` and this plan.

**Interfaces:**
- Produces: `types.ts` above; `mulberry32(seed: number): () => number` (floats in [0,1)); `seedFor(date: string, kind: Kind, salt?: number): number` (FNV-1a 32-bit of `${date}|${kind}|${salt ?? 0}`) — superseded after the final review (ruling R11): `seedFor(key, date, kind, salt = 0)` = first 4 bytes of HMAC-SHA256(key, `${date}|${kind}|${salt}`), key = secret `PUZZLE_SEED_KEY` (>= 32 chars), passed through every generator and `generateRange`; `pick<T>(rng, items: readonly T[]): T`; `shuffle<T>(rng, items: readonly T[]): T[]`; `todayUtc(now: Date): string` (`YYYY-MM-DD`); `difficultyFor(date: string): Difficulty`; `GRACE_MINUTES = 10`; `scoringOpen(date: string, now: Date): boolean` (true from `date 00:00` until `date+1 00:10` UTC); `answerRevealed(date: string, now: Date): boolean` (true from `date+1 00:10` UTC).

- [ ] **Step 1: Ask the owner** whether the GitHub repo `marioruidacosta/DailyTrio` should be public or private. Say: the free GitHub Pages hosting for the privacy/delete-account pages (Task 12) needs a public repo. Do not create the remote before the answer.
- [ ] **Step 2:** `git init`, `git config core.autocrlf false`, write `.gitattributes` (`* text=auto eol=lf`), `.gitignore` (`.env*`, `node_modules/`, `supabase/.temp/`, `*.log`, `tools/conceptnet/cache/`). `deno.json` imports: `@std/assert` → `jsr:@std/assert@1`, `@supabase/supabase-js` → `jsr:@supabase/supabase-js@2`; tasks `test: deno test --allow-read`, `generate: deno run --allow-read --allow-env --allow-net generator/main.ts`.
- [ ] **Step 3: Write failing tests** in `rng_test.ts` and `day_test.ts`:

```ts
Deno.test("same seed, same sequence", () => {
  const a = mulberry32(seedFor("2026-12-14", "glyph")); const b = mulberry32(seedFor("2026-12-14", "glyph"));
  assertEquals([a(), a(), a()], [b(), b(), b()]);
});
Deno.test("kind changes the seed", () => assertNotEquals(seedFor("2026-12-14", "glyph"), seedFor("2026-12-14", "bridge")));
Deno.test("Monday is 1, Sunday is 7", () => {
  assertEquals(difficultyFor("2026-12-14"), 1); assertEquals(difficultyFor("2026-12-20"), 7);
});
Deno.test("today is UTC", () => assertEquals(todayUtc(new Date("2026-12-14T23:30:00-02:00")), "2026-12-15"));
Deno.test("scoring open until 00:10 next day", () => {
  assertEquals(scoringOpen("2026-12-14", new Date("2026-12-15T00:09:59Z")), true);
  assertEquals(scoringOpen("2026-12-14", new Date("2026-12-15T00:10:00Z")), false);
  assertEquals(scoringOpen("2026-12-15", new Date("2026-12-14T23:59:00Z")), false);
});
Deno.test("answer revealed exactly when scoring closes", () => {
  const t = new Date("2026-12-15T00:10:00Z");
  assertEquals(answerRevealed("2026-12-14", t), !scoringOpen("2026-12-14", t));
});
```

- [ ] **Step 4:** Run `deno test --allow-read supabase/functions/_shared/engine` — expect FAIL (modules missing).
- [ ] **Step 5:** Implement `types.ts`, `rng.ts`, `day.ts` with the signatures above.
- [ ] **Step 6:** Run the tests — expect PASS.
- [ ] **Step 7:** `engine.yml`: on push/PR, `denoland/setup-deno@v2` (`v2.x`), `deno test --allow-read supabase/functions generator`.
- [ ] **Step 8: Commit** `git add -A && git commit -m "chore: repo, engine rng and day rules"`.

---

### Task 2: Secret Rule engine

**Files:**
- Create: `engine/secret_rule/{rules.ts,generate.ts,judge.ts}`, tests `rules_test.ts`, `generate_test.ts`, `judge_test.ts`; `engine/score.ts` + `score_test.ts` (this task adds `scoreSecretRule`).

**Interfaces:**
- Consumes: Task 1 rng/day/types.
- Produces:

```ts
export type Domain = "word" | "number";
export interface Rule { id: string; domain: Domain; tier: 1 | 2 | 3; hint: string; explanation: string; fits(item: string): boolean }
export const RULES: readonly Rule[];
export function normalizeItem(domain: Domain, raw: string): string | null; // trim+lowercase; word: /^[a-z]{1,15}$/; number: /^\d{1,4}$/ with leading zeros stripped ("007" -> "7"); else null
export interface SecretRulePublic { domain: Domain; examples: { item: string; fits: boolean }[]; checkItems: string[] }
export interface SecretRuleSecret { ruleId: string; answers: boolean[] }
export function generateSecretRule(date: string, words: readonly string[]): GeneratedPuzzle<SecretRulePublic, SecretRuleSecret>;
export function testItem(p: SecretRulePublic, s: SecretRuleSecret, raw: string): { ok: true; item: string; fits: boolean } | { ok: false; reason: "invalid_item" };
export function classify(s: SecretRuleSecret, answers: boolean[]): boolean;          // all 5 match
export const MAX_TESTS = 50;
export function scoreSecretRule(r: { status: Status; tests: number; hintUsed: boolean }): number;
```

Rule library (ids and tiers fixed here; hint and explanation text is the implementer's, one sentence each):

| tier | word rules | number rules |
|---|---|---|
| 1 | `double_letter`, `same_first_last`, `even_length`, `starts_with_vowel` | `digit_sum_even`, `contains_7` |
| 2 | `no_letter_e`, `exactly_two_vowels`, `first_before_last` (first letter earlier in the alphabet than last) | `divisible_by_3`, `palindrome` |
| 3 | `letters_in_order` (non-decreasing, e.g. "almost") | `digits_increasing` (strictly), `prime` |

Difficulty → tier: 1–2 → 1, 3–5 → 2, 6–7 → 3. Vowels are `aeiou`.

Generation: pick a rule of the day's tier (rng from `seedFor(date,"secret_rule")`); numbers drawn from 10–999, words from the Bridge vocabulary of length 3–9. Public: 3 examples (2 fit, 1 not), 5 check items (at least 2 fit and 2 not), all 8 distinct.

Scoring (owner-approved principles, values fixed here): solved → `max(40, 100 - 5 * max(0, tests - 3))`, then ×0.7 if hint used, rounded; failed → 20; gave_up or playing → 0.

- [ ] **Step 1: Write failing tests**, including:

```ts
Deno.test("every rule has examples on both sides", () => { /* for each RULE, find ≥1 fitting and ≥1 non-fitting item in a sample pool */ });
Deno.test("letters_in_order", () => { const r = rule("letters_in_order"); assert(r.fits("almost")); assertFalse(r.fits("table")); });
Deno.test("prime", () => { const r = rule("prime"); assert(r.fits("97")); assertFalse(r.fits("91")); assertFalse(r.fits("1")); });
Deno.test("normalize", () => {
  assertEquals(normalizeItem("word", " Apple "), "apple"); assertEquals(normalizeItem("word", "café"), null);
  assertEquals(normalizeItem("word", ""), null); assertEquals(normalizeItem("number", "007"), "7");
  assertEquals(normalizeItem("number", "-3"), null);
});
Deno.test("generation is deterministic and well-formed", () => {
  const a = generateSecretRule("2026-12-14", WORDS); const b = generateSecretRule("2026-12-14", WORDS);
  assertEquals(a, b); assertEquals(a.public.examples.length, 3); assertEquals(a.public.checkItems.length, 5);
  assertEquals(new Set([...a.public.examples.map(e => e.item), ...a.public.checkItems]).size, 8);
  const fits = a.secret.answers.filter(Boolean).length; assert(fits >= 2 && fits <= 3);
  assertEquals(tierOf(a.secret.ruleId), 1); // Monday
});
Deno.test("public part never names the rule", () => assertFalse(JSON.stringify(gen.public).includes(gen.secret.ruleId)));
Deno.test("invalid test item is rejected", () => assertEquals(testItem(p, s, "c@t"), { ok: false, reason: "invalid_item" }));
Deno.test("scores", () => {
  assertEquals(scoreSecretRule({ status: "solved", tests: 3, hintUsed: false }), 100);
  assertEquals(scoreSecretRule({ status: "solved", tests: 9, hintUsed: false }), 70);
  assertEquals(scoreSecretRule({ status: "solved", tests: 40, hintUsed: false }), 40);
  assertEquals(scoreSecretRule({ status: "solved", tests: 3, hintUsed: true }), 70);
  assertEquals(scoreSecretRule({ status: "failed", tests: 2, hintUsed: false }), 20);
  assertEquals(scoreSecretRule({ status: "gave_up", tests: 2, hintUsed: false }), 0);
});
```

`WORDS` in tests: a fixed list of ~60 common words in the test file.

- [ ] **Step 2:** Run `deno test --allow-read supabase/functions/_shared/engine/secret_rule supabase/functions/_shared/engine/score_test.ts` — expect FAIL.
- [ ] **Step 3:** Implement with the interfaces above.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(engine): secret rule puzzles`.

---

### Task 3: Glyph engine

**Files:**
- Create: `engine/glyph/{glyphs.ts,words.ts,generate.ts,solve.ts,judge.ts}` + tests; add `scoreGlyph` to `score.ts`.

**Interfaces:**
- Produces:

```ts
// A glyph is drawn on a 3×3 dot grid. Edges: 6 horizontal, 6 vertical, 8 diagonal = 20, numbered 0..19
// in this order: horizontal row by row, vertical column by column, then "\" diagonals, then "/" diagonals.
export type Glyph = number;                     // bitmask over the 20 edges
export const EDGES: readonly [number, number][]; // dot index pairs, dots 0..8 row-major
export function randomGlyph(rng: () => number): Glyph;   // 3–6 edges, connected
export interface GlyphPublic { examples: { glyphs: Glyph[]; english: string[] }[]; target: Glyph[]; tiles: string[] }
export interface GlyphSecret { answer: string[]; dictionary: Record<string, Glyph>; order: string; adjectiveAfterNoun: boolean; negationAfterVerb: boolean }
export function generateGlyph(date: string): GeneratedPuzzle<GlyphPublic, GlyphSecret>;
export function decodable(pub: Omit<GlyphPublic, "tiles">): boolean;
export function judgeGlyph(s: GlyphSecret, tokens: string[]): boolean;   // trims+lowercases tokens, exact sequence match
export const MAX_GLYPH_TRIES = 5;
export function glyphHint(pub: GlyphPublic, s: GlyphSecret, alreadyRevealed: Glyph[]): { glyph: Glyph; meaning: string };
export function scoreGlyph(r: { status: Status; wrongTries: number; hintUsed: boolean }): number;
```

Language rules (fixed here): English answer order is always `[adjS] nounS [not] verb [adjO] nounO`, with no articles. The invented language reorders S, V, O by one of the 6 orders (`order` is e.g. `"OSV"`); an adjective sits before or after its noun; "not" sits before or after the verb. Each English word maps to one distinct glyph. Word lists in `words.ts`: 16 nouns, 12 verbs in third-person form ("sees", "eats", "follows", …), 10 adjectives — implementer's choice of words, all lowercase, all also in `data/bridge/words.txt`.

By difficulty: 1–2 → order `SVO`, no adjectives, no negation; 3–4 → any order, adjectives; 5–7 → any order, adjectives and negation.

`decodable` is the solver a player would use: candidates(g) = intersection of the English words of examples containing g, minus every word appearing in an example without g; repeat "a glyph with one candidate claims that word" until stable. Decodable when every target glyph resolves and the target's shape (which of adjS, adjO, not are present) matches at least one example's shape. Generate: 4 examples + 1 target; if not decodable, regenerate with `seedFor(date, "glyph", salt+1)`, up to 200 tries (throw after). Tiles = answer words + up to 3 decoys taken from example words, shuffled.

Hint reveals the meaning of the target glyph that appears in the fewest examples (not yet revealed). Scoring: solved → `max(20, 100 - 20 * wrongTries)` ×0.7 if hint, rounded; failed (5 wrong) or gave_up → 0.

- [ ] **Step 1: Write failing tests**, including:

```ts
Deno.test("glyphs are connected with 3–6 edges", () => { for (let i = 0; i < 500; i++) { const g = randomGlyph(rng); assert(edgeCount(g) >= 3 && edgeCount(g) <= 6); assert(connected(g)); } });
Deno.test("200 consecutive days generate and are decodable", () => { for (const d of days("2027-01-04", 200)) { const p = generateGlyph(d); assert(decodable(p.public)); } });
Deno.test("Monday is plain SVO with three words", () => { const p = generateGlyph("2026-12-14"); assertEquals(p.secret.order, "SVO"); assertEquals(p.secret.answer.length, 3); });
Deno.test("Sunday can use negation", () => { assert(days("2027-01-10", 30, 7).some(d => generateGlyph(d).secret.answer.includes("not"))); });
Deno.test("not decodable when a target glyph never appears in examples", () => { /* hand-built public part */ assertFalse(decodable(pub)); });
Deno.test("judge ignores case and spaces", () => assert(judgeGlyph(s, [" Big", "DOG", "sees", "cat"])));
Deno.test("tiles contain the answer and no secret fields leak", () => {
  for (const w of p.secret.answer) assert(p.public.tiles.includes(w));
  assertFalse("dictionary" in p.public); assertFalse("answer" in p.public);
});
Deno.test("glyph scores", () => {
  assertEquals(scoreGlyph({ status: "solved", wrongTries: 0, hintUsed: false }), 100);
  assertEquals(scoreGlyph({ status: "solved", wrongTries: 4, hintUsed: false }), 20);
  assertEquals(scoreGlyph({ status: "solved", wrongTries: 1, hintUsed: true }), 56);
  assertEquals(scoreGlyph({ status: "failed", wrongTries: 5, hintUsed: false }), 0);
});
```

- [ ] **Step 2:** Run `deno test --allow-read supabase/functions/_shared/engine/glyph` — expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(engine): glyph puzzles with decodability check`.

---

### Task 4: Bridge word data from ConceptNet

**Files:**
- Create: `tools/conceptnet/build.ts`, `tools/conceptnet/build_test.ts`, `data/bridge/links.tsv.gz`, `data/bridge/words.txt`, `data/blocked-words.txt`, `data/ATTRIBUTION.md`

**Interfaces:**
- Produces: `data/bridge/words.txt` (sorted, one lowercase word per line) and `links.tsv.gz` (gzip, lines `a\tb` with `a < b`, sorted, no duplicates); `parseAssertionLine(line: string): [string, string] | null` and `buildGraph(lines: Iterable<string>, blocked: Set<string>): { words: string[]; links: [string, string][] }`.

Filtering (fixed here):
- Both ends English single words: URI `/c/en/<w>` or `/c/en/<w>/<pos>…`, `w` matches `^[a-z]{3,12}$`.
- Relations kept: `RelatedTo, Synonym, IsA, PartOf, HasA, UsedFor, AtLocation, CapableOf, HasProperty, MadeOf, Causes, HasSubevent, Antonym, SimilarTo, DistinctFrom` → treated as undirected.
- Edge weight (the JSON column's `"weight"`) ≥ 1.0; self-links dropped.
- Words in `blocked-words.txt` dropped with their links.
- Vocabulary pruned to words with degree ≥ 5, repeated until stable (links touching pruned words go too).
- Target size check: report counts; expect roughly 15k–40k words. If outside, adjust the degree floor and note it in the commit message.

- [ ] **Step 1:** Download (owner's network needs `--ssl-no-revoke`): `curl -L --ssl-no-revoke -o tools/conceptnet/cache/assertions.csv.gz https://s3.amazonaws.com/conceptnet/downloads/2019/edges/conceptnet-assertions-5.7.0.csv.gz` (~475 MB; the cache folder is git-ignored) and `curl -L --ssl-no-revoke -o data/blocked-words.txt https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/en`.
- [ ] **Step 2: Write failing tests** for `parseAssertionLine` (keeps `/r/RelatedTo` between `/c/en/ocean/n` and `/c/en/wave`; drops `/c/fr/…`, multi-word `/c/en/ice_cream`, weight 0.5, `/r/ExternalURL`) and `buildGraph` (pruning removes a degree-1 leaf; blocked word removed; output pairs ordered `a < b`).
- [ ] **Step 3:** Run `deno test --allow-read tools/conceptnet` — expect FAIL.
- [ ] **Step 4:** Implement `build.ts` streaming the gzip with `DecompressionStream` and `TextLineStream` (`jsr:@std/streams@1`); `main` writes the two data files.
- [ ] **Step 5:** Run the tests — expect PASS. Run `deno run --allow-read --allow-write tools/conceptnet/build.ts` — expect a summary like `words=… links=…` within the size range.
- [ ] **Step 6:** Spot-check: `OCEAN` and `PIANO` both in `words.txt`; `zgrep -P "^ocean\twave$"` finds the link.
- [ ] **Step 7:** `ATTRIBUTION.md`: ConceptNet 5.7 (CC BY-SA 4.0, conceptnet.io) and LDNOOBW (CC BY 4.0) with links; states that `data/bridge/*` is a derived work under CC BY-SA 4.0.
- [ ] **Step 8: Commit** `feat(data): bridge vocabulary and links from ConceptNet`.

---

### Task 5: Bridge engine

**Files:**
- Create: `engine/bridge/{graph.ts,generate.ts,judge.ts}` + tests; add `scoreBridge` to `score.ts`.

**Interfaces:**
- Consumes: Task 4 data format.
- Produces:

```ts
export interface LinkSource { isWord(w: string): Promise<boolean>; hasLink(a: string, b: string): Promise<boolean> }
export class MemoryGraph implements LinkSource { constructor(links: [string, string][]); neighbours(w: string): string[]; shortestPath(a: string, b: string, maxLinks: number): string[] | null }
export async function loadGraph(dir: string): Promise<MemoryGraph>;   // reads data/bridge
export interface BridgePublic { start: string; target: string; maxLinks: 4 }
export interface BridgeSecret { shortest: number; examplePath: string[] }
export function generateBridge(date: string, g: MemoryGraph): GeneratedPuzzle<BridgePublic, BridgeSecret>;
export type LinkVerdict = "valid" | "invalid" | "unknown_word";
export async function judgeLink(src: LinkSource, from: string, to: string): Promise<LinkVerdict>;  // normalizes both
export type ChainVerdict = { ok: true; links: number } | { ok: false; reason: "too_long" | "wrong_ends" | "repeated_word" | "unknown_word" | "broken_link"; at?: number };
export async function judgeChain(src: LinkSource, pub: BridgePublic, chain: string[]): Promise<ChainVerdict>;
export function bridgeHint(s: BridgeSecret): string;     // examplePath[1]
export function scoreBridge(r: { status: Status; links: number; shortest: number; hintUsed: boolean }): number;
```

Generation (fixed here): endpoints have degree ≥ 10 and are not linked directly; shortest path exactly 2 links on difficulty 1–3, exactly 3 links on 4–7; walk candidates in rng order from `seedFor(date,"bridge")`. `examplePath` is one shortest path. Scoring: solved → 100 if `links == shortest`, 80 if `+1`, 60 if `+2` (a 4-link chain on a 2-link day), ×0.7 if hint, rounded; gave_up → 0. There is no "failed" for Bridge.

- [ ] **Step 1: Write failing tests** on a hand-made graph (`ocean–wave`, `wave–hand`, `hand–piano`, `ocean–water`, …), including the Review Focus cases:

```ts
Deno.test("valid 3-link chain", async () => assertEquals(await judgeChain(g, pub, ["ocean", "wave", "hand", "piano"]), { ok: true, links: 3 }));
Deno.test("case and spaces normalised", async () => assertEquals((await judgeChain(g, pub, [" Ocean", "WAVE", "hand", "piano"])).ok, true));
Deno.test("more than 4 links", async () => assertEquals(await judgeChain(g, pub, six), { ok: false, reason: "too_long" }));
Deno.test("must start at start and end at target", async () => assertEquals((await judgeChain(g, pub, ["wave", "hand", "piano"])), { ok: false, reason: "wrong_ends" }));
Deno.test("repeated word", async () => assertEquals((await judgeChain(g, pub, ["ocean", "wave", "ocean", "wave", "piano"])).ok, false));
Deno.test("target used mid-chain", async () => assertEquals((await judgeChain(g, pub, ["ocean", "piano", "hand", "piano"])), { ok: false, reason: "repeated_word" }));
Deno.test("unknown word is not a broken link", async () => assertEquals(await judgeLink(g, "wave", "waves"), "unknown_word"));
Deno.test("Monday pair is 2 links apart and not adjacent", () => { const p = generateBridge("2026-12-14", big); assertEquals(p.secret.shortest, 2); });
Deno.test("bridge scores", () => {
  assertEquals(scoreBridge({ status: "solved", links: 3, shortest: 3, hintUsed: false }), 100);
  assertEquals(scoreBridge({ status: "solved", links: 4, shortest: 2, hintUsed: false }), 60);
  assertEquals(scoreBridge({ status: "solved", links: 3, shortest: 3, hintUsed: true }), 70);
});
```

`big` = `loadGraph("data/bridge")`, generating 60 consecutive days without error.

- [ ] **Step 2:** Run `deno test --allow-read supabase/functions/_shared/engine/bridge` — expect FAIL.
- [ ] **Step 3:** Implement (BFS for `shortestPath`).
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(engine): bridge puzzles`.

---

### Task 6: Database core — puzzles, attempts, bridge tables

**Files:**
- Create: `supabase/config.toml` (copy MyBooks NG's, `project_id = "dailytrio"`, `[auth] enable_anonymous_sign_ins = true`, `[auth.email] otp_length = 6`), `supabase/migrations/2026121301_core.sql`, `supabase/tests/core_test.sql`, `.github/workflows/supabase.yml` (copy MyBooks NG's db-tests job, CLI pinned `3.0.0`, plus a step `deno test --allow-read supabase/functions`).

**Interfaces:**
- Produces tables:

```sql
create table puzzles (date date, kind text check (kind in ('secret_rule','glyph','bridge')), difficulty int not null check (difficulty between 1 and 7),
  public jsonb not null, secret jsonb not null, created_at timestamptz default now(), primary key (date, kind));
create table attempts (user_id uuid references auth.users on delete cascade, date date, kind text, practice boolean not null,
  status text not null default 'playing' check (status in ('playing','solved','failed','gave_up')),
  state jsonb not null default '{}', hint_used boolean not null default false, score int not null default 0 check (score between 0 and 100),
  version int not null default 0, started_at timestamptz default now(), finished_at timestamptz,
  primary key (user_id, date, kind), foreign key (date, kind) references puzzles);
create table bridge_words (word text primary key);
create table bridge_links (a text references bridge_words, b text references bridge_words, primary key (a, b), check (a < b));
```

RLS on all four. `puzzles`, `bridge_*`: no policies (service role only). `attempts`: `select` own rows only; no insert/update/delete for clients.

- [ ] **Step 1: Write failing pgTAP test** `core_test.sql`: as an authenticated user, `select count(*) from puzzles` returns 0 rows visible even when rows exist; user A cannot see user B's attempts; a client `insert into attempts` fails with RLS error; `check (a < b)` rejects `('wave','ocean')`.
- [ ] **Step 2:** Push the branch; CI `supabase.yml` db-tests — expect FAIL (no tables). (No Docker locally: CI is the test runner, as in MyBooks NG.)
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** CI — expect PASS.
- [ ] **Step 5: Commit** `feat(db): puzzles, attempts, bridge tables`.

---

### Task 7: Daily generator and schedule; bridge data loader

**Files:**
- Create: `generator/main.ts`, `generator/main_test.ts`, `tools/load-bridge.ts`, `.github/workflows/generate.yml`, `ops/keepalive.txt`

**Interfaces:**
- Consumes: Tasks 2, 3, 5 generators; Task 6 tables.
- Produces: `interface PuzzleSink { existing(from: string, to: string): Promise<Set<string>>; insert(rows: GeneratedPuzzle<unknown, unknown>[]): Promise<void> }` (key `"${date}|${kind}"`); `async function generateRange(today: string, days: number, sink: PuzzleSink, graph: MemoryGraph, words: string[]): Promise<number>` (returns rows inserted; generates `today..today+days` inclusive, skips existing keys). `main` uses env `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `days = 21`.

- [ ] **Step 1: Write failing tests** with an in-memory sink: generates 3×22 rows on an empty sink; a second run inserts 0; with 2026-12-20 bridge already present, it inserts all others but not that one; every row's `public` passes a "no secret keys" check (`answer`, `answers`, `ruleId`, `dictionary`, `shortest`, `examplePath` absent).
- [ ] **Step 2:** Run `deno test --allow-read generator` — expect FAIL.
- [ ] **Step 3:** Implement `generator/main.ts` (Supabase client with service role; `insert` uses `upsert(..., { onConflict: "date,kind", ignoreDuplicates: true })`).
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5:** `tools/load-bridge.ts`: upserts `words.txt` then `links.tsv.gz` in batches of 1000 through the REST API with the service role key (the owner's network can't open direct DB connections). Run once per project after Task 13's setup; it is idempotent.
- [ ] **Step 6:** `generate.yml`: `schedule: cron "0 3 * * *"` and `workflow_dispatch`; runs `deno task generate` with repo secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; on the 1st of each month, writes the date to `ops/keepalive.txt` and commits it with `GITHUB_TOKEN` (`permissions: contents: write`) so GitHub never disables the schedule after 60 quiet days. The daily DB writes also keep the free Supabase project from pausing.
- [ ] **Step 7: Commit** `feat: daily puzzle generator and schedule`.

---

### Task 8: `play` Edge Function — judging, hints, give up, scoring

**Files:**
- Create: `supabase/functions/play/{index.ts,handler.ts,store.ts,handler_test.ts}`

**Interfaces:**
- Consumes: all engines; Task 6 tables.
- Produces the HTTP API Plan 2 calls. `POST /functions/v1/play`, `Authorization: Bearer <user JWT>` (anonymous or email user; no JWT → 401). Body and replies:

```ts
type Req =
  | { action: "today" }                                  // also creates nothing
  | { action: "day"; date: string }                      // past day for practice
  | { action: "rule_test"; date: string; item: string }
  | { action: "rule_classify"; date: string; answers: boolean[] }
  | { action: "glyph_submit"; date: string; tokens: string[] }
  | { action: "bridge_link"; date: string; from: string; to: string }   // free check, not recorded
  | { action: "bridge_submit"; date: string; chain: string[] }
  | { action: "hint"; date: string; kind: Kind }
  | { action: "give_up"; date: string; kind: Kind };
type PuzzleView = { kind: Kind; difficulty: Difficulty; public: unknown; attempt: AttemptView };
type AttemptView = { status: Status; practice: boolean; score: number; hintUsed: boolean; hint?: string;
                     tests?: { item: string; fits: boolean }[]; wrongTries?: number; explanation?: Explanation };
type Explanation = { kind: "secret_rule"; rule: string; answers: boolean[] } | { kind: "glyph"; answer: string[]; dictionary: Record<string, Glyph>; order: string }
                 | { kind: "bridge"; examplePath: string[] };
// "today"/"day" → { date, puzzles: PuzzleView[] }; every other action → { attempt: AttemptView, verdict?: unknown }
// Errors: 400 { error: "bad_request" | "invalid_item" | "no_puzzle" | "future_day" | "finished" }, 401, 503 { error: "not_generated" }
```

`Store` (in `store.ts`; Supabase implementation + memory implementation for tests):

```ts
interface Store {
  puzzle(date: string, kind: Kind): Promise<{ difficulty: Difficulty; public: unknown; secret: unknown } | null>;
  attempt(userId: string, date: string, kind: Kind): Promise<AttemptRow | null>;
  saveAttempt(row: AttemptRow, expectedVersion: number | null): Promise<boolean>;   // false = lost a race; null = insert
  links: LinkSource;
}
```

Rules (fixed here):
- An attempt is created on the first action that touches a puzzle; `practice = !scoringOpen(date, now)` at creation. A non-practice attempt finished after `scoringOpen` closes is stored with `practice = true` and its score kept for display only.
- `future_day` for any date after today.
- Finished attempts are immutable: any further action on them returns the stored `AttemptView` with `200`, never re-scores.
- `explanation` is included when status is `solved`, or when status is `failed`/`gave_up` **and** `answerRevealed(date, now)`, or when the attempt is practice.
- `rule_test` with an invalid item → `400 invalid_item`, test not counted. After `MAX_TESTS`, further tests → `400 bad_request`.
- `glyph_submit`: wrong → `wrongTries+1`; the 5th wrong → `failed`.
- `hint` sets `hint_used` and stores the hint text; repeating it returns the same hint.
- Optimistic concurrency: on `saveAttempt` returning false, reload and re-apply once; if it fails again, return 409.

- [ ] **Step 1: Write failing tests** with a memory store and a fixed clock, including:

```ts
Deno.test("today never exposes secrets", async () => { const r = await call({ action: "today" }); assertFalse(JSON.stringify(r).match(/ruleId|dictionary|examplePath|"answers?"/)); });
Deno.test("rule test then classify scores once", async () => { /* 3 tests, correct classify → score 100, status solved */ });
Deno.test("second classify on a finished attempt returns the stored result", async () => { /* wrong answers second time → still solved, 100 */ });
Deno.test("give up hides the answer until 00:10 next day", async () => { /* at 23:00 no explanation; clock → 00:10 next day → explanation present */ });
Deno.test("finishes within grace after midnight still score", async () => { /* start 23:58, finish 00:03 → practice false, score kept */ });
Deno.test("finish after grace becomes practice", async () => { /* start 23:58, finish 00:15 → practice true */ });
Deno.test("future day refused", async () => assertEquals((await call({ action: "day", date: "2026-12-15" }, at("2026-12-14T12:00Z"))).status, 400));
Deno.test("invalid rule item costs nothing", async () => { /* "c@t" → 400 invalid_item, tests length unchanged */ });
Deno.test("bridge_link unknown word is not recorded", async () => { /* verdict unknown_word, attempt state unchanged */ });
Deno.test("lost race is retried once", async () => { /* store whose first saveAttempt returns false */ });
Deno.test("missing puzzle → 503 not_generated", async () => {});
```

- [ ] **Step 2:** Run `deno test --allow-read supabase/functions/play` — expect FAIL.
- [ ] **Step 3:** Implement `handler.ts` (pure: `handle(req: Req, userId: string, store: Store, now: Date): Promise<{ status: number; body: unknown }>`), `store.ts` (Supabase service-role implementation: `saveAttempt` updates `where version = expected` and bumps `version`), `index.ts` (`Deno.serve`, CORS, gets the user from the JWT with `supabase.auth.getUser()`).
- [ ] **Step 4:** Run — expect PASS.
- [ ] **Step 5: Commit** `feat(play): server-side judging and scoring`.

---

### Task 9: Profiles, usernames, avatars bucket

**Files:**
- Create: `supabase/migrations/2026121302_profiles.sql`, `supabase/tests/profiles_test.sql`, `tools/load-blocked-words.ts`

**Interfaces:**
- Produces:

```sql
create table blocked_words (word text primary key);
create table profiles (user_id uuid primary key references auth.users on delete cascade, username text not null,
  avatar_builtin int not null check (avatar_builtin between 1 and 24), photo_path text,
  photo_hidden boolean not null default false, username_hidden boolean not null default false, created_at timestamptz default now());
create unique index on profiles (lower(username));
-- RPCs (security definer, reject anonymous users with 'not_signed_in'):
claim_username(p_username text) returns profiles   -- insert (random avatar 1..24) or rename; errors 'invalid_username' | 'username_taken' | 'username_blocked'; rename clears username_hidden and that user's username reports
set_avatar_builtin(p_id int) returns profiles       -- clears photo_path
set_avatar_photo() returns profiles                 -- sets photo_path = '<uid>/avatar.jpg', clears photo_hidden and that user's photo reports
my_profile() returns profiles
```

Storage bucket `avatars`: public read; `insert/update/delete` only on `<auth.uid()>/avatar.jpg`; `file_size_limit = 204800`; `allowed_mime_types = {image/jpeg}`. Blocked check: `lower(username)` contains any `blocked_words.word` of length ≥ 3. Anonymous check: `(auth.jwt() ->> 'is_anonymous')::boolean`.

- [ ] **Step 1: Write failing pgTAP**: claim valid name; `Owl_Brain` then `owl_brain` by another user → `username_taken`; `ab` → `invalid_username`; a seeded blocked word inside a name → `username_blocked`; anonymous JWT → `not_signed_in`; avatar starts in 1..24; profiles readable only through board functions (direct `select` of another user's row returns nothing).
- [ ] **Step 2:** CI — expect FAIL.
- [ ] **Step 3:** Write the migration; `tools/load-blocked-words.ts` upserts `data/blocked-words.txt` (REST, service role).
- [ ] **Step 4:** CI — expect PASS.
- [ ] **Step 5: Commit** `feat(db): profiles, usernames, avatar storage`.

---

### Task 10: Reports, blocks, auto-hide

**Files:**
- Create: `supabase/migrations/2026121303_moderation.sql`, `supabase/tests/moderation_test.sql`

**Interfaces:**
- Produces:

```sql
create table reports (reporter uuid references auth.users on delete cascade, target uuid references auth.users on delete cascade,
  what text check (what in ('photo','username')), created_at timestamptz default now(), primary key (reporter, target, what));
create table blocks (blocker uuid references auth.users on delete cascade, blocked uuid references auth.users on delete cascade,
  created_at timestamptz default now(), primary key (blocker, blocked));
report_player(p_target uuid, p_what text)   -- idempotent; anonymous → 'not_signed_in'; self → 'bad_request'
block_player(p_target uuid); unblock_player(p_target uuid); my_blocks() returns table (user_id uuid, username text)
```

Trigger after insert on `reports`: when distinct reporters for `(target, what)` reach **3**, set `photo_hidden` or `username_hidden` on the target's profile. Owner review (until the admin page exists): in the Supabase dashboard, clear the flag and delete the reports, or delete the account (documented in `docs/supabase-setup.md`, Task 13).

- [ ] **Step 1: Write failing pgTAP**: 2 reports → visible; 3rd distinct → hidden; same reporter twice counts once; self-report rejected; `my_blocks()` lists blocked players; unblock removes them. (Board filtering of blocks is tested in Task 11.)
- [ ] **Step 2:** CI — expect FAIL.
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** CI — expect PASS.
- [ ] **Step 5: Commit** `feat(db): reports, blocks and auto-hide`.

---

### Task 11: Leaderboards and stats

**Files:**
- Create: `supabase/migrations/2026121304_boards.sql`, `supabase/tests/boards_test.sql`

**Interfaces:**
- Produces (all `security definer`, `stable`):

```sql
-- Row shape shared by both boards:
-- (rank int, user_id uuid, username text, avatar_builtin int, photo_url text, score int, streak int, is_me boolean)
board_today(p_limit int default 50)      -- today's non-practice scores summed per user, highest first
board_all_time(p_limit int default 50)   -- total non-practice points, highest first; streak column = current streak
my_stats() returns table (today_score int, total int, current_streak int, best_streak int, today_rank int, all_time_rank int)
```

Rules: only users with a profile and not anonymous appear; `username` shown as `'player_' || left(user_id::text, 6)` when `username_hidden`; `photo_url` null when `photo_hidden` or no photo; users the caller blocked are left out (`blocks`, Task 10); ties share a rank (`rank()`); the caller's own row is appended when outside `p_limit`. A **streak day** is a UTC date on which the user has 3 attempts with status `solved`/`failed`/`gave_up`, any practice flag excluded (`practice = false`). Current streak counts consecutive streak days ending today, or yesterday if today isn't complete yet.

- [ ] **Step 1: Write failing pgTAP**, including `anonymous_then_linked`: a user plays while `is_anonymous = true` (not on board), then the same `user_id` becomes non-anonymous with a profile → their earlier non-practice attempts count and they appear. Also: ties share rank; caller outside top 2 with `p_limit = 2` gets an extra `is_me` row; hidden username shows `player_xxxxxx`; streak 3 over three complete days, 0 after a missed day, best streak kept; a player the caller blocked is missing from the caller's `board_today` but present for others, and back after `unblock_player`.
- [ ] **Step 2:** CI — expect FAIL.
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** CI — expect PASS.
- [ ] **Step 5: Commit** `feat(db): leaderboards and streaks`.

---

### Task 12: Delete account; public pages

**Files:**
- Create: `supabase/functions/delete-account/{index.ts,handler.ts,handler_test.ts}`, `docs/{privacy.html,terms.html,delete-account.html,.nojekyll,index.html}`

**Interfaces:**
- Produces: `POST /functions/v1/delete-account` with the user's JWT → `200 { deleted: true }`: removes `avatars/<uid>/*`, then `auth.admin.deleteUser(uid)` (cascades to all rows). Anonymous users may call it too.
- Public URLs (Play needs them stable): `https://marioruidacosta.github.io/DailyTrio/privacy.html`, `…/terms.html`, `…/delete-account.html`.

Page content (fixed points; wording the implementer's):
- **Privacy:** what is stored (email for sign-in, username, avatar/photo, puzzle attempts and scores, reports/blocks you make); photo checked on the device before upload; no ads, no tracking, no selling; processors Supabase (database/auth/storage) and Brevo (sign-in emails); deletion removes everything; contact address.
- **Terms:** no offensive, sexual, hateful or impersonating usernames or photos; reports hide content after 3 reports; the owner may remove content or accounts; puzzles are for fun, no prize.
- **Delete account:** in-app path (Profile → Delete account) and contact address for those without the app.
- [ ] **Step 1: Ask the owner which contact email** the pages and the store listing show. Do not guess.
- [ ] **Step 2: Write failing test** `handler_test.ts` with a fake admin client: deletes the storage folder before the user; no JWT → 401; storage error → still deletes user and returns 200 with `photoRemoved: false`.
- [ ] **Step 3:** Run `deno test --allow-read supabase/functions/delete-account` — expect FAIL.
- [ ] **Step 4:** Implement; write the pages (plain HTML, one shared inline style, readable on a phone).
- [ ] **Step 5:** Run — expect PASS.
- [ ] **Step 6:** Enable GitHub Pages (main, `/docs`) — **after the owner's OK** (Task 1 decides public/private).
- [ ] **Step 7: Commit** `feat: delete account and public policy pages`.

---

### Task 13: Supabase project setup and first deploy (owner + agent)

**Files:**
- Create: `docs/supabase-setup.md`

Everything here touches the owner's accounts: **each action below needs the owner's OK before it runs.**

- [ ] **Step 1:** Write `docs/supabase-setup.md` covering, in order:
  1. Owner creates a free Supabase project "dailytrio" (EU region). Free tier allows two active projects; Libravio is the other.
  2. Auth: enable Email (OTP, 6 digits), enable **anonymous sign-ins**, turn on "Confirm email".
  3. Owner creates a **new free Brevo account** for this game and its SMTP key; Auth → SMTP settings point to `smtp-relay.brevo.com:587` with that key and a sender name "Daily Trio".
  4. Apply migrations: through the Supabase MCP `apply_migration` when signed in; otherwise the owner pastes each file into the SQL editor. Then rename the history rows in `supabase_migrations.schema_migrations` to the file versions (MyBooks NG lesson).
  5. Deploy functions: `npx supabase functions deploy play --use-api --project-ref <ref> --yes` and the same for `delete-account` (direct DB connections fail on the owner's network; `--use-api` works).
  6. Run `tools/load-bridge.ts` and `tools/load-blocked-words.ts` with `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` set in the shell only (never committed, never printed).
  7. GitHub repo secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; run `generate.yml` by hand once; check `puzzles` has 66 rows.
  8. Moderation review steps in the dashboard (clear hidden flag + delete reports, or delete the user).
- [ ] **Step 2:** Walk the owner through the list; run each agent-side step only after their OK.
- [ ] **Step 3: Smoke test** against the live project: sign in anonymously with `supabase-js` from a Deno script in the scratchpad, call `play` `today` → 3 puzzles, no secret keys in the JSON; `rule_test` returns a verdict; `board_today` returns an empty list without error.
- [ ] **Step 4: Commit** `docs: supabase setup runbook`.

## Notes for Plan 2 (from the final backend review)

- Board `photo_url` is relative (`/storage/v1/object/public/avatars/<path>?v=<n>`); the app prefixes its `SUPABASE_URL` (ruling R9).
- `set_avatar_builtin` only clears `profiles.photo_path`. The photo file stays public by URL, so when the player switches to a built-in avatar the app must also delete `avatars/<uid>/avatar.jpg` through the Storage API (`storage.from("avatars").remove([...])`). The privacy page promises this.
- Boards break ties at the `p_limit` cut by `user_id`: players tied with the last shown row may be left out, while sharing its rank.
- `play` errors: `401 unauthorized` (bad or missing token), `503 auth_unavailable` (Auth service failed; retry), `400 invalid_item` for a Glyph token not in the tiles (no try spent), `400 bad_request` for a body over 8 KB (refused from `Content-Length` before reading when declared).
- `claim_username` errors: `username_blocked` now means a strong substring anywhere or a blocked whole word as a token (letters split by `_`, digits or other characters).
- `data/bridge/words.txt` (autocomplete) is filtered by both blocklists.
