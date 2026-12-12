import { createClient } from "@supabase/supabase-js";
import { loadGraph, type MemoryGraph } from "../supabase/functions/_shared/engine/bridge/graph.ts";
import { generateBridge } from "../supabase/functions/_shared/engine/bridge/generate.ts";
import { todayUtc } from "../supabase/functions/_shared/engine/day.ts";
import { generateGlyph } from "../supabase/functions/_shared/engine/glyph/generate.ts";
import { MIN_SEED_KEY_LENGTH } from "../supabase/functions/_shared/engine/rng.ts";
import { generateSecretRule } from "../supabase/functions/_shared/engine/secret_rule/generate.ts";
import type { GeneratedPuzzle } from "../supabase/functions/_shared/engine/types.ts";

export interface PuzzleSink {
  /** Keys `"${date}|${kind}"` of puzzles already stored between the two dates, inclusive. */
  existing(from: string, to: string): Promise<Set<string>>;
  insert(rows: GeneratedPuzzle<unknown, unknown>[]): Promise<void>;
}

const DAY_MS = 86_400_000;

function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The secret seed key from the environment. Throws with a clear message when it
 * is missing or shorter than MIN_SEED_KEY_LENGTH characters.
 */
export function readSeedKey(get: (name: string) => string | undefined): string {
  const key = get("PUZZLE_SEED_KEY");
  if (!key || key.length < MIN_SEED_KEY_LENGTH) {
    throw new Error(
      `PUZZLE_SEED_KEY must be set to a secret of at least ${MIN_SEED_KEY_LENGTH} characters ` +
        "(see docs/supabase-setup.md); without it future puzzles could be computed from the public repo",
    );
  }
  return key;
}

/**
 * Generates every missing puzzle from `today` to `today + days` inclusive.
 * Secret Rule items come from the common words of `graph`. `key` is the secret
 * seed key. Any generator error propagates before anything is inserted, so a
 * bad day fails the run.
 */
export async function generateRange(
  today: string,
  days: number,
  sink: PuzzleSink,
  graph: MemoryGraph,
  key: string,
): Promise<number> {
  const words = [...graph.common].sort();
  const last = addDays(today, days);
  const have = await sink.existing(today, last);
  const rows: GeneratedPuzzle<unknown, unknown>[] = [];
  for (let i = 0; i <= days; i++) {
    const date = addDays(today, i);
    const makers: [string, () => GeneratedPuzzle<unknown, unknown>][] = [
      ["secret_rule", () => generateSecretRule(date, words, key)],
      ["glyph", () => generateGlyph(date, key)],
      ["bridge", () => generateBridge(date, graph, key)],
    ];
    for (const [kind, make] of makers) {
      if (have.has(`${date}|${kind}`)) continue;
      rows.push(make());
    }
  }
  if (rows.length > 0) await sink.insert(rows);
  return rows.length;
}

function supabaseSink(url: string, key: string): PuzzleSink {
  const db = createClient(url, key, { auth: { persistSession: false } });
  return {
    async existing(from, to) {
      const { data, error } = await db.from("puzzles").select("date, kind")
        .gte("date", from).lte("date", to);
      if (error) throw new Error(`read puzzles: ${error.message}`);
      return new Set((data ?? []).map((r) => `${r.date}|${r.kind}`));
    },
    async insert(rows) {
      const { error } = await db.from("puzzles").upsert(
        rows.map((r) => ({
          date: r.date,
          kind: r.kind,
          difficulty: r.difficulty,
          public: r.public,
          secret: r.secret,
        })),
        { onConflict: "date,kind", ignoreDuplicates: true },
      );
      if (error) throw new Error(`insert puzzles: ${error.message}`);
    },
  };
}

async function main(): Promise<number> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
    return 1;
  }
  let seedKey: string;
  try {
    seedKey = readSeedKey((name) => Deno.env.get(name));
  } catch (e) {
    console.error((e as Error).message);
    return 1;
  }
  const graph = await loadGraph("data");
  const n = await generateRange(todayUtc(new Date()), 21, supabaseSink(url, key), graph, seedKey);
  console.log(`inserted ${n} puzzles`);
  return 0;
}

if (import.meta.main) {
  try {
    Deno.exit(await main());
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    Deno.exit(1);
  }
}
