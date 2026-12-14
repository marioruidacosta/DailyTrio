import { assertEquals, assertThrows } from "@std/assert";
import { booksFromSparql, parseShelfEdits, parseYearOverrides, type ShelfSources, type SparqlReply } from "./build-shelf.ts";

/** One binding as the details query returns it (`?item ?links ?title ?authorName ?date ?precision`). */
function row(q: string, links: number, title: string, author: string, date: string, precision: number) {
  return {
    item: { type: "uri", value: `http://www.wikidata.org/entity/${q}` },
    links: { type: "literal", datatype: "http://www.w3.org/2001/XMLSchema#integer", value: String(links) },
    title: { type: "literal", "xml:lang": "en", value: title },
    authorName: { type: "literal", "xml:lang": "en", value: author },
    date: { type: "literal", datatype: "http://www.w3.org/2001/XMLSchema#dateTime", value: date },
    precision: { type: "literal", datatype: "http://www.w3.org/2001/XMLSchema#integer", value: String(precision) },
  };
}

const reply: SparqlReply = {
  head: { vars: ["item", "links", "title", "authorName", "date", "precision"] },
  results: {
    bindings: [
      // two publication dates: the earliest year wins (day precision 11 and year precision 9 both count)
      row("Q1", 100, "Book One", "Ann Author", "1850-03-01T00:00:00Z", 11),
      row("Q1", 100, "Book One", "Ann Author", "1849-01-01T00:00:00Z", 9),
      // two authors (one row each, times two dates); the First Line year wins over Wikidata
      row("Q2", 90, "Book Two", "Zed Writer", "1900-01-01T00:00:00Z", 9),
      row("Q2", 90, "Book Two", "Amy Writer", "1900-01-01T00:00:00Z", 9),
      row("Q2", 90, "Book Two", "Zed Writer", "1902-01-01T00:00:00Z", 9),
      row("Q2", 90, "Book Two", "Amy Writer", "1902-01-01T00:00:00Z", 9),
      // a year override wins over Wikidata; accents and punctuation leave the slug
      row("Q3", 80, "Ça Va: Bøk Ünë", "Émile Writer", "1700-01-01T00:00:00Z", 9),
      // only a century: no year, dropped
      row("Q4", 75, "Vague Book", "Old Writer", "1300-01-01T00:00:00Z", 7),
      // dropped by the edits file
      row("Q5", 70, "Hoax Book", "Bad Writer", "1903-01-01T00:00:00Z", 9),
      // same title and author as Q1 with fewer sitelinks: dropped
      row("Q6", 65, "Book One", "Ann Author", "1851-01-01T00:00:00Z", 9),
      // title and author fixed by the edits file
      row("Q7", 60, "Le Livre", "Brothers Grimm", "1812-12-20T00:00:00Z", 11),
      row("Q7", 60, "Le Livre", "Jacob Grimm", "1812-12-20T00:00:00Z", 11),
      // before the common era
      row("Q8", 50, "Old Dialogue", "Plato", "-0380-01-01T00:00:00Z", 9),
      // same title as Q1, other author: the slug takes the author's surname
      row("Q9", 40, "Book One", "Bob Other", "1990-01-01T00:00:00Z", 9),
      // a seventh book: beyond the limit of six
      row("Q10", 30, "Book Ten", "Ten Writer", "2001-01-01T00:00:00Z", 9),
    ],
  },
};

const sources: ShelfSources = {
  firstLineYears: new Map([["Q2", 1898]]),
  yearOverrides: { Q3: { year: 1701, note: "first printed 1701" } },
  edits: {
    drop: { Q5: "offensive" },
    title: { Q7: "The Book" },
    author: { Q7: "Brothers Grimm" },
  },
  limit: 6,
};

Deno.test("turns sparql rows into books", () => {
  assertEquals(booksFromSparql(reply, sources), [
    { id: "book-one", wikidata: "Q1", title: "Book One", author: "Ann Author", year: 1849, fame: 1 },
    { id: "book-one-other", wikidata: "Q9", title: "Book One", author: "Bob Other", year: 1990, fame: 3 },
    { id: "book-two", wikidata: "Q2", title: "Book Two", author: "Amy Writer and Zed Writer", year: 1898, fame: 1 },
    { id: "ca-va-bok-une", wikidata: "Q3", title: "Ça Va: Bøk Ünë", author: "Émile Writer", year: 1701, fame: 2 },
    { id: "old-dialogue", wikidata: "Q8", title: "Old Dialogue", author: "Plato", year: -380, fame: 3 },
    { id: "the-book", wikidata: "Q7", title: "The Book", author: "Brothers Grimm", year: 1812, fame: 2 },
  ]);
});

Deno.test("an override gives a year to a book Wikidata dates only to the century", () => {
  const books = booksFromSparql(reply, {
    ...sources,
    yearOverrides: { ...sources.yearOverrides, Q4: { year: 1305, note: "printed 1305" } },
    limit: 100,
  });
  assertEquals(books.find((b) => b.wikidata === "Q4")?.year, 1305);
  assertEquals(books.length, 8);
});

Deno.test("an override for a First Line book is refused", () => {
  assertThrows(
    () => booksFromSparql(reply, { ...sources, yearOverrides: { Q2: { year: 1899, note: "x" } } }),
    Error,
    "Q2",
  );
});

Deno.test("ids stay within 40 characters", () => {
  const long = "A Very Long Title That Goes On And On Beyond Forty Characters";
  const books = booksFromSparql(
    { head: reply.head, results: { bindings: [row("Q1", 1, long, "Ann Author", "1900-01-01T00:00:00Z", 9)] } },
    { ...sources, limit: 10 },
  );
  assertEquals(books[0].id, "a-very-long-title-that-goes-on-and-on-be");
});

Deno.test("parseYearOverrides reads the committed shape and refuses others", () => {
  assertEquals(parseYearOverrides('{"Q3":{"year":1701,"note":"why"}}'), { Q3: { year: 1701, note: "why" } });
  assertThrows(() => parseYearOverrides('{"Q3":{"year":1701}}'), Error, "Q3");
  assertThrows(() => parseYearOverrides('{"Q3":{"year":"1701","note":"why"}}'), Error, "Q3");
  assertThrows(() => parseYearOverrides('{"Q3":{"year":1701,"note":"why","title":"x"}}'), Error, "Q3");
  assertThrows(() => parseYearOverrides('{"x3":{"year":1701,"note":"why"}}'), Error, "x3");
  assertThrows(() => parseYearOverrides("[]"), Error);
});

Deno.test("parseShelfEdits reads drop, title and author maps", () => {
  assertEquals(parseShelfEdits('{"drop":{"Q5":"why"},"title":{},"author":{"Q7":"B"}}'), {
    drop: { Q5: "why" },
    title: {},
    author: { Q7: "B" },
  });
  assertThrows(() => parseShelfEdits('{"drop":{"Q5":""},"title":{},"author":{}}'), Error, "Q5");
  assertThrows(() => parseShelfEdits('{"drop":{},"title":{}}'), Error, "author");
  assertThrows(() => parseShelfEdits('{"drop":{},"title":{},"author":{},"year":{}}'), Error, "year");
});
