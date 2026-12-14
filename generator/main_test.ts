import {
  assert,
  assertEquals,
  assertNotEquals,
  assertRejects,
  assertThrows,
} from "@std/assert";
import {
  loadGraph,
  MemoryGraph,
} from "../supabase/functions/_shared/engine/bridge/graph.ts";
import type { GeneratedPuzzle } from "../supabase/functions/_shared/engine/types.ts";
import { TEST_SEED_KEY as K } from "../supabase/functions/_shared/engine/testing.ts";
import { loadFirstLines } from "../supabase/functions/_shared/engine/first_line/catalogue.ts";
import { loadShelf } from "../supabase/functions/_shared/engine/shelf_order/catalogue.ts";
import {
  generateRange,
  type GeneratorData,
  type PuzzleSink,
  readSeedKey,
} from "./main.ts";

const graph = await loadGraph("data");
const data: GeneratorData = {
  graph,
  firstLines: await loadFirstLines("data"),
  shelf: await loadShelf("data"),
};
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
    for (const [k, r] of this.rows) {
      if (r.date >= from && r.date <= to) keys.add(k);
    }
    return Promise.resolve(keys);
  }
  secrets(kind: string, from: string, to: string) {
    const out: { date: string; secret: unknown }[] = [];
    for (const r of this.rows.values()) {
      if (r.kind === kind && r.date >= from && r.date <= to) {
        out.push({ date: r.date, secret: r.secret });
      }
    }
    return Promise.resolve(out);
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

Deno.test("empty sink gets 5 kinds x 22 days", async () => {
  const sink = new MemorySink();
  assertEquals(await generateRange("2026-12-13", 21, sink, data, K), 110);
  assertEquals(sink.rows.size, 110);
  assert(sink.rows.has("2027-01-03|glyph"));
  assert(!sink.rows.has("2027-01-04|glyph"));
});

Deno.test("second run inserts nothing", async () => {
  const sink = new MemorySink();
  await generateRange("2026-12-13", 21, sink, data, K);
  assertEquals(await generateRange("2026-12-13", 21, sink, data, K), 0);
});

Deno.test("existing bridge row is skipped, others filled", async () => {
  const sink = new MemorySink();
  const marker = {
    kind: "bridge",
    date: "2026-12-20",
    difficulty: 7,
    public: {},
    secret: {},
  } as GeneratedPuzzle<unknown, unknown>;
  await sink.insert([marker]);
  assertEquals(await generateRange("2026-12-13", 21, sink, data, K), 109);
  assertEquals(sink.rows.get("2026-12-20|bridge"), marker);
  assert(sink.rows.has("2026-12-20|glyph"));
});

Deno.test("public parts never carry secret keys (all kinds)", async () => {
  const sink = new MemorySink();
  await generateRange("2026-12-13", 21, sink, data, K);
  const kinds = new Set<string>();
  for (const r of sink.rows.values()) {
    kinds.add(r.kind);
    const keys = keysIn(r.public);
    for (const f of FORBIDDEN) {
      assert(!keys.includes(f), `${r.kind} ${r.date} leaks ${f}`);
    }
  }
  assertEquals(kinds.size, 5);
});

Deno.test("a failing generator fails the run loudly and inserts nothing", async () => {
  const sink = new MemorySink();
  const bad = { ...data, graph: new MemoryGraph([], []) };
  await assertRejects(() => generateRange("2026-12-13", 2, sink, bad, K));
  assertEquals(sink.rows.size, 0);
});

Deno.test("two keys give different puzzles for the same dates", async () => {
  const a = new MemorySink();
  const b = new MemorySink();
  await generateRange("2026-12-13", 6, a, data, K);
  await generateRange("2026-12-13", 6, b, data, K.replace("test", "TEST"));
  for (const [k, row] of a.rows) {
    assertNotEquals(b.rows.get(k)!.public, row.public, k);
  }
});

Deno.test("the seed key is required and must be long enough", () => {
  const env = (v?: string) => (name: string) =>
    name === "PUZZLE_SEED_KEY" ? v : undefined;
  assertThrows(() => readSeedKey(env(undefined)), Error, "PUZZLE_SEED_KEY");
  assertThrows(() => readSeedKey(env("too-short")), Error, "PUZZLE_SEED_KEY");
  assertEquals(readSeedKey(env(K)), K);
});

const OLD = ["secret_rule", "glyph", "bridge"] as const;

Deno.test("adds only the two new kinds to days that have three", async () => {
  const sink = new MemorySink();
  const old = new MemorySink();
  await generateRange("2026-12-13", 21, old, data, K);
  const threes = [...old.rows.values()].filter((r) =>
    (OLD as readonly string[]).includes(r.kind)
  );
  await sink.insert(threes);
  assertEquals(sink.rows.size, 66);
  const before = new Set(sink.rows.keys());
  assertEquals(await generateRange("2026-12-13", 21, sink, data, K), 44);
  for (const [k, r] of sink.rows) {
    if (!before.has(k)) {
      assert(r.kind === "first_line" || r.kind === "shelf_order", k);
    }
  }
});

Deno.test("never repeats a First Line book within 180 days, counting stored books", async () => {
  const sink = new MemorySink();
  // A stored book 100 days before today must not come back in the new range.
  const first = [...data.firstLines].sort((a, b) => a.id.localeCompare(b.id));
  const stored = {
    kind: "first_line",
    date: "2026-09-04",
    difficulty: 5,
    public: {},
    secret: { bookId: first[0].id, wikidata: first[0].wikidata },
  } as GeneratedPuzzle<unknown, unknown>;
  await sink.insert([stored]);
  await generateRange("2026-12-13", 21, sink, data, K);
  const seen = new Map<string, string>([[first[0].id, "2026-09-04"]]);
  const rows = [...sink.rows.values()].filter((r) => r.kind === "first_line")
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const r of rows) {
    if (r === stored) continue;
    const id = (r.secret as { bookId: string }).bookId;
    const prev = seen.get(id);
    if (prev !== undefined) {
      assert(
        (Date.parse(r.date) - Date.parse(prev)) / 86_400_000 > 180,
        `${id} repeats ${prev} -> ${r.date}`,
      );
    }
    seen.set(id, r.date);
  }
});

Deno.test("same-day books differ", async () => {
  const sink = new MemorySink();
  await generateRange("2026-12-13", 21, sink, data, K);
  for (const r of sink.rows.values()) {
    if (r.kind !== "first_line") continue;
    const shelf = sink.rows.get(`${r.date}|shelf_order`)!.secret as {
      wikidata: string[];
    };
    const fl = r.secret as { wikidata: string };
    assert(!shelf.wikidata.includes(fl.wikidata), r.date);
  }
});
