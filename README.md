# Daily Trio

Backend for Daily Trio, a daily puzzle game with three puzzles a day (Secret Rule, Glyph, Bridge). It runs on Supabase (Postgres, Auth, Storage, Edge Functions). Puzzle engines are pure TypeScript run by Deno, both for server-side judging and for the daily generator.

Design: `docs/superpowers/specs/2026-12-12-daily-trio-design.md`.

## Tests

Install Deno 2.x, then run:

```
deno task test
```
