import { assert, assertEquals } from "@std/assert";

const read = async (p: string) => (await Deno.readTextFile(p)).split("\n").filter(Boolean);

Deno.test("common words: subset of bridge words, sorted, sane size", async () => {
  const common = await read("data/common-words.txt");
  const vocab = new Set(await read("data/bridge/words.txt"));
  assert(common.length >= 5000 && common.length <= 20000, `size ${common.length}`);
  assertEquals(common, [...common].sort());
  assertEquals(common.filter((w) => !vocab.has(w)), []);
});
