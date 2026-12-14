import { assertEquals } from "@std/assert";
import { normaliseForMatch, OPENING_WINDOW, openingFound, stripGutenbergHeader } from "./check-first-lines.ts";

Deno.test("normalises quotes and spaces", () => {
  assertEquals(
    normaliseForMatch("  \u201CWell,\u201D said\r\n  _Mr._ Bennet,\u00A0\u2018no.\u2019 "),
    "\"well,\" said mr. bennet, 'no.'",
  );
  assertEquals(normaliseForMatch("it was\n\nthe best"), "it was the best");
  assertEquals(normaliseForMatch("MARLEY was dead"), normaliseForMatch("Marley was dead"));
  assertEquals(normaliseForMatch("way--in short"), normaliseForMatch("way\u2014in short"));
  assertEquals(normaliseForMatch("were-- Flopsy"), normaliseForMatch("were\u2014Flopsy"));
});

Deno.test("stripGutenbergHeader keeps only the body", () => {
  const raw = "Title: X\r\n*** START OF THE PROJECT GUTENBERG EBOOK X ***\r\nBody line.\r\n" +
    "*** END OF THE PROJECT GUTENBERG EBOOK X ***\r\nLicence.";
  assertEquals(stripGutenbergHeader(raw).trim(), "Body line.");
  assertEquals(stripGutenbergHeader("No markers here."), "No markers here.");
});

Deno.test("opening must sit in the first 20,000 characters", () => {
  assertEquals(OPENING_WINDOW, 20_000);
  const opening = "Call me Ishmael.";
  assertEquals(openingFound("CHAPTER 1.\r\n\r\nCall me\r\nIshmael. Some years ago", opening), true);
  assertEquals(openingFound("No such line here.", opening), false);
  const pad = (n: number) => "x".repeat(n) + " ";
  assertEquals(openingFound(pad(OPENING_WINDOW - opening.length - 2) + opening, opening), true);
  assertEquals(openingFound(pad(OPENING_WINDOW) + opening, opening), false);
  // the whole opening must fit inside the window, not just its start
  assertEquals(openingFound(pad(OPENING_WINDOW - 6) + opening, opening), false);
});
