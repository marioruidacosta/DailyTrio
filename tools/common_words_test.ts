import { assert, assertEquals } from "@std/assert";

const read = async (p: string) => (await Deno.readTextFile(p)).split("\n").filter(Boolean);

Deno.test("common words: subset of bridge words, sorted, sane size", async () => {
  const common = await read("data/common-words.txt");
  const vocab = new Set(await read("data/bridge/words.txt"));
  assert(common.length >= 5000 && common.length <= 20000, `size ${common.length}`);
  assertEquals(common, [...common].sort());
  assertEquals(common.filter((w) => !vocab.has(w)), []);
});

Deno.test("word lists hold no blocked word and no strong substring", async () => {
  const blocked = new Set((await read("data/blocked-words.txt")).map((w) => w.trim().toLowerCase()));
  const strong = (await read("data/strong-substrings.txt")).map((w) => w.trim().toLowerCase());
  assert(strong.length >= 10, `strong list size ${strong.length}`);
  for (const path of ["data/common-words.txt", "data/bridge/words.txt"]) {
    const bad = (await read(path)).filter((w) => blocked.has(w) || strong.some((s) => w.includes(s)));
    assertEquals(bad, [], path);
  }
});
