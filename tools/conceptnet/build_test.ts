import { assertEquals } from "@std/assert";
import { buildGraph, isBlocked, parseAssertionLine } from "./build.ts";

const line = (rel: string, a: string, b: string, w = 1) =>
  `/a/[${rel}/,${a}/,${b}/]\t${rel}\t${a}\t${b}\t{"weight": ${w}, "surfaceText": "x"}`;

Deno.test("parse keeps English single-word RelatedTo with pos tag", () => {
  assertEquals(
    parseAssertionLine(line("/r/RelatedTo", "/c/en/ocean/n", "/c/en/wave")),
    ["ocean", "wave"],
  );
});

Deno.test("parse drops non-English, multi-word, low weight, other relations", () => {
  assertEquals(parseAssertionLine(line("/r/RelatedTo", "/c/fr/mer", "/c/en/wave")), null);
  assertEquals(parseAssertionLine(line("/r/RelatedTo", "/c/en/ice_cream", "/c/en/cold")), null);
  assertEquals(parseAssertionLine(line("/r/RelatedTo", "/c/en/ocean", "/c/en/wave", 0.5)), null);
  assertEquals(parseAssertionLine(line("/r/ExternalURL", "/c/en/ocean", "/c/en/wave")), null);
  assertEquals(parseAssertionLine(line("/r/RelatedTo", "/c/en/ocean", "/c/en/ocean/n")), null);
  assertEquals(parseAssertionLine(line("/r/RelatedTo", "/c/en/at", "/c/en/wave")), null);
  assertEquals(parseAssertionLine("garbage"), null);
});

function star(center: string, leaves: string[]): string[] {
  return leaves.map((l) => line("/r/Synonym", `/c/en/${center}`, `/c/en/${l}`));
}

Deno.test("buildGraph prunes degree-1 leaf, cascading, and orders pairs", () => {
  // clique of 9 (degree 8 each) plus a leaf "zzz" attached to one member
  const names = ["alpha", "bravo", "cobra", "delta", "eagle", "fjord", "grape", "hotel", "igloo"];
  const lines: string[] = [];
  for (let i = 0; i < 9; i++) {
    for (let j = i + 1; j < 9; j++) {
      lines.push(line("/r/RelatedTo", `/c/en/${names[j]}`, `/c/en/${names[i]}`));
    }
  }
  lines.push(line("/r/RelatedTo", "/c/en/zzz", "/c/en/alpha"));
  const g = buildGraph(lines, new Set());
  assertEquals(g.words, names);
  assertEquals(g.links.length, 36);
  for (const [a, b] of g.links) assertEquals(a < b, true);
});

Deno.test("buildGraph removes blocked words and cascades pruning; dedupes", () => {
  const names = ["alpha", "bravo", "cobra", "delta", "eagle", "fjord", "grape", "hotel", "igloo"];
  const lines: string[] = [];
  for (let i = 0; i < 9; i++) {
    for (let j = i + 1; j < 9; j++) {
      lines.push(line("/r/RelatedTo", `/c/en/${names[i]}`, `/c/en/${names[j]}`));
      lines.push(line("/r/Synonym", `/c/en/${names[j]}`, `/c/en/${names[i]}`)); // duplicate reversed
    }
  }
  // blocking one drops the rest to degree 7 -> everything pruned
  const g = buildGraph(lines, new Set(["igloo"]));
  assertEquals(g, { words: [], links: [] });
  const g2 = buildGraph(lines, new Set());
  assertEquals(g2.links.length, 36);
});

Deno.test("isBlocked: exact list by whole word, strong list by substring", () => {
  const blocked = new Set(["ass", "bastard"]);
  const strong = ["fuck", "shit"];
  assertEquals(isBlocked("ass", blocked, strong), true);
  assertEquals(isBlocked("glass", blocked, strong), false);
  assertEquals(isBlocked("bass", blocked, strong), false);
  assertEquals(isBlocked("genderfuck", blocked, strong), true);
  assertEquals(isBlocked("shithouse", blocked, strong), true);
  assertEquals(isBlocked("ocean", blocked, strong), false);
});

Deno.test("buildGraph drops words containing a strong substring", () => {
  const names = ["alpha", "bravo", "cobra", "delta", "eagle", "fjord", "grape", "hotel", "igloo"];
  const lines: string[] = [];
  for (let i = 0; i < 9; i++) {
    for (let j = i + 1; j < 9; j++) {
      lines.push(line("/r/RelatedTo", `/c/en/${names[i]}`, `/c/en/${names[j]}`));
    }
  }
  // "grape" must survive: the strong list holds no substring of it
  assertEquals(buildGraph(lines, new Set(), ["shit"]).words, names);
  // blocking "igloo" through a substring prunes the rest to degree 7
  assertEquals(buildGraph(lines, new Set(), ["glo"]).words, []);
});
