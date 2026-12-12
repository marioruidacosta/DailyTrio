import { createClient } from "@supabase/supabase-js";

export const BATCH = 500;

export interface WordSink {
  upsertWords(words: string[]): Promise<void>;
}

export function batches<T>(items: readonly T[], size = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** One word per line: trimmed, lowercased, blanks and duplicates dropped. */
export function parseWords(text: string): string[] {
  const seen = new Set<string>();
  for (const line of text.split("\n")) {
    const w = line.trim().toLowerCase();
    if (w !== "") seen.add(w);
  }
  return [...seen];
}

/** Upserts, so safe to repeat. */
export async function loadBlockedWords(sink: WordSink, words: string[]): Promise<void> {
  for (const b of batches(words)) await sink.upsertWords(b);
}

/** Table and source file pairs, in load order. */
export const LISTS = [
  { table: "blocked_words", file: "data/blocked-words.txt" },
  { table: "blocked_substrings", file: "data/strong-substrings.txt" },
] as const;

function restSink(url: string, key: string, table: string): WordSink {
  const db = createClient(url, key, { auth: { persistSession: false } });
  return {
    async upsertWords(words) {
      const { error } = await db.from(table).upsert(
        words.map((word) => ({ word })),
        { onConflict: "word", ignoreDuplicates: true },
      );
      if (error) throw new Error(`${table}: ${error.message}`);
    },
  };
}

async function main(): Promise<number> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
    return 1;
  }
  for (const { table, file } of LISTS) {
    const words = parseWords(await Deno.readTextFile(file));
    await loadBlockedWords(restSink(url, key, table), words);
    console.log(`loaded ${words.length} rows into ${table}`);
  }
  return 0;
}

if (import.meta.main) {
  try {
    Deno.exit(await main());
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    Deno.exit(1);
  }
}
