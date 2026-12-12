import { assert, assertEquals, assertNotEquals, assertRejects, assertThrows } from "@std/assert";
import { loadGraph, MemoryGraph } from "../supabase/functions/_shared/engine/bridge/graph.ts";
import type { GeneratedPuzzle } from "../supabase/functions/_shared/engine/types.ts";
import { TEST_SEED_KEY as K } from "../supabase/functions/_shared/engine/testing.ts";
import { generateRange, type PuzzleSink, readSeedKey } from "./main.ts";

const graph = await loadGraph("data");
const FORBIDDEN = [
  "answer",
  "answers",
  "ruleId",
  "dictionary",
  "shortest",
  "examplePath",
];

class MemorySink implements PuzzleSink {
  rows = new Map<string, GeneratedPuzzle<unknown, unknown>>();
  existing(from: string, to: string): Promise<Set<string>> {
    const keys = new Set<string>();
    for (const [k, r] of this.rows) if (r.date >= from && r.date <= to) keys.add(k);
    return Promise.resolve(keys);
  }
  insert(rows: GeneratedPuzzle<unknown, unknown>[]): Promise<void> {
    for (const r of rows) this.rows.set(`${r.date}|${r.kind}`, r);
    return Promise.resolve();
  }
}

function keysIn(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => keysIn(x, out));
  else if (v !== null && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      out.push(k);
      keysIn(x, out);
    }
  }
  return out;
}

Deno.test("empty sink gets 3 kinds x 22 days", async () => {
  const sink = new MemorySink();
  assertEquals(await generateRange("2026-12-13", 21, sink, graph, K), 66);
  assertEquals(sink.rows.size, 66);
  assert(sink.rows.has("2027-01-03|glyph"));
  assert(!sink.rows.has("2027-01-04|glyph"));
});

Deno.test("second run inserts nothing", async () => {
  const sink = new MemorySink();
  await generateRange("2026-12-13", 21, sink, graph, K);
  assertEquals(await generateRange("2026-12-13", 21, sink, graph, K), 0);
});

Deno.test("existing bridge row is skipped, others filled", async () => {
  const sink = new MemorySink();
  const marker = { kind: "bridge", date: "2026-12-20", difficulty: 7, public: {}, secret: {} } as GeneratedPuzzle<unknown, unknown>;
  await sink.insert([marker]);
  assertEquals(await generateRange("2026-12-13", 21, sink, graph, K), 65);
  assertEquals(sink.rows.get("2026-12-20|bridge"), marker);
  assert(sink.rows.has("2026-12-20|glyph"));
});

Deno.test("public parts never carry secret keys (all kinds)", async () => {
  const sink = new MemorySink();
  await generateRange("2026-12-13", 21, sink, graph, K);
  const kinds = new Set<string>();
  for (const r of sink.rows.values()) {
    kinds.add(r.kind);
    const keys = keysIn(r.public);
    for (const f of FORBIDDEN) assert(!keys.includes(f), `${r.kind} ${r.date} leaks ${f}`);
  }
  assertEquals(kinds.size, 3);
});

Deno.test("a failing generator fails the run loudly and inserts nothing", async () => {
  const sink = new MemorySink();
  const badGraph = new MemoryGraph([], []);
  await assertRejects(() => generateRange("2026-12-13", 2, sink, badGraph, K));
  assertEquals(sink.rows.size, 0);
});

Deno.test("two keys give different puzzles for the same dates", async () => {
  const a = new MemorySink();
  const b = new MemorySink();
  await generateRange("2026-12-13", 6, a, graph, K);
  await generateRange("2026-12-13", 6, b, graph, K.replace("test", "TEST"));
  for (const [k, row] of a.rows) {
    assertNotEquals(b.rows.get(k)!.public, row.public, k);
  }
});

Deno.test("the seed key is required and must be long enough", () => {
  const env = (v?: string) => (name: string) => name === "PUZZLE_SEED_KEY" ? v : undefined;
  assertThrows(() => readSeedKey(env(undefined)), Error, "PUZZLE_SEED_KEY");
  assertThrows(() => readSeedKey(env("too-short")), Error, "PUZZLE_SEED_KEY");
  assertEquals(readSeedKey(env(K)), K);
});
