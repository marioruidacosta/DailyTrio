// One-off: ConceptNet assertions CSV (gzip) -> data/bridge/{links.tsv.gz,words.txt}
import { TextLineStream } from "@std/streams/text-line-stream";

const RELATIONS = new Set([
  "RelatedTo", "Synonym", "IsA", "PartOf", "HasA", "UsedFor", "AtLocation",
  "CapableOf", "HasProperty", "MadeOf", "Causes", "HasSubevent", "Antonym",
  "SimilarTo", "DistinctFrom",
]);
const MIN_WEIGHT = 1.0;
const MIN_DEGREE = 8; // 5 gave 61k words, 12 gave 11k; 8 gives ~25k (target 15k-40k)
const WORD = /^[a-z]{3,12}$/;

function englishWord(uri: string): string | null {
  if (!uri.startsWith("/c/en/")) return null;
  const w = uri.slice(6).split("/")[0];
  return WORD.test(w) ? w : null;
}

/** One ConceptNet CSV line -> [start, end] words, or null if filtered out. */
export function parseAssertionLine(line: string): [string, string] | null {
  const cols = line.split("\t");
  if (cols.length < 5) return null;
  if (!cols[1].startsWith("/r/") || !RELATIONS.has(cols[1].slice(3))) return null;
  const a = englishWord(cols[2]);
  const b = englishWord(cols[3]);
  if (!a || !b || a === b) return null;
  const m = /"weight"\s*:\s*(-?[0-9.eE+-]+)/.exec(cols[4]);
  if (!m || !(Number(m[1]) >= MIN_WEIGHT)) return null;
  return [a, b];
}

/**
 * Two lists keep offensive words out of the data:
 * - `blocked` (data/blocked-words.txt, LDNOOBW) matches whole words only. Many entries are short
 *   or ordinary in other senses, so a substring match would drop innocent words (glass, title).
 * - `strong` (data/strong-substrings.txt) are strong slurs and profanity that are never innocent
 *   inside another word, so any word containing one is dropped (genderfuck, gobshite, whorehouse).
 *   Keep that list free of substrings of ordinary words ("rape" is in grape, "rapist" in therapist).
 */
export function isBlocked(word: string, blocked: ReadonlySet<string>, strong: readonly string[]): boolean {
  return blocked.has(word) || strong.some((s) => word.includes(s));
}

/** Accumulates unique undirected links without holding the raw input. */
export class GraphBuilder {
  private edges = new Set<string>();
  constructor(private blocked: Set<string>, private strong: readonly string[] = []) {}

  add(line: string): void {
    const p = parseAssertionLine(line);
    if (!p) return;
    const [a, b] = p[0] < p[1] ? p : [p[1], p[0]];
    if (isBlocked(a, this.blocked, this.strong) || isBlocked(b, this.blocked, this.strong)) return;
    this.edges.add(a + "\t" + b);
  }

  build(): { words: string[]; links: [string, string][] } {
    let links = [...this.edges].map((e) => e.split("\t") as [string, string]);
    for (;;) {
      const degree = new Map<string, number>();
      for (const [a, b] of links) {
        degree.set(a, (degree.get(a) ?? 0) + 1);
        degree.set(b, (degree.get(b) ?? 0) + 1);
      }
      const kept = links.filter(([a, b]) =>
        degree.get(a)! >= MIN_DEGREE && degree.get(b)! >= MIN_DEGREE
      );
      if (kept.length === links.length) break;
      links = kept;
    }
    links.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0));
    const words = [...new Set(links.flat())].sort();
    return { words, links };
  }
}

export function buildGraph(lines: Iterable<string>, blocked: Set<string>, strong: readonly string[] = []) {
  const g = new GraphBuilder(blocked, strong);
  for (const l of lines) g.add(l);
  return g.build();
}

async function main() {
  const cache = "tools/conceptnet/cache/assertions.csv.gz";
  const readList = async (path: string) =>
    (await Deno.readTextFile(path)).split("\n").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const blocked = new Set(await readList("data/blocked-words.txt"));
  const strong = await readList("data/strong-substrings.txt");
  const g = new GraphBuilder(blocked, strong);
  const file = await Deno.open(cache);
  const lines = file.readable
    .pipeThrough(new DecompressionStream("gzip"))
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new TextLineStream());
  let n = 0;
  for await (const line of lines) {
    g.add(line);
    if (++n % 5_000_000 === 0) console.error(`read ${n} lines`);
  }
  const { words, links } = g.build();
  await Deno.mkdir("data/bridge", { recursive: true });
  await Deno.writeTextFile("data/bridge/words.txt", words.join("\n") + "\n");
  const tsv = new TextEncoder().encode(links.map(([a, b]) => a + "\t" + b).join("\n") + "\n");
  const gz = new Blob([tsv]).stream().pipeThrough(new CompressionStream("gzip"));
  await Deno.writeFile("data/bridge/links.tsv.gz", gz);
  console.log(`words=${words.length} links=${links.length}`);
}

if (import.meta.main) await main();
