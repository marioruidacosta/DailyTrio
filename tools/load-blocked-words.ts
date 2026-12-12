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

function restSink(url: string, key: string): WordSink {
  const db = createClient(url, key, { auth: { persistSession: false } });
  return {
    async upsertWords(words) {
      const { error } = await db.from("blocked_words").upsert(
        words.map((word) => ({ word })),
        { onConflict: "word", ignoreDuplicates: true },
      );
      if (error) throw new Error(`blocked_words: ${error.message}`);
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
  const words = parseWords(await Deno.readTextFile("data/blocked-words.txt"));
  await loadBlockedWords(restSink(url, key), words);
  console.log(`loaded ${words.length} blocked words`);
}
