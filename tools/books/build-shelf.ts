// Builds data/books/shelf.json (the Shelf Order catalogue) from Wikidata.
// Manual run, needs the network:
//   DENO_TLS_CA_STORE=system deno run --allow-net=query.wikidata.org --allow-read=data --allow-write=data/books tools/books/build-shelf.ts
// A few SPARQL queries: the most linked literary works, then their titles,
// authors and publication dates in batches. Years follow one policy, shared
// with First Line: the first appearance in print of the complete work or of
// its first instalment. A work in data/books/first-lines.json takes its
// reviewed year from there; data/books/year-overrides.json corrects Wikidata
// for the rest; data/books/shelf-edits.json drops entries and fixes titles
// and authors found in the eye review.
import type { FameTier } from "../../supabase/functions/_shared/engine/types.ts";
import type { ShelfBook } from "../../supabase/functions/_shared/engine/shelf_order/catalogue.ts";
import { loadFirstLines } from "../../supabase/functions/_shared/engine/first_line/catalogue.ts";

const ENDPOINT = "https://query.wikidata.org/sparql";
const USER_AGENT = "brainshelf-tools/1.0 (no contact)";
/** How many of the most linked works get a details query; the catalogue keeps the top `SIZE` of what survives. */
const CANDIDATES = 1200;
const BATCH = 400;
const SIZE = 600;

/** Literary work, written work, epic poem, dramatic work; at least 25 Wikipedia (and other) sitelinks. */
const ITEMS_QUERY = `SELECT DISTINCT ?item ?links WHERE {
  VALUES ?type { wd:Q7725634 wd:Q47461344 wd:Q37484 wd:Q116476516 }
  ?item wdt:P31 ?type ;
        wikibase:sitelinks ?links .
  FILTER(?links >= 25)
}`;

/** English title, each author's English name, each publication date (P577) with its precision. */
function detailsQuery(items: { qid: string; links: number }[]): string {
  const values = items.map((i) => `(wd:${i.qid} ${i.links})`).join(" ");
  return `SELECT ?item ?links ?title ?authorName ?date ?precision WHERE {
  VALUES (?item ?links) { ${values} }
  ?item rdfs:label ?title . FILTER(LANG(?title) = "en")
  ?item wdt:P50 ?author .
  ?author rdfs:label ?authorName . FILTER(LANG(?authorName) = "en")
  ?item p:P577/psv:P577 [ wikibase:timeValue ?date ; wikibase:timePrecision ?precision ] .
}`;
}

interface Term {
  value: string;
  type?: string;
  datatype?: string;
  "xml:lang"?: string;
}
export interface SparqlReply {
  head: { vars: string[] };
  results: { bindings: Record<string, Term>[] };
}
export interface YearOverride {
  year: number;
  note: string;
}
export interface ShelfEdits {
  drop: Record<string, string>; // Qid -> why it is left out
  title: Record<string, string>; // Qid -> common English title
  author: Record<string, string>; // Qid -> author as players know them
}
export interface ShelfSources {
  firstLineYears: ReadonlyMap<string, number>;
  yearOverrides: Record<string, YearOverride>;
  edits: ShelfEdits;
  limit: number;
}

const QID = /^Q[1-9][0-9]*$/;
/** Wikidata time precision 9 is a year; 10 a month, 11 a day. Coarser (decade, century) is no year. */
const YEAR_PRECISION = 9;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** `{ "<Qid>": { "year": 1826, "note": "why" } }`; throws on anything else. */
export function parseYearOverrides(json: string): Record<string, YearOverride> {
  const raw: unknown = JSON.parse(json);
  if (!isObject(raw)) throw new Error("year-overrides.json: expected an object");
  for (const [q, o] of Object.entries(raw)) {
    const ok = QID.test(q) && isObject(o) && Number.isInteger(o.year) &&
      typeof o.note === "string" && o.note.trim() !== "" && Object.keys(o).length === 2;
    if (!ok) throw new Error(`year-overrides.json: bad entry ${q} (needs a Qid key, a whole year and a note)`);
  }
  return raw as unknown as Record<string, YearOverride>;
}

/** `{ "drop": {Qid: why}, "title": {Qid: title}, "author": {Qid: author} }`; throws on anything else. */
export function parseShelfEdits(json: string): ShelfEdits {
  const raw: unknown = JSON.parse(json);
  if (!isObject(raw)) throw new Error("shelf-edits.json: expected an object");
  const parts = ["drop", "title", "author"] as const;
  for (const k of Object.keys(raw)) {
    if (!(parts as readonly string[]).includes(k)) throw new Error(`shelf-edits.json: unknown part ${k}`);
  }
  for (const part of parts) {
    const map = raw[part];
    if (!isObject(map)) throw new Error(`shelf-edits.json: ${part} must be an object`);
    for (const [q, v] of Object.entries(map)) {
      if (!QID.test(q) || typeof v !== "string" || v.trim() === "") {
        throw new Error(`shelf-edits.json: bad ${part} entry ${q}`);
      }
    }
  }
  return raw as unknown as ShelfEdits;
}

/** Year of a Wikidata time value such as "1849-01-01T00:00:00Z" or "-0380-01-01T00:00:00Z". */
function yearOf(time: string): number {
  const m = /^([+-]?)(\d+)-/.exec(time);
  if (!m) throw new Error(`bad date ${time}`);
  return (m[1] === "-" ? -1 : 1) * Number(m[2]);
}

const LETTERS: Record<string, string> = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d", "ð": "d", "þ": "th" };

