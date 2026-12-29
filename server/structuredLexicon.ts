import fs from "node:fs";
import path from "node:path";
import {
  structuredLexicalSchema,
  type StructuredLexicalRecord,
} from "../services/lexical";
import {
  compactStructuredRecords,
  structuredWordUrl,
} from "../services/structuredLexical";

export function createStructuredLexicon({
  memoryOnly = false,
  fetcher = fetch,
  indexPath = path.resolve("public/lexical-index.json"),
  cachePath = path.resolve(".local/lexical-cache.json"),
}: { memoryOnly?:boolean; fetcher?: typeof fetch; indexPath?: string; cachePath?: string } = {}) {
  let index: Record<string, StructuredLexicalRecord> = {};
  try {
    index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  } catch {}
  const cache = new Map<
    string,
    { at: number; record: StructuredLexicalRecord }
  >();
  const pending = new Map<
    string,
    Promise<{ record?: StructuredLexicalRecord; offline?: boolean }>
  >();
  try {
    const saved = memoryOnly ? {} : JSON.parse(fs.readFileSync(cachePath, "utf8"));
    for (const [key, value] of Object.entries(saved) as [string, any][]) {
      const parsed = structuredLexicalSchema.safeParse(value.record);
      if (parsed.success && Number.isFinite(value.at))
        cache.set(key, { at: value.at, record: parsed.data });
    }
  } catch {}
  const local = (word: string) => {
    if (cache.has(word)) return cache.get(word)!.record;
    const parsed = structuredLexicalSchema.safeParse(index[word]);
    return parsed.success ? parsed.data : undefined;
  };
  const save = () => {
    if (cache.size > 2000) cache.delete(cache.keys().next().value!);
    try {
      if(memoryOnly)return;
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      fs.writeFileSync(
        `${cachePath}.tmp`,
        JSON.stringify(Object.fromEntries(cache)),
      );
      fs.renameSync(`${cachePath}.tmp`, cachePath);
    } catch {
      /* Lexical caching never blocks learning. */
    }
  };
  return {
    local,
    async load(
      word: string,
      refresh = false,
    ): Promise<{ record?: StructuredLexicalRecord; offline?: boolean }> {
      const saved = cache.get(word);
      const existing = local(word);
      if (
        !refresh &&
        (index[word] ||
          (saved &&
            Date.now() - saved.at <
              (saved.record.origins.length ? 60 * 86400000 : 86400000)))
      )
        return { record: existing };
      if (pending.has(word)) return pending.get(word)!;
      const work = (async () => {
        try {
          const response = await fetcher(structuredWordUrl(word), {
            signal: AbortSignal.timeout(6000),
            headers: {
              "User-Agent":
                "LexiPet/0.1 (personal learning; structured lexical data)",
            },
          });
          if (response.status === 404) {
            const record = existing || { senses: [], ipa: "", origins: [] };
            cache.set(word, { at: Date.now(), record });
            save();
            return { record };
          }
          if (!response.ok)
            throw new Error("Structured dictionary unavailable");
          const text = await response.text();
          if (text.length > 8_000_000)
            throw new Error("Entry exceeds lexical budget");
          const records = text
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => JSON.parse(line));
          const record = compactStructuredRecords(records, word);
          cache.set(word, { at: Date.now(), record });
          save();
          return { record };
        } catch {
          return { record: existing, offline: true };
        }
      })();
      pending.set(word, work);
      try {
        return await work;
      } finally {
        pending.delete(word);
      }
    },
  };
}
