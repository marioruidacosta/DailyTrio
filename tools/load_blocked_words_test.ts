import { assertEquals } from "@std/assert";
import { batches, LISTS, loadBlockedWords, parseWords, type WordSink } from "./load-blocked-words.ts";

Deno.test("parseWords trims, lowercases, drops blanks, CR and duplicates", () => {
  assertEquals(parseWords("Foo\r\n bar \n\nfoo\ntwo words\n"), ["foo", "bar", "two words"]);
});

Deno.test("batches splits in order, last one short", () => {
  assertEquals(batches([1, 2, 3], 2), [[1, 2], [3]]);
});

Deno.test("loadBlockedWords sends 500 per request", async () => {
  const sizes: number[] = [];
  const sink: WordSink = { upsertWords: (w) => (sizes.push(w.length), Promise.resolve()) };
  await loadBlockedWords(sink, Array.from({ length: 1100 }, (_, i) => `w${i}`));
  assertEquals(sizes, [500, 500, 100]);
});

Deno.test("both lists are loaded, and their files parse", async () => {
  assertEquals(LISTS.map((l) => l.table), ["blocked_words", "blocked_substrings"]);
  for (const l of LISTS) {
    const words = parseWords(await Deno.readTextFile(l.file));
    assertEquals(words.length > 10, true, l.file);
  }
});
