import { assertEquals, assertNotEquals } from "@std/assert";
import { mulberry32, pick, seedFor, shuffle } from "./rng.ts";

Deno.test("same seed, same sequence", () => {
  const a = mulberry32(seedFor("2026-12-14", "glyph"));
  const b = mulberry32(seedFor("2026-12-14", "glyph"));
  assertEquals([a(), a(), a()], [b(), b(), b()]);
});

Deno.test("kind changes the seed", () =>
  assertNotEquals(
    seedFor("2026-12-14", "glyph"),
    seedFor("2026-12-14", "bridge"),
  ));

Deno.test("salt changes the seed", () =>
  assertNotEquals(
    seedFor("2026-12-14", "glyph"),
    seedFor("2026-12-14", "glyph", 1),
  ));

Deno.test("rng floats stay in [0,1)", () => {
  const r = mulberry32(42);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    if (v < 0 || v >= 1) throw new Error(`out of range: ${v}`);
  }
});

Deno.test("pick returns an item, deterministically", () => {
  const items = ["a", "b", "c"] as const;
  assertEquals(pick(mulberry32(7), items), pick(mulberry32(7), items));
});

Deno.test("shuffle keeps items and does not mutate input", () => {
  const items = [1, 2, 3, 4, 5];
  const out = shuffle(mulberry32(3), items);
  assertEquals([...out].sort(), items);
  assertEquals(items, [1, 2, 3, 4, 5]);
});