/** Lower-case ASCII words joined by dashes; apostrophes vanish ("Arthur's" -> "arthurs"). */
function slugWords(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[øæœßłđðþ]/g, (c) => LETTERS[c])
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cut(slug: string): string {
  return slug.slice(0, 40).replace(/-+$/, "");
}

interface Work {
  qid: string;
  links: number;
  title: string;
  authors: Set<string>;
  years: number[]; // from dates with at least year precision
}

/**
 * The details reply to books: one per item, the earliest year-precision
 * publication date unless First Line or an override gives the year, entries
 * without a year or listed under `drop` left out, one entry per title and
 * author (the most linked), the top `limit` by sitelinks kept, fame tier by
 * sitelinks rank (top third 1, middle 2, last 3), sorted by id.
 */
export function booksFromSparql(reply: SparqlReply, src: ShelfSources): ShelfBook[] {
  for (const q of Object.keys(src.yearOverrides)) {
    if (src.firstLineYears.has(q)) throw new Error(`year override for ${q}: its year comes from first-lines.json`);
  }
  const works = new Map<string, Work>();
  for (const b of reply.results.bindings) {
    const qid = b.item.value.slice(b.item.value.lastIndexOf("/") + 1);
    let w = works.get(qid);
    if (!w) {
      w = { qid, links: Number(b.links.value), title: b.title.value, authors: new Set(), years: [] };
      works.set(qid, w);
    }
    w.authors.add(b.authorName.value);
    if (Number(b.precision.value) >= YEAR_PRECISION) w.years.push(yearOf(b.date.value));
  }
  const ranked = [...works.values()].sort((a, b) => b.links - a.links || a.qid.localeCompare(b.qid));
  const kept: Omit<ShelfBook, "id" | "fame">[] = [];
  const seen = new Set<string>();
  for (const w of ranked) {
    if (kept.length === src.limit) break;
    if (w.qid in src.edits.drop) continue;
    const year = src.firstLineYears.get(w.qid) ?? src.yearOverrides[w.qid]?.year ??
      (w.years.length ? Math.min(...w.years) : undefined);
    if (year === undefined) continue;
    const title = src.edits.title[w.qid] ?? w.title;
    const author = src.edits.author[w.qid] ?? joinAuthors([...w.authors].sort());
    const work = `${title.toLowerCase()}|${author.toLowerCase()}`;
    if (seen.has(work)) continue;
    seen.add(work);
    kept.push({ wikidata: w.qid, title, author, year });
  }
  const ids = new Set<string>();
  const books = kept.map((k, i): ShelfBook => {
    const id = uniqueId(k.title, k.author, ids);
    ids.add(id);
    const fame = (Math.floor((i * 3) / kept.length) + 1) as FameTier;
    return { id, wikidata: k.wikidata, title: k.title, author: k.author, year: k.year, fame };
  });
  return books.sort((a, b) => a.id.localeCompare(b.id));
}

function joinAuthors(names: string[]): string {
  return names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** The title's slug; when taken, title plus the first author's surname; then a number. */
function uniqueId(title: string, author: string, taken: Set<string>): string {
  const plain = cut(slugWords(title));
  if (!taken.has(plain)) return plain;
  const surname = slugWords(author.split(/ and |, /)[0].split(" ").at(-1) ?? "");
  const withAuthor = `${cut(slugWords(title)).slice(0, 39 - surname.length).replace(/-+$/, "")}-${surname}`;
  if (!taken.has(withAuthor)) return withAuthor;
  for (let n = 2;; n++) {
    const numbered = `${plain.slice(0, 39 - String(n).length).replace(/-+$/, "")}-${n}`;
    if (!taken.has(numbered)) return numbered;
  }
}

async function sparql(query: string, client: Deno.HttpClient): Promise<SparqlReply> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "User-Agent": USER_AGENT,
      "Accept": "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ query }),
    signal: AbortSignal.timeout(120_000),
    client,
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`SPARQL: HTTP ${res.status}`);
  }
  return await res.json() as SparqlReply;
}

if (import.meta.main) {
  // HTTP/1.1: through the corporate proxy, long HTTP/2 replies break off mid-body.
  const client = Deno.createHttpClient({ http2: false });
  const firstLineYears = new Map((await loadFirstLines("data")).map((b) => [b.wikidata, b.year]));
  const yearOverrides = parseYearOverrides(await Deno.readTextFile("data/books/year-overrides.json"));
  const edits = parseShelfEdits(await Deno.readTextFile("data/books/shelf-edits.json"));

  const top = new Map<string, number>();
  for (const b of (await sparql(ITEMS_QUERY, client)).results.bindings) {
    top.set(b.item.value.slice(b.item.value.lastIndexOf("/") + 1), Number(b.links.value));
  }
  const candidates = [...top].map(([qid, links]) => ({ qid, links }))
    .sort((a, b) => b.links - a.links || a.qid.localeCompare(b.qid))
    .slice(0, CANDIDATES);
  const bindings: Record<string, Term>[] = [];
  for (let i = 0; i < candidates.length; i += BATCH) {
    const part = await sparql(detailsQuery(candidates.slice(i, i + BATCH)), client);
    bindings.push(...part.results.bindings);
  }
  client.close();

  const books = booksFromSparql(
    { head: { vars: [] }, results: { bindings } },
    { firstLineYears, yearOverrides, edits, limit: SIZE },
  );
  await Deno.writeTextFile("data/books/shelf.json", JSON.stringify(books, null, 2) + "\n");
  console.log(`${candidates.length} candidates, ${books.length} books written to data/books/shelf.json`);
}
