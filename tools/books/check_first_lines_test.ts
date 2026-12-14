import { assertEquals } from "@std/assert";
import { normaliseForMatch, stripGutenbergHeader } from "./check-first-lines.ts";

Deno.test("normalises quotes and spaces", () => {
  assertEquals(
    normaliseForMatch("  \u201CWell,\u201D said\r\n  _Mr._ Bennet,\u00A0\u2018no.\u2019 "),
    "\"well,\" said mr. bennet, 'no.'",
  );
  assertEquals(normaliseForMatch("it was\n\nthe best"), "it was the best");
  assertEquals(normaliseForMatch("MARLEY was dead"), normaliseForMatch("Marley was dead"));
  assertEquals(normaliseForMatch("way--in short"), normaliseForMatch("way\u2014in short"));
});

Deno.test("stripGutenbergHeader keeps only the body", () => {
  const raw = "Title: X\r\n*** START OF THE PROJECT GUTENBERG EBOOK X ***\r\nBody line.\r\n" +
    "*** END OF THE PROJECT GUTENBERG EBOOK X ***\r\nLicence.";
  assertEquals(stripGutenbergHeader(raw).trim(), "Body line.");
  assertEquals(stripGutenbergHeader("No markers here."), "No markers here.");
});
