import { createClient } from "@supabase/supabase-js";

async function readText(path: string, gz: boolean): Promise<string> {
  if (!gz) return await Deno.readTextFile(path);
  const file = await Deno.open(path);
  const stream = file.readable.pipeThrough(new DecompressionStream("gzip"))
    .pipeThrough(new TextDecoderStream());
  let text = "";
  for await (const chunk of stream) text += chunk;
  return text;
}

export const BATCH = 1000;

export interface BridgeSink {
  upsertWords(words: string[]): Promise<void>;
  upsertLinks(links: [string, string][]): Promise<void>;
}

export function batches<T>(items: readonly T[], size = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** "a\tb" lines to pairs with a < b; blank lines and self links dropped. */
export function parseLinks(text: string): [string, string][] {
  const out: [string, string][] = [];
  for (const line of text.split("\n")) {
    if (line === "") continue;
    const tab = line.indexOf("\t");
    const x = line.slice(0, tab);
    const y = line.slice(tab + 1).trimEnd();
    if (x === y) continue;
    out.push(x < y ? [x, y] : [y, x]);
  }
  return out;
}

/** Words first (links reference them), then links. Upserts, so safe to repeat. */
export async function loadBridge(
  sink: BridgeSink,
  words: string[],
  links: [string, string][],
): Promise<void> {
  for (const b of batches(words)) await sink.upsertWords(b);
  for (const b of batches(links)) await sink.upsertLinks(b);
}

function restSink(url: string, key: string): BridgeSink {
  const db = createClient(url, key, { auth: { persistSession: false } });
  return {
    async upsertWords(words) {
      const { error } = await db.from("bridge_words").upsert(
        words.map((word) => ({ word })),
        { onConflict: "word", ignoreDuplicates: true },
      );
      if (error) throw new Error(`bridge_words: ${error.message}`);
    },
    async upsertLinks(links) {
      const { error } = await db.from("bridge_links").upsert(
        links.map(([a, b]) => ({ a, b })),
        { onConflict: "a,b", ignoreDuplicates: true },
      );
      if (error) throw new Error(`bridge_links: ${error.message}`);
    },
  };
}

if (import.meta.main) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
    Deno.exit(1);
  }
  const words = (await readText("data/bridge/words.txt", false)).split("\n")
    .map((w) => w.trim()).filter((w) => w !== "");
  const links = parseLinks(await readText("data/bridge/links.tsv.gz", true));
  await loadBridge(restSink(url, key), words, links);
  console.log(`loaded ${words.length} words, ${links.length} links`);
}
